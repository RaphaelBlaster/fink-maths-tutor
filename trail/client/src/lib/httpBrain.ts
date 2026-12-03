// The live tutor: talks to the Fink server (trail/server), which runs Claude Code.
// start() opens an empty chat on the server (or reconnects to a reopened one); every send() is one
// student turn. Events arrive over SSE.
import type { Brain, StudentInput, TutorEvent } from './events';

/** For a reopened chat: the server chat id we had, how many of its events we already saved,
 *  and a plain-text transcript to continue from if the server no longer has that chat. */
export type Resume = { serverId?: string; seen?: number; transcript?: string };

export class HttpBrain implements Brain {
  private id = '';
  private source: EventSource | null = null;
  private onEvent: (e: TutorEvent) => void = () => {};
  private ready: Promise<boolean> = Promise.resolve(false);

  constructor(private opts: { name?: string; language?: string; answers?: string[] } = {}, private resume: Resume = {}) {}

  start(onEvent: (e: TutorEvent) => void) {
    this.onEvent = onEvent;
    this.ready = this.connect().then(() => true).catch(() => {
      this.onEvent({ type: 'brain', kind: 'offline' });
      return false;
    });
  }

  private async connect() {
    let from = 0;
    // Reopened chat that the server still has: listen from where we left off.
    if (this.resume.serverId && (await fetch(`/api/sessions/${this.resume.serverId}`)).ok) {
      this.id = this.resume.serverId;
      from = this.resume.seen ?? 0;
    } else {
      const r = await fetch('/api/sessions', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...this.opts, transcript: this.resume.transcript }),
      });
      if (!r.ok) throw new Error();
      this.id = (await r.json()).id;
    }
    this.source = new EventSource(`/api/sessions/${this.id}/events?from=${from}`);
    this.source.onmessage = (m) => this.onEvent(JSON.parse(m.data));
  }

  async send(input: StudentInput) {
    if (!(await this.ready)) {
      this.onEvent({ type: 'error', message: "The live tutor isn't running. Start it with `npm start` in trail/server.", retryable: true });
      this.onEvent({ type: 'turn_done' });
      return;
    }
    const fail = (message: string) => { this.onEvent({ type: 'error', message, retryable: true }); this.onEvent({ type: 'turn_done' }); };
    let photo: string | undefined;
    try { photo = input.photoUrl ? await toPng(input.photoUrl) : undefined; }
    catch { return fail("Couldn't read that photo. Try another one."); }
    await this.stopping; // Retry = stop + send: let the stop reach the server first
    const r = await fetch(`/api/sessions/${this.id}/turns`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: input.text, photo, confirmTranscript: input.confirmTranscript, recapRequested: input.recapRequested, forceSkill: input.forceSkill }),
    }).catch(() => null);
    // 409 means a turn is still running; don't send turn_done for it, or the UI would unlock too early.
    if (r?.status === 409) return this.onEvent({ type: 'error', message: 'The tutor is still answering. Wait a moment.', retryable: false });
    if (!r || !r.ok) fail('Could not reach the tutor. Try again.');
  }

  private stopping: Promise<unknown> = Promise.resolve();
  stop() {
    if (this.id) this.stopping = fetch(`/api/sessions/${this.id}/stop`, { method: 'POST' }).catch(() => {});
  }
}

/** Claude reads PNG/JPG/WebP, not SVG: draw any other image (the demo notebooks are SVG) onto a canvas. */
async function toPng(url: string): Promise<string> {
  if (/^data:image\/(png|jpe?g|webp)/.test(url)) return url;
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || 1200; c.height = img.naturalHeight || 900;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
