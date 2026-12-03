# Reference clip: what it says and what it means for the product

Source: 3Blue1Brown short, Jordan Ellenberg in conversation with Grant Sanderson (53.8 s). Read from the
burned-in subtitles. Below is a close paraphrase, beat by beat, not a verbatim copy.

## What is said (paraphrase)

1. Mathematicians have intuition. In many ways that is very good, but it is also bad.
2. What intuition does: it makes us far more efficient, because it stops us from going down chains of
   reasoning that there is no good reason to look down.
3. We do not understand psychologically how it works, but somehow we know which paths are most promising
   and focus our attention on those.
4. He holds up a recent paper (Ben Green, "On Landau–Siegel zeros", a proof variant that came out of an
   AI-assisted session) and says it used an approach he never would have tried, because it did not look
   like a good idea.
5. So there is real merit in sending out thousands of searchers with **no intuition** who will try anything,
   even things that look silly. Why not?
6. Sanderson: put that way, it is quite reasonable that you would get good results.

Visuals: a light bulb lighting a few of many branching trails; π walking a glowing trail up a mountain.

## The builder's thesis (this is what the product must teach)

**Every student, strong or weak, starts to trust their own intuition as if it were the answer.** The strong
student trusts it because it usually works; the weak student trusts it because it is all they have. Both
stop seeing the paths their intuition quietly threw away.

**Real understanding is understanding the search, not just reaching the answer:**
- there were many valid moves at each line, not one;
- your intuition picked one of them and pruned the rest without checking;
- some pruned paths also work, sometimes better; some lit paths are dead ends;
- when you are stuck, the fix is not "think harder along the same path", it is: go back to the fork and
  try what you dismissed.

So the tutor does not only fix the broken line. It **shows the student the shape of the search** around
their line, so that next time they can search on purpose.

## How this maps onto the tutor

| Clip idea | In the product |
|---|---|
| Intuition chose a path | The handwritten attempt is the path the student's intuition chose. |
| Intuition is good | Fast student: one nudge at the broken line and they fix it. We say so. |
| Intuition is also bad | **Both** students then see the search map around their line: the moves they never considered, which work, which dead-end. The fast student gets a short map; the confused student walks it. |
| Thousands of searchers with no intuition | The AI proposes many next moves from the stuck line, including ones that look pointless. |
| Trying anything, safely | mathjs keeps only moves that are mathematically valid. The LLM proposes; code verifies. |
| Focus on promising paths | The student picks a move, walks it; dead ends get a red X and a rewind to the fork. |
| Learn when to trust intuition | End card: the cue that should have pointed to the working move, the early sign of a dead end, and "when stuck, go back to the fork". |

README / Stage 2 line: **"Everyone trusts their intuition. We show students the search their intuition
skipped: the AI brings the breadth, code checks that every move is valid, and the student learns to search
on purpose."** (Code checks validity, not "dead end"; dead-end labels in the demo are pre-checked examples.
Say this plainly at Stage 2.)

Do not reuse 3Blue1Brown's characters or artwork. Credit the clip as inspiration in the README.
