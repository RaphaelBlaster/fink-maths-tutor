# Many chats, one harness: how Fink should run the tutor for many students

* **Author:** Raphael Blaster
* **Date:** 2026-12-05
* **Status:** built (option C), see "What was built" at the end

## The problem

Fink's tutor is steered by files, not by one prompt: `tutor/CLAUDE.md`, three skills in
`tutor/.claude/skills/`, and the tutor tools in `server/src/tools.js`. The model gets as much freedom
as possible and decides for itself when to load a skill, look something up or draw a graph. That freedom
is the point of the design, and other entries that put all behaviour in one fixed prompt don't have it.

Today the harness that runs this is the Claude Code CLI, and it costs one process per chat:

```
browser ──POST /api/sessions/:id/turns──► Express ──stdin (stream-json)──► claude -p   (one per chat, kept alive)
   ▲                                         │ ▲                              │ calls tutor tools through mcp.js
   └──────────────── SSE ────────────────────┘ └──── POST /internal/ui ◄──────┘
```

Measured on a laptop: about 8 s to start a chat's process, about 10 s per turn, and 150–300 MB of memory
per running process. Three or four students at once use up the laptop's memory or CPU.

The questions this document has to answer:

1. **Storage:** who keeps the chat history: the harness, Anthropic, or our database (MongoDB)?
2. **Isolation:** with many chats at once, how is a tool call from chat A kept from touching chat B's photos
   or screen?
3. **Granularity:** what is the unit of work: a process per chat, a process per turn, or one process for all
   chats?
4. **Egress:** where do web searches and other outside calls go out from: our server, the student's browser,
   or Anthropic?
5. **Freedom:** how do we keep the CLAUDE.md-and-skills style of steering without a process per chat?

## Facts the design rests on

- **The Messages API keeps no chat.** Each request carries the whole conversation. Anthropic keeps two
  short-lived things only:
  - the **prompt cache**: keyed by the exact prefix of the request (tools, system, then messages), not by a
    chat id; it lives 5 minutes after its last use (or 1 hour if asked for). The cache is shared by every
    request in the workspace, so the tools and system prompt are cached once for all chats;
  - a **message thread** (beta `message-threads-2026-08-12`), if we ask for one: it lets a later request
    send only its new messages; it expires 5 minutes after its last request. It is best-effort, so we must
    keep our own copy.
- **Claude Code keeps its own copy** of each conversation as a JSONL file on the local disk of the machine it
  runs on, under the user's `~/.claude/projects/` folder. `--resume <id>` reloads that file. It does not
  know about MongoDB. Compaction happens inside the harness and is written to that file.
- **What a harness does:** the loop (call the model, run the tools it asks for, send results back, repeat),
  running several tool calls of one response in parallel, loading CLAUDE.md and skills (only the skill's
  name and description up front, the body when the model asks for it), keeping the message list,
  and compacting it when it gets long.
- **Isolation today:** each chat gets its own folder (a copy of `tutor/`) and its own `mcp.json`, which
  starts `mcp.js` with `FINK_SESSION=<chat id>`. Every tutor tool call is posted to `/internal/ui` with that
  id and a server secret, so a chat's tool calls can only reach its own screen. The `Read` tool is not
  limited to the chat's folder; that is a known gap.

## Options

### A. Today: one CLI process per open chat (kept alive)

- Storage: the harness's JSONL on local disk, plus the in-memory `sessions` Map. Not in MongoDB.
- Isolation: process, working folder and the chat id in `mcp.json`.
- Cost: one process per open chat, even while the student is thinking. Ceiling: a few chats per laptop.

### B. Claude Code CLI, one process per turn

- Start `claude -p --resume <id>` when a message arrives, end it when the turn ends.
- Storage: MongoDB is the source of truth. Before a turn, write the chat's JSONL from MongoDB (or keep the
  JSONL files on a disk every server shares); after the turn, copy the new messages back.
- Isolation: as today.
- Cost: memory only during a turn, so the ceiling is turns in flight, not open chats. But every turn pays
  the ~8 s start, so a turn takes ~18 s instead of ~10 s.

