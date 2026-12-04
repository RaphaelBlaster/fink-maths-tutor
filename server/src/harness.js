// The Claude Code harness through the Agent SDK, with a pool that caps how many Claude processes run at once.
//
//   MAX_LIVE      most Claude processes at once (each ~250 MB). Turns beyond it wait in a queue.
//   KEEP_WARM_MS  0: a process lives only while its turn runs; the next turn resumes from MongoDB.
//                 >0: a chat keeps its process that long after a turn, for a fast follow-up; the least
//                 recently used idle one is closed when a busy chat needs the slot.
import { query } from '@anthropic-ai/claude-agent-sdk';
import { tutorTools } from './tutorTools.js';

// ---------- WebFetch gate ----------

export const DEFAULT_FETCH_ALLOW = ['ncert.nic.in', 'cbseacademic.nic.in', 'cbse.gov.in', 'wikipedia.org', 'wikibooks.org',
  'khanacademy.org', 'mathsisfun.com', 'mathworld.wolfram.com', 'brilliant.org', 'cuemath.com'];

/** Why this URL may not be fetched, or null when it may. https only, to an allowed public site. */
export function fetchRefusal(url, allow = DEFAULT_FETCH_ALLOW) {
  let u;
  try { u = new URL(String(url)); } catch { return 'not a valid URL'; }
  if (u.protocol !== 'https:') return 'only https pages can be fetched';
  if (u.username || u.password) return 'URLs with a user name or password are not allowed';
  if (u.port && u.port !== '443') return 'only the normal https port is allowed';
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (/^\[|:|^\d+(\.\d+){0,3}$|^0x/i.test(host)) return 'IP addresses are not allowed, only site names';
  if (host === 'localhost' || /\.(localhost|local|internal|lan|home|corp)$/.test(host)) return 'local addresses are not allowed';
  if (!allow.some((d) => host === d || host.endsWith('.' + d)))
    return `${host} is not on the list of sites the tutor may read (${allow.join(', ')}). Use WebSearch instead.`;
  return null;
}

/** canUseTool: everything the tutor may use is pre-allowed; the only thing that asks is WebFetch. */
export const gate = (allow) => async (toolName, input) => {
  if (toolName !== 'WebFetch') return { behavior: 'deny', message: `${toolName} is not available to the tutor` };
  const why = fetchRefusal(input?.url, allow);
  return why ? { behavior: 'deny', message: `WebFetch refused: ${why}` } : { behavior: 'allow', updatedInput: input };
};

// ---------- a message queue the SDK reads its prompt from (streaming input) ----------

function channel() {
  const buf = []; let wake = null; let done = false;
  return {
    push(m) { buf.push(m); wake?.(); },
    end() { done = true; wake?.(); },
    async *[Symbol.asyncIterator]() {
      for (;;) {
        if (buf.length) { yield buf.shift(); continue; }
        if (done) return;
        await new Promise((r) => { wake = r; });
        wake = null;
      }
    },
  };
}

const userMessage = (content) => ({ type: 'user', message: { role: 'user', content }, parent_tool_use_id: null });

const PROGRESS = { Skill: 'Choosing how to help…', WebSearch: 'Looking it up…', WebFetch: 'Reading a page…',
  mcp__tutor__show_moves: 'Drawing the moves…', mcp__tutor__view_photo: 'Looking at your photo…' };

// ---------- the pool ----------

export function createHarness({ tutorDir, model, sessionStore, maxLive = 4, keepWarmMs = 120_000, fetchAllow, skills = [], log = () => {} }) {
  const warm = new Map();   // chatId -> process entry (busy or idle)
  const waiting = [];       // resolvers of turns queued for a slot
  let live = 0;

  function closeEntry(e) {
    if (e.closed) return;
    e.closed = true;
    clearTimeout(e.idleTimer);
    warm.delete(e.chatId);
    e.input.end();
    try { e.q.close(); } catch { /* already gone */ }
    live--;
    waiting.shift()?.();
  }

  /** A slot for a new process: a free one, else close the least recently used idle chat, else wait. */
  async function slot(onQueued) {
    for (let queued = false; ; ) {
      if (live < maxLive) { live++; return queued; }
      const idle = [...warm.values()].filter((e) => !e.busy).sort((a, b) => a.lastUsed - b.lastUsed)[0];
      if (idle) { closeEntry(idle); continue; }
      if (!queued) { queued = true; onQueued?.(); }
      await new Promise((r) => waiting.push(r));
    }
  }

  function start(chatId, ctx, session) {
    const input = channel();
    const abort = new AbortController();
    const q = query({
      prompt: input,
      options: {
        cwd: tutorDir,                                   // the tutor's CLAUDE.md and .claude/skills, nothing else
        settingSources: ['project'],
        tools: ['Skill', 'WebSearch', 'WebFetch'],       // the only built-in tools that exist: no Read, Bash, Edit
        allowedTools: ['Skill', 'WebSearch', 'mcp__tutor__*'],
        permissionMode: 'default',                       // anything not allowed above goes through the gate
        canUseTool: gate(fetchAllow),
        mcpServers: { tutor: tutorTools(ctx) },
        strictMcpConfig: true,                           // only the tutor server: no .mcp.json, plugins or user servers
        skills,                                          // only the tutor's skills are listed; Skill rejects any other
        settings: { disableClaudeAiConnectors: true,     // none of the signed-in account's claude.ai connectors
          disableBundledSkills: true },                  // nor the skills that ship with Claude Code
        sessionStore,
        ...(session.resume ? { resume: session.id } : { sessionId: session.id }),
        model,
        abortController: abort,
        env: { ...process.env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' },
        stderr: (d) => log(chatId, { stderr: String(d).slice(0, 2000) }),
      },
    });
    const e = { chatId, q, input, abort, ctx, it: q[Symbol.asyncIterator](), busy: true, lastUsed: Date.now(), closed: false };
    warm.set(chatId, e);
    return e;
  }

  /**
   * Run one turn. content: the user message blocks. ctx: the chat's tool context (state, publish, ...).
   * session: { id, resume }. Returns { ok, error?, timings }.
   */
  async function runTurn(chatId, { ctx, session, content, photo, emit, timeoutMs = 90_000, signal }) {
    const t0 = Date.now();
    let entry = warm.get(chatId);
    let cold = false, queued = false;
    if (entry && entry.busy) return { ok: false, error: 'busy' };
    if (entry) { clearTimeout(entry.idleTimer); entry.busy = true; Object.assign(entry.ctx, ctx); }
    else {
      queued = await slot(() => emit({ type: 'progress', label: 'Waiting for a free tutor…' }));
      if (signal?.aborted) { live--; waiting.shift()?.(); return { ok: false, error: null, stopped: true }; }
      entry = start(chatId, ctx, session);
      cold = true;
    }
    const turn = { says: 0, said: '', transcribed: false, photo: !!photo, reminded: false };
    entry.ctx.turn = turn;
    const tStart = Date.now();
    entry.input.push(userMessage(content));

    let error = null, gotOutput = false, timedOut = false, stopped = false;
    const timer = setTimeout(() => { timedOut = true; entry.abort.abort(); closeEntry(entry); }, timeoutMs);
    const onStop = () => { stopped = true; entry.abort.abort(); closeEntry(entry); };
    signal?.addEventListener('abort', onStop, { once: true });
    try {
      for (;;) {
        const { value: m, done } = await entry.it.next();
        if (done) { if (!timedOut && !stopped) error = 'The tutor stopped unexpectedly. Try again.'; break; }
        gotOutput = true;
        if (m.type === 'system' && m.subtype === 'init') log(chatId, { init: { model: m.model, tools: m.tools, skills: m.skills, session: m.session_id } });
        if (m.type === 'assistant') {
          for (const b of m.message?.content ?? []) {
            if (b.type === 'text') log(chatId, { claudeText: b.text }); // never shown to the student
            if (b.type !== 'tool_use') continue;
            if (b.name === 'Skill' && skills.includes(b.input?.skill)) emit({ type: 'skill_loaded', name: b.input.skill, title: b.input.skill.replace(/-/g, ' ') });
            if (PROGRESS[b.name]) emit({ type: 'progress', label: PROGRESS[b.name] });
          }
        }
        if (m.type === 'result') {
          log(chatId, { result: m.subtype, ms: m.duration_ms, cost: m.total_cost_usd });
          if (m.is_error) { error = /limit/i.test(String(m.result ?? m.errors ?? '')) ? 'Claude usage limit reached. Try again later.' : 'The tutor hit an error. Try again.'; break; }
          const missing = [turn.says === 0 && 'call the `say` tool (your plain text is never shown)',
            turn.photo && !turn.transcribed && 'call `show_transcription` for the photo the student sent'].filter(Boolean);
          if (missing.length && !turn.reminded) { // remind once, then end the turn anyway
            turn.reminded = true;
            entry.input.push(userMessage([{ type: 'text', text: `[server] Not done yet: ${missing.join(', and ')}.` }]));
            continue;
          }
          if (turn.says === 0) error = 'The tutor did not answer. Try again.';
          break;
        }
      }
    } catch (err) {
      if (!timedOut && !stopped) { error = 'The tutor stopped unexpectedly. Try again.'; log(chatId, { harnessError: err.message }); }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onStop);
    }
    if (timedOut) error = 'The tutor took too long. Try again.';

    // Keep the process warm for a quick follow-up, or end it now.
    if (!entry.closed) {
      if (keepWarmMs > 0 && !error) {
        entry.busy = false; entry.lastUsed = Date.now();
        entry.idleTimer = setTimeout(() => closeEntry(entry), keepWarmMs);
        waiting.shift()?.(); // a queued turn may take this idle process's slot
      } else closeEntry(entry);
    }
    const timings = { cold, queued, totalMs: Date.now() - t0, queueMs: tStart - t0, firstSayMs: turn.firstSayAt ? turn.firstSayAt - tStart : null };
    log(chatId, { timings });
    return { ok: !error && !stopped, error: stopped ? null : error, stopped, timings, resumeFailed: session.resume && !gotOutput };
  }

  const stats = () => ({ live, warm: warm.size, idle: [...warm.values()].filter((e) => !e.busy).length, waiting: waiting.length, maxLive, keepWarmMs });
  const closeAll = () => { for (const e of [...warm.values()]) closeEntry(e); };
  return { runTurn, stats, closeAll };
}


/** A stand-in tutor for tests: no Claude. Takes a second, then says one line through the real `say` check. */
export function createFakeHarness({ delayMs = 1000 } = {}) {
  const running = new Set();
  return {
    async runTurn(chatId, { ctx, signal }) {
      if (running.has(chatId)) return { ok: false, error: 'busy' };
      running.add(chatId);
      try {
        await new Promise((r) => { const t = setTimeout(r, delayMs); signal?.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); });
        if (signal?.aborted) return { ok: false, error: null, stopped: true };
        await ctx.publish({ type: 'say', text: 'fake tutor: hello' });
        return { ok: true, error: null, timings: { cold: false, queued: false } };
      } finally { running.delete(chatId); }
    },
    stats: () => ({ fake: true, running: running.size }),
    closeAll() {},
  };
}