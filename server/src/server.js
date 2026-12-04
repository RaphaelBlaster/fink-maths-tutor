// Fink server: the browser talks to Express; each turn runs the Claude Code harness through the Agent SDK.
//
//   browser ──POST /api/chats/:id/turns──► Express ──► harness pool ──► Claude Code (Agent SDK)
//      ▲                                     │                         │ calls the tutor tools, in this process,
//      └──────────── SSE (events) ───────────┘◄────────────────────────┘ made for this one chat
//
// A user owns chats and photos; a chat is one Claude session. Everything lives in MongoDB, so a chat survives a
// restart. Claude reaches the student only through the tutor tools; its own text is logged, never shown.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
if (fs.existsSync(path.join(HERE, '../.env'))) process.loadEnvFile(path.join(HERE, '../.env'));

const express = (await import('express')).default;
const { query } = await import('@anthropic-ai/claude-agent-sdk');
const { users, chats, events, sessionStore, hasHistory } = await import('./db.js');
const { savePhoto, attachPhoto, loadPhoto, ownPhoto } = await import('./library.js');
const { requireUser, demoSignIn } = await import('./auth.js');
const { createHarness, createFakeHarness, DEFAULT_FETCH_ALLOW } = await import('./harness.js');

const PORT = Number(process.env.PORT || 8787);
const MODEL = process.env.MODEL || 'sonnet';
const LOGS = path.join(HERE, '../runtime');
const TUTOR_SRC = path.join(HERE, '../../tutor');
// One shared copy of the tutor's files, outside the repo so no other CLAUDE.md is picked up. A fixed path, so a
// resumed session always finds the same project.
const TUTOR = path.join(os.tmpdir(), 'fink-tutor');
fs.rmSync(TUTOR, { recursive: true, force: true });
fs.cpSync(TUTOR_SRC, TUTOR, { recursive: true });
const SKILLS = fs.existsSync(path.join(TUTOR, '.claude/skills')) ? fs.readdirSync(path.join(TUTOR, '.claude/skills')) : [];
const FETCH_ALLOW = process.env.FETCH_ALLOW ? process.env.FETCH_ALLOW.split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_FETCH_ALLOW;

function log(chatId, o) {
  fs.mkdirSync(LOGS, { recursive: true });
  fs.appendFile(path.join(LOGS, `${chatId}.jsonl`), JSON.stringify({ t: Date.now(), ...o }) + '\n', () => {});
}

// FINK_FAKE_TUTOR=1: a stand-in tutor that answers without Claude (for the authorization test).
const FAKE = process.env.FINK_FAKE_TUTOR === '1';
const harness = FAKE ? createFakeHarness() : createHarness({
  tutorDir: TUTOR, model: MODEL, sessionStore, skills: SKILLS, fetchAllow: FETCH_ALLOW, log,
  maxLive: Number(process.env.MAX_LIVE || 4), keepWarmMs: Number(process.env.KEEP_WARM_MS ?? 120_000),
});

// A server that stopped mid-turn left its chats locked; this server is the only one, so unlock them.
await chats.updateMany({ busyUntil: { $ne: null } }, { $set: { busyUntil: null } });

// ---------- events: stored in order, streamed live ----------

const live = new Map(); // chatId -> Set of open SSE responses (with several servers: a Mongo change stream)

async function publish(chatId, e) {
  const { nextSeq } = await chats.findOneAndUpdate({ _id: chatId }, { $inc: { nextSeq: 1 } }, { projection: { nextSeq: 1 } });
  const doc = { ...e, seq: nextSeq };
  await events.insertOne({ chatId, ...doc });
  for (const res of live.get(chatId) ?? []) res.write(`id: ${doc.seq}\ndata: ${JSON.stringify(doc)}\n\n`);
  log(chatId, { event: doc });
}

// ---------- a turn ----------

function studentText(chat, b, photoNo) {
  // Students can't send slash commands or fake server notes.
  const text = String(b.text || '').replace(/^\s*\/+/, '').replace(/^\s*\[[^\]]*\]\s*/gm, '').slice(0, 2000);
  const first = (chat.state?.turns ?? 0) === 0;
  return [
    first ? `[server] New chat. The student${chat.name ? ` is ${chat.name}` : ''}, Class 10. The app already greeted them: "what do you want to do today?"` : '',
    first && chat.transcript ? `[server] This continues an earlier chat (the student reopened it). What was said so far:\n${chat.transcript}` : '',
    `[server] help level ${chat.state?.level ?? 0}; preferred language ${/^hi/.test(chat.language) ? 'Hinglish' : 'English'} (but reply in the language the student writes in).`,
    b.confirmTranscript ? 'The student confirmed your transcription is right.' : '',
    photoNo ? `The student sent a new photo (photo ${photoNo} of this chat), attached to this message.` : '',
    b.recapRequested ? 'The student asked to see the other ways they could have gone (recap).' : '',
    b.forceSkill ? `The student asked for: ${String(b.forceSkill).replace(/_/g, ' ').slice(0, 40)}.` : '',
    `Student: ${text || '(no text)'}`,
  ].filter(Boolean).join('\n');
}

