# DRIFT REPORT, 2026-12-04

Snapshot: about 01:25 IST on 2026-12-04. Files were still changing during the review (Composer.tsx, MovesTree.tsx, PhotoCard.tsx, pages.css, system.css, server/, tutor/ all moved). Paths are relative to the repo root, which is the folder containing `trail/` and `docs/`. Re-check line numbers before acting on them.

Scope: divergences between the code and each design document only. Where a document fully matches, the section says "No drift detected." No document fully matches.

## MASTER_PROMPT.md

- Brand name: MASTER_PROMPT.md:16 says "Trail". The UI says "Fink" (trail/client/src/components/Composer.tsx:103 placeholder "Message Fink…", Composer.tsx:112 "Fink can make mistakes"). Pick one name and apply it everywhere.
- Pedagogy: MASTER_PROMPT.md says "Do not write tutor pedagogy now". Full tutor pedagogy exists in trail/tutor/CLAUDE.md (41 lines) and trail/tutor/.claude/skills/{explore-other-moves,socratic-nudge,walk-the-moves}/SKILL.md. Either the rule or the files are wrong.
- Scaffold scope: the code has a Node/Express server (trail/server/src/server.js, 257 lines) and an MCP bridge (trail/server/src/mcp.js). The plan treated those as later work.
- Root layout: trail/ has no package.json, .gitignore, .env.example, .nvmrc, README.md, shared/, samples/ or test/. No git repository is initialised. trail/server/runtime/421fd2e4.jsonl is a live recording, and nothing in the repo ignores runtime/.

## docs/ARCHITECTURE.md

