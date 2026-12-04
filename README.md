# Fink: a Class 10 maths tutor that never hands you the answer

A student photographs their handwritten attempt, or just types a doubt, in English, Hinglish, Kannada or
any language. Fink reads the working line by line, finds the **first step that broke**, and asks the one
question that lets the student fix it themselves. If the student is lost, Fink shows them **how a solver
searches**: the moves you could make from the last good line, tried one at a time, with dead ends and the way
back drawn as a live tree. When they get there, it names the lesson: *intuition is this search done fast in
your head, and practice is how you build it. Next time, look two or three steps ahead.*

The tutor is a real **Claude** model running as a headless **Claude Code** session, one per chat. Its
teaching method is a plugin: a short `CLAUDE.md`, three skills, and a set of UI tools.

---

## 1. The idea we started from

Most maths apps either give the answer or mark the whole attempt wrong. A teacher does something better:
they put a finger on **one line** ("where does this come from?") and wait. Two observations shaped Fink:

- **The first broken line is the lesson.** Everything after it is noise. Pointing at it, and never at the
  answer, keeps the thinking with the student.
- **Intuition is a pruned search.** From a 3Blue1Brown conversation between Jordan Ellenberg and Grant
  Sanderson (paraphrased in [`docs/VIDEO_TRANSCRIPT.md`](docs/VIDEO_TRANSCRIPT.md)): a strong student's
  intuition cuts the tree of possible moves down to one or two; a student without that intuition yet has to
  *see* the tree. So a quick student gets one small question, and a stuck student gets the search made visible.

## 2. How the design boiled down to a plugin

The design changed three times, each time after a written review (all in this repo):

1. **First plan** ([`idea_brief.md`](idea_brief.md)): a MERN app calling a hosted model API, with server code
   choosing which instruction file ("skill") to feed the model at each step.
2. **After review** ([`concepts_brief.md`](concepts_brief.md), three independent reviewers): keep the skill
   idea, but move the rules that must never fail (never give the answer) out of the prompt and into code;
   build the core before the polish; give a reviewer without an API key a working path.
