# SPECS: technical contract (source of truth)

Every agent reads this before writing code. Track F (`/client`) and Track B (`/server`, `/shared`) both build
against it. If code and this file disagree, fix one of them in the same commit and log it in CURRENT_STATE.md.

> **v1.2 override (4 Dec, 01:00):** the model layer is **Claude Code headless**, not the Anthropic API.
> Read `ARCHITECTURE.md` first; where it differs from this file, ARCHITECTURE wins. Concretely:
> §1 "Model" row → `BRAIN=scripted|replay|claude-code` (no API key needed); §2 `.env.example` gets
> `BRAIN=`, `CLAUDE_BIN=`, `CLAUDE_MODEL=`; §6 (harness: system prompt, skills, tools, state machine) and
> §7–8 rule *content* are **tutor-plugin work**, done after the scaffold; the scaffold provides the mechanisms
> (gate hooks, required-tool hook, guard hook) with pass-through rules. Tool and event names follow
> ARCHITECTURE §5 (`say`, `show_transcription`, `highlight_line`, `show_moves`, `walk_move`, `mark_dead_end`,
> `mark_working`, `key_clue`, `assess_reply`, `plot`, `unit_circle`, `morph`, `small_example`); each maps 1:1
> to an SSE event of the same name. §9 replay: default brain when `claude` is not available.

**Version: spec v1.1** (locked at CP0). After locking, changes are additive only; a breaking change bumps `v`
in the event envelope and both tracks change in the same commit.

## 1. Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 18 + Vite + TypeScript + Tailwind + Framer Motion + KaTeX | Fast to build, motion for state changes, maths rendering |
| Backend | Node 20 + Express + TypeScript (tsx) | User's choice; SSE is native |
| Model | Anthropic API. `MODEL_VISION` (default `claude-opus-5-5`) for read/diagnose; `MODEL_CHAT` (default `claude-sonnet-5-5`) for turns. Server pings both at start and exits with a clear message if either fails. Extended thinking off for the read pass. | Strongest vision where the risk is |
| Validation | zod schemas in `/shared`, used by both sides and by tests | Every tool call, event and fixture is validated |
| Maths check | mathjs, on `expr` fields only (mathjs cannot read LaTeX) | Validity of moves and of the student's fix; answer guard |
| Storage | In-memory `Map<sessionId, Session>`; uploads in `server/tmp/` under server-generated names (TTL 60 min, 6 h in demo mode) | No database for the evaluator to set up |
| Not used | MongoDB, auth, websockets | Out of scope |

Commands (cross-platform npm scripts, no bash-only): `npm run dev` (client + server, watch), `npm run start`
(server **without** watch: use when recording so a file save cannot wipe sessions), `npm run smoke`,
`npm run eval:photos`, `npm run record:fixtures`, `npm run check:fixtures`. Pin Node in `engines` + `.nvmrc`.
In dev the client's `EventSource` connects **directly to the Express port** (CORS on); the Vite proxy can
buffer `text/event-stream`.

## 2. Repo layout

```
/client            React app (Track F)
/server            (Track B)
  /src             Express app, harness, state machine, guards, replay player
  /skills          *.md skill files with front matter (name, title, summary, userInvocable)
  /problems        demo problems: statement, finalRoots, cannedHints (server-only)
  /fixtures        recorded event streams: student-a.json, student-b.json; mock-*.json until G1
/shared            zod schemas + TS types (owned by Track B)
/samples           photos + golden.json (expected broken line per photo, written before any model run)
/docs              PLAN, SPECS, DESIGN_PRINCIPLES, CURRENT_STATE, VIDEO_TRANSCRIPT
.env.example       ANTHROPIC_API_KEY=, MODEL_VISION=, MODEL_CHAT=, DEMO_MODE=live|replay, PORT=, CLIENT_ORIGIN=
```
No variable with a `VITE_` prefix may hold a secret. Smoke greps the built client for the key pattern.

## 3. HTTP API (REST) + one SSE stream per session