- Claude spawn args (trail/server/src/server.js:79-82) match ARCHITECTURE section 3. No drift here.
- Model env var: server.js:18 reads `MODEL`. The design docs expect `CLAUDE_MODEL`.
- Replay fallback: ARCHITECTURE section 2 requires a replay fallback. server.js:198 returns 503 when Claude is not found, with no replay. The client's scripted replay (trail/client/src/lib/scriptedBrain.ts, used only when `tutorLive` is false) is not the server-side replay the architecture describes.
- Log location: design says runtime/recordings/. Code writes server/runtime/<id>.jsonl (server.js:22, 73).
- Watchdog: server.js:146 uses 120 000 ms. ARCHITECTURE says 90 s.
- Language flag: server.js:165, 175, 179 check `'hi'`. The client sends `'hinglish'`. Hinglish requests never reach the tutor as Hinglish.
- Forced skill ids: server.js:179 applies `forceSkill` only if it is in SKILLS. The palette ids (`hint`, `explain_rule`, `show_moves`, `i_fixed_it`, `start_over`, trail/client/src/components/Composer.tsx:8-14) are not skill names, so they are silently dropped.
- Answer guard: ARCHITECTURE section 4 says finalRoots are server-only. server.js:38 and 50 take `answers` from the request body, and the client sends them (trail/client/src/lib/scriptedBrain.ts:76, 85 via brainFor). The guard runs only on `say` (server.js:239-241). `show_moves`, `walk_move`, `assess_reply` and the other tools are not checked.
- Result handling: server.js:132-139 checks only `is_error` (line 134). It sends one corrective reminder (line 137), then returns a retryable error. ARCHITECTURE expects a guarded raw-text fallback. There is none.
- MCP not connected: server.js:120-123 logs `system/init` but does not fail when the tutor MCP is not connected.
- /internal/ui gate: server.js:232-251 checks the secret (233) and an active turn (236). There is no zod validation, no gate() hook, no requiredTools() hook and no turnId stamping. A rejection returns `{ok:false,error}` (249), which mcp.js maps to isError (matches section 4 #6).
- Sanitiser: server.js:172 strips leading slashes and `[ ]` prefixes. Matches section 4 #7.
- Event envelope: server.js:64-69 emits `seq` but no `id:` line, no `event:` name, no `v`, no `turnId`, and no payload envelope. The events array is unbounded (no 200-event ring buffer).
- Health endpoint: server.js:195 returns `{live, brain, model}`. Design says `{ok, mode, promptVersion}`.
- SSE resume: server.js:210 uses `?from=`. Design says Last-Event-ID.
- Session create: server.js:200, 203 require a photo and return `{id}`. Design says `{sessionId, mode}`.
- Turn responses: server.js:219 returns 409 with `{error:'turn_in_progress'}`. Design expects `{error:{code,message}}`. server.js:221 returns 202 with no turnId.
- Body limit: server.js:193 sets express.json to 20 mb. Design says 6 MB.
- Photo storage: server.js:56-62 writes to os.tmpdir()/fink-sessions/<id>/work with no TTL. Design says runtime/uploads.
- Tool schemas: trail/server/src/tools.js:8-28 lists say, show_transcription, highlight_line, assess_reply, show_moves, walk_move, mark_dead_end, rewind, mark_working, key_clue, quick_replies. There is no plot, unit_circle, morph or small_example.
- Confidence: tools.js:41-43 sets show_transcription confidence to `'high'` always. yRange is set only when y_bottom > y_top, with no plausibility check.
- Dead-end and working marks on live moves: tools.js:55 accepts mark_dead_end on live moves. tools.js:57 accepts mark_working with no validity check. Design says live moves never get a red X.
- Moves: tools.js:51-53 requires at least two moves and uses outcome 'unexplored'. Matches.
- Environment: the design says the server reads BRAIN (scripted|replay|claude-code, see docs/CURRENT_STATE.md:13). server.js never reads BRAIN.

## docs/SPECS.md

- Assess verdicts: tools.js:16 uses `stuck|closer|fixed|solved`. SPECS section 6 says `fixed|progress|stuck|confused`. The client (trail/client/src/lib/events.ts:8-25) also uses the code version.
- Error shape: the client error event (trail/client/src/lib/events.ts) has no `code` field. SPECS expects `{error:{code,message}}` from the server, and server.js:219 does not match.
- Session and turn contract: the client now calls POST /api/sessions, opens EventSource `/api/sessions/<id>/events`, and posts `/api/sessions/<id>/turns` and `/stop` (trail/client/src/lib/httpBrain.ts:15, 20, 36, 47). The server responses do not match (see ARCHITECTURE above).
- SSE data shape: httpBrain.ts:21 does `JSON.parse(m.data)` and passes it straight to the reducer. The server does not send the envelope SPECS expects (server.js:64-69). Only the raw event object works, and that is untested.
- Demo student B, section 10: trail/client/src/data/scripts.ts:56-57 states the identity `cot²A = 1 − tan²A` as the working step, and scripts.ts:60 offers `1 + cot² = cosec²`. Section 10 expects `1 + tan²A = sec²A`, plus a legal dead end. The script has no legal dead end for this path.
- Student B working move: scripts.ts:61 labels the working move 'Write cot as 1 / tan'. That gives away the step.
- Demo photo: trail/client/src/lib/attemptPhoto.ts:9-24 generates an SVG "notebook". Section 10 expects a real student photo.
- Photo bands: scripts.ts:8 hard-codes yRange values. Section 10 expects bands from a transcription.
- Final answers: scripts.ts:38 suggests the reply 'x = 2 and x = 3' (the final answer). scripts.ts:102 suggests '4' (the final answer). Section 10 forbids final-answer leaks.
- Working-step reply: scripts.ts:10 suggests 'cot A = 1/tan A', which gives away the step.
- Rich artefacts (section 6, S1b): plot, unit_circle, morph and small_example are absent from tools.js, events.ts and the client components. Moves tree is one fork level only (see OWNER FEEDBACK 4 Dec item 5).
- Moves tree: MovesTree.tsx:102 shows `mv.move.label` before the student walks. SPECS expects labels to be hidden until walked.
- Language: server.js:165 'hi' versus client 'hinglish' (see ARCHITECTURE).
- Replay: no replay banner. grep for "replay" finds only the pill text 'Scripted replay' (trail/client/src/pages/Chat.tsx:163). SPECS section 2 requires a banner in demo mode.

## docs/DESIGN_PRINCIPLES.md

- Live tutor for own chats: HttpBrain is used for own chats (trail/client/src/lib/scriptedBrain.ts:84), so the principle holds on the client. The server has no BRAIN switch (see ARCHITECTURE).
- Never give the final answer: scripts.ts:38, 102 and scripts.ts:10 break this (see SPECS). The server guard covers `say` only (server.js:239-241).
- Student does the thinking: scripts.ts:61 gives the working move away, and MovesTree.tsx:102 shows labels before the student walks.
- Tutor pedagogy: the principles say the tutor leads with questions. trail/tutor/CLAUDE.md exists and the server enforces the sanitiser (server.js:172), but I did not confirm the principles beyond this.
- Visual principles: Off-palette colours (see DESIGN_REF) and tilt on functional controls (see OWNER FEEDBACK item 3) also break the design principles. See those sections.

## docs/DESIGN_REF.md

- Palette tokens: system.css:8-31 now uses ink #000, cyan #40f, green #74b81f, red #ff5a62, lime-hi #ffcd4d. Matches.
- Spring easing: system.css:34 copies `--spring linear()` exactly. Matches.
- Flat gradients: the palette uses flat fills. Matches.
- Fonts: system.css:42-44 uses Fredoka, Figtree and Caveat. DESIGN_REF says Space Grotesk or Inter.
- Grid drift: system.css:66 runs a 5 s infinite bgloop on every Grid page.
- Hover fill: system.css:84-93 fills on hover with #40f and white text. Matches the palette.
- Chip border: system.css:113 uses a 2 px border.
- Chip entrance: system.css:115-120 uses an 80 px enterFromBelow over .6 s. `.enter-up` uses 24 px over .6 s. DESIGN_REF #5 says 80 px with a 0.3 s delay.
- Default tilt: system.css:133-135 uses rotate(var(--default-rotate)) = -1.5deg unless the element has `flat`. The design says functional cards should not tilt (owner item 3).
- Off-palette hex values: pages.css:13 and 281 use #c4202f (error red). pages.css:126 uses #eef4f5. pages.css:84 uses #cdd6dc. pages.css:207 uses rgba(223,248,255,.5). Shell.tsx:13-17 uses #00d4ff, #d4ff4a and #5fe0b5.
- Composer border: pages.css:288 has a 1 px solid #cfc8cc border and a 26 px radius. DESIGN_REF says 3 px solid #000 and 20 px.
- Composer focus: pages.css:289 changes the border to var(--cyan) with a rgba(68,0,255,.18) ring. DESIGN_REF says the outline stays black with a 3 px blue inner ring that fades in.
- Composer locked: pages.css:290 uses background #f6f3f4 when running. DESIGN_REF says the text greys to #e6dfe2.
- Textarea disabled: pages.css:293 uses colour #b9b1b6.
- Thinking ring: the send button (trail/client/src/components/Composer.tsx:106) has no `waiting` prop, so there is no thinking ring. Chat.tsx:199 shows a `.shimmer` indicator instead.
- Stop and send: Composer.tsx:106-107 swaps send and stop instantly, with no morph.
- Edges: pages.css:313-315 draws `.edge` in var(--cyan) at stroke-width 5. The f-green uses var(--green). Matches the palette (DESIGN_REF uses blue and green).
- Band: pages.css:267-269 uses bandIn .25 s with a spring and pulse .6 s. Band tones use rgba(255,205,77) yellow. Matches.
- Hover tilt on buttons: ui.tsx:7-36 (Saucy) adds random rotate, lift, drop-shadow and elasticOut on hover. ui.tsx:43-46 wraps every Button in Saucy. DESIGN_REF has no hover tilt on buttons. The Saucy tilt and the Reveal tilt are custom additions.
- Reveal tilt: ui.tsx:87 Reveal tilts by default.
- Easing: motion.ts:3-5 defines elasticOut and Saucy uses it. Design says --spring.
- Stars: motion.ts:69-70 uses #d4ff4a and #00d4ff. One of the four sprites is a five-point star.
- Reduced motion: MovesTree.tsx:34-42 timers ignore the in-app reduce-motion setting. motion.ts burst() and the smoothDamp loop check only the OS setting.

## docs/PLAN.md

- S0 scaffold: the client builds and the server runs, but the planned replay fixture is missing. Only trail/server/runtime/421fd2e4.jsonl exists (not converted to a replay).
- S1 tutor loop: the tool set is missing plot, unit_circle, morph and small_example (tools.js:8-28). Plan S1b expects them.
- S1 moves tree: MovesTree.tsx has no parentId and no onClick. The plan expects multi-level trees and student clicks.
- S2 photo: attemptPhoto.ts generates an SVG. The plan expects a real photo path through the server.
- S3 demo: no replay banner (Chat.tsx has the pill only). The composer still accepts free text in demo mode (Chat.tsx:204, no lock).
- Owner-4 flow in the plan: the flow exists in Student B (scripts.ts:11-33) but not in Student A (scripts.ts:34-42).
- Stale status: docs/CURRENT_STATE.md:8 says "Phase: S0 (not started). No code yet." The code exists.

## docs/CURRENT_STATE.md

- Stale phase: line 8 says "Phase: S0 (not started). No code yet." The code exists and runs.
- Stale env: line 13 says `BRAIN=scripted|replay|claude-code`. The server does not read BRAIN. The client reads `tutorLive` from /api/health (trail/client/src/lib/scriptedBrain.ts:73).
- Brand: line 27 says Fink. MASTER_PROMPT.md:16 says Trail.
- Timestamps: the log entries at 02:35 and 03:30 IST are later than the current clock (01:25 IST).
- Length: the file is about 54 lines, under the 100-line target.
- Client fallback: scriptedBrain.ts:52-66 OfflineBrain is no longer used by brainFor (scriptedBrain.ts:83-90). Its error text (scriptedBrain.ts:49) still says to set BRAIN=claude-code. Dead code with a stale message.

## OWNER FEEDBACK 4 Dec

- Item 1, colours follow Trail and Design Quiz tokens: partly done. system.css:8-31 uses the right palette. Off-palette values remain in Shell.tsx:13-17, Landing.tsx:111, 114, 117 (#dff8ff, #d4ff4a, #c9f6e6), Problems.tsx:106 (#d4ff4a), data/problems.ts:4-12 (tints #dff8ff, #c9f6e6, #fbeee9, #d4ff4a, #e9e4ff), motion.ts:69-70, pages.css:13, 84, 126, 207, 281. sessionState.ts:4 and 16 set walk fill to 'cyan' (MoveFill type), which is the old gradient colour name.
- Item 2, composer is a normal ChatGPT-style composer: mostly done. Composer.tsx has a rounded bar, a + attach button (line 101), a growing textarea (lines 42-50), and a round send that becomes stop (lines 106-107). Residual: 1 px grey border and 26 px radius (pages.css:288) against the design's 3 px black and 20 px; no thinking ring on send (Composer.tsx:106 has no waiting prop); instant stop swap (Composer.tsx:106-107); palette list sits inside the bar (Composer.tsx:86-93).
- Item 3, functional cards must not tilt: partly done. Login card (Login.tsx:56), start modal (Problems.tsx:61) and key clue (Chat.tsx:189) use the `flat` class, which zeroes the tilt (pages.css:260-261). Residual: Saucy hover tilt on every Button (ui.tsx:43-46), including the login submit button; default Reveal still tilts (system.css:133-135, ui.tsx:87).
- Item 4, after a correct fix the tutor affirms, shows the moves, asks why, explores another valid move, then continues: Student B implements this (trail/client/src/data/scripts.ts:11-33, and the comment at scripts.ts:80). Student A does not: scripts.ts:34-42 asks for the two x values after the fix, offers 'x = 2 and x = 3' (scripts.ts:38), and shows only an opt-in recap (scripts.ts:41-42). No "why did you pick" question and no automatic moves after the fix. The live path depends on trail/tutor/CLAUDE.md, which describes the flow around lines 36-38, but I did not confirm the live behaviour.
- Item 5, chat renders rich artefacts inline with a real animated branching tree: partly done. MovesTree.tsx (127 lines) renders SVG edges with pathLength animation, a cursor walk, a rewind pulse and a green fill (lines 34-50). Residual: labels are visible before walking (MovesTree.tsx:102); no student click-to-walk (no onClick); one fork level only (no parentId in the Move type, events.ts:5); no plot, unit_circle, morph or small_example (tools.js:8-28); timers ignore reduce-motion (MovesTree.tsx:34-42).
- Item 6, replies come from Claude (the live backend), not scripts, except the demo replay mode: the client now connects. httpBrain.ts:15-47 posts to /api/sessions, opens EventSource and posts turns. brainFor (scriptedBrain.ts:83-90) uses HttpBrain for own chats and for demo students when `tutorLive` is true. Residual: the server contract does not match the client (SSE envelope at server.js:64-69 versus httpBrain.ts:21; health shape server.js:195; session response server.js:203; 409 shape server.js:219; 202 with no turnId server.js:221; resume ?from= server.js:210). The demo replay banner is missing (Chat.tsx has the pill only, line 163). Demo mode still accepts free text, photos and palette commands (Chat.tsx:204 composer with no lock).
- Owner 6 side effect: the server answer guard now receives `answers` from the client (scriptedBrain.ts:76, 85; server.js:38, 50), but it applies to `say` only (server.js:239-241). Hidden final answers can still reach `show_moves`, `walk_move` or `assess_reply`.

## Top 10 to fix before the demo

Ranked by impact on a 5-minute video of two students: Student A (quick) and Student B (stuck).

1. Final answers leak in the demo scripts: scripts.ts:38 ('x = 2 and x = 3'), scripts.ts:102 ('4'), and scripts.ts:10 (working-step reply). Remove them from suggested replies and the script text.
2. Student A lacks the owner-4 flow: scripts.ts:34-42. Add the affirm, show moves, why and other-move steps, as Student B has at scripts.ts:11-33.
3. Demo mode is not marked and not locked: no replay banner (Chat.tsx:163 shows only a pill), and the composer accepts free text, photos and palette commands (Chat.tsx:204). Add a banner and a demo-mode lock.
4. Move labels show before the walk and the working move is given away: MovesTree.tsx:102 and scripts.ts:61 ('Write cot as 1 / tan').
5. No student click-to-walk on the moves tree (MovesTree.tsx has no onClick). Add it, since the demo needs the student to walk a move.
6. Student B content does not match SPEC section 10: scripts.ts:56-57 states a false identity (cot²A = 1 − tan²A), scripts.ts:60 offers cosec², and there is no legal dead end. Rewrite to 1 + tan²A = sec²A with one legal dead end.
7. Live contract mismatches on the path the client now uses: SSE envelope (server.js:64-69 versus httpBrain.ts:21), palette forceSkill dropped (server.js:179; httpBrain.ts:38 sends it), 'hinglish' not 'hi' (server.js:165, 175, 179), watchdog 120 s versus 90 s (server.js:146), and answer guard on `say` only (server.js:239-241). Test a live turn end to end before the demo.
8. Demo photo is a generated SVG with hard-coded bands: attemptPhoto.ts:9-24 and scripts.ts:8. Use a real photo or make the band check a plausibility test (PhotoCard.tsx:18; tools.js:41-43 sets confidence to 'high' always).
9. Rich artefacts: plot, unit_circle, morph and small_example are missing (tools.js:8-28), and the tree has one fork level. Do not promise them in the demo.
10. Residual colour and tilt drift: Shell.tsx:13-17, Landing.tsx:111-117, Problems.tsx:106, motion.ts:69-70, data/problems.ts:4-12, sessionState.ts:4 and 16 (cyan fill), ui.tsx:43-46 (Saucy tilt on every Button), pages.css:288-289 (composer border and radius).
