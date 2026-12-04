export function newMovesView(mode, title, rootLatex, moves) {
  return { mode, title, rootLatex, rewinds: 0, moves: moves.map((move) => ({ move, edge: false, fill: 'none', walkId: 0 })) };
}

/** Applies one move event; other events return the view unchanged. */
export function applyMoveEvent(v, e) {
  const edit = (id, f) => ({ ...v, moves: v.moves.map((m) => (m.move.id === id ? f(m) : m)) });
  switch (e.type) {
    case 'walk_move': return edit(e.id, (m) => ({ ...m, edge: true, fill: 'cyan', walkId: m.walkId + 1 }));
    case 'mark_dead_end': return edit(e.id, (m) => ({ ...m, fill: 'red', reason: e.reason }));
    case 'rewind': return { ...edit(e.id, (m) => ({ ...m, edge: false })), rewinds: v.rewinds + 1 };
    case 'mark_working': return edit(e.id, (m) => ({ ...m, edge: true, fill: 'green' }));
    default: return v;
  }
}

export const initialState = {
  items: [], nextId: 1, lines: [], confirmed: false, highlight: null, level: -1, solved: false, brain: null, pendingTx: null, seen: 0, skills: [], replies: [],
  running: false, label: '', activity: 0, celebrate: 0, clueTick: 0,
};
const push = (s, item) => ({ ...s, items: [...s.items, { ...item, id: s.nextId }], nextId: s.nextId + 1 });

/** Only one error card at a time: a new error or a retry replaces the old one. */
const dropErrors = (s) => ({ ...s, items: s.items.filter((it) => it.kind !== 'error') });

/** Shows the waiting transcription (if any) as a card in the chat. */
const flushTx = (s) => (s.pendingTx ? { ...push(s, { kind: 'transcript', lines: s.pendingTx }), pendingTx: null } : s);

/** Rebuilds a conversation from its saved actions (nothing is running any more). */
export function replay(actions) {
  const s = actions.reduce(reducer, initialState);
  return { ...flushTx(s), running: false, label: '' };
}

export function reducer(s, a) {
  if (a.type === 'student') {
    return { ...push(s, { kind: 'student', text: a.text, photoUrl: a.photoUrl, picked: a.picked }), replies: [], confirmed: s.confirmed || !!a.confirm };
  }
  if (a.type === 'stopped')
    return { ...s, running: false, label: '' };
  if (a.type === 'retry')
    return { ...dropErrors(s), running: false, label: '' };
  const e = a.e;
  const base = { ...s, activity: s.activity + 1, seen: s.seen + (e.seq !== undefined ? 1 : 0) };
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
      return { ...base, level: Math.max(base.level, e.level), celebrate: base.celebrate + (done ? 1 : 0), solved: base.solved || e.verdict === 'solved' };
    }
    case 'show_moves': return push(base, { kind: 'moves', view: newMovesView(e.mode, e.title, e.rootLatex, e.moves) });
    case 'walk_move':
    case 'mark_dead_end':
    case 'rewind':
    case 'mark_working': {
      // update the most recent moves panel
      let idx = -1;
      base.items.forEach((it, i) => {
        if (it.kind === 'moves')
          idx = i;
      });
      if (idx < 0)
        return base;
      const items = base.items.slice();
      const it = items[idx];
      if (it.kind === 'moves')
        items[idx] = { ...it, view: applyMoveEvent(it.view, e) };
      return { ...base, items };
    }
    case 'key_clue': return { ...push(base, { kind: 'clue', cue: e.cue, deadEndSignal: e.deadEndSignal, backtrackNote: e.backtrackNote, thinkAhead: e.thinkAhead }), clueTick: base.clueTick + 1 };
    case 'show_graph': return push(base, { kind: 'graph', graph: e });
    case 'replies': return { ...base, replies: e.options.map((o) => (typeof o === 'string' ? { text: o } : o)) };
    case 'error': return { ...push(dropErrors(flushTx(base)), { kind: 'error', message: e.message, retryable: e.retryable }), running: false, label: '' };
    case 'chat_title': return { ...base, title: e.title };
    default: return base; // an event this version doesn't draw: count it, so a reopened chat resumes after it
  }
}