### C. Claude Agent SDK (the same Claude Code harness, used as a library)

Checked against the Agent SDK docs (code.claude.com/docs/en/agent-sdk, December 2026):

- **Still one process per running session.** The docs: "When your code calls query(), the SDK spawns a
  separate claude CLI process and talks to it over stdio … Running N concurrent sessions takes N
  subprocesses." They suggest 1 GiB RAM and 1 CPU per agent as a starting point. So the SDK does not by
  itself remove the process cost; it moves the choice to us: keep a process per open chat (A) or start
  one per turn (B).
- **Tools run in our Node process.** `createSdkMcpServer` + `tool()` define tools as functions, passed in
  `mcpServers`. Creating them per chat binds each tool to that chat. No `mcp.js` child process and no
  `/internal/ui` secret.
- **History can live in MongoDB.** The `sessionStore` option takes an object with `append(key, entries)` and
  `load(key)`. The CLI still writes its local JSONL first and the SDK mirrors each batch to the store, so a
  chat can be resumed (`resume: sessionId`) on any server.
- **Authorization points:** `allowedTools`, `disallowedTools`, `tools` (which built-in tools exist at all),
  `permissionMode`, a `canUseTool(toolName, input, options)` callback, and `PreToolUse` hooks.
- **Skills and CLAUDE.md still load from files** (`settingSources: ['project']` with `cwd` set to the tutor
  folder), so the steering stays as it is.
- Shared-server advice from the docs: a per-tenant `CLAUDE_CONFIG_DIR`, `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`,
  a per-tenant key prefix in the session store.

### D. One Node process, one loop per chat (Messages API with the SDK's tool runner)

```
one Node process
 ├─ chat A: loop ─ waiting on the API
 ├─ chat B: loop ─ running a tool
 └─ chat C: loop ─ waiting on the API          ← async tasks, not processes
```

- The loop is the SDK's ready-made tool runner, not one we write from scratch.
- Steering stays file-based: CLAUDE.md goes into `system`; each skill's name and description go into
  `system`; a `load_skill(name)` tool returns the skill's body, the same way Claude Code loads skills.
- Storage: MongoDB holds each chat's messages. The loop loads them, runs the turn and saves them. Message
  threads and the prompt cache avoid resending or re-billing the whole history.
- Isolation: each chat's tools are created as functions bound to that chat (the same idea as passing the
  user's own authorization header to a RAG bot). The model never names a chat id or a file path; it can
  only name things inside its own chat, such as "photo 2". Photos go in as image blocks or by Files API
  `file_id`; there is no file system to read.
- Egress: web search runs as Anthropic's server tool, so the request goes out from Anthropic, not from our
  server or the browser. No other egress.
- Cost: a few KB per chat. One process can run hundreds of chats; the limit becomes the API rate limit.
- What we lose: Claude Code's built-in tools and its compaction (we summarise old turns ourselves, or use
  the API's compaction, which can't be combined with message threads).

### Rejected: run the harness in the student's browser

The browser would need the API key, would see `note_answer` and every raw reply (so the answer guard is
useless), and the student could rewrite the prompt. The browser only draws: graphs and animations arrive
as data and are drawn there.

## Proposed direction

C (the Agent SDK, which is the Claude Code harness) with one process per **turn**, not per open chat, and
chats stored in MongoDB through `sessionStore`. Memory is used only while a turn runs, so the limit is turns
running at the same moment, capped by a queue. D stays the fallback if that limit is still too low.

Keep `toEvent` and the answer guard as the check on every tool call. Drop `Read` (photos come through a
`view_photo` tool bound to the chat) and `WebFetch` (it fetches from our server). Keep `WebSearch`.

## Implementation sketch (Agent SDK + MongoDB)

MongoDB collections:

