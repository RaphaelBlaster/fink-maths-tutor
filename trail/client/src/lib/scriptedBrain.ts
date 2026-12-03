import type { Brain, TutorEvent } from './events';

/** One scripted event, emitted `wait` ms after the previous one. */
export type Step = { wait: number; event: TutorEvent };
export type Turn = { steps: Step[] };
export type Script = { id: string; turns: Turn[] };

/** Plays a fixed script: start() plays turn 0, each send() plays the next turn. */
export class ScriptedBrain implements Brain {
  private onEvent: (e: TutorEvent) => void = () => {};
  private next = 0;
  private playing = false;
  private timers: number[] = [];

  constructor(private script: Script) {}

  start(onEvent: (e: TutorEvent) => void) { this.onEvent = onEvent; onEvent({ type: 'brain', kind: 'scripted' }); this.play(); }

  send() {
    if (this.playing) { this.onEvent({ type: 'error', message: 'One message at a time — wait for the tutor to finish.', retryable: false }); return; }
    this.play();
  }

  stop() {
    this.timers.forEach(clearTimeout); this.timers = [];
    if (this.playing) { this.playing = false; this.onEvent({ type: 'turn_done' }); }
  }

  private play() {
    const turn = this.script.turns[this.next];
    if (!turn) { // script finished: answer politely instead of going silent
      this.onEvent({ type: 'turn_started', label: 'Thinking…' });
      this.onEvent({ type: 'say', text: "That's the end of this demo. Go back and try another problem." });
      this.onEvent({ type: 'turn_done' });
      return;
    }
    this.next++; this.playing = true;
    let t = 0; // cumulative delay so each step lands `wait` ms after the previous one
    turn.steps.forEach((s) => {
      t += s.wait;
      this.timers.push(window.setTimeout(() => {
        if (s.event.type === 'turn_done') this.playing = false;
        this.onEvent(s.event);
      }, t));
    });
  }
}

const OFFLINE_MSG = "The live tutor isn't running on this computer. Start the server with BRAIN=claude-code, or try a demo student.";

/** For the student's own photo when no live tutor is connected: always ends in a retryable error. */
export class OfflineBrain implements Brain {
  private onEvent: (e: TutorEvent) => void = () => {};
  private timers: number[] = [];
  start(onEvent: (e: TutorEvent) => void) { this.onEvent = onEvent; onEvent({ type: 'brain', kind: 'offline' }); this.run(); }
  send() { this.run(); }
  stop() { this.timers.forEach(clearTimeout); this.timers = []; this.onEvent({ type: 'turn_done' }); }
  private run() {
    this.onEvent({ type: 'turn_started', label: 'Reading your notebook…' });
    this.onEvent({ type: 'progress', label: 'Connecting to the tutor…' });
    this.timers.push(window.setTimeout(() => {
      this.onEvent({ type: 'error', message: OFFLINE_MSG, retryable: true });
      this.onEvent({ type: 'turn_done' });
    }, 2500));
  }
}

import { studentA, studentB } from '../data/scripts';
import { HttpBrain, type Resume } from './httpBrain';

/** True once the Fink server says Claude Code is available (checked once when the app loads). */
export let tutorLive = false;
/** main.tsx waits for this (at most 1.5 s) before rendering, so a chat never starts before we know. */
export const healthChecked: Promise<void> = Promise.race([
  fetch('/api/health').then((r) => r.json()).then((h) => { tutorLive = !!h.live; }).catch(() => {}),
  new Promise<void>((done) => setTimeout(done, 1500)),
]);

/** Final answers of the demo problems, so the server's answer guard can block them. */
const ANSWERS = { 'student-a': ['2', '3'], 'student-b': ['4'] };

/**
 * Which tutor runs this chat:
 * - own chats always use the live tutor (Claude Code via the server); if it's down, sends show an error;
 * - demo students use the live tutor when it's up, otherwise the scripted replay.
 */
export function brainFor(mode: 'student-a' | 'student-b' | 'own', who: { name?: string; language?: string } = {}, resume: Resume = {}): Brain {
  if (mode === 'own') return new HttpBrain(who, resume);
  if (tutorLive) return new HttpBrain({ ...who, answers: ANSWERS[mode] }, resume);
  return new ScriptedBrain(mode === 'student-a' ? studentA : studentB);
}
