# Fink: a Class 10 maths tutor that never hands you the answer

A student photographs their handwritten attempt (or just types a doubt, in any language). Fink reads the
working, finds the **first step that broke**, and guides the student to fix it themselves. When a student is
lost, it shows the *search*: the moves you could make from the last good line, tried one at a time, with dead
ends and the way back drawn as a tree. Once they get there, it names the lesson: intuition is this search done
fast in your head, and practice is how you build it.

The tutor is a live **Claude Code** session running headless, one per chat. It talks to the student only
through a small set of tools (say, show the transcription, highlight a line, draw the moves tree, quick
replies), and the server checks every message against the problem's answer so it can't slip out.

## Run it

You need Node 18+ and the [Claude Code](https://claude.com/claude-code) CLI installed and signed in
(`claude` on your PATH).

```bash
cd trail/server && npm install && npm start        # tutor server on http://127.0.0.1:8787
cd trail/client && npm install && npm run dev      # app on http://localhost:5173
```

Open http://localhost:5173, sign in with any name (a local demo account; the password is never stored), and
start a chat. Without a working `claude` CLI, the two demo students (A: quick, B: stuck) play a scripted
replay instead, and your own chats show an error.

`npm run check` in `trail/server` runs the answer-guard tests.

## How it is built

| Part | Where | What it does |
|------|-------|--------------|
| Tutor instructions | `trail/tutor/CLAUDE.md` | A few rules that never bend, then judgement: how to talk, intuition vs. search, photos, levels. |
| Tutor skills | `trail/tutor/.claude/skills/` | Loaded only when needed: `socratic-nudge`, `walk-the-moves`, `explore-other-moves`. |
| Server | `trail/server/src/server.js` | One long-lived `claude -p` (stream-json) per chat, SSE to the browser, turn timeouts, answer guard. |
| Tools | `trail/server/src/tools.js`, `mcp.js` | A hand-written stdio MCP server; each tool call is validated and becomes a UI event. |
| Client | `trail/client/src/` | React + Vite + TypeScript, plain CSS, KaTeX. Hash routing, chats saved in localStorage. |
| Moves tree | `trail/client/src/components/MovesTree.tsx` | Branches sprout from the fork, a dot walks each move, dead ends shake red and rewind, the working branch turns green. |
| Design notes | `docs/` | Specs, plan, architecture, design reference, review reports. |

The tutor keeps Claude Code's own system prompt; `CLAUDE.md` and the skills are added on top, so Claude stays
conversational and the teaching method is extra knowledge rather than a script.

## What is next (not built)

A per-student profile (`docs/NEXT_STAGE.md`): a Markdown file the tutor keeps about each student, where every
claim about a weakness cites the chat and line it came from, updated a little after each chat and read over a
sliding window to show progress.

## Credits

- **Brand**: the Fink name, bird-K mark and palette come from "Fink Brand Identity" by Alena Orlova for
  Geex Arts (Dribbble, marked free to use). Our own drawings and code.
- **Interactions**: visual language inspired by Design Quiz by Caffè Design (measured notes in
  `docs/DESIGN_REF.md`; no files or assets copied).
- **Teaching idea**: "intuition narrows the paths; search finds them" from a 3Blue1Brown short with Jordan
  Ellenberg and Grant Sanderson (paraphrased in `docs/VIDEO_TRANSCRIPT.md`).
- **Libraries**: React, Vite, TypeScript, KaTeX, Express. **Fonts**: Fredoka, Figtree and Caveat (Google Fonts).
- **Built with** Claude Code (Anthropic). The tutor itself runs on Claude Code.