3. **The constraint that settled it**: there was **no Anthropic API key**. The strongest vision-capable model
   available was Claude through **Claude Code**, signed in on the builder's own machine. We probed Claude Code
   headless live ([`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) §3) and found it already has everything the
   plan needed:
   - one long-lived process keeps memory across turns (turn 2 in about 2.5 s);
   - project **skills** in `.claude/skills/` load on demand, and the model chose them on its own;
   - a custom **MCP server** gives the model our own tools, so every word and visual it shows is a validated
     tool call;
   - it can **Read** the student's photo directly.

So the "skill harness" we planned to write became Claude Code itself, and the tutor became a **plugin** for
it, a folder you can read:

| Piece | File | Role |
|---|---|---|
| Starter instructions | [`trail/tutor/CLAUDE.md`](trail/tutor/CLAUDE.md) | Who Fink is, the few rules that never bend, and judgement: how to talk, intuition vs search, photos, help levels. |
| Skills (loaded when needed) | [`trail/tutor/.claude/skills/`](trail/tutor/.claude/skills/) | `socratic-nudge` (point, don't tell), `walk-the-moves` (show the search), `explore-other-moves` (after a fix: why this move? try another). |
| Tools | [`trail/server/src/tools.js`](trail/server/src/tools.js) | `say`, `show_transcription`, `highlight_line`, `show_moves`, `walk_move`, `mark_dead_end`, `rewind`, `mark_working`, `key_clue`, `quick_replies`, `show_graph`, and the private `note_answer`. |
| Guard | [`trail/server/src/server.js`](trail/server/src/server.js) | Checks every message the student would see against the problem's answer, which the tutor recorded privately. A leak is rejected and sent back to Claude to rephrase. |

## 3. Why we think it works

- **Claude stays Claude.** We do not replace Claude Code's system prompt. `CLAUDE.md` and the skills are
  *added* knowledge, the same pattern Anthropic's own Learning plugin uses (it adds its instructions at
  session start). An early version was full of "every turn, do X" rules and felt like a form. We rewrote it as
  principles with reasons, and the replies became conversational again: a "hi" gets a hello, a lost
  first-timer gets the search straight away, a quick student gets one small question and no tree.
- **Knowledge arrives when it is needed.** Like a skill for driving a browser, the teaching skills load only
  when the moment calls for them, so the base conversation is not weighed down by every rule at once.
- **The one rule that cannot be left to chance is in code.** The tutor works out the answer privately
  (`note_answer`), and the server blocks any message that gives it away, including phrasings like "the roots
  are 2 and 3". Everything else (tone, pace, which visual to use) is Claude's judgement.
- **Every visual is real.** The tree, the highlight, the graphs and the transcription are tool calls the server validates
  (a move must exist before you walk it; a line must exist before you highlight it), so the UI can't show
  something the tutor didn't do.
- **Tested live, not just scripted.** Examples from live runs: "is it 3 and 4? just confirm" got "check it
  yourself"; "what is the relationship between tan A and cot A?" got three options (one right) and, after the
  pick, "how do you know? try A = 45°"; Student B's photo got a transcription, the broken line highlighted, a
  hint, the tree, and a "why did you pick the reciprocal one?" after the fix.

## 4. The harness

```
Browser ──REST──► Express ──stdin (stream-json)──► claude -p   (one long-lived process per chat)
   ▲                 │  ▲                               │  CLAUDE.md + skills on demand + Read(photo)
   └──── SSE ────────┘  └── POST /internal/ui ◄─────── tutor MCP server (node, stdio, started by claude)
                          (validate → answer guard → SSE event to the browser)
```

The spawn line (each flag verified by a probe):

```
claude -p --input-format stream-json --output-format stream-json --verbose --model sonnet
  --tools "Read,Skill,WebSearch,WebFetch" --allowedTools "Read Skill WebSearch WebFetch mcp__tutor__*" --permission-mode dontAsk
  --setting-sources project --strict-mcp-config --mcp-config <file> --session-id <uuid>
```

- **Why headless Claude Code:** no API key, and it gives memory, skills, tools and vision in one process.
- **Why Sonnet:** in the probes Haiku called a wrong factorisation correct; Sonnet and Opus found the right
  line. Haiku is used only for the one-word startup health check.
- **Safety of the harness:** only Read, Skill, web search/fetch and our tools are allowed (no shell, no file writes, since a
  student's text or photo should never be able to run commands on the laptop); the student's text can't start with a
  slash command or fake a server note; the MCP calls carry a per-run secret; a turn that runs past 90 s is
  stopped and the student can retry.
- **Fallback:** if `claude` isn't available, the two demo students play a scripted replay so the UI can still
  be seen; your own chats need the live tutor.
- **Local only.** This runs on your machine under your own Claude Code sign-in. It is not deployed.

## 5. What a session looks like

1. **Photo:** the tutor reads it and shows the transcription as numbered maths lines, asks you to check it,
   then highlights the first broken line on your photo and asks about it.
2. **Stuck:** help grows step by step: point at the line → name the idea → a smaller concrete step (try
   A = 45°) → walk the moves.
3. **The moves tree** opens in a side panel that stays put while you chat. Branches sprout from the fork, a
   dot walks each move, a dead end shakes red and the dot climbs back, the working branch turns green.
4. **Choices:** when you pick a way forward, each option is a card with a reason; fact checks come as three
   options, one right; an **Other** card lets you type your own idea, and the tutor follows it. The option you tapped stays in the chat with a ✓,
   next to the ones you didn't pick.
5. **After a fix:** "Yes, you're right" → the other moves → "why did you pick this one?" → try another valid
   move together → you write the last step.
6. **Graphs, when they help:** the tutor decides on its own when a picture makes it click. A student who writes
   $\sin x = rac{4}{3}$ is asked whether $\sin x$ can ever be $rac{4}{3}$ and shown $y = \sin x$ with the line
   $y = rac{4}{3}$; the curve draws itself and never reaches it. Expressions are parsed by our own small parser,
   never run as code.
7. **Solved:** a key clue card (the cue for this kind of problem, how to spot a dead end, what to do, and
   "next time, look a few steps ahead"), saved to your Clues page.

Chats are saved in the browser; reopening one rebuilds it, tree included, without asking the tutor again.

## 6. How it was built and checked

Planning and reviews used the Elephant-Goldfish method: fresh-context reviewers who see only the documents,
not the conversation.
[`concepts_brief.md`](concepts_brief.md) (three reviewers on the plan),
[`docs/2026-12-04_DRIFT_REPORT.md`](docs/2026-12-04_DRIFT_REPORT.md) (code vs specs),
[`docs/consolidated_review_report.md`](docs/consolidated_review_report.md) (code review: no sabotage found;
16 findings and what happened to each). Specs, plan and design notes are in [`docs/`](docs/).

## 7. Run it

You need Node 18+ and the [Claude Code](https://claude.com/claude-code) CLI installed and signed in
(`claude` on your PATH).

```bash
cd trail/server && npm install && npm start        # tutor server on http://127.0.0.1:8787
cd trail/client && npm install && npm run dev      # app on http://localhost:5173
```

Open http://localhost:5173 and sign in with any name (a local demo account; the password is never stored).
`npm run check` in `trail/server` runs the answer-guard tests.

| Part | Where |
|---|---|
| Client (React + Vite in JavaScript, plain CSS, KaTeX) | `trail/client/src/` (one feature per file: `pages/`, `components/`, `lib/`) |
| Server (Express, no database) | `trail/server/src/` |
| Tutor plugin | `trail/tutor/` |

## 8. Honest limits

- The guard checks the **final answer** only, with English cues (`=`, is, equals, answer); a step, or an
  answer written as words or in another script ("paanch", Devanagari digits), can still slip through.
- Claude Code still *lists* the user's own global skills to the tutor (there is no flag to hide them without
  hiding ours); the instructions tell it to ignore them, and the UI shows only the tutor's three.
- A live red dead end has been seen in the scripted demo; in live runs the tutor usually picks valid routes.

## 9. Next stage

A per-student profile ([`docs/NEXT_STAGE.md`](docs/NEXT_STAGE.md)): a Markdown file the tutor keeps about each
student, where every claim about a weakness cites the chat and line it came from, nudged a little after each
chat by a fresh-context reviewer, and read over a sliding window to show progress.

## Credits

- **Brand**: the Fink name, bird-K mark and palette come from "Fink Brand Identity" by Alena Orlova for
  Geex Arts (Dribbble, marked free to use). Our own drawings and code.
- **Interactions**: visual language inspired by Design Quiz by Caffè Design (measured notes in
  [`docs/DESIGN_REF.md`](docs/DESIGN_REF.md); no files or assets copied).
- **Teaching idea**: "intuition narrows the paths; search finds them", from a 3Blue1Brown short with Jordan
  Ellenberg and Grant Sanderson.
- **Libraries**: React, Vite, KaTeX, Express. **Fonts**: Fredoka, Figtree and Caveat (Google Fonts).
- **Built with** Claude Code (Anthropic); the tutor itself runs on Claude Code.
