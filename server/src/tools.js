// The tools Claude uses to draw on the student's screen. Each tool call becomes one UI event.
// Only these tools reach the student; Claude's own text is never shown.

const obj = (properties, required) => ({ type: 'object', properties, required });
const str = { type: 'string' };
const id = obj({ id: str }, ['id']);
const num = { type: 'number' };

// A graph expression may only use x, numbers, + - * / ^ ( ) and a few functions, so the browser can draw it
// with its own small parser (nothing is ever evaluated as code).
const TOKEN = /\s*(\d+(?:\.\d+)?|x|pi|sin|cos|tan|sqrt|abs|log|[-+*/^()])/y;
export function validExpr(expr) {
  const e = String(expr ?? '');
  if (!e.trim() || e.length > 80) return false;
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < e.length) { if (!TOKEN.exec(e)) return /^\s*$/.test(e.slice(TOKEN.lastIndex)); }
  return true;
}

export const TOOLS = [
  { name: 'say', description: 'The ONLY way to talk to the student. Short: 1-3 sentences, or a few worked lines when explaining a method. Use $...$ for maths. Never state the final answer.',
    inputSchema: obj({ text: str }, ['text']) },
  { name: 'show_transcription', description: 'Show what you read from the photo, one entry per written line. latex: the line as written; when it mixes words and maths, put the maths in $...$ and the words outside.y_top/y_bottom: the line\'s position as fractions (0-1) of the image height. confidence: how sure you are you read the line right (high, med = probably, low = could not read it clearly); be honest, the student is asked to check med and low lines.',
    inputSchema: obj({ lines: { type: 'array', items: obj({ latex: str, confidence: { enum: ['high', 'med', 'low'] }, y_top: { type: 'number' }, y_bottom: { type: 'number' } }, ['latex', 'confidence']) } }, ['lines']) },
  { name: 'highlight_line', description: 'Highlight a transcribed line (0-based). tone: broken (first broken step), deadend (valid but goes nowhere), fixed.',
    inputSchema: obj({ index: { type: 'integer' }, tone: { enum: ['broken', 'deadend', 'fixed'] } }, ['index', 'tone']) },
  { name: 'assess_reply', description: 'After each student reply. level: help level now (0 nudge, 1 hint, 2 smaller step, 3 walk the moves).',
    inputSchema: obj({ level: { type: 'integer', minimum: 0, maximum: 3 }, verdict: { enum: ['stuck', 'closer', 'fixed', 'solved'] } }, ['level', 'verdict']) },
  { name: 'show_moves', description: 'Draw the tree of possible moves from one line (the fork). 2-4 moves, each with 1-3 steps in LaTeX. Mark the student\'s own move with student_own. Don\'t reveal which one works.',
    inputSchema: obj({ title: str, root_latex: str, recap: { type: 'boolean' },
      moves: { type: 'array', items: obj({ id: str, label: str, steps: { type: 'array', items: str }, student_own: { type: 'boolean' } }, ['id', 'label', 'steps']) } }, ['title', 'root_latex', 'moves']) },
  { name: 'walk_move', description: 'Animate walking down one move.', inputSchema: id },
  { name: 'mark_dead_end', description: 'Mark a walked move as a dead end, with a short reason.', inputSchema: obj({ id: str, reason: str }, ['id', 'reason']) },
  { name: 'rewind', description: 'Animate going back up to the fork.', inputSchema: id },
  { name: 'mark_working', description: 'Mark a move as one that works.', inputSchema: id },
  { name: 'key_clue', description: 'At the end: the clue to remember for this kind of problem.',
    inputSchema: obj({ cue: str, dead_end_signal: str, backtrack_note: str, think_ahead: str }, ['cue', 'dead_end_signal', 'backtrack_note']) },
  { name: 'quick_replies', description: '2-4 tap-to-send cards. Each card is only the choice, never the reasoning for it (no "since…", "because…"). When you ask for a result, give candidate results: one right, the rest mistakes students really make. The server shuffles them. The student can always type their own way instead. Never the problem\'s final answer.',
    inputSchema: obj({ options: { type: 'array', items: str } }, ['options']) },
  { name: 'show_graph', description: 'Draw a graph in the chat when a picture makes it click (e.g. y = sin x against y = 4/3, or a parabola to see where its roots lie). expr uses x, numbers, + - * / ^ ( ), sin cos tan sqrt abs log, pi. degrees: true makes sin/cos/tan take degrees. lines: horizontal lines like y = 4/3. Never label the answer on it.',
    inputSchema: obj({ title: str, functions: { type: 'array', items: obj({ expr: str, label: str }, ['expr']) }, x_min: num, x_max: num, y_min: num, y_max: num,
      degrees: { type: 'boolean' }, lines: { type: 'array', items: obj({ y: num, label: str }, ['y']) } }, ['functions', 'x_min', 'x_max']) },
  { name: 'note_answer', description: 'PRIVATE, never shown: tell the server the final answer(s) of the current problem (e.g. ["2", "3"] or ["4"]) so it can stop them slipping out.',
    inputSchema: obj({ answers: { type: 'array', items: str } }, ['answers']) },
];

