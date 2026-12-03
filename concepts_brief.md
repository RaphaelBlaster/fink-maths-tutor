# Trail: a Class 10 maths tutor that points at the broken line

* **Author:** Megh Mayur
* **Date:** 2026-12-03
* **Reviewers:** Skeptical Architect (Sonnet), Contrarian/YAGNI Scope (Haiku), Implementation Readiness (Haiku). All three completed.
* **Input:** [idea_brief.md](idea_brief.md), [docs/VIDEO_TRANSCRIPT.md](docs/VIDEO_TRANSCRIPT.md)

## Overview

A web app for Class 10 students. The student uploads a photo of a maths question and their handwritten
attempt. The app reads the handwriting line by line, finds the first line where the reasoning broke, marks
that line on the photo, and asks one question about that line. It never states the final answer. If the
student stays stuck, help escalates step by step: name the rule, then a simpler sub-problem with small
numbers, then a "trail" view showing other valid moves from the stuck line, with dead ends marked and a
rewind to the fork. It ends with a short card on which cue should have pointed to the working move.

Built on a hosted frontier model with no training. Behaviour comes from instruction files ("skills") and
from server code that decides which skill applies at each step.

## Verdict: is the plan right or wrong?

**Right on what to build. Wrong on the order and about half the scope.** All three reviewers reached this
on their own.

- **Right:** pointing at one line; never giving the answer; splitting errors into "rule broken" vs "legal
  but dead end"; the escalation ladder for the confused student; a hosted model with no training; behaviour
  kept in readable `.md` files; REST plus a streaming channel; Hinglish as a vernacular signal. The pedagogy
  is the strongest part. The clip ([transcript](docs/VIDEO_TRANSCRIPT.md)) makes it sharper than the
  Gemini summary did: intuition prunes paths, including good ones, and a searcher with no intuition finds
  them.
- **Wrong:** building the frontend and a 1:1 site recreation first; letting the model decide on its own
  whether to load the "never give the answer" rule; generating the trail with an LLM and no checker; QR
  pairing now; MongoDB; having no path for a reviewer who has no API key.

## Analysis

### 1. Build order is backwards (blocker, 3 of 3 reviewers)
The graded part is "reads handwriting, finds the broken line, does not leak the answer, two students".
A polished shell around a core that has not been tested on real handwriting is the most likely way to
fail by noon. Every reviewer put this first.

*Counter-argument, weighed:* first impressions do matter, and the company said "think outside the box".
That is answered by making the look a time-boxed pass after the core works, or by building the frontend
**in parallel** against a fixed event contract and recorded mock events (see Key Decisions). It is not
answered by doing it first.

### 2. The riskiest piece has no test plan (blocker, 3 of 3)
Vision models misread signs, exponents and digits, and sometimes silently correct the student's error while
reading it. That makes the tutor point at the wrong line with confidence. Fixes the reviewers agreed on:
- Normalise the photo once (EXIF rotation, about 1600 px long edge, JPEG). Send and display the same image.
- Transcribe first with an instruction to copy exactly, not correct. Then diagnose against that transcript.
- Show the transcription to the student as "Is this what you wrote?" with edit. This is a guard and a good
  demo moment.
- Ask for each line's vertical position as a 0–1 range and draw a translucent band over the photo. If the
  range is missing or implausible, highlight the row in the transcription card instead.
- Test on 5–8 real handwritten photos, including a messy one, before building anything else.

### 3. The skill harness: keep the idea, change who controls the critical parts (major, 3 of 3)
All three reviewers said a model-chosen `read_skill` router is risky: an extra round trip per turn, and
the most important rule (never give the answer) becomes probabilistic. Two of three said drop the router;
one said keep it only for optional skills.

*Counter-argument:* the progressive-disclosure harness is the builder's own design thesis, it is easy to
show on video, and it gives a strong Stage 2 story. That is a fair reason to keep it.

**Resolution (hybrid):**
- The **server** decides the state (diagnose, nudge 1, nudge 2, scaffold, trail, solved) and **pins** the
  skill files for that state into the prompt. Safety and diagnosis rules are always loaded. Nothing
  critical depends on the model choosing to read a file.
- The **model** may call `read_skill` for optional skills (Hinglish, trail, intuition card) when it judges
  they apply. This is where the "autonomous read" idea lives.
- The **student** can type `/` to force a skill.
- Every load, whichever way it happens, sends a `skill_loaded` event to the UI, so the harness is visible.
- The answer guard is in **code**: the server holds the final answer, checks every outgoing hint against
  it, and regenerates or falls back to a canned hint if it leaks.

