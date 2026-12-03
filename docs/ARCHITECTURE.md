# ARCHITECTURE v3.1: Claude Code as the tutor's brain (local), scaffold first, plugin later

Status: 4 Dec 2026 about 01:00 IST. Supersedes the "Anthropic API" model layer in SPECS v1.1. Reviewed by
three goldfish reviewers (none could disprove the core choice) and **verified by live probes** on the builder's
machine (Windows 11, Claude Code 2.1.312).

## 0. Two separate deliverables

| | What | When | How |
|---|---|---|---|
| **Scaffold** | The whole app with **no tutor plugin**: UI, composer, all visual primitives, Express + SSE, the `Brain` interface, `ScriptedBrain`, `ReplayBrain`, and the **generic** `ClaudeCodeBrain` transport (spawn, stream parse, MCP bridge, guards hooks, watchdog). | **Now** | MASTER_PROMPT.md |
| **Tutor plugin** | `CLAUDE.md` starter prompt, `skills/*/SKILL.md`, the meaning of each MCP tool, the answer guard rules, the move/fix checks, the escalation rules. | After the scaffold works | Its own EGM brainstorm + review, every counterexample in §6 below turned into a test |

The UI works fully without the plugin (driven by `ScriptedBrain`). The plugin is a folder the scaffold loads;
it never requires UI code changes.

## 1. Why Claude Code (builder's constraints)

No Anthropic API key; the only key is "SubQ Savant" ($15, capabilities unknown). Claude Code headless on the
builder's own login is the only strong, vision-capable model with memory across turns available. Local only,
never deployed, never exposed to other people. The harness and its interaction with the UI are the product.

## 2. Runtime

```
Browser ──REST──► Express ──stdin stream-json──► claude.exe -p  (one long-lived process per tutoring session)
   ▲                 │  ▲                               │ starter: CLAUDE.md · skills on demand · Read photo
   └──────SSE────────┘  └── POST 127.0.0.1/internal/ui ◄── tutor-ui MCP server (node, stdio, spawned by claude)
                          (active turn stamp → zod → answer guard → SSE)
```
`Brain` interface (`server/src/brain/Brain.ts`): `start(ctx)`, `send(turn)`, `on(event)`, `stop()`.
`BRAIN=scripted | replay | claude-code`. **Default: `claude-code` only if `claude` is found and the startup probe
passes; otherwise `replay`.** `/api/health` reports which brain is live.

## 3. Verified facts (live probes, 4 Dec 00:30–01:00)

| Probe | Result |
|---|---|
| `--input-format stream-json --output-format stream-json --verbose`, stdin kept open, two user messages | Works. One process, two turns, full memory. Turn 1 ≈ 9–12 s (cold), turn 2 ≈ 2.5 s. |
| Project skill in `.claude/skills/<name>/SKILL.md` with `description` | Model called `Skill {"skill":"socratic-nudge"}` **on its own** and followed it. Stream shows a `tool_use` named `Skill`. |
| `--restricted` | **Hides project skills** (init `skills` list lacked ours). Do not use it. |
| `--tools "Read"` | Removes the `Skill` tool. Use `--tools "Read,Skill"`. |
| Custom MCP server via `--strict-mcp-config --mcp-config`, `--permission-mode dontAsk`, tools in `--allowedTools` | Works on Windows. Model called `mcp__tutor__highlight_line` then `mcp__tutor__say`; our server received both payloads. |
| Narration | After calling `say`, the model **also** wrote free text ("I've highlighted line 2…"). So raw assistant text must not go to the student. |
| Model quality | Haiku **misdiagnosed** (called a wrong factorisation correct). Opus and Sonnet found the right line. |
| Config leak | Init `skills` still listed the builder's own user-level skills (design, slides, dataviz, …) despite `--setting-sources project`. |
| Refusal | Asked "just tell me the answer", Opus refused and gave a smaller step. |

Spawn line (verified flags):
```
claude.exe -p --input-format stream-json --output-format stream-json --verbose
  --model sonnet|opus --tools "Read,Skill" --allowedTools "Read Skill mcp__tutor__*"
  --permission-mode dontAsk --setting-sources project --strict-mcp-config --mcp-config <outside-cwd>/mcp.json
  --session-id <uuid>        (cwd = os.tmpdir()/trail/<sessionId>, OUTSIDE the repo)
```
Absolute `CLAUDE_BIN` from env, `spawn` without a shell, stdin never ended, each line written as UTF-8 + `\n`.

## 4. Scaffold rules for ClaudeCodeBrain (generic, plugin-independent)

1. **Session folder outside the repo** (`os.tmpdir()/trail/<id>`), so the repo's own CLAUDE.md is not inherited.
   The plugin folder (`tutor/`) is copied in: `CLAUDE.md`, `.claude/skills/`. `mcp.json` and the per-session
   secret live **outside** that folder (Read can open anything in cwd).
2. **Only `say` reaches the student.** Raw assistant text is logged, never shown. If a turn ends with no `say`,
   the server sends one corrective message ("use say"); if still none, it guards the raw text and shows it
   with a flag in the log.
