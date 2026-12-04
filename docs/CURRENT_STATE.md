# CURRENT STATE: update at the end of every work block

Every agent: read this first, then PLAN.md, ARCHITECTURE.md, SPECS.md, DESIGN_PRINCIPLES.md. Before you stop,
rewrite **Now**, **Next** and **Open issues** for your track, add one log line, and commit (only if
`npm run smoke` passes). Keep this file under 100 lines.

## Now
- Phase: **built and tested live**; preparing the submission (repo, README, video).
- App: hero → login → dashboard → chat; live Claude Code tutor per chat; moves tree in a side panel; history
  restore; collapsible sidebar. Tutor rules relaxed to judgement; the answer guard is the only hard server rule.

## Decisions made (do not reopen without the builder)
- Brain = **Claude Code headless** on the builder's machine (no API key available). Local only, never deployed.
  `BRAIN=scripted|replay|claude-code`; evaluators default to replay.
- **Scaffold first** (whole app, no tutor plugin), driven by `ScriptedBrain`. **Tutor plugin later**, built with
  its own EGM brainstorm + review; ARCHITECTURE §6 counterexamples become its tests.
- Only the `say` tool reaches the student; raw model text is logged, not shown.
- Gates (zod, answer guard, state locks) run in `/internal/ui` in code; scaffold ships the mechanism with
  pass-through rules.
- Two tracks: F = `/client` (Opus), B = `/server`, `/shared`, `tutor/` (Sonnet high or Opus).
- Reference site: tokens only, own layout and code, credited.
- Teach the search: quick student gets an opt-in recap after solving; confused student walks the moves.
- No MongoDB, no QR unless everything else is done.
- **Design family = Design Quiz (Caffè Design)**: its interactions and colour changes reproduced exactly from
  measured values in `docs/DESIGN_REF.md`; our own code, assets and font (Space Grotesk / Inter); credited.
  Teaching flow, not a quiz flow. Composer is built in the same family (DESIGN_REF "Composer").

- **Brand = Fink** (name, bird-K mark, palette, type feel) from "Fink Brand Identity" by Alena Orlova for Geex Arts
  on Dribbble, marked "Free to use"; credited. Product website (landing → problems → session), not a single page.
  Brand name is one constant (`client/src/components/brand.tsx`).
- Flow: hero → login → dashboard → chat (one option). Routes (hash): `#/` hero · `#/login` (local demo account,
  password never stored) · `#/app` dashboard · `#/app/chat` new chat · `#/app/chat/<id>` · `#/app/chat/demo/student-a|b`
  · `#/app/problems` · `#/app/clues` · `#/app/progress` · `#/app/settings` (avatar menu) · 404.
  Dock: Home · Chat · Problems · Clues · Progress. `#/app/*` needs a profile, else → `#/login?next=`.
- Client builds against `client/src/lib/events.ts`; `ScriptedBrain` runs in the browser until the server exists.

## Next
- Record the video (5 min max) before 12:00 IST, 4 Dec.
- Next stage after submission: the student profile in `docs/NEXT_STAGE.md`.

## Open issues
- User-level skills are still listed to the tutor (Claude Code has no flag to hide them without hiding ours).
- A step (not the final answer) can still be given away in other words; only the final answer is checked.
- A live dead end (red ✕) has been seen only in the scripted demo.

## Log
- 2026-12-03 ~23:00 IST: planning docs v1.
- 2026-12-03 ~23:55 IST: round 2 review; PLAN v2, SPECS v1.1.
- 2026-12-04 ~01:05 IST: Claude Code brain verified by probes; ARCHITECTURE v3.1; PLAN v3 (scaffold → plugin → record).
- 2026-12-04 ~02:35 IST: Design Quiz measured in the builder's browser (all CSS); DESIGN_REF.md written; family chosen.
- 2026-12-04 ~03:30 IST: interaction test page rebuilt from all 134 rules + their script logic; Fink brand chosen;
  `trail/client` (React + Vite + TS) started: design system, motion helpers, base components, event contract.
- 2026-12-04 morning: server + tutor plugin live; round-3 UI fixes; Haiku goldfish review (no sabotage;
  gaps fixed, `docs/consolidated_review_report.md`); tutor relaxed to judgement; progressive tree animations;
  option cards with reasons and an Other card; collapsible sidebar; README and repo.
