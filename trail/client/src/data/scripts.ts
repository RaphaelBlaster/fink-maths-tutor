import type { Line, Move, TutorEvent } from '../lib/events';
import type { Script, Step, Turn } from '../lib/scriptedBrain';

// Helper: build a turn from [wait, event] pairs; every turn starts with turn_started and ends with turn_done.
const turn = (label: string, ...steps: [number, TutorEvent][]): Turn => ({
  steps: [{ wait: 100, event: { type: 'turn_started', label } }, ...steps.map(([wait, event]): Step => ({ wait, event })), { wait: 200, event: { type: 'turn_done' } }],
});
const ranges: [number, number][] = [[0.10, 0.22], [0.25, 0.37], [0.40, 0.52], [0.55, 0.67], [0.70, 0.82]];
const mkLines = (latex: string[], med: number): Line[] =>
  latex.map((l, i) => ({ index: i, latex: l, yRange: ranges[i], confidence: i === med ? 'med' : 'high' }));
const reading = (n: number): [number, TutorEvent][] =>
  Array.from({ length: n }, (_, i): [number, TutorEvent] => [i === 0 ? 600 : 700, { type: 'progress', label: `Reading line ${i + 1} of ${n}` }]);

/* ---------------- Student A: quick, fixes it after one nudge ---------------- */
const aLines = mkLines(['x^2 - 5x + 6 = 0', 'x^2 - 2x - 3x + 6 = 0', 'x(x - 2) - 3(x + 2) = 0', '(x - 3)(x + 2) = 0', 'x = 3,\\ x = -2'], 3);
const aMoves: Move[] = [
  { id: 'a1', label: 'Split the middle term', steps: ['x^2-2x-3x+6=0', '(x-2)(x-3)=0'], outcome: 'ok', studentOwn: true },
  { id: 'a2', label: 'Quadratic formula', steps: ['x=\\dfrac{5\\pm\\sqrt{25-24}}{2}'], outcome: 'ok' },
  { id: 'a3', label: 'Complete the square', steps: ['\\left(x-\\tfrac52\\right)^2=\\tfrac14'], outcome: 'ok' },
];
export const studentA: Script = {
  id: 'student-a',
  turns: [
    turn('Reading your notebook…', ...reading(5),
      [700, { type: 'show_transcription', lines: aLines }],
      [600, { type: 'say', text: "Here's what I read. Is this what you wrote?" }],
      [200, { type: 'replies', options: ["Yes, that's right", 'Line 4 is wrong'] }]),
    turn('Thinking…',
      [600, { type: 'skill_loaded', name: 'socratic-nudge', title: 'Socratic nudge' }],
      [600, { type: 'highlight_line', index: 2, tone: 'broken' }],
      [300, { type: 'assess_reply', level: 1, verdict: 'stuck' }],
      [700, { type: 'say', text: 'Line 3 is where it slips. Multiply $-3(x + 2)$ back out — do you get the $+6$ you started with?' }],
      [200, { type: 'replies', options: ['Let me multiply it out', 'I get −3x − 6… so?'] }]),
    turn('Checking your fix…',
      [600, { type: 'assess_reply', level: 1, verdict: 'fixed' }],
      [300, { type: 'highlight_line', index: 2, tone: 'fixed' }],
      [700, { type: 'say', text: "Yes — that's the fix. Now both brackets match. Finish it from there: what are the two values of $x$?" }],
      [200, { type: 'replies', options: ['Let me finish it', 'Can you check my last line?'] }]),
    turn('Checking your answer…',
      [700, { type: 'assess_reply', level: 1, verdict: 'solved' }],
      [600, { type: 'say', text: "That's it — and you found the broken step yourself. Want to see the other ways you could have gone?" }],
      [200, { type: 'replies', options: ['Show me other ways', "I'm done"] }]),
    turn('Finding other routes…',
      [600, { type: 'skill_loaded', name: 'explore-other-moves', title: 'Explore other moves' }],
      [700, { type: 'show_moves', mode: 'recap', title: 'Other ways you could have gone', rootLatex: 'x^2 - 5x + 6 = 0', moves: aMoves }],
      [900, { type: 'say', text: 'Here are three valid ways to start from that line. Your route is highlighted. Why did you pick it?' }],
      [200, { type: 'replies', options: ['It was the one I knew', "I'm not sure"] }]),
    turn('Thinking…',
      [600, { type: 'walk_move', id: 'a1' }],
      [1400, { type: 'mark_working', id: 'a1' }],
      [1600, { type: 'say', text: 'Fair. Your route was the shortest here. The formula always works; completing the square is the idea behind it.' }],
      [700, { type: 'key_clue', cue: 'When you split the middle term, check the two brackets match before you factor.', deadEndSignal: "If the brackets don't match, a sign slipped one line earlier.", backtrackNote: 'Go back to the last line you trust and multiply it out.' }]),
  ],
};

