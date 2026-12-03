# How to use this (v3: scaffold build, Claude Code brain, plugin later)

1. Repo folder: `git init`, public GitHub repo. Copy `docs/` (all files) in; put `concepts_brief.md`,
   `idea_brief*.md` and this file in `docs/process/`.
2. `design-ref/`: design screenshots (and the composer reference you paste later). Video is fine; the prompt
   cuts frames with ffmpeg.
3. Start **Track B** first (it pushes S0 in about 30 minutes), then **Track F** after S0 is pushed.
   Track F on **Opus**; Track B on **Sonnet high** (or Opus). Paste SHARED + the track's part. Fill `<<...>>`.
4. The **tutor plugin is not part of this prompt.** After S1 and S2 are tagged, run `/egm:egm-brainstorm`
   on the plugin (the input is ARCHITECTURE §6 + DESIGN_PRINCIPLES), then build it in `tutor/`.

---

## SHARED PART (paste into both)

You are building the **scaffold** of **Trail**, a Seekho AI Intern Stage 1 submission: a local web app for
Class 10 students. A student uploads a photo of their handwritten maths attempt; the tutor marks the first
broken line, guides them with questions without giving the final answer, and shows them the search their
intuition skipped (other valid moves, which work, which go nowhere, going back to the fork).
Deadline **Fri 4 Dec 2026, 12:00 IST**, last pushed commit. It is now <<time>> IST.

**What "scaffold" means here:** the entire app working end to end **without the tutor plugin**: the UI, every
visual primitive, Express + SSE, the `Brain` interface with `ScriptedBrain` (hand-written scripts for two
students), `ReplayBrain`, and a **generic** `ClaudeCodeBrain` transport that runs Claude Code headless as the
model. The tutor's instructions (CLAUDE.md, skills, guard rules, maths checks) are written later by a separate
process. Do not write tutor pedagogy now. Build mechanisms with pass-through rules where the plugin plugs in.

Two Claude Code instances work in parallel. **Track F** owns `/client`. **Track B** owns `/server`, `/shared`,
root config, `tutor-stub/`. Never edit the other track's folders. Coordinate through `docs/CURRENT_STATE.md`.

**Read first, in order:** `docs/CURRENT_STATE.md` → `docs/PLAN.md` → `docs/ARCHITECTURE.md` →
`docs/SPECS.md` (read its v1.2 override box first) → `docs/DESIGN_PRINCIPLES.md` → `docs/VIDEO_TRANSCRIPT.md`.
Reply with: (a) five lines on what your track builds, (b) contradictions or anything unbuildable you found,
(c) the files you will create before your next tag. Then start; ask me only if (b) blocks you.

**Hard rules**
- Docs are the source of truth. ARCHITECTURE.md overrides SPECS.md where they differ. Contract changes are made
  by Track B in the docs in the same commit and logged in CURRENT_STATE.md. Never diverge silently.
- Follow the phases in PLAN.md for your track. Tag `s0`, `s1`, `s2`. Push at each tag.
- `npm run smoke` before every commit once it exists; never commit red. Commit small and often.
- Before you stop for any reason, update your track's Now / Next / Open issues in CURRENT_STATE.md and commit.
- No secrets, no student photos, no `runtime/` in git. Check `git status` before each commit.
- Small, plain code I can explain line by line in an interview. Comment the *why* in the brain transport,
  `/internal/ui` gates, and the replay player. No unused files.
