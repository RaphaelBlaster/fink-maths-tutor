/** Plain-text version of each demo student's lines (used for the fake notebook photo). */
export const attemptText: Record<'student-a' | 'student-b', string[]> = {
  'student-a': ['x² − 5x + 6 = 0', 'x² − 2x − 3x + 6 = 0', 'x(x − 2) − 3(x + 2) = 0', '(x − 3)(x + 2) = 0', 'x = 3, x = −2'],
  'student-b': ['(1 + tan²A) ÷ (1 + cot²A)', '= (1 + 4) ÷ (1 + cot²A)', 'cot²A = 1 − tan²A = −3', '= 5 ÷ (1 − 3)', '= −5/2'],
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Draws a 1000x1300 SVG that looks like a phone photo of a ruled notebook page; line i sits at y = (0.19 + 0.15 i) * 1300. */
export function attemptPhoto(lines: string[]): string {
  const ruled = Array.from({ length: 24 }, (_, i) => `<line x1="0" x2="1000" y1="${120 + i * 50}" y2="${120 + i * 50}" stroke="#b9d3ea" stroke-width="2" opacity=".6"/>`).join('');
  const text = lines.map((l, i) => {
    const y = (0.19 + 0.15 * i) * 1300;
    const rot = ((i * 7) % 5 - 2) * 0.7; // deterministic small tilt, within about ±1.5°
    const dx = ((i * 13) % 7) * 4;
    return `<text x="${130 + dx}" y="${y}" transform="rotate(${rot} 500 ${y})" font-family="Caveat, 'Segoe Print', cursive" font-size="64" fill="#1b2a6b">${esc(l)}</text>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1300" width="1000" height="1300">
<defs><radialGradient id="v" cx="50%" cy="50%" r="75%"><stop offset="60%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".28"/></radialGradient></defs>
<rect width="1000" height="1300" fill="#fbf8ef"/>${ruled}
<line x1="100" x2="100" y1="0" y2="1300" stroke="#e0606a" stroke-width="3"/>${text}
<rect width="1000" height="1300" fill="url(#v)"/></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
