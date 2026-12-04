import type { HelpLevel, Line, Move, Reply, TutorEvent } from './events';

/* ---- moves panel view model: one entry per move, updated by walk/dead-end/rewind/working events ---- */
export type MoveFill = 'none' | 'cyan' | 'red' | 'green';
export type MoveView = { move: Move; edge: boolean; fill: MoveFill; reason?: string; walkId: number };
export type MovesView = { mode: 'walk' | 'recap'; title: string; rootLatex: string; moves: MoveView[]; rewinds: number };

export function newMovesView(mode: 'walk' | 'recap', title: string, rootLatex: string, moves: Move[]): MovesView {
  return { mode, title, rootLatex, rewinds: 0, moves: moves.map((move) => ({ move, edge: false, fill: 'none', walkId: 0 })) };
}

/** Applies one move event; other events return the view unchanged. */
export function applyMoveEvent(v: MovesView, e: TutorEvent): MovesView {
  const edit = (id: string, f: (m: MoveView) => MoveView): MovesView => ({ ...v, moves: v.moves.map((m) => (m.move.id === id ? f(m) : m)) });
  switch (e.type) {
    case 'walk_move': return edit(e.id, (m) => ({ ...m, edge: true, fill: 'cyan', walkId: m.walkId + 1 }));
    case 'mark_dead_end': return edit(e.id, (m) => ({ ...m, fill: 'red', reason: e.reason }));
    case 'rewind': return { ...edit(e.id, (m) => ({ ...m, edge: false })), rewinds: v.rewinds + 1 };
    case 'mark_working': return edit(e.id, (m) => ({ ...m, edge: true, fill: 'green' }));
    default: return v;
  }
}

/* ---- session state ---- */
export type Item =
  | { kind: 'tutor'; id: number; text: string }
  | { kind: 'student'; id: number; text: string; photoUrl?: string }
  | { kind: 'transcript'; id: number; lines: Line[] }
  | { kind: 'moves'; id: number; view: MovesView }
  | { kind: 'clue'; id: number; cue: string; deadEndSignal: string; backtrackNote: string; thinkAhead?: string }
  | { kind: 'error'; id: number; message: string; retryable: boolean };

export type Tone = 'broken' | 'deadend' | 'fixed';
export type SessionState = {
  items: Item[]; nextId: number;
  lines: Line[]; confirmed: boolean; highlight: { index: number; tone: Tone } | null;
  solved: boolean;
  brain: { kind: 'live' | 'scripted' | 'offline'; model?: string; serverId?: string } | null; // which tutor is answering
  pendingTx: Line[] | null; // transcription waiting to be shown right under the tutor's next message
  seen: number;             // server events received so far (a reopened chat reconnects from here)
  level: number; // -1 = no help given yet, else HelpLevel 0..3
  skills: { name: string; title: string }[];
  replies: Reply[]; running: boolean; label: string;
  activity: number;   // bumps on every event: the 60 s watchdog restarts when something arrives
  celebrate: number;  // bumps when the student fixes or solves it (burst)
  clueTick: number;   // bumps when a key clue arrives (toast)
};
export type Action =
  | { type: 'event'; e: TutorEvent }
  | { type: 'student'; text: string; photoUrl?: string; confirm?: boolean }
  | { type: 'stopped' };

export const initialState: SessionState = {
  items: [], nextId: 1, lines: [], confirmed: false, highlight: null, level: -1, solved: false, brain: null, pendingTx: null, seen: 0, skills: [], replies: [],
  running: false, label: '', activity: 0, celebrate: 0, clueTick: 0,
};

type NewItem = Item extends infer T ? (T extends { id: number } ? Omit<T, 'id'> : never) : never; // Omit on each union member
const push = (s: SessionState, item: NewItem): SessionState => ({ ...s, items: [...s.items, { ...item, id: s.nextId } as Item], nextId: s.nextId + 1 });

/** Shows the waiting transcription (if any) as a card in the chat. */
const flushTx = (s: SessionState): SessionState => (s.pendingTx ? { ...push(s, { kind: 'transcript', lines: s.pendingTx }), pendingTx: null } : s);

/** Rebuilds a conversation from its saved actions (nothing is running any more). */
export function replay(actions: Action[]): SessionState {
  const s = actions.reduce(reducer, initialState);
  return { ...flushTx(s), running: false, label: '' };
}

export function reducer(s: SessionState, a: Action): SessionState {
  if (a.type === 'student') {
    return { ...push(s, { kind: 'student', text: a.text, photoUrl: a.photoUrl }), replies: [], confirmed: s.confirmed || !!a.confirm };
  }
  if (a.type === 'stopped') return { ...s, running: false, label: '' };
  const e = a.e;
  const base = { ...s, activity: s.activity + 1, seen: s.seen + ((e as { seq?: number }).seq !== undefined ? 1 : 0) };
  switch (e.type) {
    case 'brain': return { ...base, brain: { kind: e.kind, model: e.model, serverId: e.serverId }, seen: e.serverId && s.brain?.serverId && e.serverId !== s.brain.serverId ? 0 : base.seen };
    case 'turn_started': return { ...base, running: true, label: e.label };
    case 'progress': return { ...base, label: e.label };
    case 'turn_done': return { ...flushTx(base), running: false, label: '' };
    case 'skill_loaded': return base.skills.some((k) => k.name === e.name) ? base : { ...base, skills: [...base.skills, { name: e.name, title: e.title }] };
    case 'show_transcription': return { ...base, lines: e.lines, confirmed: false, pendingTx: e.lines };
    case 'highlight_line': return { ...base, highlight: { index: e.index, tone: e.tone } };
    case 'say': return flushTx(push(base, { kind: 'tutor', text: e.text }));
    case 'assess_reply': {
      const done = e.verdict === 'fixed' || e.verdict === 'solved';
      return { ...base, level: Math.max(base.level, e.level as HelpLevel), celebrate: base.celebrate + (done ? 1 : 0), solved: base.solved || e.verdict === 'solved' };
    }
    case 'show_moves': return push(base, { kind: 'moves', view: newMovesView(e.mode, e.title, e.rootLatex, e.moves) });
    case 'walk_move': case 'mark_dead_end': case 'rewind': case 'mark_working': {
      // update the most recent moves panel
      let idx = -1;
      base.items.forEach((it, i) => { if (it.kind === 'moves') idx = i; });
      if (idx < 0) return base;
      const items = base.items.slice();
      const it = items[idx];
      if (it.kind === 'moves') items[idx] = { ...it, view: applyMoveEvent(it.view, e) };
      return { ...base, items };
    }
    case 'key_clue': return { ...push(base, { kind: 'clue', cue: e.cue, deadEndSignal: e.deadEndSignal, backtrackNote: e.backtrackNote, thinkAhead: e.thinkAhead }), clueTick: base.clueTick + 1 };
    case 'replies': return { ...base, replies: e.options.map((o) => (typeof o === 'string' ? { text: o } : o)) };
    case 'error': return { ...push(flushTx(base), { kind: 'error', message: e.message, retryable: e.retryable }), running: false, label: '' };
  }
}
