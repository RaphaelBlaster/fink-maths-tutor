# DESIGN_REF: interaction family (from Design Quiz by Caffè Design)

Reference: Design Quiz, https://www.caffe.design/quizzone/en (Awwwards Nominee Nov 2026,
https://www.awwwards.com/sites/design-quiz). Measured 4 Dec 2026 ~02:30 IST in the builder's browser by reading
its stylesheets (36 sheets, 260 interaction rules, 47 keyframes, 24 hover, 3 press states).
Everything is plain CSS: no canvas, no Lottie, no GSAP. So every value below is **measured, not guessed**, and
can be reproduced exactly. We write our own code with these values; we do not copy their stylesheet, images,
stickers or font. Credit Caffè Design in the README.

Marks: **M** = measured on their site. **C** = our choice (their site has no such element, or we changed it).

## Tokens
| Token | Value | |
|---|---|---|
| ink | `#000`, text `#1e181b` (grey-600) | M |
| paper | `#fff`, soft grey `#e6dfe2` (grey-50) | M |
| blue (hover / active / focus fill) | `#40f` (400 `#4a36ff`, 600 `#3600cb`) | M |
| red ("Looks right, goes nowhere") | `#ff5a62` (dark `#d30f0f`) | M |
| green ("Works") | `#74b81f` | M |
| yellow (current-step band) | `#ffcd4d` | M |
| pink (soft accent, sparingly) | `#ffb2d1` | M |
| outline | `3px solid #000` on every control | M |
| radius | 5 / 10 / 20 / 70 (pill buttons) / 100 px | M |
| spacing | 3 / 6 / 9 / 21 / 39 px | M |
| type | 16/400 body, 18/500, 20/700 headings and buttons | M |
| font | GT Haptik on their site (paid). Use **Space Grotesk** (OFL) or **Inter** (OFL) | C |
| grid paper | 1 px lines, square cells (`--grid-size`); their grid drifts diagonally one cell per 5 s, linear, looped | M |

`--spring` (their single easing for almost everything; overshoots to 1.046 then settles):
```
linear(0,.0018,.0069 1.15%,.026 2.3%,.0637,.1135 5.18%,.2229 7.78%,.5977 15.84%,.7014,.7904,.8641,.9228,
.9676 28.8%,1.0032 31.68%,1.0225,1.0352 36.29%,1.0431 38.88%,1.046 42.05%,1.0448 44.35%,1.0407 47.23%,
1.0118 61.63%,1.0025 69.41%,.9981 80.35%,.9992 99.94%)
```
Durations they use with it: 0.2 s (small transforms), 0.35 s, 0.5 s (buttons), 0.7 s, 1 s (cards).
Colour changes never spring: `background/color 0.15–0.2 s linear`.

## The interactions (exact)
| # | Their interaction | Exact behaviour (M) | Trail use (C) |
|---|---|---|---|
| 1 | **Button hover** | white → blue fill `#40f`, text and icon strokes → white, border → white; `all .5s var(--spring)` | send button, skill chips, "Other moves to try" nodes, palette rows |
| 2 | **Button press** | fill back to white, text grey-600, icon stroke black, `transform: scale(.8) scaleY(.9)` (a squish), released with the same spring | send, photo button, chips, move nodes |
| 3 | **Waiting button** | border turns into a spinning ring: `border 3px transparent`, background `linear-gradient(white,white) padding-box, conic-gradient(from var(--spin-angle), transparent 50%, #40f 50%) border-box`; `--spin-angle` registered with `@property` and animated 0→360deg, 0.8 s linear, infinite; `pointer-events: none` | **tutor is thinking** (send button while a turn runs, before the stop morph) and the composer outline while uploading a photo |
| 4 | **Click star burst** | at the click point, 4 star sprites; base angle random 0–360°, star *i*: angle = base + i·90° ± 10°, distance 50–80 px, scale 1.6–2.0, rotation random 0–360°, delay i·15 ms (read from their script); 0.35 s `cubic-bezier(.25,0,.6,1)`; keyframe: 0% scale 0 → 30% half distance at full scale → 100% full distance, scale 0 | **only** on "Works" (move proved right) and on the student fixing the line. Our own 4-point star SVG, not their sprite |
| 5 | **Enter from below** | `translateY(80px), opacity 0` → `0, 1`; 0.6 s `var(--spring)`, 0.3 s delay, staggered per row | each tutor message, transcription rows, move nodes appearing |
| 6 | **Answer reveal ("answered")** | content box starts as a 6 px dot, grows into a vertical line (0–25%), opens to full width (25–50%), then tilts to its resting angle (60–100%); the heading opens with `clip-path` from a centre slit to full (25–50%) then rotates to `--default-rotate`; a cursor icon pops in, travels to the corner and pops out; leave = same keyframes reversed; speed 0.8 s (their `figmaBoxSpeed: 800`) | **key-clue card** and the **"Other ways you could have gone"** recap. Resting tilt ≤ 2° (C). No cursor icon (C) |
| 7 | **Segmented toggle** | non-active option on hover → blue fill, white text; active option = black pill | English / Hinglish |
| 8 | **Dropdown row hover** | row → blue fill, white text; destructive row → red fill | `/` palette rows; "Start over" row in red |
| 9 | **Card hover** | small decorative star rotates one full turn; card tilts toward the mouse over 1 s | **not used** over the photo (C); allowed on the empty-state upload card only |
| 10 | **Scrub bar** | track grows to 5 px and the thumb fades in while dragging | not used (no video) |
| 11 | **Leaderboard row entering** | = #5 | help meter steps |

## Composer (C: their site has none; built in the same family)
- Box: white, `3px solid #000`, radius 20 px; focus → outline stays black, a 3 px blue inner ring fades in
  (0.15 s linear). Grows to 8 lines then scrolls; height change uses `var(--spring)` 0.35 s.
- Photo button: round 100 px radius, hover #1, press #2. Thumbnail enters with #5 (0.35 s, no delay);
  remove × uses #2.
- Send: pill, hover #1, press #2; while a turn runs → #3 ring; when the stream starts → morphs to a black square
  "stop" (0.2 s spring); back to send at turn end.
- Locked during a turn: text greys to `#e6dfe2`, no shake.
- `/` palette: opens above the caret with #5 at 80 → 12 px travel, 0.2 s spring; rows use #8.

## Trail states mapped to colour changes (the part the builder cares most about)
| Event | Colour / motion |
|---|---|
| `highlight_line` | yellow band slides in (0.25 s spring) then one pulse to 60% opacity and back (0.6 s) |
| `walk_move` step | the node fills blue (#1 timing) as the walk reaches it; edge draws at 350 ms per edge |
| `mark_dead_end` | node fill blue → red `#ff5a62` (0.15 s linear), red × scales in with #2's squish in reverse, then the walk rewinds (0.3 s spring) to the fork, which turns blue again |
| `mark_working` | path fills green `#74b81f` node by node (0.2 s linear each), star burst #4 at the last node |
| `key_clue` | reveal #6 |
| tutor thinking | ring #3 on send |
| reduced motion | all springs → 0.15 s linear; no burst, no tilt, no grid drift |

## Not taken
GT Haptik font, their star/sticker images, pixel lettering, pink outer frame, custom cursors, card tilt over the
photo, grid drift by default (it is on only on the empty upload screen; C).