/** Turn a tool call into the UI event. Throws 'rejected: …' (sent back to Claude) when the call is wrong. */
export function toEvent(tool, a, session) {
  const reject = (why) => { throw new Error('rejected: ' + why); };
  const hasMove = (mid) => session.moveIds.includes(mid) || reject(`no move "${mid}", call show_moves first`);
  // a required piece of text: present, not blank, not huge
  const text = (v, what, max = 400) => {
    const s = typeof v === 'string' ? v.trim() : '';
    if (!s) reject(`${what} is empty`);
    if (s.length > max) reject(`${what} is too long (max ${max} characters)`);
    return s;
  };
  const optText = (v, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : '');
  const frac = (v) => Number.isFinite(v) && v >= 0 && v <= 1;
  switch (tool) {
    case 'say':
      return { type: 'say', text: text(a.text, 'text', 2000) };
    case 'show_transcription': {
      if (!Array.isArray(a.lines) || !a.lines.length) reject('no lines');
      if (a.lines.length > 30) reject('too many lines (max 30)');
      const lines = a.lines.map((l, index) => {
        if (!['high', 'med', 'low'].includes(l?.confidence)) reject(`line ${index}: confidence must be high, med or low`);
        // the position is only drawn when it is a real band inside the photo
        const yRange = frac(l.y_top) && frac(l.y_bottom) && l.y_bottom > l.y_top ? [l.y_top, l.y_bottom] : null;
        return { index, latex: text(l.latex, `line ${index}`, 300), confidence: l.confidence, yRange };
      });
      session.lineCount = lines.length;
      return { type: 'show_transcription', lines };
    }
    case 'highlight_line':
      if (!(Number.isInteger(a.index) && a.index >= 0 && a.index < session.lineCount)) reject('index is not a transcribed line');
      if (!['broken', 'deadend', 'fixed'].includes(a.tone)) reject('tone must be broken, deadend or fixed');
      return { type: 'highlight_line', index: a.index, tone: a.tone };
    case 'assess_reply':
      if (![0, 1, 2, 3].includes(a.level)) reject('level must be 0, 1, 2 or 3');
      if (!['stuck', 'closer', 'fixed', 'solved'].includes(a.verdict)) reject('bad verdict');
      return { type: 'assess_reply', level: a.level, verdict: a.verdict };
    case 'show_moves': {
      if (!Array.isArray(a.moves) || a.moves.length < 2 || a.moves.length > 4) reject('need 2 to 4 moves');
      const moves = a.moves.map((m, k) => {
        const steps = Array.isArray(m?.steps) ? m.steps.map((s) => text(s, `move ${k} step`, 300)) : [];
        if (steps.length < 1 || steps.length > 3) reject(`move ${k}: give 1 to 3 steps`);
        return { id: text(String(m.id ?? ''), `move ${k} id`, 40), label: text(m.label, `move ${k} label`, 120), steps, outcome: 'unexplored', studentOwn: !!m.student_own };
      });
      if (new Set(moves.map((m) => m.id)).size !== moves.length) reject('move ids must be different');
      session.moveIds = moves.map((m) => m.id);
      return { type: 'show_moves', mode: a.recap ? 'recap' : 'walk', title: text(a.title, 'title', 120), rootLatex: text(a.root_latex, 'root_latex', 300), moves };
    }
    case 'walk_move': hasMove(a.id); return { type: 'walk_move', id: a.id };
    case 'mark_dead_end': hasMove(a.id); return { type: 'mark_dead_end', id: a.id, reason: text(a.reason, 'reason', 200) };
    case 'rewind': hasMove(a.id); return { type: 'rewind', id: a.id };
    case 'mark_working': hasMove(a.id); return { type: 'mark_working', id: a.id };
    case 'key_clue':
      return { type: 'key_clue', cue: text(a.cue, 'cue', 300), deadEndSignal: text(a.dead_end_signal, 'dead_end_signal', 300),
        backtrackNote: text(a.backtrack_note, 'backtrack_note', 300), thinkAhead: optText(a.think_ahead, 300) };
    case 'quick_replies': {
      // a card is only the choice: no reason attached, and its place in the row says nothing
      const options = (Array.isArray(a.options) ? a.options : []).slice(0, 4)
        .map((o) => ({ text: optText(typeof o === 'string' ? o : o?.text, 160) }))
        .filter((o) => o.text && o.text.length <= 160);
      if (!options.length) reject('no options');
      const reasoned = options.find((o) => /\b(since|because)\b|∵/i.test(o.text));
      if (reasoned) reject(`"${reasoned.text}" carries its reasoning: give only the choice, and ask for the reason after they pick`);
      for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
      return { type: 'replies', options };
    }
    case 'show_graph': {
      const fns = (Array.isArray(a.functions) ? a.functions : []).slice(0, 3);
      if (!fns.length) reject('no functions');
      const bad = fns.find((f) => !validExpr(f?.expr));
      if (bad) reject(`can't draw "${bad?.expr}": use only x, numbers, + - * / ^ ( ), sin cos tan sqrt abs log, pi`);
      const big = (v) => Number.isFinite(v) && Math.abs(v) <= 1e6;
      if (!(big(a.x_min) && big(a.x_max) && a.x_max > a.x_min)) reject('x_min and x_max must be numbers with x_max bigger');
      const yMin = big(a.y_min) ? a.y_min : null, yMax = big(a.y_max) ? a.y_max : null;
      if (yMin !== null && yMax !== null && !(yMax > yMin)) reject('y_max must be bigger than y_min');
      return { type: 'show_graph', title: optText(a.title, 120), degrees: !!a.degrees, xMin: a.x_min, xMax: a.x_max, yMin, yMax,
        functions: fns.map((f) => ({ expr: String(f.expr), label: optText(f.label, 80) })),
        lines: (Array.isArray(a.lines) ? a.lines : []).slice(0, 3).filter((l) => big(l?.y)).map((l) => ({ y: l.y, label: optText(l.label, 80) })) };
    }
    case 'note_answer': { // private: kept on the server for the answer guard, never shown
      const answers = (Array.isArray(a.answers) ? a.answers : []).map((x) => String(x).trim()).filter(Boolean);
      if (!answers.length) reject('no answers');
      session.answers = [...new Set([...(session.answers || []), ...answers])];
      return null;
    }
    default:
      reject(`unknown tool ${tool}`);
  }
}

/** Small answer guard: does the text state one of the final answers as a result? */
export function leaksAnswer(text, answers) {
  if (!Array.isArray(answers)) return null;
  const t = String(text).replace(/[−–]/g, '-').replace(/\$|\\,/g, '').toLowerCase();
  return answers.find((a) => {
    // "x = 2.", "is 2!", "the roots are 2 and 3" state it; "= 2.5", "= 2/3" and "= 24" don't.
    const re = new RegExp(`(=|\\bis|\\bare|\\bequals|answer:?)\\s*${String(a).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\d|[./]\\d)`, 'g');
    for (const m of t.matchAll(re)) {
      // A step like "tan²A = 4" can share the answer's value: it is a step, not the answer.
      if (!/(tan|cot|sin|cos|sec|cosec|csc)[^=]{0,8}$/.test(t.slice(Math.max(0, m.index - 12), m.index))) return true;
    }
    return false;
  });
}