/* ---------------- Student B: stuck, walks the moves, gets the key clue ---------------- */
const bLines = mkLines(['\\dfrac{1+\\tan^2 A}{1+\\cot^2 A}', '= \\dfrac{1+4}{1+\\cot^2 A}', '\\cot^2 A = 1 - \\tan^2 A = -3', '= \\dfrac{5}{1-3}', '= -\\dfrac{5}{2}'], 2);
const bMoves: Move[] = [
  { id: 'b1', label: 'The move you first tried: cot² = 1 − tan²', steps: ['\\cot^2 A = 1-4 = -3', '1+\\cot^2 A = -2'], outcome: 'dead' },
  { id: 'b2', label: 'Use 1 + cot² = cosec²', steps: ['= \\dfrac{5}{\\csc^2 A}', '= 5\\sin^2 A', '\\text{now find } \\sin A \\text{ from } \\tan A\\ldots'], outcome: 'ok' },
  { id: 'b3', label: 'Write cot as 1 / tan', steps: ['\\cot A = \\tfrac{1}{2}', '\\cot^2 A = \\tfrac14', '1+\\cot^2 A = \\tfrac54'], outcome: 'ok', studentOwn: true },
];
export const studentB: Script = {
  id: 'student-b',
  turns: [
    turn('Reading your notebook…', ...reading(5),
      [700, { type: 'show_transcription', lines: bLines }],
      [600, { type: 'say', text: "Here's what I read. Is this what you wrote?" }],
      [200, { type: 'replies', options: ['Yes', 'Yes, but line 2 is messy'] }]),
    turn('Thinking…',
      [600, { type: 'skill_loaded', name: 'socratic-nudge', title: 'Socratic nudge' }],
      [600, { type: 'highlight_line', index: 2, tone: 'broken' }],
      [300, { type: 'assess_reply', level: 0, verdict: 'stuck' }],
      [700, { type: 'say', text: 'Look at line 3. Where does $\\cot^2 A = 1 - \\tan^2 A$ come from? Try it with $A = 45^\\circ$.' }],
      [200, { type: 'replies', options: ["I'm not sure", 'I think I made it up'] }]),
    turn('Thinking…',
      [600, { type: 'assess_reply', level: 2, verdict: 'stuck' }],
      [700, { type: 'say', text: "Here's a smaller question: how is $\\cot A$ related to $\\tan A$?" }],
      [200, { type: 'replies', options: ['Are they flipped versions?', "I still don't get it"] }]),
    // 1) affirm, 2) show the tree from that fork, 3) ask why they picked this move
    turn('Checking your answer…',
      [600, { type: 'assess_reply', level: 2, verdict: 'closer' }],
      [700, { type: 'say', text: "Yes, you're right: $\\cot A = \\dfrac{1}{\\tan A}$. Now use it on line 3." }],
      [900, { type: 'show_moves', mode: 'walk', title: 'Other moves to try', rootLatex: '\\dfrac{1+4}{1+\\cot^2 A}', moves: bMoves }],
      [1200, { type: 'say', text: 'Out of all the moves you could make here, why did you pick this one?' }],
      [200, { type: 'replies', options: ['cot and tan are reciprocals', "I'm not sure"] }]),
    // 4) try a different valid move and compare, then 5) continue to the last step
    turn('Walking the moves…',
      [600, { type: 'skill_loaded', name: 'walk-the-moves', title: 'Walk the moves' }],
      [400, { type: 'assess_reply', level: 3, verdict: 'closer' }],
      [700, { type: 'say', text: "Let's see what happens if we pick a different valid move." }],
      [900, { type: 'walk_move', id: 'b2' }],
      [2200, { type: 'say', text: 'That route is valid too, but it is longer and messier: you would still need $\\sin A$.' }],
      [900, { type: 'rewind', id: 'b2' }],
      [1600, { type: 'say', text: 'Now the move you first tried.' }],
      [800, { type: 'walk_move', id: 'b1' }],
      [1800, { type: 'mark_dead_end', id: 'b1', reason: 'A square plus 1 came out negative — that can never happen.' }],
      [900, { type: 'rewind', id: 'b1' }],
      [1200, { type: 'walk_move', id: 'b3' }],
      [1900, { type: 'mark_working', id: 'b3' }],
      [1800, { type: 'say', text: 'This one works. Your turn for the last step: what is $5 \\div \\tfrac54$?' }],
      [200, { type: 'replies', options: ['Let me work it out', 'Can I use a calculator?'] }]),
    turn('Checking your answer…',
      [700, { type: 'assess_reply', level: 3, verdict: 'solved' }],
      [300, { type: 'highlight_line', index: 2, tone: 'fixed' }],
      [600, { type: 'say', text: 'Yes. And notice what got you there — going back to the fork, not pushing on.' }],
      [700, { type: 'key_clue', cue: 'When tan and cot appear together, write cot as 1/tan first.', deadEndSignal: 'If a square plus 1 comes out negative, the step before it is wrong.', backtrackNote: 'Go back to the last line you trust and try a different move.', thinkAhead: 'Spotting cot = 1/tan straight away is intuition, and it comes from practice. Until it does, list the moves, try one, and look two or three steps ahead before you write.' }]),
  ],
};
