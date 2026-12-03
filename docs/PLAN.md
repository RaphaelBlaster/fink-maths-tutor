# PLAN v3: scaffold first, plugin second, then record

Deadline: **Fri 4 Dec 2026, 12:00 IST** (last pushed commit). Start of build: about 01:15 IST.
Builder's decisions (final): the scaffold (whole app, no tutor plugin) comes first; the brain is Claude Code
headless (see ARCHITECTURE.md); the tutor plugin is designed afterwards with its own EGM review.
R-blocks (recording, README, video, freeze) never move. When behind, cut from the cut list.

## Phases

| Phase | Window (IST) | Work | Done when |
|---|---|---|---|
| **S0 Scaffold base** | 01:15–01:45 | Monorepo (client, server, shared), zod schemas (SPECS §3–5 + ARCHITECTURE §5 primitives), `Brain` interface, Express + SSE with seq + ring buffer, `/api/health`, `.env.example`, `.gitignore` (runtime/, .env). | `npm run dev` shows the app shell; health reports `brain: scripted`. Pushed. |
| **S1 UI on ScriptedBrain** | 01:45–04:30 | Layout (desktop split, phone strip), design tokens from `design-ref/`, composer (to the reference the builder pastes), `/` palette, photo panel + band + transcription card (confirm/edit/fix line), tutor messages, skill chips, help meter, moves panel (walk → red X → rewind → green), key-clue card, replay banner, every error state. `ScriptedBrain` plays Student A and Student B through all core primitives. | Both scripted students play end to end at 1440 px and 390 px. Tag `s1`. |
| **S2 Claude Code transport** | 02:30–04:30 (parallel with S1, other instance) | `ClaudeCodeBrain` per ARCHITECTURE §3–4: spawn, stream-json parse, MCP forwarder server (all primitive names, pass-through), `/internal/ui` with turn stamping + zod + gate hooks, only-`say`-reaches-student, required-tool hook, watchdog + tree kill + resume, sanitiser, recording to jsonl, `fixture:from`. Tested with a **stub plugin** (`tutor-stub/`: 10-line CLAUDE.md + one skill) on one photo. `ReplayBrain` plays a recording. | Stub plugin turn shows a `say` and a `highlight_line` in the real UI. Tag `s2`. |
| **S1b Generalising primitives** | 04:30–05:30 | `plot`, `unit_circle`, `morph`, `small_example` components + scripted demo of each. | Each renders from a scripted event. (Cut first if late.) |
| — | 05:30–06:30 | Builder rests if possible. Instances may only work on listed next steps with `npm run smoke` green. | |
| **P Plugin (EGM)** | 06:30–09:30 | `/egm:egm-brainstorm` then review on the tutor plugin: CLAUDE.md, skills, tool rules, guard rules, mathjs checks, escalation, the counterexamples in ARCHITECTURE §6 as tests. Build it in `tutor/`. Run on the 6 real photos; `npm run eval:photos`. | Student A and B run live on real photos with the real plugin. |
| **R1 Record** | 09:30–10:00 | Freeze plugin. Record both students live (Sonnet or Opus), save as replay fixtures, record a 30 s live screen clip. | Replay plays both with no Claude Code. Tag `g2`. |
| **R2 README + video** | 10:00–10:50 | README (what it is, the search idea, harness diagram, Claude Code brain + why, replay vs live, setup, credits, terms note). Fresh clone test. Video ≤ 5 min. Upload unlisted; backup as a GitHub release asset. | Link in README works in a private window. |
| **R3 Freeze** | by 11:15 | Final push. 11:15–12:00 for push problems only. | Last commit visible on GitHub. |

## Parallel tracks

- **Track F (Opus):** S1, S1b. Owns `/client`.
- **Track B (Sonnet high, or Opus):** S0, S2, then plugin build in `tutor/`. Owns `/server`, `/shared`, `tutor/`.
- Contract changes go through SPECS.md / ARCHITECTURE.md by Track B, logged in CURRENT_STATE.md.

## Cut list (cut from the top)

1. QR phone pairing
2. S1b generalising primitives beyond `plot`
3. `/` palette (chips stay)
4. Hinglish
5. Motions beyond the five core ones

Never cut: line marked (band or row), only-`say`-to-student, answer guard, both students, quick-student recap,
Student B moves walk, replay default for evaluators, README, video, fresh-clone test.
