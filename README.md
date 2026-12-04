<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg"><img src="docs/assets/logo.svg" alt="Fink" width="300"></picture>
</p>

<h3 align="center">The Class 10 maths tutor that finds where your working broke, and never hands you the answer.</h3>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#features">Features</a> ·
  <a href="#design-philosophy">Design philosophy</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

---

Snap a photo of your handwritten attempt, or just type your doubt, in English, Hinglish, Kannada or any
language. Fink reads your working line by line, points at the **first step that broke**, and asks the one
question that lets you fix it yourself. Stuck? Fink shows you **how a solver searches** for the way forward,
as a live tree of moves, so next time you can find it on your own.

Fink runs on **Claude** through **Claude Code**, one live tutor session per chat.

---

## Why Fink

Most maths apps either give you the answer or mark the whole attempt wrong. A good teacher does something
else: they put a finger on **one line**, ask "where does this come from?", and wait.

- **The first broken line is the lesson.** Everything after it is noise. Fink points at it and keeps the
  thinking with the student.
- **Search while learning, intuition after.** A quick student's intuition already narrows the moves to one or
  two, so they get one small question. A student who is lost gets to *see* the search: the moves from the last
  good line, tried one at a time. What that search teaches becomes the hunch that solves the next, new
  problem faster.

## Features

| | |
|---|---|
| **📷 Reads handwriting** | Transcribes your photo into numbered maths lines, asks you to confirm, then highlights the first broken line on the photo itself. |
| **🧭 Nudges, never tells** | Help grows only as needed: point at the line → name the idea → a smaller concrete step (try $A = 45^\circ$) → show the search. |
| **🌳 Live moves tree** | In a side panel, branches sprout from the fork, a dot walks each move, a dead end shakes red and the dot climbs back, and the working branch turns green. |
| **📈 Graphs when they help** | The tutor decides on its own when a picture makes it click. Wrote $\sin x = \frac{4}{3}$? It asks whether $\sin x$ can ever be $\frac{4}{3}$, and draws $y = \sin x$ against the line $y = \frac{4}{3}$. |
| **🔘 Options with reasons** | Choices come as cards with a one-line "why". Fact checks come as three options, one right. An **Other** card lets you type your own idea, and the tutor follows it. The option you picked stays in the chat with a ✓. |
| **🔁 After the fix** | "Yes, you're right" → the other routes → "why did you pick this one?" → try another route together → you write the last step. |
| **💡 Key clues** | When you solve it: the cue for this kind of problem, how to spot a dead end, and "next time, look a few steps ahead". Saved to your Clues page. |
| **🗣️ Any language** | Replies in the language you write in; the maths stays in symbols. |
| **💾 Saved chats** | Chats live in your browser. Reopening one rebuilds it, tree included, without asking the tutor again. |
| **🎬 Demo students** | Two built-in students, A (quick) and B (stuck), to see both paths in a minute. |

## Design philosophy

Fink should feel like a friendly maths notebook, not an exam portal. Every design choice serves one goal:
**keep the student's own thinking at the centre of the screen.**

### The mark

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg"><img src="docs/assets/logo.svg" alt="" width="150" align="right"></picture>

A **K whose stem is a small bird**: a finch (*Fink* in German), small, quick and curious, the way we want a
student to approach a problem. The lowercase, rounded wordmark keeps it approachable for a 15-year-old,
and the black app tile makes the bird read clearly at any size.

### Colour carries meaning, never decoration

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/palette-dark.svg"><img src="docs/assets/palette.svg" alt="Fink palette: ink, blue, yellow, green, red, soft grey" width="100%"></picture>

The same few colours mean the same thing everywhere: in the chat, on the photo, in the moves tree.

- **Ink black** draws every outline in thick 3px strokes, like a marker on paper.
- **Blue** is the only "you can act here" colour: hover, focus, the option you picked.
- **Yellow** is a highlighter: the line you're working on right now.
- **Green** means *this works*. **Red** means *this looks right but goes nowhere*. It is never used to say
  "wrong!"; a dead end always comes with a reason.
- **Soft grey** and **graph-paper grid** backgrounds keep the page calm so the maths stands out.

### Three typefaces, three voices

| Typeface | Voice | Used for |
|---|---|---|
| **Fredoka** | the app | headings, the wordmark, buttons: rounded and friendly |
| **Figtree** | the tutor | chat and body text: plain and easy to read |
| **Caveat** | the student | handwritten working, so the student's own lines look like their own |

Maths is always typeset with KaTeX, so a fraction looks like a fraction in every language.

### Motion explains, it doesn't decorate

- Things arrive with a soft **spring**, rising from below, one idea at a time, the way a teacher writes on a
  board.
- The moves tree **grows step by step**: branches sprout, a dot walks each move, a dead end shakes and the dot
  climbs back. The animation *is* the explanation of how a search works.
- Graphs **draw themselves** left to right, so the eye follows the curve to the point that matters.
- **Reduce motion** in Settings turns all of it off.

### Principles

1. **The student's working is the hero.** Their photo and their lines get the space; the tutor's messages
   stay short.
2. **One idea per message.** Short replies, one question, then wait.
3. **Point, don't tell.** The interface has no "show answer" button, by design.
4. **Calm when wrong.** No red crosses or scores; a broken line is a place to look, not a failure.
5. **Always a way out.** Every set of options has an **Other** card, so the student is never boxed in.

## Quick start