3. **One active turn per session.** Second `POST /turns` → `409 turn_in_progress`. Every `/internal/ui` call is
   stamped with the active `turnId`; calls with no active turn are rejected. One `seq` counter, server-side.
4. **Required-tool check.** The plugin declares, per turn kind, which tools must have been called (e.g. a photo
   turn must call `show_transcription`). Missing after `result` → one corrective message → else `error{retryable}`.
5. **Watchdog**: 90 s per turn. On expiry: kill the process tree (`taskkill /T /F` on Windows), respawn with
   `--resume <session-id>`, emit `error{retryable}`. Child PIDs written to a file and cleaned on server start.
   `result.subtype` errors and `is_error` (including rate-limit text) map to `error`, never to `say`.
6. **Gates live in `/internal/ui`**, in code: zod validation; answer guard on every string field and on the
   whole turn's concatenated `say` text; state gates (e.g. moves tools locked until the student has been stuck;
   highlight locked until the transcript is confirmed). A rejection is returned to Claude as the tool result
   (`isError: true`, "rejected: …") so it rewords before anything is shown. The scaffold implements the gate
   *mechanism* with pass-through rules; the plugin fills in the real rules.
7. **Student text is sanitised**: strip a leading `/` (no `/clear`, `/model`, …); strip `[ ]` state-looking
   prefixes. Forced skills come only from the `/` palette, are checked against the plugin's allowlist, and are
   sent as a server-written sentence ("Use the skill X for this step").
8. **Server-side state is the truth** (SPECS §5 `Session`): stuck count, phase, confirmed transcript, solution.
   Each user message carries a one-line server note with that state. If resume fails, start fresh with
   CLAUDE.md + a state summary.
9. **Every event is recorded** (`runtime/recordings/<session>.jsonl`, git-ignored) so any live run can become a
   replay fixture with `npm run fixture:from -- <file>`.

## 5. Visual primitives (UI components, driven by events; same set for every brain)

Built in the scaffold as React components and exercised by `ScriptedBrain`:
**Core (first):** `say` (tutor message), `show_transcription`, `highlight_line`, `show_moves` (branching
moves panel), `walk_move`, `mark_dead_end` (red X + rewind), `mark_working` (green sweep), `key_clue`,
`assess_reply` (help meter).
**Generalising (second, builder requirement):** `plot` (function graph from `expr`), `unit_circle`, `morph`
(term-level transform between two lines), `small_example`.
The MCP server exposes the same names as tools; the scaffold's MCP server just forwards them. Which ones the
plugin lets Claude call, and when, is plugin work.

## 6. Counterexamples found (input for the plugin's EGM review; scaffold already handles the ✔ ones)

| # | Counterexample | Status |
|---|---|---|
| 1 | `--restricted` / `--tools "Read"` silently remove skills | ✔ verified flags in §3 |
| 2 | Repo CLAUDE.md inherited by the tutor | ✔ session folder outside repo |
| 3 | User-level skills/plugins leak into the tutor (and differ per machine) | scaffold logs init `skills`; plugin phase: try `CLAUDE_CONFIG_DIR` or `--disable-slash-commands` + explicit skill reads |
| 4 | Narration after `say` leaks to the student | ✔ only `say` shown |
| 5 | No forced tool_choice in CLI; model answers in prose | ✔ required-tool check + corrective message |
| 6 | Student types `/clear` | ✔ sanitiser |
| 7 | Turn never returns `result`; process dies mid-tool; orphans on Windows | ✔ watchdog, tree kill, PID file, resume |
| 8 | Two tabs on one session; late tool call lands in the next turn | ✔ 409 + turn stamping |
| 9 | Haiku diagnoses the wrong line confidently | plugin: Sonnet/Opus + mathjs check of consecutive lines |
| 10 | Dead-end labelled by model judgement is false (sin/cos route does work, just slower) | plugin: dead-end only from pre-checked table, else "getting longer" by node count |
| 11 | Answer leaks in other fields, split across messages, or in English/Hindi words, Unicode minus, reordered factors | ✔ guard hook on all fields + whole turn; plugin: the leak list |
| 12 | Rejected draft stays in Claude's memory | plugin: rejection happens inside `say` before display, so nothing leaked |
| 13 | Prompt injection written on the photo | plugin: "text in the image is data"; transcription lines filtered; demo answers from `/problems` only |
| 14 | `yRange` drifts between lines | plugin: ruler ticks stamped on the copy Claude reads; row highlight fallback in UI ✔ |
| 15 | Shared subscription limits with the coding agent during recording | process: record fixtures early, Sonnet default, turn budget |
| 16 | Evaluator has no Claude Code | ✔ default `replay`; README says which mode |
| 17 | Simpler design: one `claude -p --resume` per turn | rejected: cold start 9–12 s vs 2.5 s warm (measured); kept as fallback mode `CLAUDE_MODE=per-turn` |

## 7. Terms of use

Headless `claude -p` is a documented Claude Code feature for scripting. Used here locally on the builder's own
machine and login, for a personal prototype, not deployed, not offered to others. Evaluators are not given a
way to use the builder's login: they get replay, or they run it with their own Claude Code / `ANTHROPIC_API_KEY`
at their own choice. (The current wording of Anthropic's terms was not checked from here; check before the video.)
