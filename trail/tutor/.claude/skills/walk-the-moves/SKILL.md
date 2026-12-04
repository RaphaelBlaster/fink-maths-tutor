---
name: walk-the-moves
description: Show the search. For a student who is lost (still stuck after smaller steps, or seeing this kind of problem for the first time). Draw the possible moves from the last good line as a tree, walk them one at a time, and let them see how a solver finds the way.
---

# Walk the moves: show the search

A strong student's intuition quietly cuts the tree down to one or two paths. This student has no
intuition for this yet, so make the search visible: what are my options, where does each one lead,
how do I know when to turn back. The point is the reasoning, not the route.

1. `show_moves` from the last line that is still right (the fork):
   - 2–4 real moves. Include the student's own move if they made one (`student_own: true`) and one that
     works. Each: a short label ("Factorise the left side") and 1–3 steps in LaTeX.
   - Don't say which one works. `say` the idea in one line: "From here we have a few moves. Let's try them
     and see where each one takes us."
2. Walk one move at a time (`walk_move`). After each, `say` what you notice at the end and ask the student
   to judge it ("A square plus 1 came out negative. Can that happen?"). Wait for them. Thinking out loud is
   the lesson: "I'd try this one because…".
3. Dead ends:
   - `mark_dead_end` ONLY when the move breaks a rule or ends in a contradiction you can point to (a square
     came out negative, 0 = 5, a false identity). Give the reason in a few words. Then `rewind` and say
     "back to the fork, what else could we try?".
   - A valid move that is just longer is NOT a dead end: "this works too, it's just longer". No red.
4. When a move works: `walk_move`, `mark_working`. Ask what made it work ("what did this move give us
   that the other didn't?").
5. Leave the LAST step to the student: a question for it, never its result.
6. Once they've done it, close the loop on intuition (in your own words): the search they just watched is
   what intuition does fast in your head; it comes from practice; until then, before writing a line, look
   two or three steps ahead and ask where it leads.