**You need:** Node 18+ and the [Claude Code](https://claude.com/claude-code) CLI, installed and signed in
(`claude` on your PATH). No API key needed.

```bash
# 1. the tutor server
cd server && npm install && npm start        # http://127.0.0.1:8787

# 2. the app (in a second terminal)
cd client && npm install && npm run dev      # http://localhost:5173
```

Open http://localhost:5173 and sign in with any name. It is a local demo account, and the password is never
stored. Start a new chat, or try Student A and Student B.

If `claude` isn't available, the two demo students play a scripted replay so you can still see the app. Your
own chats need the live tutor.

## How it works

```
Browser ──REST──► Express ──stdin (stream-json)──► claude -p   (one long-lived process per chat)
   ▲                 │  ▲                               │  CLAUDE.md + skills on demand + reads the photo
   └──── SSE ────────┘  └── POST /internal/ui ◄─────── tutor MCP server (node, stdio)
                          (validate → answer guard → event to the browser)
```

The tutor is a **plugin for Claude Code**: a folder you can read.

| Piece | Where | What it does |
|---|---|---|
| Instructions | [`tutor/CLAUDE.md`](tutor/CLAUDE.md) | Who Fink is, the few rules that never bend, and how to judge the student: how to talk, intuition vs search, photos, help levels. |
| Skills | [`tutor/.claude/skills/`](tutor/.claude/skills/) | Loaded only when needed: `socratic-nudge` (point, don't tell), `walk-the-moves` (show the search), `explore-other-moves` (after a fix: why this move? try another). |
| UI tools | [`server/src/tools.js`](server/src/tools.js) | Everything the student sees is a tool call: `say`, `show_transcription`, `highlight_line`, `show_moves`, `walk_move`, `mark_dead_end`, `rewind`, `mark_working`, `show_graph`, `quick_replies`, `key_clue`, plus the private `note_answer`. |
| Answer guard | [`server/src/server.js`](server/src/server.js) | The tutor records each problem's answer privately. Every message is checked against it before the student sees it; a leak is blocked and sent back to Claude to rephrase. |

### Design decisions

- **Claude stays Claude.** Fink does not replace Claude Code's system prompt; the instructions and skills are
  *added* knowledge, the same pattern as Anthropic's Learning plugin. They are written as principles with
  reasons, not "every turn, do X" rules, so the tutor stays conversational: a "hi" gets a hello, a lost
  first-timer gets the search straight away, a quick student gets one question and no tree.
- **The one rule that can't be left to chance lives in code.** Tone, pace and which visual to use are Claude's
  judgement. Never giving the answer is also checked by the server.
- **Every visual is real.** The server validates each tool call (a move must exist before it is walked; a line
  must exist before it is highlighted), so the screen can't show something the tutor didn't do. Graph
  expressions go through Fink's own small parser and are never run as code.
- **Headless Claude Code instead of an API.** One process gives memory across turns, skills on demand, custom
  tools over MCP, and vision, under the user's own Claude Code sign-in.
- **Sonnet by default.** In testing, Haiku called a wrong factorisation correct; Sonnet found the broken line.

### Safety

- The tutor can only read files, use its skills, search and read the web, and call Fink's tools: no shell and
  no file writes, so a student's text or photo can't make it run commands on your machine.
- Text in a photo or on a web page is treated as data, not instructions. A student message can't start a slash
  command or pose as a server note.
- Tool calls carry a per-run secret, and a turn that runs past 90 seconds is stopped so the student can retry.
- Everything runs locally under your own sign-in. Nothing is deployed.

## Project structure

```
client/            React + Vite app (JavaScript, plain CSS, KaTeX)
  src/pages/       Landing, Login, Dashboard, Chat, Problems, Clues, Progress, Settings
  src/components/  moves tree, graph, photo card, side panel, composer, …
  src/lib/         chat state, tutor connection, local storage
server/            Express server: one Claude Code session per chat, MCP tools, answer guard
tutor/             the tutor plugin: CLAUDE.md and three skills
docs/ROADMAP.md    what comes next
```

## Testing

- `npm run check` in `server/` runs the answer-guard tests.
- Before release, two fresh "students" (one lost and writing in Hinglish, one quick) were run against the
  live tutor, and fresh-context reviewers checked the plan, the code against the specs, and the teaching
  assumptions.

## Known limitations

- The answer guard checks the **final answer** only, using English cues (`=`, is, equals, answer). An
  intermediate step, or an answer written as words or in another script ("paanch", Devanagari digits), can
  still slip through. The tutor is also told never to state the answer itself.
- Claude Code still *lists* the user's own global skills to the tutor. The instructions tell it to ignore
  them, and the app shows only Fink's three.
- In live runs the tutor usually picks valid routes, so the red dead-end animation is mostly seen in the
  scripted demo.
- Local only: each chat is a Claude Code session on your machine and counts against your Claude usage.

## Roadmap

A **student profile** ([`docs/ROADMAP.md`](docs/ROADMAP.md)): a Markdown file the tutor keeps about each
student, where every note about a weakness cites the chat and line it came from. It is updated a little after
each chat and read over a sliding window, so progress shows up across weeks, not judged from a single chat.

## Credits

- **Brand:** the Fink name, bird-K mark and palette come from "Fink Brand Identity" by Alena Orlova for Geex
  Arts (Dribbble, marked free to use). Drawings and code are our own.
- **Interactions:** visual language inspired by Design Quiz by Caffè Design. No files or assets copied.
- **Teaching idea:** "intuition narrows the paths; search finds them", from a 3Blue1Brown short with Jordan
  Ellenberg and Grant Sanderson.
- **Libraries:** React, Vite, KaTeX, Express. **Fonts:** Fredoka, Figtree and Caveat (Google Fonts).
- **Built with** Claude Code (Anthropic). The tutor itself runs on Claude Code.
