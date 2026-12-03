# Round 2 brief: two claims by the builder, to be judged right or wrong

Context files (read them):
- Assignment, constraints and full plan: `idea_brief.md` (same folder)
- Round 1 review outcome: `concepts_brief.md` (same folder)
- Technical contract: `docs/SPECS.md`; current plan: `docs/PLAN.md`; principles: `docs/DESIGN_PRINCIPLES.md`
- Reference clip and the builder's thesis: `docs/VIDEO_TRANSCRIPT.md`

Time now: about 23:30 IST, Thu 3 Dec 2026. Deadline: 12:00 IST, Fri 4 Dec 2026 (last pushed commit).
One builder, directing one or two Claude Code instances that write most of the code.

## Claim 1: build the frontend first

Round 1's three reviewers all said: build the core (photo → transcription → broken line marked → first hint)
first, and make design a time-boxed pass afterwards. The builder disagrees and wants frontend first.

The builder's argument, in its strongest form:
- Evaluators "judge a book by its cover". The first things they see are the README screenshot and the first
  30 seconds of the demo video. Many submissions will be a working but plain chat wrapper; a polished,
  responsive, animated interface separates this one before anyone tests the logic.
- The core is mostly the vision model's own capability plus two prompts. It is comparatively quick to wire.
- Design quality needs iteration (compare screenshots, adjust spacing, tune motion). Iteration compresses
  badly at the end of a deadline; logic bugs are easier to fix late than an interface that looks unfinished.
- The frontend can be built against the fixed contract in `docs/SPECS.md` with recorded mock events, so it
  does not need the backend to exist.
- The frontend recreates the visual language of an open-source designer site from screenshots (own code,
  credited), then adds micro-interactions (composer resize, `/` palette, skill chips, highlight band,
  trail animations).

Question: **Is frontend-first right or wrong here?** If wrong, say exactly what fails. If right, say under
what conditions it stays safe. If a third option removes the conflict, name it.

## Claim 2: the product should teach the process of search, for both students

From `docs/VIDEO_TRANSCRIPT.md`: every student, strong or weak, starts treating their intuition as the
answer. Real understanding is understanding the search: there were many valid moves at each line; intuition
pruned most without checking; some pruned paths work; some lit paths dead-end; when stuck, go back to the
fork and try what you dismissed. So **both** students (the quick one too) should see the search map around
their line after fixing it, not only the confused student. The AI proposes many moves; mathjs verifies them;
the student walks them.

Question: **Is this the right pedagogical centre for this assignment, and does showing the search to the
quick student help or hurt?** Is it buildable reliably by noon?

## What the builder wants from you

1. A plain verdict on each claim: right, wrong, or right with conditions.
2. The strongest counter-argument to the builder, and whether it survives.
3. Concrete, specific changes that make the chosen plan **as robust as possible**: what must be true at
   each checkpoint, what to fake safely with fixtures, what fails silently, what to test, fallbacks.
