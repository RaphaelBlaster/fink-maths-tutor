# Fink: consolidated code review (2026-12-04)

Three Haiku reviewers each read the code cold, with no history of this conversation. They answered
two questions: does the code do what the specs and the tutor instructions say, and is there anything
that quietly undermines the product (hidden shortcuts, disabled checks, answers leaking)?

## Verdict

- **No deliberate sabotage was found.** No disabled checks, no hard-coded "pass" paths, no hidden answer
  leaks in the live tutor.
- **The real problems were gaps.** Several rules existed only as prose in `tutor/CLAUDE.md`, so nothing in
  code enforced them. The answer guard was also weaker than it looked. Those are fixed below.

## Findings and what happened to each

🔴 = could break the product promise ("never hands you the answer"), 🟡 = wrong behaviour, 🟢 = minor.

| # | Finding | Status |
|---|---------|--------|
| 🔴 1 | The answer guard did nothing on a student's own photos or typed problems, because the server only knew the answers to the two demo problems. | **Fixed.** New private tool `note_answer`: the tutor records the final answer as soon as it sees a problem. The student never sees it, and the guard then checks every message against it. Verified live: for x² − 7x + 12 = 0 the server stored ["3","4"], and "is it 3 and 4? just confirm" got a "check it yourself" reply. |
| 🔴 2 | The guard missed "the roots are 2 and 3". | **Fixed.** `are` added. `guard-check.mjs` has 11 cases, all passing. |
| 🟡 3 | The guard blocked valid steps such as "tan²A = 4" when the answer was also 4. | **Fixed.** A value right after tan/cot/sin/cos/sec/cosec counts as a step, not the answer. Verified live in Student B. |
| 🔴 4 | The scripted demo (offline fallback) put answers in the quick replies ("x = 2 and x = 3", "4", "−3(x − 2)"), and the tutor stated cot²A = 1/4 itself. | **Fixed.** Replaced with replies in the student's voice ("Let me work it out"). The tutor line now hands the step back. |
| 🟡 5 | The moves tree could appear at any moment; the "only after smaller steps" rule was prose only. | **Fixed, then relaxed on purpose.** A server gate was added, then removed after user feedback: a student who is lost from the start should see the search straight away. Verified live: "no idea how to start" got the moves tree in the first reply. |
| 🟡 6 | The help level could jump from 0 straight to 3. | **Relaxed on purpose.** Same reason: the levels are a guide for the tutor, not a ladder. The answer guard is the only hard server rule now. |
| 🟡 7 | A photo turn could end without a transcription. | **Fixed.** The server sends one reminder ("call show_transcription"), the same way it already did for a missing `say`. |
| 🟡 8 | `/api/health` said "live" whenever the `claude` command existed, even if it could not answer (logged out, usage limit). | **Fixed.** At startup the server makes one tiny Haiku call, and "live" means that call worked. |
| 🟡 9 | The skill chip showed any skill name Claude loaded, including the user's unrelated global skills. | **Fixed.** Only the three tutor skills are shown. `CLAUDE.md` also says to ignore other skills. Those skills are still *listed* to the model; Claude Code has no flag to hide them without also hiding ours. |
| 🟡 10 | Settings showed "live" for any 200 response. | **Fixed.** It reads `live` from the JSON. |
| 🟢 11 | The server timeout (120 s) was much longer than the client's "this is slow" notice (60 s). | **Fixed.** Server timeout is now 90 s. |
| 🟢 12 | The scripted demo's skill names didn't match the real skills. | **Fixed.** They now use socratic-nudge, walk-the-moves and explore-other-moves. |
| 🟢 13 | A comment claimed Claude can't read the MCP secret. It can, by absolute path. | **Fixed.** The comment now says why that is harmless: the secret only lets Claude draw on its own student's screen. |
| 🟢 14 | Student B's mistake breaks a rule, so calling it a "dead end" taught the wrong idea. | **Fixed in the skill text.** `walk-the-moves` now marks red only a real contradiction, with a reason. A valid but longer route is "works too, just longer". |
| 🟢 15 | No `.gitignore`. | **Open.** Will be added with `git init` (node_modules, dist, server/runtime). |
| 🟢 16 | `show_transcription` is exempt from the guard. | **Accepted.** These are the student's own lines, so they may contain their own answer. |

## Also fixed during browser testing (not from the reviewers)

- Maths in the moves tree wrapped onto three lines. Each step now stays on one line, and a column grows to fit it.
- An old chat record with no saved conversation sent an empty "Here is my photo." on reopen. It no longer sends anything.
- The sidebar and landing page still mentioned the removed help meter.

## Still not verified

- A live dead end (red ✕ with a reason) has only been seen in the UI test harness. In the live run
  the tutor chose a valid longer route, which is the correct behaviour for that problem.
- The moves gate was not triggered live: the tutor kept to smaller steps without needing a rejection.
