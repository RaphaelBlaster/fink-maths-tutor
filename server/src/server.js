// Fink server: the browser talks to Express; Express talks to one Claude Code process per session.
//
//   browser ──POST /api/...──► Express ──stdin (stream-json)──► claude -p
//      ▲                          │ ▲                              │ calls our MCP tools (mcp.js)
//      └────────── SSE ───────────┘ └──── POST /internal/ui ◄──────┘
//
// Claude reaches the student only through the tools in tools.js. Its own text is logged, never shown.
import express from 'express';
import { spawn, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { toEvent, leaksAnswer } from './tools.js';

const PORT = Number(process.env.PORT || 8787);
const MODEL = process.env.MODEL || 'sonnet';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const TUTOR = path.join(HERE, '../../tutor');            // the tutor's CLAUDE.md and skills
const WORK = path.join(os.tmpdir(), 'fink-sessions');     // outside the repo, so the repo's CLAUDE.md isn't picked up
const LOGS = path.join(HERE, '../runtime');
const SECRET = randomUUID();                               // only our MCP process may call /internal/ui
const CLAUDE = process.env.CLAUDE_BIN || findClaude();
const SKILLS = fs.existsSync(path.join(TUTOR, '.claude/skills')) ? fs.readdirSync(path.join(TUTOR, '.claude/skills')) : [];
const sessions = new Map();

function findClaude() {
  try {
    const out = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8' });
    const found = out.split(/\r?\n/).filter(Boolean);
    return found.find((f) => f.endsWith('.exe')) || found[0];
  } catch { return null; }
}

// ---------- sessions ----------

function createSession({ name = '', language = 'en', answers = [], transcript = '' }) {
  const id = randomUUID().slice(0, 8);
  const dir = path.join(WORK, id, 'work');
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync(TUTOR, dir, { recursive: true });
  // The secret only proves a call came from this session's MCP process. (Claude could Read this file by its
  // full path, but the secret only lets it draw on its own student's screen, which it can do anyway.)
  const mcpConfig = path.join(WORK, id, 'mcp.json');
  fs.writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { tutor: {
    command: process.execPath, args: [path.join(HERE, 'mcp.js')],
    env: { FINK_URL: `http://127.0.0.1:${PORT}/internal/ui`, FINK_SESSION: id, FINK_SECRET: SECRET },
  } } }));
  const s = { id, dir, mcpConfig, claudeId: randomUUID(), started: false, proc: null, turn: null, photos: 0, turns: 0,
    events: [], clients: new Set(), lineCount: 0, moveIds: [], level: 0, name, language, answers, transcript: String(transcript).slice(0, 6000) };
  sessions.set(id, s);
  return s;
}

