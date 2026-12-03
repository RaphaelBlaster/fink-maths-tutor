# Idea brief: "Trail" — a Class 10 maths tutor that points at the broken line

Review target for a project-level brainstorm. Question to answer: **is this plan right or wrong at the
granularity of the whole project**, given the assignment, the deadline, and one builder?

## 1. The assignment (fixed, from the company)

- Company: Seekho (Indian vernacular learning app). Building an AI maths tutor for Class 10 students.
- Released Thu 3 Dec 2026, 2:00 PM IST. **Deadline Fri 4 Dec 2026, 12:00 PM IST.** Plan is being made at
  about 10 PM IST on 3 Dec, so roughly **14 hours** remain, including sleep.
- Input: a student uploads a photo of a maths question and their handwritten attempt.
- Must: a simple, working web prototype (any stack, any model). It must read the handwritten attempt,
  find the step where it went wrong, and guide the student to fix it **without giving away the answer**.
- Must: a demo of two students: (1) one who gets it quickly, (2) one who stays confused. Show how the AI
  handles each.
- Must: one public GitHub repo with working code (no API keys), a README with setup steps and a short note
  on approach, and a demo video (5 min max) linked in the README. Last commit before deadline is reviewed.
- Stated by company: "Be creative and think outside the box. Regular, existing solutions won't work."
- Stated by company: "the way a good teacher points at one line in their notebook. Most AI tools ignore
  the student's attempt and print a perfect solution."
- Stage 2 is an in-person code walkthrough: the builder must explain every decision.
- AI coding tools are allowed. Individual work.

## 2. Builder's constraints and beliefs

- No fine-tuning, no RL, no training. Use a strong hosted frontier model (Claude via API) as-is.
- Belief: frontier models are already trained to work inside an agent harness that reads instruction files
  on demand (like Claude Code skills). So the leverage is in the **harness and the instruction files**,
  not the model.
- Builder will use another Claude Code instance to write most of the code.

## 3. The proposed plan

### 3.1 Stack
- MERN-style: React (Vite) frontend, Node.js + Express backend, a strong LLM provider with vision.
- MongoDB is named in "MERN" but not strictly required; open question.
- API kept RESTful: `POST` for chat turns, uploads, session actions. **Server-Sent Events** for streaming
  tokens and UI events to the browser.

### 3.2 Harness: progressive-disclosure skill files
- The system prompt holds only a short index of available skill files (name + one line each).
- The model has a `read_skill(name)` tool and decides by itself which `.md` file to read before acting,
  the way Claude Code reads a skill before using browser control. This keeps each turn's context small
  and keeps rules from diluting each other.
- The user can also type `/` in the composer to open a skill directory and force a skill.
- The same mechanism governs behaviour and tone (for example: never reveal the final answer; escalate
  when the student stays confused; switch to Hinglish).
- Candidate skills: `diagnose_notebook` (transcribe line by line, find first broken line, classify
  "broken rule" vs "legal but dead-end move"), `socratic_nudge` (one hint aimed at one line, no answer),
  `trail_explorer` (show alternative valid moves, walk dead ends, backtrack), `deep_scaffold`
  (simpler sub-problem with small numbers when confused), `hinglish`, `intuition_card` (end-of-problem
  takeaway).
- Skills also tell the model which UI tools it may call (animations, highlights, trail graph), so the
  model drives the UI through structured events, not only prose.

### 3.3 Pedagogy core: "search with a flashlight"
Inspired by a 3Blue1Brown short with Jordan Ellenberg: intuition is a light bulb that lights some of many
branching trails; sometimes the lit trail dead-ends, sometimes the right move did not look promising.
- At the student's stuck/broken line, show 3–4 legal next moves (moves that keep the equation true).
- Walk the student down 1–2 tempting moves that stay correct but go nowhere (expression grows, loops);
  mark them with a red X; animate backtracking to the fork.
- Then guide them to the move that works; colour the path green/gold when they reach the answer.
- Close with an "intuition card": which cue signals the good move in this problem family, and how to
  notice a dead end early and backtrack.
- Two error modes are kept separate: (A) a rule was broken (sign flip, wrong formula) → point at that line;
  (B) every step is legal but the direction is hopeless → trail explorer.

### 3.4 Photo upload via QR code
- In the desktop chat, a "phone upload" button shows a QR code with a short-lived URL (chat id + temp key).
- Phone opens a mobile page of the same site, opens the camera, compresses, and `POST`s photos.
- Backend stores them in a per-chat staging area and pushes `photo_staged` over SSE; the desktop shows a
  staging tray where the user can add a photo to the chat or leave it.
- Known risk: phone camera access needs HTTPS; local dev over LAN IP is HTTP.

### 3.5 Build order the builder proposed
1. Stage 1: frontend first. Responsive, smooth, beautiful website (people judge a book by its cover).
   Recreate an open-source designer website 1:1 from photos/screenshots, then add micro-interactions:
   composer auto-resize, layout changes, `/` palette transitions, staging tray animations.
2. Stage 2: the harness, skill files, behaviour plugins, QR pipeline.
3. Long-lived planning files (PLAN, SPECS, DESIGN_PRINCIPLES, CURRENT_STATE) so direction does not drift.

## 4. What success looks like
- A reviewer at Seekho clones the repo, follows the README, and sees both demo students work.
- The 5-minute video shows: a real handwritten photo, the exact broken line highlighted on the photo,
  a hint that does not leak the answer, the quick student fixing it, the confused student getting
  escalated help and the trail/backtrack visual, and the skill files being loaded.
- The builder can defend every decision at the Stage 2 walkthrough.

## 5. Open questions for reviewers
1. Is "frontend polish first, harness second" the right order with 14 hours left?
2. Is the progressive-disclosure skill harness worth it for ~6 skills, versus one well-written prompt
   plus a small state machine? Does it actually make the demo better?
3. Is the trail/backtrack visual feasible to generate reliably from an LLM in this time, and is it the
   thing that makes the submission stand out?
4. Is the QR phone upload worth building now?
5. MongoDB or not?
6. What is the single biggest way this plan fails by noon tomorrow?