| Collection | One document | Used for |
|---|---|---|
| `chats` | `{ _id, userId, sessionId, started, busy, nextSeq, state: { answers, level, lineCount, moveIds } }` | finding a chat's thread, ownership, the one-turn lock |
| `events` | `{ chatId, seq, type, ... }` | what the browser draws; re-rendering a chat later |
| `photos` | `{ chatId, n, mime, data }` | the student's photos (GridFS or S3 for large ones) |
| `transcript` | `{ key, at, i, entry }` | Claude Code's own history, through `sessionStore` |

How a request finds its chat: the browser keeps the chat id in the URL (`/chat/:id`). Every route loads
`chats` by `_id` **and** `userId` (from the login), so a student can only reach their own chats. The chat
document holds the Claude `sessionId`, which is what `resume` needs.

```js
import express from 'express';
import { MongoClient } from 'mongodb';
import { randomUUID } from 'node:crypto';
import { query, tool, createSdkMcpServer } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { toEvent, leaksAnswer } from './tools.js';

const db = (await new MongoClient(process.env.MONGO_URL).connect()).db('fink');
const chats = db.collection('chats'), events = db.collection('events');
const photos = db.collection('photos'), transcript = db.collection('transcript');
const app = express();
app.use(express.json({ limit: '20mb' }));

// Claude Code's history, mirrored into MongoDB so any server can resume any chat.
const keyOf = (k) => `${k.projectKey}/${k.sessionId}/${k.subpath ?? ''}`;
const sessionStore = {
  async append(key, entries) {
    await transcript.insertMany(entries.map((entry, i) => ({ key: keyOf(key), at: Date.now(), i, entry })));
  },
  async load(key) {
    const rows = await transcript.find({ key: keyOf(key) }).sort({ at: 1, i: 1 }).toArray();
    return rows.length ? rows.map((r) => r.entry) : null;
  },
};

// requireUser: your login middleware; it sets req.user.id.
const ownChat = (req) => chats.findOne({ _id: req.params.id, userId: req.user.id });

// ---- POST /api/chats: start a chat ----
app.post('/api/chats', requireUser, async (req, res) => {
  const chat = { _id: randomUUID(), userId: req.user.id, sessionId: randomUUID(), started: false, busy: false,
    nextSeq: 0, createdAt: new Date(), state: { answers: [], level: 0, lineCount: 0, moveIds: [] } };
  await chats.insertOne(chat);
  res.json({ id: chat._id });
});

// ---- GET /api/chats: the student's chat list ----
app.get('/api/chats', requireUser, async (req, res) => {
  res.json(await chats.find({ userId: req.user.id }, { projection: { createdAt: 1, title: 1 } })
    .sort({ createdAt: -1 }).toArray());
});

// ---- GET /api/chats/:id/events?from=N: everything to draw, for reopening a chat ----
app.get('/api/chats/:id/events', requireUser, async (req, res) => {
  const chat = await ownChat(req);
  if (!chat) return res.sendStatus(404);
  res.json(await events.find({ chatId: chat._id, seq: { $gte: Number(req.query.from) || 0 } })
    .sort({ seq: 1 }).toArray());
});

// ---- GET /api/chats/:id/stream: live events while a turn runs (SSE) ----
const live = new Map(); // chatId -> Set of open responses. With several servers: Redis pub/sub or a Mongo change stream.
app.get('/api/chats/:id/stream', requireUser, async (req, res) => {
  const chat = await ownChat(req);
  if (!chat) return res.sendStatus(404);
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  if (!live.has(chat._id)) live.set(chat._id, new Set());
  live.get(chat._id).add(res);
  req.on('close', () => live.get(chat._id)?.delete(res));
});

// ---- POST /api/chats/:id/turns: the student sends a message ----
app.post('/api/chats/:id/turns', requireUser, async (req, res) => {
  // The lock: only take the chat if it is ours and no turn is running.
  const chat = await chats.findOneAndUpdate({ _id: req.params.id, userId: req.user.id, busy: false },
    { $set: { busy: true } });
  if (!chat) return res.status(409).json({ error: 'no such chat, or a turn is already running' });
  res.sendStatus(202); // the reply arrives on the stream
  try { await runTurn(chat, req.body); }
  finally { await chats.updateOne({ _id: chat._id }, { $set: { busy: false } }); }
});

async function publish(chatId, e) {
  const { nextSeq } = await chats.findOneAndUpdate({ _id: chatId }, { $inc: { nextSeq: 1 } });
  const doc = { chatId, seq: nextSeq, ...e };
  await events.insertOne(doc);
  for (const res of live.get(chatId) ?? []) res.write(`id: ${nextSeq}\ndata: ${JSON.stringify(doc)}\n\n`);
}

// Every tutor tool goes through the same checks as today: toEvent, then the answer guard.
async function show(chat, state, name, args) {
  try {
    const e = toEvent(name, args, state);
    if (e && name !== 'show_transcription' && leaksAnswer(JSON.stringify(args), state.answers))
      throw new Error('rejected: this gives away the final answer');
    if (e) await publish(chat._id, e);
    return { content: [{ type: 'text', text: e ? 'shown to the student' : 'noted' }] };
  } catch (err) {
    return { content: [{ type: 'text', text: err.message }], isError: true };
  }
}

// The tools are made for ONE chat: chat and state are fixed inside them, so a call can't reach another chat.
function tutorTools(chat, state) {
  const ui = (name, description, shape) => tool(name, description, shape, (args) => show(chat, state, name, args));
  return createSdkMcpServer({ name: 'tutor', version: '1.0.0', tools: [
    ui('say', 'The ONLY way to talk to the student …', { text: z.string() }),
    ui('note_answer', 'PRIVATE: the final answer(s) …', { answers: z.array(z.string()) }),
    // … the other tools in tools.js, the same way, with their schemas written as Zod shapes
    tool('view_photo', 'See photo n that the student sent in this chat.', { n: z.number().int().min(1) },
      async ({ n }) => {
        const p = await photos.findOne({ chatId: chat._id, n }); // only this chat's photos exist for it
        return p ? { content: [{ type: 'image', data: p.data, mimeType: p.mime }] }
                 : { content: [{ type: 'text', text: `there is no photo ${n}` }], isError: true };
      }),
  ] });
}

async function runTurn(chat, body) {
  const state = chat.state;
  let photoNote = '';
  if (body.photo) { const n = await savePhoto(chat, body.photo); photoNote = `The student sent photo ${n} (view_photo).`; }
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 90_000);
  try {
    for await (const m of query({
      prompt: [photoNote, `Student: ${String(body.text || '').slice(0, 2000)}`].filter(Boolean).join('\n'),
      options: {
        cwd: TUTOR_DIR,                    // one shared, read-only folder: CLAUDE.md and .claude/skills
        settingSources: ['project'],       // load the tutor's CLAUDE.md and skills, nothing else
        tools: ['Skill', 'WebSearch'],     // the only built-in tools that exist: no Read, Bash or WebFetch
        mcpServers: { tutor: tutorTools(chat, state) },
        allowedTools: ['Skill', 'WebSearch', 'mcp__tutor__*'],
        permissionMode: 'dontAsk',         // anything not allowed above is refused
        sessionStore,
        ...(chat.started ? { resume: chat.sessionId } : { sessionId: chat.sessionId }),
        model: 'sonnet', maxTurns: 30, abortController: stop,
        env: { ...process.env, CLAUDE_CONFIG_DIR: SCRATCH_DIR, CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' },
      },
    })) {
      if (m.type === 'result') await publish(chat._id, { type: 'turn_done', ok: m.subtype === 'success' });
    }
  } finally {
    clearTimeout(timer);
    await chats.updateOne({ _id: chat._id }, { $set: { started: true, state } });
  }
}
```

