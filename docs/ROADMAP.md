# Next stage: a student profile the tutor builds over time (not built yet)

Status: idea, clarified with the builder on 4 Dec 2026. Not yet reviewed by the EGM reviewers.

## The problem

One chat is too little to judge a student, and the tutor that just taught them is a biased judge (it
remembers its own hints). Today every chat starts from zero.

## The idea, in the builder's words

1. **Standing** means understood context: what this student knows, half-knows and keeps getting wrong.
2. Claude keeps a **student file** (`student.md`) for each student. Every claim about a weakness cites where it
   came from (chat, line, what the student wrote), so it can be checked and challenged.
3. When the file and today's chat disagree, nothing overrides anything: today's evidence **nudges** the file.
   The file is a starting guess for the tutor, never a label.
4. A **sliding window** (about a month) over the evidence shows progress: what got fixed, what keeps coming back.

## Weak points to settle before building

- **Labels stick.** A file that says "weak at trig" can make the tutor over-help. Today's chat must be able to
  correct it, and fixed weaknesses must fade out.
- **Who judges.** Writing the file in a fresh context (an EGM-style reviewer that reads only the transcript and
  the old file) avoids the tutor grading its own teaching. It costs one extra small model call per chat.
- **These are minors** (about 15 years old). Decide who can read the file, how the student can see and delete
  it, and keep only learning evidence, nothing personal.
- **Window length.** A month may be too long in board-exam season; evidence could fade gradually instead of a
  hard cut-off.

## Smallest version worth building

After each chat: one Haiku call reads the transcript and the current `student.md`, and returns at most three
cited changes (add, strengthen, fade). At the start of a chat the tutor reads `student.md` as background, the
same way it reads its skills: extra knowledge, not a script.

# Later: watch how the student got there (not built yet)

Status: idea from the builder, 4 Dec 2026. Not reviewed. GLM 5.4's video API not checked yet.

## The problem

A photo shows only where the working ended up. It hides the order: which line came first, where the student
paused, what they wrote and crossed out, which option they almost picked. That order is how they arrived at
the answer, and it is what tells a lucky guess from a real line of reasoning.

## The idea

The student records themselves solving (a phone camera over the page, or the screen while they write). A model
that understands video natively, such as GLM 5.4, follows the working over time and returns a timeline: each
step, when it was written, long pauses, corrections. The tutor reads that timeline as data, the same way it
reads a photo today, and asks about the moment that matters ("you stopped for a while before line 3: what were
you weighing?").

## Weak points to settle before building

- **Privacy.** These are minors on camera. Record only the page, keep video on the device or delete it after the
  timeline is made, and ask before every recording.
- **Cost and speed.** Video is far bigger than a photo. Short clips, low frame rate, and only when the student
  asks for a review of how they solved it.
- **Trust.** The timeline is the model's reading of a video and can be wrong, like a transcription. Show it to the
  student to confirm, as with photo lines.
- **Second model.** The tutor stays on Claude; the video model is a separate reader whose output is data, never
  instructions.