- Student-facing words follow DESIGN_PRINCIPLES 7a. Every failure has a visible state (15a).
- Windows first (builder's machine), cross-platform npm scripts only.
- Credit every library and the design reference in the README (README itself is written later).

---

## TRACK B PART (server, shared contract, Claude Code transport)

ROLE: TRACK B. You own `/server`, `/shared`, root `package.json`, `tutor-stub/`.

**S0 (about 30 min, then push and tag `s0`):** npm workspaces (client, server, shared) + `concurrently`;
`/shared` zod schemas for every REST body and every SSE event, including the 13 primitives in ARCHITECTURE §5
(one event type per primitive, same name); Express with `/api/health` (reports `brain`), sessions, photo upload
(server-generated names, `runtime/uploads`), `POST /turns` (409 if a turn is active), SSE with server `seq`,
`id:` lines, ring buffer of 200 events, `Last-Event-ID` resend, 15 s ping; `Brain` interface;
`ScriptedBrain` skeleton that plays `server/scripts/student-a.json` and `student-b.json` (write these: every
primitive appears at least once across the two; Student A fixes the line and gets the recap; Student B escalates,
walks a dead end, rewinds, finds the working move, gets the key clue); `.env.example` (`BRAIN`, `CLAUDE_BIN`,
`CLAUDE_MODEL`, `PORT`), `.gitignore`, `.nvmrc`; `npm run smoke` (schema-validates the scripts, builds both
packages). Write "S0 pushed, contract locked" in CURRENT_STATE.md.

**S2 (ClaudeCodeBrain, per ARCHITECTURE §3–4, tag `s2`):**
- Spawn exactly the verified line in ARCHITECTURE §3 (absolute `CLAUDE_BIN`, no shell, stdin kept open, UTF-8
  lines). Session folder in `os.tmpdir()/trail/<id>`, plugin folder copied in; `mcp.json` and secret outside it.
- Parse stream-json: `system/init` (log tools, skills, MCP status; fail the session clearly if `tutor` is not
  connected), `assistant` text (log only), `tool_use` `Skill` → `skill_loaded`, `result` → end of turn,
  errors → `error{retryable}`.
- `server/mcp/tutorUi.mjs` (plain node, `@modelcontextprotocol/sdk`): one tool per primitive, each POSTs to
  `127.0.0.1:<port>/internal/ui` with session id + secret and returns the server's answer as the tool result.
- `/internal/ui`: loopback only, secret check, active-turn stamping, zod, then three **hook points** with
  pass-through defaults the plugin will replace: `guard(text fields)`, `gate(tool, sessionState)`,
  `requiredTools(turnKind)`. Rejections return `isError: true` with a reason to Claude.
- Only `say` reaches the student. If a turn ends without `say`: one corrective user message, then guarded raw text.
- Watchdog 90 s, Windows tree kill, PID file cleanup on start, respawn with `--resume`.
- Sanitiser for student text (leading `/`, `[ ]` prefixes). Forced skill from the palette → allowlisted sentence.
- Record every event to `runtime/recordings/<session>.jsonl`; `npm run fixture:from -- <file>` writes a replay
  fixture; `ReplayBrain` plays it. Default brain = replay if `claude` is not found or the startup probe fails.
- `tutor-stub/`: a 10-line CLAUDE.md ("you are a test tutor; read the photo; call show_transcription, then
  highlight_line on the first wrong line, then say one question") + one trivial skill. Prove one real photo turn
  shows the transcription, the band and a `say` in the real UI. This is a wiring test, not the tutor.

---

## TRACK F PART (client UI, design, motion)

ROLE: TRACK F. You own `/client`. Start after Track B writes "S0 pushed" in CURRENT_STATE.md; pull first.

**Design reference:** Design Quiz by Caffè Design (https://www.caffe.design/quizzone/en). Its interactions are
already measured in `docs/DESIGN_REF.md` (exact values; skip steps 1–2 below unless a value is missing, and then
re-measure in the live page with the browser tools, never by copying its files). Reproduce every row of the
interaction table exactly; use our own assets and font. Composer: DESIGN_REF "Composer" section.
1. If there is video, extract frames: `ffmpeg -i design-ref/<file> -vf "fps=2,scale=1280:-1" design-ref/frames/f_%03d.png`.
   For a composer or micro-interaction video, use `fps=8` on the interaction itself and study frame by frame.
2. Write `docs/DESIGN_REF.md`: palette, type scale, spacing, radii, shadows, easing, durations, and a frame-by-frame
   description of every micro-interaction you see (what moves, how far, how long, which easing). **Tokens and
   interaction behaviour only**; own layout and code; do not fetch or copy the reference's code.
3. Tokens into `client/src/theme.ts` + Tailwind config; components read only tokens.

**S1 (tag `s1`), against `ScriptedBrain` via the real SSE stream:**
layout (desktop: photo + transcription left, conversation right; phone < 768 px: sticky photo strip with the
marked line, conversation below); photo panel with the band (percent-positioned, hidden when `yRange` null) and
the transcription card (row highlight, "Is this what you wrote?" confirm/edit, edit-to-fix a line); tutor
messages from `say` only (KaTeX after each message completes); skill chips; help meter; moves panel (moves
unordered and uncoloured; click → walk → "Looks right, goes nowhere" red X → rewind → "Works" green sweep);
"Other ways you could have gone" recap; key-clue card; replay banner; every error and waiting state
(watchdog 60 s, retry, reconnect with `Last-Event-ID`, 409 handling).
**Composer** to the reference: grows to 8 lines then scrolls, Enter / Shift+Enter, photo button (file input
`accept="image/*" capture="environment"`, client-side EXIF fix + 1600 px + preview), thumbnails with remove,
send ↔ stop morph while streaming, locked during a turn, `/` palette above the caret (filter, arrows, Enter, Esc),
plus every micro-interaction listed in `docs/DESIGN_REF.md`.
Motions exactly per DESIGN_PRINCIPLES §12 and `prefers-reduced-motion`. EventSource to the Express port directly.
Check at 1440, 1024, 390 px with the browser tools; compare finish (tokens, spacing, type, motion feel) with
`design-ref/`.

**S1b (cut first if late):** `plot` (graph from `expr`, e.g. a parabola with its roots), `unit_circle`,
`morph` (term-level transform between two lines), `small_example`, each shown by a scripted event.