Not shown: `requireUser`, `savePhoto` (adds `{ chatId, n, mime, data }` and returns `n`), a cap on turns
running at once (a queue sized to the server's memory), and the browser side, which keeps working from
`events` as it does today.

## Open questions

1. Does D keep the tutor's behaviour? We need the ~15-scenario behaviour test from before to compare A and D
   on the same students.
2. Is skill loading through a `load_skill` tool as reliable as Claude Code's own `Skill` tool?
3. Answered: the Agent SDK runs one subprocess per running session. Open: how long a cold start takes
   per turn when resuming from `sessionStore` (today ~8 s), and whether `prewarm()` spares (230–260 MB
   each) hide it. The docs also don't say whether a resume from the store needs the same `cwd`; our
   `cwd` is fixed, so it should not matter, but it needs a test.
4. Without Claude Code's compaction, when do we summarise old turns, and who writes the summary?

## What was built

Option C, in `server/src/`:

| File | What it holds |
|---|---|
| `harness.js` | `query()` with streaming input, the pool (`MAX_LIVE`, `KEEP_WARM_MS`, queue, least-recently-used eviction), the WebFetch gate |
| `tutorTools.js` | the tutor tools made for one chat (`createSdkMcpServer`), the answer guard, `view_photo`, `set_title` |
| `db.js` | MongoDB collections and the `sessionStore` adapter (deduplicated by entry `uuid`) |
| `library.js` | the student's photo library: save, attach to a chat, load photo n of a chat |
| `auth.js` | demo sign-in (name only) and `requireUser` (cookie or `Authorization: Bearer`) |
| `server.js` | routes, the per-chat turn lock, event storage and live SSE |

Decisions that differ from the sketch above:

- **Photos belong to the user, not the chat.** `photos { _id, userId, mime, data }` is the student's library;
  `chats.photoIds` says which ones a chat may see. Attaching checks that the user owns both. A new photo goes into
  the turn's message as an image block; `view_photo(n)` brings back an earlier one inside the same turn.
- **WebFetch is kept, gated.** `canUseTool` allows only `https` URLs on an allowlist (`FETCH_ALLOW`), never
  localhost, private ranges or IP literals.
- **The signed-in account's own setup is switched off.** Without this the tutor saw the account's claude.ai
  connectors and about 45 of its plugin and bundled skills. Now `strictMcpConfig: true`,
  `settings.disableClaudeAiConnectors`, `settings.disableBundledSkills` and `skills: [the three tutor skills]`.
  The `init` message lists only `Skill`, `WebSearch`, `WebFetch` and `mcp__tutor__*`.
- **Chat titles.** The tutor calls `set_title` (max 60 characters, checked by the answer guard). The client shows
  it as the chat heading.
- **A failed resume starts a fresh session once**, and a session id is only resumed when MongoDB has rows for it.

Checked:

- `npm run authz` (21 checks, no Claude calls): user isolation (chats, events, photos, attaching), chat isolation in
  `view_photo`, one turn at a time per chat (202 + 409), events stored in order and replayed over SSE, the WebFetch
  gate, `set_title` refusing the answer.
- Live, in the browser: a typed problem got a nudge with no answer and a title; after a server restart the same
  chat continued from MongoDB (the tutor still knew the equation), and an open page reconnected its event stream.

Measured (`node server/bench-pool.mjs <keepWarmMs> 3 2`: 3 chats send two turns at the same moment, `MAX_LIVE=2`,
Sonnet, this laptop, the developer's Claude sign-in). Each Claude process uses about 200 MB.

| | `KEEP_WARM_MS=0` (per turn) | `KEEP_WARM_MS=120000` (warm) |
|---|---|---|
| First message, not queued: first reply / done | 9.8–11.5 s / 16.6 s | 9.7–11.5 s / 16.2 s |
| First message, queued | 22.7 s / 27.0 s | 22.6 s / 27.1 s |
| Follow-up, not queued | 8.8–11.4 s / 13–16.6 s | 3.5–5.4 s / 6.9–9.3 s |
| Follow-up, queued | 20.1 s / 26.2 s | 12.9 s / 18.8 s |

Warm is the default (2 minutes). It costs no capacity: memory is capped by `MAX_LIVE` either way, and an idle warm
process is closed as soon as a busy chat needs its slot. A turn that must wait still waits for a running turn to
end, so `MAX_LIVE` is the number to size to the server's memory (about 200 MB per slot, plus headroom).