const stops = new Map(); // chatId -> AbortController of the running turn

async function runTurn(chat, body) {
  const emit = (e) => publish(chat._id, e).catch((err) => log(chat._id, { publishError: err.message }));
  const stop = new AbortController();
  stops.set(chat._id, stop);
  const label = body.photoId || body.photo ? 'Reading your notebook…' : 'Thinking…';
  await emit({ type: 'turn_started', label });
  await emit({ type: 'progress', label });
  try {
    let photoNo = null, image = null;
    const photoId = body.photoId || (body.photo ? await savePhoto(chat.userId, body.photo) : null);
    if (photoId) {
      photoNo = await attachPhoto(chat._id, chat.userId, photoId);
      const p = photoNo && (await loadPhoto(chat._id, chat.userId, photoNo));
      if (!p) return await emit({ type: 'error', message: "Couldn't read that photo. Try another one.", retryable: true });
      image = { type: 'image', source: { type: 'base64', media_type: p.mime, data: p.data.toString('base64') } };
    }
    const state = { answers: [], level: 0, lineCount: 0, moveIds: [], turns: 0, ...chat.state };
    const content = [{ type: 'text', text: studentText(chat, body, photoNo) }, ...(image ? [image] : [])];
    const ctx = {
      state,
      publish: emit,
      loadPhoto: (n) => loadPhoto(chat._id, chat.userId, n),
      setTitle: async (title) => { await chats.updateOne({ _id: chat._id }, { $set: { title } }); await emit({ type: 'chat_title', title }); },
      log: (o) => log(chat._id, o),
    };
    let session = { id: chat.sessionId, resume: await hasHistory(chat.sessionId) };
    if (!session.resume) session.id = randomUUID(); // never reuse an id a failed start may have left on disk
    let r = await harness.runTurn(chat._id, { ctx, session, content, photo: !!image, emit, signal: stop.signal });
    if (r.resumeFailed && !r.stopped) { // the saved session could not be loaded: start a fresh one, once
      log(chat._id, { resumeFailed: session.id });
      session = { id: randomUUID(), resume: false };
      r = await harness.runTurn(chat._id, { ctx, session, content, photo: !!image, emit, signal: stop.signal });
    }
    state.turns++;
    await chats.updateOne({ _id: chat._id }, { $set: { state, sessionId: session.id, started: true, updatedAt: new Date() } });
    if (r.error) await emit({ type: 'error', message: r.error, retryable: true });
  } catch (err) {
    log(chat._id, { turnError: err.stack || err.message });
    await emit({ type: 'error', message: 'The tutor hit an error. Try again.', retryable: true });
  } finally {
    stops.delete(chat._id);
    await emit({ type: 'turn_done' });
  }
}

// ---------- HTTP ----------

const app = express();
app.use(express.json({ limit: '20mb' }));

// Live only if a tiny real Claude call works (not just "the SDK is installed").
let probe = FAKE ? 'ok' : 'checking';
if (!FAKE) (async () => {
  try {
    let out = '';
    for await (const m of query({ prompt: 'Reply with the single word: ok', options: { model: 'haiku', tools: [], settingSources: [], persistSession: false, cwd: os.tmpdir() } }))
      if (m.type === 'result') out = String(m.result ?? '');
    probe = /ok/i.test(out) ? 'ok' : 'failed';
  } catch { probe = 'failed'; }
  console.log(`claude check: ${probe}`);
})();
app.get('/api/health', (_req, res) => res.json({ live: probe !== 'failed', checking: probe === 'checking', brain: 'claude-agent-sdk', model: MODEL, pool: harness.stats() }));

app.post('/api/auth/demo', demoSignIn);

const ownChat = (req, projection) => chats.findOne({ _id: req.params.id, userId: req.user.id }, projection ? { projection } : {});

