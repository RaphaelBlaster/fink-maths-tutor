# Design reference shortlist (scouted 4 Dec 2026, ~01:30 IST)

Found by a Haiku scout browsing awwwards.com directly. The Awwwards-mcp repo was read, not installed or run.
Builder picks the base; Track F then writes `DESIGN_REF.md` from it (tokens and interaction behaviour only).

## Recommended combination

| Role | Reference | Link | Take |
|---|---|---|---|
| Base tokens (calm, premium, readable) | Design Education Series (Obys), SOTD Jun 2024 | https://www.awwwards.com/sites/design-education-series-r · live https://des.obys.agency/ | #17191A / #F2F2F2 pair, type, card rhythm; add one accent for "Works" green and one for "goes nowhere" red |
| Moves / graph panel behaviour | Productivity (2021–2026), Nominee Nov 2026 | https://www.awwwards.com/sites/productivity-2021-2026 · live https://xianzhaoduan.com/undergrad-vis/ | chart-state morphing, hover/tap reveal; Instrument Serif / Newsreader + Geist Mono pairing. Ideas only, not its Three.js stack |
| Composer | Prompt Composer (21st.dev) | https://21st.dev/@isaiahbjork/components/prompt-composer | auto-grow, attach by button/paste/drop, `/` menu; listed MIT. Credit if code is used |
| Composer (alt, library) | assistant-ui (MIT, ~13.5k stars) | https://github.com/assistant-ui/assistant-ui | composer primitives + attachments; credit if used |

## Other verified Awwwards references
- Illuminating Radioactivity (SOTD 2020): https://www.awwwards.com/sites/illuminating-radioactivity (live site unconfirmed): warm educational palette on white
- Where Opportunity Takes Root (SOTD Nov 2026): https://www.awwwards.com/sites/where-opportunity-takes-root: single focus accent, step-by-step reveal
- Degrees of Consequence (Nominee Nov 2026): https://www.awwwards.com/sites/degrees-of-consequence: one clear interactive metaphor
- AIProofMe (Nominee Nov 2026): https://www.awwwards.com/sites/aiproofme: minimal data-first tool layout
- CambriLearn (Nominee Nov 2026): https://www.awwwards.com/sites/cambrilearn · live https://cambrilearn.com: accent palette (too young in tone)
- Curious Critters (SOTD 2017): https://www.awwwards.com/sites/curious-critters: dated
- More: https://www.awwwards.com/websites/education/

## Run of awwwards-mcp 1.22.1 (installed locally, ~01:50 IST)

Installed with `--ignore-scripts` in a scratch folder (no install scripts in the package anyway); run over stdio
from a small MCP client; `AWWWARDS_AUTO_UPDATE` unset. 35 tools listed. What worked without a browser:
`search_sites` (tag `culture-education`: 32 sites), `get_site_details`, `create_design_brief`.
What did not: `search_elements` (element corpus empty by design: robots.txt), and every live-page tool
(`export_design_tokens`, `analyze_hover_census`, `record_site_motion`, `capture_live_site`): **need Playwright +
Chromium**, not installed. The brief therefore had palettes but no motion/easing evidence.

New candidates it surfaced (Awwwards-verified):
| Site | Awwwards | Live | Why for Trail |
|---|---|---|---|
| Design Quiz (Caffè Design), Nominee Nov 2026 | https://www.awwwards.com/sites/design-quiz | https://www.caffe.design/quizzone/en | learning built around "challenge, progress and play": question/answer feedback, progress states |
| DeepBook, SOTD + Developer Award, Nov 2026 (score 7.37) | https://www.awwwards.com/sites/deepbook | https://deepbook-v2-wip.webflow.io/ | full design system + motion graphics; product-UI feel |
| Cat Labs, Nominee Nov 2026 | https://www.awwwards.com/sites/cat-labs | https://catlabs.studio/ | creator-product studio, clean tech tone |
| Window to Mars | https://www.awwwards.com/sites/window-to-mars | https://windowtomars.com/ | education + technology |
Jury scores: Obys DES 7.59 (design 7.67, usability 7.46); Where Opportunity 7.26; DeepBook 7.37.

The useful part for Track F is the live-page tooling (tokens → Tailwind map, hover census with durations and
easings, motion filmstrip). That needs `npm i playwright` + `npx playwright install chromium` (~150 MB).

