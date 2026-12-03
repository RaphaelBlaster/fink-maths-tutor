export type Problem = { id: string; chapter: string; title: string; statement: string; tint: string; solvedRatio: number; demo?: 'student-a' | 'student-b' };

export const problems: Problem[] = [
  { id: 'quadratics', chapter: 'Quadratic Equations', title: 'Factorise and solve', statement: 'Solve $x^2-5x+6=0$ by splitting the middle term.', tint: '#dff8ff', solvedRatio: 70, demo: 'student-a' },
  { id: 'identity', chapter: 'Trigonometry', title: 'Identity with tan A', statement: 'If $\\tan A=2$, find the value of $\\dfrac{1+\\tan^2 A}{1+\\cot^2 A}$.', tint: '#c9f6e6', solvedRatio: 40, demo: 'student-b' },
  { id: 'irrational', chapter: 'Real Numbers', title: 'Prove it is irrational', statement: 'Prove that $\\sqrt{2}$ is irrational. Start by assuming it is rational.', tint: '#fbeee9', solvedRatio: 55 },
  { id: 'ap', chapter: 'Arithmetic Progressions', title: 'Which term is it?', statement: 'Which term of the AP $7, 13, 19, \\ldots$ is $205$? Write the $n$th term first.', tint: '#d4ff4a', solvedRatio: 82 },
  { id: 'similar', chapter: 'Triangles', title: 'Similar triangles', statement: 'In $\\triangle ABC$, $DE \\parallel BC$. If $AE=3$, $EC=5$, $DB=4$, find $AD$.', tint: '#e9e4ff', solvedRatio: 35 },
  { id: 'dice', chapter: 'Probability', title: 'Two dice', statement: 'Two dice are thrown together. Find the probability that the sum is $8$. List the pairs first.', tint: '#fff', solvedRatio: 60 },
  { id: 'tower', chapter: 'Applications of Trigonometry', title: 'Tower and shadow', statement: 'A $30$ m tower casts a shadow $10\\sqrt{3}$ m long. Find the angle of elevation of the sun.', tint: '#dff8ff', solvedRatio: 48 },
  { id: 'linear', chapter: 'Pair of Linear Equations', title: 'Elimination', statement: 'Solve $2x+3y=13$ and $x-y=-1$ by elimination.', tint: '#c9f6e6', solvedRatio: 77 },
  { id: 'tangents', chapter: 'Circles', title: 'Tangents from a point', statement: 'Tangents from an external point are equal. Use this to find $PT$ when $OP=13$, radius $5$.', tint: '#fbeee9', solvedRatio: 52 },
];
