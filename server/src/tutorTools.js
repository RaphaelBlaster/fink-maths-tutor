// The tutor's tools, made for ONE chat. Everything a call can touch (the chat, its photos, its screen) is fixed
// inside the functions when they are made, so the model can't name another chat, a user or a file: it can only
// say "photo 2" or "show this", and the server decides what that means here.
//
// The Zod shapes give the model the allowed values (enums); toEvent (tools.js) stays the real check, and its
// error messages are written for the model to fix its call.
import { tool, createSdkMcpServer } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { TOOLS, toEvent, leaksAnswer } from './tools.js';

const str = z.string();
const num = z.number();
const anyObj = (shape) => z.looseObject(shape);

// The input shape of each tool in tools.js, as Zod.
const SHAPES = {
  say: { text: str },
  show_transcription: { lines: z.array(anyObj({ latex: str, confidence: z.enum(['high', 'med', 'low']), y_top: num.optional(), y_bottom: num.optional() })) },
  highlight_line: { index: z.number().int(), tone: z.enum(['broken', 'deadend', 'fixed']) },
  assess_reply: { level: z.number().int().min(0).max(3), verdict: z.enum(['stuck', 'closer', 'fixed', 'solved']) },
  show_moves: { title: str, root_latex: str, recap: z.boolean().optional(),
    moves: z.array(anyObj({ id: z.union([str, num]), label: str, steps: z.array(str), student_own: z.boolean().optional() })) },
  walk_move: { id: str },
  mark_dead_end: { id: str, reason: str },
  rewind: { id: str },
  mark_working: { id: str },
  key_clue: { cue: str, dead_end_signal: str, backtrack_note: str, think_ahead: str.optional() },
  quick_replies: { options: z.array(z.union([str, anyObj({ text: str, why: str.optional() })])) },
  show_graph: { title: str.optional(), functions: z.array(anyObj({ expr: str, label: str.optional() })), x_min: num, x_max: num,
    y_min: num.optional(), y_max: num.optional(), degrees: z.boolean().optional(), lines: z.array(anyObj({ y: num, label: str.optional() })).optional() },
  note_answer: { answers: z.array(z.union([str, num])) },
};

const ok = (text) => ({ content: [{ type: 'text', text }] });
const fail = (text) => ({ content: [{ type: 'text', text }], isError: true });

/**
 * ctx = {
 *   state:   { answers, level, verdict, lineCount, moveIds }   per chat, saved after the turn
 *   turn:    { says, said, transcribed }                       per turn
 *   publish: (event) => Promise                                draws on THIS chat's screen
 *   loadPhoto: (n) => Promise<{ mime, data: Buffer } | null>   photo n of THIS chat, owner checked
 *   setTitle: (title) => Promise
 *   log:     (obj) => void
 * }
 */
export function tutorToolDefs(ctx) {
  // ctx.turn is replaced every turn (a warm process serves several), so read it at call time.
  async function show(name, args) {
    const { state, turn } = ctx;
    try {
      const e = toEvent(name, args || {}, state);
      if (!e) { ctx.log({ privateTool: name, answers: state.answers }); return ok('noted (not shown)'); }
      // The student's own lines may contain the answer; everything else shown must not.
      const shown = name === 'show_transcription' ? '' : JSON.stringify(args || {}).replace(/"[a-z_]+":/g, ' ');
      const leak = leaksAnswer(shown, state.answers) || (name === 'say' && leaksAnswer(turn.said + ' ' + e.text, state.answers));
      if (leak) throw new Error(`rejected: this gives away the final answer (${leak}). Ask a question that lets the student find it.`);
      if (name === 'say') { turn.says++; turn.said += ' ' + e.text; turn.firstSayAt ??= Date.now(); }
      if (name === 'assess_reply') { state.level = e.level; state.verdict = e.verdict; }
      if (name === 'show_transcription') turn.transcribed = true;
      await ctx.publish(e);
      return ok('shown to the student');
    } catch (err) {
      ctx.log({ rejected: name, why: err.message });
      return fail(err.message);
    }
  }

  const tools = TOOLS.map((t) => tool(t.name, t.description, SHAPES[t.name], (args) => show(t.name, args), { alwaysLoad: true }));

  tools.push(tool('view_photo',
    'Look again at photo n (1, 2, ...) that the student sent in THIS chat. A new photo is already in the message that brings it; use this for earlier ones.',
    { n: z.number().int().min(1) },
    async ({ n }) => {
      const p = await ctx.loadPhoto(n);
      return p ? { content: [{ type: 'image', data: p.data.toString('base64'), mimeType: p.mime }] }
               : fail(`there is no photo ${n} in this chat`);
    }, { alwaysLoad: true }));

  tools.push(tool('set_title',
    'Name this chat for the student\'s chat list: a short summary of the problem or topic (max 60 characters), never its answer. Call it once the problem is clear, and again if the problem changes.',
    { title: str },
    async ({ title }) => {
      const t = String(title || '').replace(/\s+/g, ' ').trim();
      if (!t) return fail('rejected: title is empty');
      if (t.length > 60) return fail('rejected: title is too long (max 60 characters)');
      if (leaksAnswer(t, ctx.state.answers)) return fail('rejected: the title gives away the final answer');
      await ctx.setTitle(t);
      return ok('chat renamed');
    }, { alwaysLoad: true }));

  return tools;
}

export const tutorTools = (ctx) => createSdkMcpServer({ name: 'tutor', version: '2.0.0', tools: tutorToolDefs(ctx), alwaysLoad: true });
