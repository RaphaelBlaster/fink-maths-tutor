// The live tutor: chats are kept by the server (MongoDB) and belong to the signed-in student. The sign-in token
// is an httpOnly cookie, so the browser sends it with every request and with the event stream.
const json = { 'content-type': 'application/json' };

/** Sign in to the server with the name only (the password never leaves this browser). Keeps the same user
    when this browser is already signed in, so their chats and photos stay theirs. */
let signedIn = null;
export function signIn(name) {
  signedIn ??= fetch('/api/auth/demo', { method: 'POST', headers: json, body: JSON.stringify({ name: name || '' }) })
    .then((r) => { if (!r.ok) throw new Error(); })
    .catch((e) => { signedIn = null; throw e; });
  return signedIn;
}

export class HttpBrain {
  opts;
  resume;
  id = '';
  source = null;
  onEvent = () => { };
  ready = Promise.resolve(false);
  constructor(opts = {}, resume = {}) {
    this.opts = opts;
    this.resume = resume;
  }
  start(onEvent) {
    this.onEvent = onEvent;
    this.ready = this.connect().then(() => true).catch(() => {
      this.onEvent({ type: 'brain', kind: 'offline' });
      return false;
    });
  }
  async connect() {
    await signIn(this.opts.name);
    let from = 0;
    // A chat the server keeps: listen from where we left off.
    if (this.resume.serverId && (await fetch(`/api/chats/${this.resume.serverId}`)).ok) {
      this.id = this.resume.serverId;
      from = this.resume.seen ?? 0;
    }
    else {
      const r = await fetch('/api/chats', {
        method: 'POST', headers: json,
        body: JSON.stringify({ ...this.opts, transcript: this.resume.transcript }),
      });
      if (!r.ok)
        throw new Error();
      this.id = (await r.json()).id;
    }
    this.listen(from);
  }
  /** The chat's event stream from event `from` on. The browser retries a dropped stream by itself, but gives up
      for good on an error reply (e.g. while the server restarts), so then reopen it after the last event seen. */
  listen(from) {
    this.next = from;
    this.source = new EventSource(`/api/chats/${this.id}/events?from=${from}`);
    if (this.closed)
      this.source.close(); // the chat was left while we were connecting
    this.source.onmessage = (m) => {
      const e = JSON.parse(m.data);
      if (e.seq !== undefined)
        this.next = e.seq + 1;
      this.onEvent(e);
    };
    this.source.onerror = () => {
      if (!this.closed && this.source.readyState === EventSource.CLOSED)
        setTimeout(() => { if (!this.closed) this.listen(this.next); }, 2000);
    };
  }
  async send(input) {
    if (!(await this.ready)) {
      this.onEvent({ type: 'error', message: "The live tutor isn't running. Start it with `npm start` in server/.", retryable: true });
      this.onEvent({ type: 'turn_done' });
      return;
    }
    const fail = (message) => { this.onEvent({ type: 'error', message, retryable: true }); this.onEvent({ type: 'turn_done' }); };
    // The photo goes into the student's library first; the turn only names it.
    let photoId;
    if (input.photoUrl) {
      try {
        const r = await fetch('/api/photos', { method: 'POST', headers: json, body: JSON.stringify({ dataUrl: await toPng(input.photoUrl) }) });
        if (!r.ok)
          throw new Error();
        photoId = (await r.json()).id;
      }
      catch {
        return fail("Couldn't read that photo. Try another one.");
      }
    }
    await this.stopping; // Retry = stop + send: let the stop reach the server first
    const r = await fetch(`/api/chats/${this.id}/turns`, {
      method: 'POST', headers: json,
      body: JSON.stringify({ text: input.text, photoId, confirmTranscript: input.confirmTranscript, recapRequested: input.recapRequested, forceSkill: input.forceSkill }),
    }).catch(() => null);
    // 409 means a turn is still running; don't send turn_done for it, or the UI would unlock too early.
    if (r?.status === 409)
      return this.onEvent({ type: 'error', message: 'The tutor is still answering. Wait a moment.', retryable: false });
    if (!r || !r.ok)
      fail('Could not reach the tutor. Try again.');
  }
  stopping = Promise.resolve();
  closed = false;
  /** Leaving the chat: close its event stream, or each open chat keeps a connection and the browser
      (6 per host) starts queueing every request after a few chats. */
  close() {
    this.closed = true;
    this.source?.close();
  }
  stop() {
    if (this.id)
      this.stopping = fetch(`/api/chats/${this.id}/stop`, { method: 'POST' }).catch(() => { });
  }
}

/** Claude reads PNG/JPG/WebP, not SVG: draw any other image (the demo notebooks are SVG) onto a canvas. */
async function toPng(url) {
  if (/^data:image\/(png|jpe?g|webp)/.test(url))
    return url;
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || 1200;
  c.height = img.naturalHeight || 900;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
