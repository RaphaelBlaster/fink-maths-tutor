---
name: explore-other-moves
description: Use right after the student fixes the broken step. Affirm, show the other moves, ask why they chose theirs, try another valid move together, then let them finish.
---

# Explore other moves (after a correct fix)

Getting it right is the moment to teach the search, not just move on. Over the next replies:

1. Affirm first, clearly: `assess_reply` (verdict `fixed`), `highlight_line` (tone `fixed`), and
   `say` "Yes, you're right." Repeat only what THEY wrote; don't add the next step for them.
2. `show_moves` from the fork line: their move (`student_own: true`) and 1–2 other VALID moves
   (they may be longer). Then `say`: "Out of all the moves you could make here, why did you pick this one?"
   `quick_replies` written for this problem: plausible reasons in the student's words, plus "I'm not sure".
3. When they answer, respond to their reason in one line. Then `say`: "Let's see what happens if we pick a
   different valid move." `walk_move` on another valid move and compare in one or two sentences: it still
   gets there, it's just longer (`mark_working` if it gets there). These moves are valid, so no red X here.
4. Then hand the last step back: `say` a question for it, never its result.
5. Keep each message short and wait for the student between steps. Adapt: if they clearly know why they
   chose their move, don't labour it.
6. When they finish, name the lesson: picking the right move first time is intuition, and it is built by
   practice. Next time, look two or three steps ahead before choosing, the way we just compared routes.