function savePhoto(s, dataUrl) {
  const m = /^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/.exec(dataUrl || '');
  if (!m) return null;
  const name = `attempt-${++s.photos}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  fs.writeFileSync(path.join(s.dir, name), Buffer.from(m[2], 'base64'));
  return name;
}

function emit(s, e) {
  e.seq = s.events.length;
  s.events.push(e);
  for (const res of s.clients) res.write(`id: ${e.seq}\ndata: ${JSON.stringify(e)}\n\n`);
  log(s, { event: e });
}

function log(s, o) {
  fs.mkdirSync(LOGS, { recursive: true });
  fs.appendFile(path.join(LOGS, `${s.id}.jsonl`), JSON.stringify({ t: Date.now(), ...o }) + '\n', () => {});
}

// ---------- the Claude Code process ----------

function startClaude(s) {
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
    '--model', MODEL, '--tools', 'Read,Skill,WebSearch,WebFetch', '--allowedTools', 'Read Skill WebSearch WebFetch mcp__tutor__*',
    '--permission-mode', 'dontAsk', '--setting-sources', 'project', '--strict-mcp-config', '--mcp-config', s.mcpConfig,
    ...(s.started ? ['--resume', s.claudeId] : ['--session-id', s.claudeId])];
  s.started = true;
  const resumed = args.includes('--resume');
  const proc = spawn(CLAUDE, args, { cwd: s.dir, windowsHide: true });
  s.proc = proc;
  proc.on('error', (err) => log(s, { spawnError: err.message }));         // e.g. claude not runnable
  proc.stdin.on('error', (err) => log(s, { stdinError: err.message }));   // e.g. claude died between turns
  let buf = '';
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (chunk) => {
    buf += chunk;
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      let m; try { m = JSON.parse(line); } catch { continue; } // not JSON
      proc.talked = true;
      onClaude(s, proc, m);
    }
  });
  proc.stderr.on('data', (d) => log(s, { stderr: String(d) }));
  proc.on('exit', (code) => {
    log(s, { exit: code });
    // --resume failed (that Claude session was never saved): start a fresh one next time.
    if (resumed && !proc.talked) { s.started = false; s.claudeId = randomUUID(); }
    if (s.proc === proc) { s.proc = null; endTurn(s, 'The tutor stopped unexpectedly. Try again.'); }
  });
}

function killClaude(s) {
  const proc = s.proc; s.proc = null;
  if (!proc || proc.exitCode !== null) return;
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    else proc.kill('SIGKILL');
  } catch { /* already gone */ }
}

function tellClaude(s, text) {
  if (!s.proc) startClaude(s);
  s.proc.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text }] } }) + '\n');
  log(s, { toClaude: text });
}

const PROGRESS = { Read: 'Reading your notebook…', Skill: 'Choosing how to help…', mcp__tutor__show_moves: 'Drawing the moves…' };

function onClaude(s, proc, m) {
  if (proc !== s.proc) return; // output from a process we already killed
  if (m.type === 'system' && m.subtype === 'init') {
    s.model = m.model;
    log(s, { init: { model: m.model, skills: m.skills, tools: m.tools } });
  }
  if (m.type === 'assistant') {
    for (const b of m.message?.content ?? []) {
      if (b.type === 'text') log(s, { claudeText: b.text }); // never shown to the student
      if (b.type !== 'tool_use') continue;
      if (b.name === 'Skill' && SKILLS.includes(b.input?.skill)) emit(s, { type: 'skill_loaded', name: b.input.skill, title: b.input.skill.replace(/-/g, ' ') });
      if (PROGRESS[b.name]) emit(s, { type: 'progress', label: PROGRESS[b.name] });
    }
  }
  if (m.type === 'result' && s.turn) {
    log(s, { result: m.subtype, ms: m.duration_ms, cost: m.total_cost_usd });
    if (m.is_error) return endTurn(s, /limit/i.test(m.result) ? 'Claude usage limit reached. Try again later.' : 'The tutor hit an error. Try again.');
    const missing = [s.turn.says === 0 && 'call the `say` tool (your plain text is never shown)',
      s.turn.photo && !s.turn.transcribed && 'call `show_transcription` for the photo the student sent'].filter(Boolean);
    if (missing.length && !s.turn.reminded) { // remind once, then end the turn anyway
      s.turn.reminded = true;
      return tellClaude(s, `[server] Not done yet: ${missing.join(', and ')}.`);
    }
    endTurn(s, s.turn.says === 0 ? 'The tutor did not answer. Try again.' : null);
  }
}

// ---------- turns (one at a time) ----------

function startTurn(s, text, label, b = {}) {
  s.lastActive = Date.now();
  s.turn = { says: 0, said: '', photo: !!b.photo,
    timer: setTimeout(() => { killClaude(s); endTurn(s, 'The tutor took too long. Try again.'); }, 90_000) };
  emit(s, { type: 'turn_started', label });
  emit(s, { type: 'progress', label });
  tellClaude(s, text);
}

function endTurn(s, error) {
  if (!s.turn) return;
  clearTimeout(s.turn.timer);
  s.turn = null;
  if (error) emit(s, { type: 'error', message: error, retryable: true });
  emit(s, { type: 'turn_done' });
}

function studentMessage(s, b) {
  // Students can't send slash commands or fake server notes.
  const text = String(b.text || '').replace(/^\s*\/+/, '').replace(/^\s*\[[^\]]*\]\s*/gm, '').slice(0, 2000);
  const photo = savePhoto(s, b.photo);
  const first = s.turns++ === 0;
  return [
    first ? `[server] New chat. The student${s.name ? ` is ${s.name}` : ''}, Class 10. The app already greeted them: "what do you want to do today?"` : '',
    first && s.transcript ? `[server] This continues an earlier chat (the student reopened it). What was said so far:
${s.transcript}` : '',
    `[server] help level ${s.level}; preferred language ${/^hi/.test(s.language) ? 'Hinglish' : 'English'} (but reply in the language the student writes in).`,
    b.confirmTranscript ? 'The student confirmed your transcription is right.' : '',
    photo ? `The student sent a new photo: ./${photo} (Read it).` : '',
    b.recapRequested ? 'The student asked to see the other ways they could have gone (recap).' : '',
    b.forceSkill ? `The student asked for: ${String(b.forceSkill).replace(/_/g, ' ').slice(0, 40)}.` : '',
    `Student: ${text || '(no text)'}`,
  ].filter(Boolean).join('\n');
}


// ---------- HTTP ----------

const app = express();
app.use(express.json({ limit: '20mb' }));

// Live only if a tiny real Claude call worked at startup (not just "claude is installed").
let probe = CLAUDE ? 'checking' : 'failed';
if (CLAUDE) {
  const p = spawn(CLAUDE, ['-p', 'Reply with the single word: ok', '--model', 'haiku', '--setting-sources', 'project'],
    { cwd: os.tmpdir(), windowsHide: true, timeout: 60_000 });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.on('error', () => { probe = 'failed'; });
  p.on('exit', (code) => { probe = code === 0 && /ok/i.test(out) ? 'ok' : 'failed'; console.log(`claude check: ${probe}`); });
}
app.get('/api/health', (_req, res) => res.json({ live: probe !== 'failed', checking: probe === 'checking', brain: CLAUDE ? 'claude-code' : 'offline', model: MODEL }));

app.post('/api/sessions', (req, res) => {
  if (!CLAUDE) return res.status(503).json({ error: 'Claude Code was not found on this computer.' });
  const s = createSession(req.body); // empty chat: every turn, the first included, comes from the student
  emit(s, { type: 'brain', kind: 'live', model: MODEL, serverId: s.id });
  res.json({ id: s.id });
});

// Is this chat still alive on the server? (Chats live in memory until the server restarts.)
app.get('/api/sessions/:id', (req, res) => {
  const s = sessions.get(req.params.id);
  if (!s) return res.sendStatus(404);
  res.json({ id: s.id, events: s.events.length, busy: !!s.turn });
});

app.get('/api/sessions/:id/events', (req, res) => {
  const s = sessions.get(req.params.id);
  if (!s) return res.sendStatus(404);
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
  // A reconnecting EventSource sends the last id it saw; otherwise start from ?from= (or the beginning).
  const lastId = req.get('last-event-id');
  const from = lastId !== undefined ? Number(lastId) + 1 : Math.max(0, Number(req.query.from) || 0);
  for (const e of s.events.slice(from)) res.write(`id: ${e.seq}\ndata: ${JSON.stringify(e)}\n\n`);
  s.clients.add(res);
  req.on('close', () => s.clients.delete(res));
});

app.post('/api/sessions/:id/turns', (req, res) => {
  const s = sessions.get(req.params.id);
  if (!s) return res.sendStatus(404);
  if (s.turn) return res.status(409).json({ error: 'turn_in_progress' });
  startTurn(s, studentMessage(s, req.body), req.body.photo ? 'Reading your notebook…' : 'Thinking…', req.body);
  res.sendStatus(202);
});

app.post('/api/sessions/:id/stop', (req, res) => {
  const s = sessions.get(req.params.id);
  if (!s) return res.sendStatus(404);
  if (s.turn) { killClaude(s); endTurn(s, null); } // the next turn resumes the same Claude session
  res.sendStatus(204);
});

// Called by mcp.js for every tool Claude uses. Errors go back to Claude so it can fix the call.
app.post('/internal/ui', (req, res) => {
  if (req.get('x-fink-secret') !== SECRET) return res.sendStatus(403);
  const { session, tool, args } = req.body;
  const s = sessions.get(session);
  if (!s?.turn) return res.json({ ok: false, error: 'rejected: no turn is active' });
  try {
    // Teaching style is left to the tutor's judgement; the one hard check is the answer guard below.
    const e = toEvent(tool, args || {}, s);
    if (!e) { log(s, { privateTool: tool, answers: s.answers }); return res.json({ ok: true }); } // note_answer: nothing to show
    // The student's own lines may contain the answer; everything else Claude shows must not.
    const shown = tool === 'show_transcription' ? '' : JSON.stringify(args || {}).replace(/"[a-z_]+":/g, ' ');
    const leak = leaksAnswer(shown, s.answers) || (tool === 'say' && leaksAnswer(s.turn.said + ' ' + e.text, s.answers));
    if (leak) throw new Error(`rejected: this gives away the final answer (${leak}). Ask a question that lets the student find it.`);
    if (tool === 'say') {
      s.turn.says++; s.turn.said += ' ' + e.text;
    }
    if (tool === 'assess_reply') { s.level = e.level; s.verdict = e.verdict; }
    if (tool === 'show_transcription') s.turn.transcribed = true;
    emit(s, e);
    res.json({ ok: true });
  } catch (err) {
    log(s, { rejected: tool, why: err.message });
    res.json({ ok: false, error: err.message });
  }
});

// Stop idle Claude processes (no turn, nobody watching, 15 min). The next turn resumes the same session.
setInterval(() => {
  for (const s of sessions.values()) {
    if (!s.turn && s.proc && s.clients.size === 0 && Date.now() - (s.lastActive || 0) > 15 * 60_000) killClaude(s);
  }
}, 60_000);

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Fink server on http://127.0.0.1:${PORT}  brain: ${CLAUDE ? `claude-code (${MODEL})` : 'offline (claude not found)'}`);
});
process.on('exit', () => { for (const s of sessions.values()) killClaude(s); });
process.on('SIGINT', () => process.exit());