### 4. The trail visual: LLM proposes, code verifies (major, 3 of 3; resolution from the clip)
Reviewers said an LLM-generated move tree will show wrong algebra on video. Two said hand-author it for
one problem. The clip suggests a better split that removes the contradiction: the model is the "searcher
with no intuition" and proposes many moves, and **mathjs checks each one** (evaluate before/after at random
points, or substitute the known root). Invalid moves are dropped before the student sees them. For the demo,
the confused student's trail is still pre-checked and recorded as a fixture, so the video cannot break.
Render it as a simple SVG tree with three animations: walk a branch, red X, rewind to the fork, green path
on success. Cut it at a fixed time if it is not working.

### 5. A reviewer without an API key sees nothing (blocker, 3 of 3)
"No API keys in the repo" means a cloned repo cannot call the model. Ship a **replay mode**: record the
real event streams for Student A and Student B as JSON fixtures; `DEMO_MODE=replay` plays them back with
no key. Live mode reads `ANTHROPIC_API_KEY` from `.env`. Record fixtures as soon as each flow works; they
are also the fallback if the API fails while recording the video.

### 6. Smaller calls
- **MongoDB:** no (3 of 3). In-memory session map; fixtures as JSON files. Say so in the README.
- **QR phone upload:** not now (3 of 3). `<input type="file" accept="image/*" capture="environment">` opens
  the phone camera over plain HTTP. `getUserMedia` is what needs HTTPS, so if QR is built later, the phone
  page uses the file input and the HTTPS problem disappears. Stretch only.
- **SSE:** reviewers split (one said cut, two said keep it small). Keep it: it is about 40 lines in
  Express, shows the skill loads live, and the user specified it. One typed event stream, validated with
  zod; the model never emits free-form UI events.
- **Leak guard vs streaming:** hints are short. Generate the hint fully, check it, then send it as `token`
  chunks. Streaming feel stays; the guard cannot be bypassed.
- **Planning files:** one reviewer said cut to one file. Kept at four short files because the builder is
  directing other agents across a night and a sleep break; drift is a real risk here.

### Ideal final result
A reviewer clones the repo, runs one command, and watches both students in replay mode with no key. With
a key, they upload their own photo. The video shows: the photo with the broken line marked, a question
that does not leak the answer, the quick student fixing it in two turns, the confused student escalating
to a scaffold and the trail (red X, rewind, green path), the skill chips loading, and the end card. Every
piece of code is small enough to explain at Stage 2.

## Goals vs. Non-Goals

* **In-scope goals:** photo upload (file input with camera capture); exact transcription with student
  confirm/edit; first broken line found and marked on the photo; error type A vs B; Socratic nudge with a
  code-enforced answer guard; escalation ladder driven by a server state machine; skill `.md` files with
  pinned, model-chosen and `/`-forced loads, all shown in the UI; trail view with mathjs-checked moves for
  the confused student; end card; Hinglish toggle; replay mode; README; video under 5 minutes.
* **Out-of-scope non-goals (this deadline):** MongoDB or any database; user accounts; QR pairing (stretch
  only); a 1:1 copy of another site's code; general support for every Class 10 topic (two or three problem
  families tested well); voice; deployment.

## Alternatives Weighed

- **Frontend and design recreation first.** Rejected by reviewers: spends the scarcest hours on ungraded
  work before the core is proven. Replaced by a time-boxed design pass after the core works, or a parallel
  frontend built against the event contract with mock events.
- **Fully model-routed `read_skill` for all skills.** Rejected by reviewers: makes the no-answer rule
  probabilistic and adds a round trip. Replaced by the hybrid in Analysis §3.
- **One big system prompt, no skill files.** Rejected by author: rules dilute each other, and the skill
  files are the design thesis and the Stage 2 story.
- **LLM-generated trail with no checking.** Rejected by reviewers: wrong algebra on video. Replaced by
  propose-then-verify with mathjs plus a pre-checked fixture.
- **Hand-authored static trail only.** Considered; kept as the fixture for the demo, but the live path uses
  propose-then-verify so the feature is real, not staged.
- **QR pairing with `getUserMedia` over HTTPS tunnel.** Rejected: 3–4 hours of risk, not graded, hard for a
  reviewer to reproduce.
- **MongoDB (the "M" in MERN).** Rejected: setup step for the reviewer, nothing needs persistence.
- **Plain JSON responses instead of SSE.** Considered (one reviewer). Rejected by author: SSE is small in
  Node and makes skill loads visible.

## Key Decisions & Staging for Next Steps

1. **Core first.** Vertical slice (photo → transcription → broken line marked → first nudge) on real photos
   before any design work. Gate before moving on.
2. **Hybrid harness** as in Analysis §3. Server pins critical skills; the model chooses optional ones; `/`
   forces; every load is shown.
3. **Answer guard in code**, generate-check-then-stream.
4. **Trail = LLM proposes, mathjs verifies**; demo uses a pre-checked fixture.
5. **Replay mode** with recorded fixtures for both students.
6. **No database, no QR** unless every gate is green.
7. **Design from the reference photos is a fixed time box** (about 75 minutes) after the core, or a
   parallel frontend instance working only against `docs/SPECS.md` and mock events. Recreate the visual
   language (colour, type, spacing, motion) with original code and credit the source; do not copy its code,
   since the company disqualifies copied projects.