All errors: `{ "error": { "code": string, "message": string } }`.

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/sessions` | `{ language?: "en"\|"hinglish", demo?: "student-a"\|"student-b" }` | `201 { sessionId, mode }` |
| GET | `/api/sessions/:id/events` | header `Last-Event-ID` optional | `text/event-stream`; server keeps the last 200 events per session and resends after `Last-Event-ID` |
| POST | `/api/sessions/:id/photos` | multipart `photo` (≤ 6 MB, image/*) | `201 { photoId, url, width, height }` |
| POST | `/api/sessions/:id/turns` | `TurnRequest` (below) | `202 { turnId }`; results on the SSE stream |
| GET | `/api/skills` | | `[{ name, title, summary, userInvocable }]` |
| GET | `/api/health` | | `{ ok, mode: "live"\|"replay", promptVersion }` |

```ts
TurnRequest = {
  text?: string,                       // free text reply
  photoIds?: string[],
  confirmTranscript?: true,            // student accepts the transcription as read
  transcriptEdits?: { index: number, latex: string }[],  // corrections to the reading, before diagnosis
  fixLine?: { index: number, latex: string },            // the student's corrected version of the broken line
  forceSkill?: string,                 // from the / palette
  trailPick?: string,                  // node id the student clicked in the moves panel
  recapRequested?: true                // quick student opens "Other ways you could have gone"
}
```
**Replay mode** rejects `photoIds`, `text` and `forceSkill` with `{error:{code:"replay_only"}}`; the client
shows scripted reply buttons instead (from the fixture) and a "Replay of a recorded live run" banner.

Stretch only: QR pairing (`POST /api/sessions/:id/pair`, phone page uses a file input with
`capture="environment"`, no `getUserMedia`, so plain HTTP works).

## 4. SSE event envelope

Each event: `id: <seq>`, `event: <type>`, `data: { "v": 1, "seq": number, "turnId": string, "type": string, "payload": {...} }`.
Client ignores unknown types and detects `seq` gaps (refetch on gap). A turn **always** ends with
`turn_done` or `error`. If a required tool result is missing (e.g. no `report_transcription` on a read pass),
the server sends `error { retryable: true }`, never a bare `turn_done`. Server sends `: ping` every 15 s.
Client watchdog: no event for 60 s during a turn → show retry.

| type | payload | UI effect (plain student-facing words) |
|---|---|---|
| `turn_started` | `{ state }` | composer locks, "Reading your notebook..." / "Thinking..." |
| `progress` | `{ label }` e.g. "Reading line 3 of 6" | progress text (no silent waits) |
| `skill_loaded` | `{ name, via: "pinned"\|"model"\|"user", reason }` | chip slides in |
| `transcription` | `{ photoId, lines: Line[] }` | transcription card; low-confidence lines ask "Can you retype this line?" |
| `diagnosis` | `{ errorType, lineIndex: number\|null }` (no rule label, no answer) | |
| `highlight` | `{ lineIndex, yRange: [y0,y1]\|null, tone: "broken"\|"deadend"\|"fixed" }` | band on photo if `yRange` passes the plausibility check, **and** the row in the card |
| `token` | `{ text }` | append plain text; KaTeX renders on `message_done` |
| `message_done` | `{ messageId }` | render maths in that message |
| `state_changed` | `{ from, to, hintLevel }` | help meter step |
| `trail` | `Trail` with `mode: "recap"\|"walk"` | recap: static list of 2–3 routes; walk: moves panel |
| `trail_step` | `{ nodeId, status: "active"\|"dead"\|"ok", action: "walk"\|"rewind"\|"solve" }` | walk / red X / rewind / green sweep |
| `intuition_card` | `{ cue, deadEndSignal, backtrackNote, family }` | "Key clue for this kind of problem" |
| `photo_staged` | `{ photoId, url }` | stretch |
| `error` | `{ code, message, retryable }` | inline error + retry |
| `turn_done` | `{ state }` | composer unlocks |

`yRange` plausibility: both in [0,1], `y0 < y1`, height between 0.02 and 0.30, lines in order and not
overlapping by more than 30%. Otherwise send `yRange: null` (row highlight only).

## 5. Data shapes (`/shared`)

```ts
Line      = { index: number, latex: string, expr: string|null /* mathjs syntax */,
              yRange: [number, number]|null, confidence: "high"|"med"|"low", crossedOut: boolean }
