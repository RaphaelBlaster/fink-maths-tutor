// Quick check of the answer guard: node guard-check.mjs
import { leaksAnswer } from './src/tools.js';

const cases = [
  ['So x = 2.', true], ['the value is 2!', true], ['x = 2', true], ['$x = 2$', true],
  ['= 2.5', false], ['= 2/5', false], ['= 24', false], ['line 2 is good', false],
  ['so the roots are 2 and 3', true], ['$\\tan^2 A = 2$', false], ['tan²A = 2', false], ['so sin A = 2', false],
];
let bad = 0;
for (const [text, leak] of cases) if (!!leaksAnswer(text, ['2']) !== leak) { bad++; console.log('WRONG:', text); }
console.log(bad ? `${bad} wrong` : 'answer guard: all cases ok');
process.exit(bad ? 1 : 0);