8. **Open for the builder:** sleep window and whether to run one Claude instance or two (frontend and
   backend in parallel against the same contract).

## Round 2 (about 23:45 IST): frontend first, and teaching the search

Reviewers: Inventive Catalyst (Sonnet), Evaluator's Eye (Haiku), Robustness/Readiness (Haiku). All
completed. Input: [idea_brief_round2.md](idea_brief_round2.md). **This section supersedes round 1 where they differ.**

### Claim 1: "build the frontend first because people judge a book by its cover"
**Verdict (3 of 3): wrong as a sequence, right as a parallel track.** Your goal is right: the README
screenshot and the first 30 seconds of video are judged first, and polish does compress badly at the end.
The one premise that fails is "the core is quick to wire". The core's risk is the vision model reading real
handwriting and placing the line band, and that is only found out on real photos. If it fails, the fixes
(transcript-row fallback, narrower problem set) are cheap only early.

**The resolution that removes the conflict (Sonnet):** two instances at once, connected only by the event
contract. The frontend instance builds the polished UI tonight against recorded event streams; the backend
instance proves the core at the same time. The frontend's mock player *is* the replay mode the evaluator
uses, so polish work also builds the no-key demo path. Conditions all three attached:
1. Lock the contract (SPECS v1.1) before either instance starts.
2. Reference site: tokens only (colour, type, spacing, radius, easing), original code, credited. No 1:1
   recreation; it is a disqualification risk.
3. Replace hand-written mock events with the real recorded stream as soon as G1 produces one.
4. The frontend handles the states mocks never produce: errors, no `turn_done`, dropped SSE, `yRange: null`.
5. If only one instance is available: core first with a 30-minute token pass. Frontend-first with one
   instance puts the unknown behind the known.

**Strongest counter-argument that survives:** your attention is the bottleneck; reviewing two instances
costs more than one. It is a cost, not a refutation. The clock makes the case too: from 23:30 the core
checkpoint only fits before sleep if two instances run in parallel.

### Claim 2: "teach the process of search, to both students"
**Verdict (3 of 3): right as the differentiator, with conditions.** The company's centre stays "point at one
line, never give the answer"; the search is the second layer that makes it outside the box.
- **Quick student:** after the fix, a short opt-in recap, "Other ways you could have gone" (2–3 routes:
  a different factor split, the formula, completing the square), and one question: "Which would you have
  tried first, and why?" No red X, no delay before the green moment.
- **Confused student:** the full map at the TRAIL stage, walked by clicking a move; rewind animated.
- Fixes the docs had wrong: DESIGN_PRINCIPLES #5 contradicted this (amended); mathjs cannot read LaTeX, so
  every expression carries an `expr` field in mathjs syntax; mathjs checks *validity*, not *dead end*, so
  red X labels come only from pre-checked fixtures, and live moves show as "not explored yet"; moves are
  shown unordered so the trail cannot give away the working move; "code checks every step" is reworded to
  "code checks every move is valid".
- Student-facing words are plain: "Other moves to try", "Back to this step", "Looks right, goes nowhere",
  "Works", "Key clue for this kind of problem". "Search map", "trail" and "intuition" stay in the README.
- Student B's problem must have a value to reach (evaluate/simplify at a given angle), not "prove an
  identity", or the answer guard has nothing to guard and "solved" is undefined.

### Robustness changes adopted (from all three)
Golden labels for 6 photos written *before* any model run, plus 2 photos written by someone else;
`npm run eval:photos` prints the G1 table. Forced `tool_choice` on read and diagnose passes; a missing
result is an `error`, never a silent `turn_done`. Answer guard runs over **every** outbound text field,
checks the root set, factored forms, the corrected line and Hindi number words. Demo hints are canned and
checked at build time. Quick student fixes the line by editing it in the transcription card; the server
checks equivalence with mathjs. Replay mode disables upload and free text and shows a banner; fixtures carry
`promptVersion` and the smoke test fails on mismatch; prompts freeze at G2. `npm run smoke` gates every
commit, including overnight. EventSource connects straight to the Express port (the Vite proxy can buffer
SSE). Record the video from replay, plus a 30-second live clip as proof that handwriting is really read.

Long-horizon docs: [docs/PLAN.md](docs/PLAN.md), [docs/SPECS.md](docs/SPECS.md),
[docs/DESIGN_PRINCIPLES.md](docs/DESIGN_PRINCIPLES.md), [docs/CURRENT_STATE.md](docs/CURRENT_STATE.md).
Prompt for the build instance: [MASTER_PROMPT.md](MASTER_PROMPT.md).
