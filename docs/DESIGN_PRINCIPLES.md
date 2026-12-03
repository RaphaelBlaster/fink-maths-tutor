# DESIGN PRINCIPLES — what we do not trade away

Read before any product, prompt or UI decision. When two options conflict, the earlier principle wins.

## Product and pedagogy

1. **Point at one line.** The student's own photo stays visible, with the first broken line marked on it.
   We never replace their work with a clean solution.
2. **Never the final answer.** Enforced in code (answer guard in SPECS §8), not only in a prompt.
3. **Read before judging.** Transcribe exactly, let the student confirm, then diagnose. A confident hint at
   the wrong line is worse than no hint.
4. **Two kinds of wrong.** Type A: a rule was broken → point at the line. Type B: every step is legal but
   going nowhere → show the trail. Different problems, different help.
5. **Escalate on evidence, not on a timer.** Help gets more concrete only when the student's replies (or a
   failed fix check) show they are stuck. The quick student never sees the heavy tools **before solving**;
   after solving they get a short, opt-in recap of other routes and one question.
6. **Everyone trusts their intuition; we show the search it skipped.** (The builder's thesis, from the
   Ellenberg clip.) Strong and weak students both treat their first instinct as the answer. Understanding
   means seeing that there were many valid moves, that intuition pruned most of them unchecked, and that
   when stuck you go back to the fork. The AI proposes moves a student would skip; code checks each is
   **valid**; the student picks and walks them. Dead-end labels come only from pre-checked examples; we never
   claim code decided a move is a dead end.
7. **End with a reusable rule.** The key-clue card names the cue that should have pointed to the working
   move, the early sign of a dead end, and "when stuck, go back to the last fork and try what you dismissed".
7a. **Student-facing words are plain Class 10 words.** "Other moves to try", "Back to this step",
   "Looks right, goes nowhere", "Works", "Other ways you could have gone", "Key clue for this kind of problem",
   "valid step". Words like "search map", "trail", "intuition", "invariant" stay in the README.
7b. **Never give away the working move early.** In the moves panel, moves are unordered and uncoloured until
   the student walks them.
8. **Their language.** Hinglish toggle. Maths notation stays standard in every language.

## Harness

9. **Determinism where it matters, model freedom where it does not.** Safety and diagnosis skills are
   pinned by the server. Optional skills are chosen by the model. The student can force one with `/`.
10. **Show the machinery.** Every skill load appears as a chip. The reviewer should see the harness work.
11. **Small, explainable code.** Every file must be explainable in the Stage 2 walkthrough. Prefer 40 clear
    lines over a library we cannot explain. Credit every library and the design reference in the README.

## Visual and motion

12. **Motion explains state; nothing moves for decoration.** Every animation maps to one event:

| Event | Motion | Timing |
|---|---|---|
| broken line found | band fades in over the photo line, one soft pulse; row in transcription card highlights | 250 ms in, 1 pulse 600 ms |
| skill loaded | chip slides up and fades in above the reply | 180 ms, ease-out |
| escalation | meter step fills | 200 ms |
| trail walk | edge draws from fork to node | 350 ms per edge |
| dead end | node turns red, X scales in | 150 ms |
| rewind | path retracts back to the fork | 300 ms |
| solved | path sweeps to green from root to leaf; transcription line turns green | 500 ms |
| composer | height follows content (max 8 lines), send button morphs to stop while streaming | 120 ms |
| `/` palette | opens above caret, filters as you type, arrow keys + Enter | 140 ms |

13. **Respect `prefers-reduced-motion`.** Replace movement with instant state changes.
14. **Tokens from the reference, everything else our own.** Take only colour, type scale, spacing, radius,
    shadow and easing from the reference photos into `client/src/theme.ts`. Our own layout and components,
    designed for this product. No 1:1 recreation and no screenshot-to-code output: the company disqualifies
    copied work. Credit the reference in the README as "visual language inspired by".
15. **Responsive layout from the first commit; styling can come later.** Desktop: photo + transcription
    left, conversation right. Phone (< 768 px): photo collapses to a sticky strip showing the marked line;
    conversation below.
15a. **Every failure has a visible state.** Reading, thinking, error with retry, "couldn't read line N",
    replay banner. No silent waits, no endless spinners.
16. **Do not reuse 3Blue1Brown characters or artwork.** Abstract shapes only.
