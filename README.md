<p align="center">
  <img src="docs/assets/fink-readme-hero.svg" width="100%" alt="Fink">
</p>

<p align="center">
  <img alt="Runs on Claude Code" src="https://img.shields.io/badge/runs_on-Claude_Code-000000?style=flat-square&labelColor=000000&color=4400ff">
  <img alt="Node.js 18 or newer" src="https://img.shields.io/badge/Node.js-18%2B-000000?style=flat-square&logo=nodedotjs&logoColor=ffffff&labelColor=000000&color=4400ff">
  <img alt="React 18" src="https://img.shields.io/badge/React-18-000000?style=flat-square&logo=react&logoColor=ffffff&labelColor=000000&color=4400ff">
  <img alt="Class 10 maths" src="https://img.shields.io/badge/Class_10-maths-000000?style=flat-square&labelColor=000000&color=ffcd4d">
  <img alt="Answer guard tests passing" src="https://img.shields.io/badge/answer_guard-passing-000000?style=flat-square&labelColor=000000&color=74b81f">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#why-fink">Why Fink</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#design">Design</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="#inspiration-and-credits">Credits</a>
</p>

<p align="center">
  <a href="docs/assets/fink-explainer.mp4"><img src="docs/assets/fink-explainer-poster.jpg" width="100%" alt="Watch the Fink explainer video (1 minute 38 seconds)"></a>
</p>

<p align="center"><a href="docs/assets/fink-explainer.mp4">Watch the 98-second explainer</a>, with footage from the real app.</p>

Fink is a Class 10 maths tutor that finds where your working broke, and never hands you the answer. Snap a
photo of your handwritten attempt, or type your doubt in English, Hinglish, Kannada or any language. Fink reads
your working line by line, points at the **first step that broke**, and asks the one question that lets you fix
it yourself. When you're stuck, it shows you **how a solver searches** for the way forward, as a live tree of
moves, so the next problem is one you can find on your own.

It is built on a simple idea: **the first broken line is the lesson.**

## Why Fink

| Capability | What it means |
| --- | --- |
| **Reads handwriting** | Transcribes your photo into numbered maths lines, asks you to confirm, then highlights the first broken line on the photo itself. |
| **Nudges, never tells** | Help grows only as needed: point at the line, name the idea, offer a smaller concrete step (try $A = 45^\circ$), then show the search. |
| **Live moves tree** | Branches sprout from the fork, a dot walks each move, a dead end shakes red and the dot climbs back, and the working branch turns green. |
| **Graphs when they help** | The tutor decides when a picture makes it click. Wrote $\sin x = \frac{4}{3}$? It asks whether $\sin x$ can ever be $\frac{4}{3}$ and draws $y = \sin x$ against the line $y = \frac{4}{3}$. |
| **Options with reasons** | Choices come as cards with a one-line reason. Fact checks come as three options, one right. An **Other** card lets you type your own idea. Your pick stays in the chat. |
| **Search, then intuition** | A quick student gets one small question. A lost student sees the search, and learns that the hunch it leaves behind is what solves the next problem faster. |
| **Key clues** | When you solve it: the cue for this kind of problem, how to spot a dead end, and what to look for a few steps ahead. Saved to your Clues page. |
| **Any language** | Replies in the language you write in; the maths stays in symbols. |
| **Saved chats** | Chats live in your browser. Reopening one rebuilds it, tree included, without asking the tutor again. |

## Quick start