ErrorType = "rule_broken" | "legal_dead_end" | "correct" | "unreadable"
Diagnosis = { errorType: ErrorType,
              lineIndex: number|null,   // rule_broken: first broken line; legal_dead_end: last line before progress stopped
              ruleLabel: string,        // server-only
              expectedFix: { latex: string, expr: string } | null,   // server-only
              finalRoots: string[] }    // server-only; from /problems for demo problems, from the model otherwise
State     = "AWAIT_PHOTO" | "CONFIRM_TRANSCRIPT" | "NUDGE_1" | "NUDGE_2" | "SCAFFOLD" | "TRAIL" | "SOLVED"
Session   = { id, mode, demo?, state: State, hintLevel: 0..3, stuckCount: number, language, photoId?,
              lines: Line[], diagnosis?, messages, loadedSkills: string[], recapShown: boolean }
TrailNode = { id, parentId: string|null, latex, expr, moveLabel,
              outcome: "dead"|"ok"|"unexplored", source: "fixture"|"live" }
Trail     = { mode: "recap"|"walk", root: { id, latex, expr }, nodes: TrailNode[] }
Problem   = { id, statementLatex, finalRoots: string[], family, cannedHints: Record<State, string>,
              trailFixture?: Trail, recapFixture?: Trail }
```
Crossed-out lines are shown greyed and excluded from diagnosis. `correct` and `unreadable` each have one
canned message and return to `AWAIT_PHOTO`.

## 6. Harness

**System prompt** = `skills/_core.md` + generated skill index (name + summary) + state + language.

**Three load paths, each emits `skill_loaded`:**
1. **Pinned** by the server per state (critical rules never depend on the model choosing to read them).
2. **Model-chosen** via the `read_skill(name)` tool, for optional skills.
3. **User-forced** via `forceSkill`.

| State | Pinned | Optional |
|---|---|---|
| CONFIRM_TRANSCRIPT (read pass) | `_core`, `read_notebook` | |
| diagnose pass | `_core`, `diagnose_line` | |
| NUDGE_1 / NUDGE_2 | `_core`, `socratic_nudge` | `hinglish` |
| SCAFFOLD | `_core`, `socratic_nudge`, `scaffold_small_numbers` | `hinglish`, `trail_search` |
| TRAIL | `_core`, `trail_search` | `hinglish` |
| SOLVED | `_core`, `intuition_card` | `hinglish`, `trail_search` (recap) |

**Tools** (Anthropic tool use, JSON schema, validated with zod; invalid calls dropped and logged):
`read_skill{name}`, `report_transcription{lines}`, `report_diagnosis{...Diagnosis}`,
`assess_reply{verdict: "fixed"|"progress"|"stuck"|"confused", evidence}`,
`propose_moves{fromExpr, moves:[{label, latex, expr}]}`, `emit_intuition_card{cue, deadEndSignal, backtrackNote, family}`.
Read and diagnose passes use **forced `tool_choice`**. Max 8 tool calls per turn. Model timeout 45 s, one retry,
then `error { retryable: true }`.

**State machine** (`server/src/state.ts`, unit-tested):
photo → read → `CONFIRM_TRANSCRIPT` → (confirm/edits) → diagnose → `NUDGE_1`.
- `fixLine` received → server checks it against `expectedFix` with mathjs (§8). Equivalent → `highlight tone:"fixed"`,
  next broken line or `SOLVED`. Not equivalent → counts as `stuck`.
- Free text → `assess_reply`. `fixed` is accepted only together with a passing fix check when one is possible.
- `stuck`/`confused` → `stuckCount++`; `NUDGE_1 → NUDGE_2 → SCAFFOLD → TRAIL`. `legal_dead_end` goes
  `NUDGE_1 → TRAIL` after one stuck reply.
- `SOLVED`: quick student (reached without TRAIL) gets the intuition card and a "Other ways you could have
  gone" button → `trail mode:"recap"` (2–3 routes, no red X, one question). Confused student gets the card.
- TRAIL: moves shown **unordered and unlabelled** (no pre-colouring the working move). Student clicks a move
  (`trailPick`) → `trail_step walk`; fixture outcome `dead` → red X then `rewind`; `ok` → continue; reaching the
  goal → `solve` (green sweep) → `SOLVED`.

## 7. The photo pipeline

Client: `createImageBitmap(file, { imageOrientation: "from-image" })`, downscale to 1600 px long edge, JPEG
0.85; show the normalised preview before sending; display exactly that image.
1. **Read** (MODEL_VISION, forced `report_transcription`): copy exactly, never correct; `latex` + `expr` +
   `yRange` + confidence per line. Stream `progress` events.
2. Student confirms or edits (`confirmTranscript` / `transcriptEdits`).
3. **Diagnose** (MODEL_VISION, forced `report_diagnosis`, on confirmed lines). For demo problems `finalRoots`
   and `expectedFix` come from `/problems`, not the model.

## 8. Guards (code, not prompt)

**Answer guard** runs on **every outbound text field** (tutor messages, `trail` node latex, `intuition_card`,
`skill_loaded.reason`, `error.message`). Each message is generated in full, checked, then streamed as `token`s.
Reject if, after normalising (strip spaces, `$`, `\left`/`\right`, lowercase): it contains any root in
`finalRoots` presented as the answer (`x = 3`, `3 and 2`, `2, 3`), the factored form, the `expectedFix` line, or
Hindi/Hinglish number words for the roots (`do`, `teen`, ...); or any `name = value` whose value mathjs
evaluates equal to a root. On reject: regenerate once with a stricter note, then use the canned hint for the
state (canned hints always still point at the line). Demo canned hints are checked by the guard in `smoke`.
The guard is a strong filter, not a proof; say so in the README.

**Validity check (mathjs, on `expr`)**: evaluate before/after at 7 random points; skip non-finite results;
require ≥ 3 finite points, all equal within 1e-9 relative tolerance. For equations, compare **root sets**
(quadratics via the formula) so moves that drop or add roots fail. Unparseable `expr` → move dropped.
mathjs checks **validity only**. `dead`/`ok` labels come from pre-checked fixtures (`npm run check:fixtures`);
live moves are always `unexplored` and never get a red X.

**Limits**: body 6 MB, 30 turns per session, simple per-IP rate limit, server-generated file names only.

## 9. Replay mode

`DEMO_MODE=replay`, or no `ANTHROPIC_API_KEY`: sessions with `demo` replay `fixtures/<demo>.json`
(`[{ afterTurn, delayMs, event }]` plus `scriptedReplies`), rewriting `turnId`/`seq` per run. Fixture photo URLs
point into `/samples`. Each fixture has `promptVersion`; replay shows a banner and `npm run smoke` **fails** on
mismatch. Prompts and skills freeze at G2; any later change requires re-recording. Fixtures live in their own
folder and are committed separately so a code reset does not lose them.

## 10. Demo problems (written by hand on paper, photographed into `/samples`)

- **Student A (quick):** solve a quadratic by factoring; sign slip on one line (`rule_broken`). Fixes it after
  NUDGE_1 by editing the line. Recap: other routes (different split, formula, completing the square), each
  checked by root set.
- **Student B (stays confused):** a value to find, e.g. *given tan A = 2, find (1 + tan²A)/(1 + cot²A)*. The
  student rewrites everything in sin and cos and stalls (`legal_dead_end`). Escalates NUDGE_1 → TRAIL (or via
  SCAFFOLD if replies are confused) → walks a dead end → rewinds → uses 1 + tan²A = sec²A → green → key clue.

## 11. Tests (`npm run smoke`; required before every commit, including overnight)

T1 golden photos table (live only when a key is present) · T2 guard: every leak form rejected, every canned hint
passes · T3 validity: fixture moves pass; sign flip, divide-by-(x−2), all-non-finite moves fail · T4 fixtures
validate against zod, `seq` monotonic, each turn ends in `turn_done`/`error`, `promptVersion` matches ·
T5 replay plays both students to the end with no key · T6 built client has no key pattern and no final answers ·
T7 a dropped required tool call yields `error` · T8 state machine transitions · T9 fresh clone with no `.env`
(manual at G2 and P4).