app.post('/api/chats', requireUser, async (req, res) => {
  const b = req.body || {};
  const user = await users.findOne({ _id: req.user.id });
  if (!user) return res.status(401).json({ error: 'sign in first' });
  const chat = { _id: randomUUID(), userId: req.user.id, sessionId: randomUUID(), started: false, busyUntil: null, nextSeq: 0,
    title: String(b.title || '').slice(0, 80), photoIds: [], name: String(b.name || user.name || '').slice(0, 40),
    language: String(b.language || 'en').slice(0, 10), transcript: String(b.transcript || '').slice(0, 6000),
    state: { answers: [], level: 0, lineCount: 0, moveIds: [], turns: 0 }, createdAt: new Date(), updatedAt: new Date() };
  // Answers the app already knows (a demo problem) go to the guard from the start.
  if (Array.isArray(b.answers)) chat.state.answers = b.answers.map(String).slice(0, 10);
  await chats.insertOne(chat);
  await publish(chat._id, { type: 'brain', kind: 'live', model: MODEL, serverId: chat._id });
  res.json({ id: chat._id });
});

app.get('/api/chats', requireUser, async (req, res) => {
  const list = await chats.find({ userId: req.user.id }, { projection: { title: 1, createdAt: 1, updatedAt: 1 } }).sort({ updatedAt: -1 }).limit(200).toArray();
  res.json(list.map((c) => ({ id: c._id, title: c.title, createdAt: c.createdAt, updatedAt: c.updatedAt })));
});

app.get('/api/chats/:id', requireUser, async (req, res) => {
  const c = await ownChat(req, { title: 1, nextSeq: 1, busyUntil: 1, photoIds: 1 });
  if (!c) return res.sendStatus(404);
  res.json({ id: c._id, title: c.title, events: c.nextSeq, busy: !!c.busyUntil, photos: c.photoIds.length });
});

app.get('/api/chats/:id/events', requireUser, async (req, res) => {
  const c = await ownChat(req, { _id: 1 });
  if (!c) return res.sendStatus(404);
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
  res.flushHeaders(); // send them now: a chat with nothing new to replay would otherwise leave the client waiting
  // Join the live set first, then replay, skipping anything the replay already sent.
  let sent = -1;
  const client = { write: (s) => { const seq = Number(/^id: (\d+)/.exec(s)?.[1]); if (seq > sent) { sent = seq; res.write(s); } } };
  if (!live.has(c._id)) live.set(c._id, new Set());
  live.get(c._id).add(client);
  req.on('close', () => live.get(c._id)?.delete(client));
  // A reconnecting EventSource sends the last id it saw; otherwise start from ?from= (or the beginning).
  const lastId = req.get('last-event-id');
  const from = lastId !== undefined ? Number(lastId) + 1 : Math.max(0, Number(req.query.from) || 0);
  for await (const e of events.find({ chatId: c._id, seq: { $gte: from } }, { projection: { _id: 0, chatId: 0 } }).sort({ seq: 1 }))
    client.write(`id: ${e.seq}\ndata: ${JSON.stringify(e)}\n\n`);
});

app.post('/api/photos', requireUser, async (req, res) => {
  const id = await savePhoto(req.user.id, req.body?.dataUrl);
  if (!id) return res.status(400).json({ error: 'send a PNG, JPEG, WebP or GIF image under 12 MB' });
  res.json({ id });
});

app.get('/api/photos/:id', requireUser, async (req, res) => {
  const p = await ownPhoto(req.user.id, req.params.id);
  if (!p) return res.sendStatus(404);
  res.set({ 'content-type': p.mime, 'cache-control': 'private, max-age=86400' }).send(Buffer.from(p.data.buffer));
});

app.post('/api/chats/:id/photos', requireUser, async (req, res) => {
  const c = await ownChat(req, { userId: 1 });
  if (!c) return res.sendStatus(404);
  const n = await attachPhoto(c._id, req.user.id, req.body?.photoId);
  return n ? res.json({ n }) : res.sendStatus(404);
});

app.post('/api/chats/:id/turns', requireUser, async (req, res) => {
  // The lock: take the chat only if it is ours and no turn is running on it.
  const chat = await chats.findOneAndUpdate({ _id: req.params.id, userId: req.user.id, busyUntil: null },
    { $set: { busyUntil: new Date(Date.now() + 15 * 60_000) } }, { returnDocument: 'after' });
  if (!chat) return res.status((await ownChat(req, { _id: 1 })) ? 409 : 404).json({ error: 'turn_in_progress' });
  res.sendStatus(202); // the reply arrives on the event stream
  try { await runTurn(chat, req.body || {}); }
  finally { await chats.updateOne({ _id: chat._id }, { $set: { busyUntil: null } }); }
});

app.post('/api/chats/:id/stop', requireUser, async (req, res) => {
  const c = await ownChat(req, { _id: 1 });
  if (!c) return res.sendStatus(404);
  stops.get(c._id)?.abort(); // the next turn resumes the same Claude session
  res.sendStatus(204);
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Fink server on http://127.0.0.1:${PORT}  brain: claude-agent-sdk (${MODEL})  pool: ${JSON.stringify(harness.stats())}`);
});
const shutdown = () => { harness.closeAll(); process.exit(); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