**Requirements:** Node.js 18 or newer, and the [Claude Code](https://claude.com/claude-code) CLI installed and
signed in (`claude` on your PATH). No API key is needed.

```bash
# 1. the tutor server
cd server && npm install && npm start        # http://127.0.0.1:8787

# 2. the app, in a second terminal
cd client && npm install && npm run dev      # http://localhost:5173
```

Open http://localhost:5173 and sign in with any name. It is a local demo account, and the password is never
stored. Start a new chat, or try the two demo students: **A** (quick) and **B** (stuck).

If `claude` isn't available, the demo students play a scripted replay so the app can still be seen. Your own
chats need the live tutor.

## How it works

```mermaid
flowchart LR
    A[Browser app] -- REST --> B[Express server]
    B -- SSE events --> A
    B -- stream-json --> C[Claude Code session<br/>one per chat]
    C -- reads --> D[Tutor plugin<br/>CLAUDE.md + skills]
    C -- tool calls --> E[Tutor MCP server]
    E -- validate, answer guard --> B
```

Every chat is one long-lived headless Claude Code session. The tutor is a **plugin for Claude Code**, a folder
you can read:

| Piece | Where | What it does |
| --- | --- | --- |
| Instructions | [`tutor/CLAUDE.md`](tutor/CLAUDE.md) | Who Fink is, the few rules that never bend, and how to read the student. |
| Skills | [`tutor/.claude/skills/`](tutor/.claude/skills/) | Loaded when needed: `socratic-nudge`, `walk-the-moves`, `explore-other-moves`. |
| UI tools | [`server/src/tools.js`](server/src/tools.js) | Everything the student sees is a validated tool call: messages, transcription, highlights, the moves tree, graphs, options and key clues. |
| Answer guard | [`server/src/server.js`](server/src/server.js) | The tutor records each answer privately; every message is checked against it before the student sees it. A leak is blocked and rephrased. |

### Principles

- **Claude stays Claude.** The plugin adds teaching knowledge on top of Claude Code's own behaviour instead of
  replacing it, so the tutor stays conversational and keeps its own judgement about tone, pace and visuals.
- **The rule that can't be left to chance lives in code.** Never giving the answer is checked by the server.
- **Every visual is real.** A move must exist before it is walked and a line before it is highlighted, so the
  screen never shows something the tutor didn't do. Graph expressions are parsed, never run as code.

### Security

- The tutor can read files, use its skills, search and read the web, and call Fink's tools. It has no shell and
  no file writes, so a student's text or photo can't run commands on your machine.
- Text in a photo or on a web page is treated as data, not instructions.
- Tool calls carry a per-run secret, and a turn that runs past 90 seconds is stopped.
- Everything runs locally under your own Claude Code sign-in.

## Design

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/palette-dark.svg"><img src="docs/assets/palette.svg" alt="Fink palette: ink, blue, yellow, green, red, soft grey" width="100%"></picture>

| Element | Choice |
| --- | --- |
| **Colour** | Each colour has one meaning everywhere: blue for action, yellow for the current step, green for *this works*, red for *this goes nowhere*. Red is never used to say "wrong". |
| **Type** | Fredoka for headings, Figtree for the tutor's words, Caveat for the student's handwriting. Maths is set in KaTeX. |
| **Surface** | White graph paper and thick ink outlines, like a maths notebook. |
| **Motion** | Spring entrances, a tree that grows step by step, graphs that draw themselves. Reduce motion in Settings turns it off. |

## Project structure

```
client/            React + Vite app (JavaScript, plain CSS, KaTeX)
server/            Express server: one Claude Code session per chat, MCP tools, answer guard
tutor/             the tutor plugin: CLAUDE.md and three skills
docs/              roadmap and README assets
```

## Development

```bash
cd server && npm run check     # answer guard tests
cd client && npm run build     # production build of the app
```

## Known limitations

- The answer guard checks the final answer only, using English cues. An intermediate step, or an answer
  written as words or in another script, can still slip through; the tutor is also instructed never to state it.
- Claude Code still lists the user's own global skills to the tutor; the instructions tell it to ignore them.
- Local only: each chat is a Claude Code session on your machine and counts against your Claude usage.

## Roadmap

A **student profile** ([`docs/ROADMAP.md`](docs/ROADMAP.md)): a Markdown file the tutor keeps about each
student, where every note about a weakness cites the chat and line it came from, updated after each chat and
read over a sliding window so progress shows up across weeks.

## Inspiration and credits

Design references, linked so their influence is clear. No files, images or code were copied from any of them.

| Source | What it inspired | Link |
| --- | --- | --- |
| **Fink Brand Identity** by Alena Orlova for Geex Arts | The Fink name, the bird-K mark (redrawn as SVG) and the palette direction. Marked free to use on Dribbble. | [dribbble.com/shots/27937993-Fink-Brand-Identity](https://dribbble.com/shots/27937993-Fink-Brand-Identity) |
| **Design Quiz** by Caffè Design | The interaction language: thick outlines, spring motion, card behaviour. Measured by eye, not copied. | [caffe.design/quizzone](https://www.caffe.design/quizzone/en) · [Awwwards](https://www.awwwards.com/sites/design-quiz) |
| **3Blue1Brown**, Jordan Ellenberg with Grant Sanderson | The teaching idea: intuition narrows the paths, search finds them. | [youtube.com/@3blue1brown](https://www.youtube.com/@3blue1brown) |
| **Fredoka, Figtree, Caveat** | Typefaces, via Google Fonts (SIL Open Font License). | [Fredoka](https://fonts.google.com/specimen/Fredoka) · [Figtree](https://fonts.google.com/specimen/Figtree) · [Caveat](https://fonts.google.com/specimen/Caveat) |
| **React, Vite, KaTeX, Express** | Libraries the app is built on. | [react.dev](https://react.dev) · [vite.dev](https://vite.dev) · [katex.org](https://katex.org) · [expressjs.com](https://expressjs.com) |
| **Claude Code** by Anthropic | The tutor runs on it, and it was used to build Fink. | [claude.com/claude-code](https://claude.com/claude-code) |