## Design Quiz, measured in the builder's browser (Claude in Chrome, ~02:00 IST)

Method (no Playwright needed): open the live page in the builder's browser, read computed styles of the first
1,500 visible elements, the `:root` CSS variables, `@keyframes` names and transition values. Same output as
the MCP's `export_design_tokens` + hover census. Use this method for any other reference.

**Measured:** white base, black text and 3 px black outlines; grid-paper background; font GT Haptik
(commercial, **not usable**); 16/400 body, 20/700 and 18/500 headings; radius scale 5/10/20/100 px; padding
scale 3/6/9/21/39 px; colours `--blue #40f`, `--red #ff5a62`, `--green #74b81f`, `--yellow #ffcd4d`,
`--pink #ffb2d1`, greys `#e6dfe2 → #1e181b`; one shared **spring easing** used on almost every transition
(0.5–1 s): `linear(0,.0018,.0069 1.15%,.026 2.3%,.0637,.1135 5.18%,.2229 7.78%,.5977 15.84%,.7014,.7904,.8641,.9228,.9676 28.8%,1.0032 31.68%,1.0225,1.0352 36.29%,1.0431 38.88%,1.046 42.05%,1.0448 44.35%,1.0407 47.23%,1.0118 61.63%,1.0025 69.41%,.9981 80.35%,.9992 99.94%)`
(overshoots to ~1.046, then settles); cards tilt with a `--mouse-influence` variable over 1 s; plain CSS
keyframes (enterFromBelow, bubble-float, star-burst, draw, rotate), no GSAP / Three.js / Framer.
**Tone:** loud and playful (stickers, pixel lettering, pink frame, custom cursors). Too loud for Trail as a whole.

**How it is conformed to our spec.** Filter: a borrowed piece must (1) map to one Trail event or state
(DESIGN_PRINCIPLES §12), (2) keep a handwriting photo readable, (3) be tokens or behaviour, never layout or code.

| Take | Where it goes in Trail | Why it passes |
|---|---|---|
| Spring easing curve (exact `linear()` above), at **shorter** durations (200–450 ms, not 0.5–1 s) | chips sliding in, composer grow, moves panel nodes appearing, the green "Works" settle | gives a tactile, alive feel; CSS-only, works with Framer Motion via a CSS transition or `ease` array |
| Faint grid-paper background (1 px lines, low contrast) | the conversation canvas and the moves panel, not over the photo | maths-notebook feel; on-topic for a maths tutor |
| Radius and spacing scales (5/10/20/100; 3/6/9/21/39) | `theme.ts` tokens | a coherent rhythm, nothing visual to copy |
| State accents `#74b81f` green, `#ff5a62` red, `#ffcd4d` yellow (tuned for contrast on white) | "Works", "Looks right, goes nowhere", "current step" highlight band | they map 1:1 to our three states |
| 3 px solid outline as the focus/selected ring | selected move node, focused composer | strong, accessible focus |
| Pill segmented toggle (IT / EN) | English / Hinglish toggle | same control, same job |
| Bottom icon dock (play / trophy / badge) | not used | no matching Trail state |

**Not taken:** GT Haptik (licence), stickers and pixel lettering, pink frame, custom cursors, 1 s durations
(too slow for a tutor turn), card tilt on mouse (distracting over a photo).

## Caveat
Awwwards rewards scroll-storytelling marketing sites. Trail is an app (workspace + conversation + panels), so
use these for tokens, type and motion feel, and take app layout from DESIGN_PRINCIPLES §15.

## Awwwards-mcp (https://github.com/INSANE0777/Awwwards-mcp)
MIT, ~1.1k stars, active (last push 2 Dec 2026), npm `awwwards-mcp` v1.22.1, Node ≥ 22.13. Scrapes public
awwwards.com pages (rate-limited) + a public annual-awards API into a local index; tools for search, compare,
design brief, shortlist, live-site screenshots and audits (those need Playwright + Chromium). No API keys.
Spawns only fixed commands (ffmpeg, node probes). Has an opt-in auto-update (`AWWWARDS_AUTO_UPDATE=1`): leave
it off. Awwwards content is for personal, non-commercial inspiration per its README.
