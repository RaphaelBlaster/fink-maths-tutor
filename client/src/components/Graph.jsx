import { useMemo } from 'react';
import { RichText } from './ui';

/** Turns "x^2 - 5x + 6" or "sin x" into a function of x. Only numbers, x, pi, + - * / ^ ( ) and
    sin cos tan sqrt abs log are understood; anything else returns null. Nothing is evaluated as code. */
export function parseExpr(src, degrees) {
  const toks = String(src).match(/\d+(?:\.\d+)?|x|pi|sin|cos|tan|sqrt|abs|log|[-+*/^()]/g) || [];
  let i = 0;
  const peek = () => toks[i];
  const take = () => toks[i++];
  const rad = degrees ? Math.PI / 180 : 1;
  const FN = { sin: (v) => Math.sin(v * rad), cos: (v) => Math.cos(v * rad), tan: (v) => Math.tan(v * rad), sqrt: Math.sqrt, abs: Math.abs, log: Math.log10 };
  const startsValue = (t) => t !== undefined && (/^[\d.]/.test(t) || t === 'x' || t === 'pi' || t === '(' || t in FN);

  const primary = () => {
    const t = take();
    if (t === undefined) throw new Error('end');
    if (/^[\d.]/.test(t)) { const n = Number(t); return () => n; }
    if (t === 'x') return (x) => x;
    if (t === 'pi') return () => Math.PI;
    if (t === '(') { const e = expr(); if (take() !== ')') throw new Error(')'); return e; }
    if (t in FN) { const f = FN[t], arg = unary(); return (x) => f(arg(x)); } // "sin x" and "sin(x)"
    throw new Error(t);
  };
  const power = () => { const b = primary(); if (peek() === '^') { take(); const p = unary(); return (x) => b(x) ** p(x); } return b; };
  const unary = () => { if (peek() === '-') { take(); const u = unary(); return (x) => -u(x); } if (peek() === '+') take(); return power(); };
  const term = () => {
    let a = unary();
    for (;;) {
      const t = peek();
      if (t === '*' || t === '/') { take(); const b = unary(), l = a; a = t === '*' ? (x) => l(x) * b(x) : (x) => l(x) / b(x); }
      else if (startsValue(t)) { const b = unary(), l = a; a = (x) => l(x) * b(x); } // 5x, 2(x+1)
      else return a;
    }
  };
  const expr = () => {
    let a = term();
    while (peek() === '+' || peek() === '-') { const op = take(), b = term(), l = a; a = op === '+' ? (x) => l(x) + b(x) : (x) => l(x) - b(x); }
    return a;
  };
  try { const f = expr(); return i === toks.length ? f : null; } catch { return null; }
}

/** A "nice" tick step for a range: 1, 2 or 5 times a power of ten (90° steps for degree graphs). */
const niceStep = (span, degrees) => {
  if (degrees && span >= 180) return 90;
  const raw = span / 6, p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw);
};

const COLORS = ['var(--cyan)', 'var(--green)', '#e0457b'];
const W = 520, H = 300, PAD = 34;

/** A graph card in the chat: axes, the curves drawing themselves left to right, then any horizontal lines. */
export function Graph({ g }) {
  const plot = useMemo(() => {
    const fns = g.functions.map((f) => ({ ...f, fn: parseExpr(f.expr, g.degrees) })).filter((f) => f.fn);
    const N = 300, xs = Array.from({ length: N + 1 }, (_, k) => g.xMin + ((g.xMax - g.xMin) * k) / N);
    const samples = fns.map((f) => xs.map((x) => { const y = f.fn(x); return Number.isFinite(y) ? y : NaN; }));
    // y range: given, or from the curves (ignoring huge spikes like tan near 90°), plus the horizontal lines
    let ys = samples.flat().filter((y) => Number.isFinite(y) && Math.abs(y) < 1e3).concat(g.lines.map((l) => l.y), [0]);
    let yMin = g.yMin ?? Math.min(...ys), yMax = g.yMax ?? Math.max(...ys);
    if (yMax - yMin < 1e-9) { yMin -= 1; yMax += 1; }
    if (g.yMin == null || g.yMax == null) { const m = (yMax - yMin) * 0.12; if (g.yMin == null) yMin -= m; if (g.yMax == null) yMax += m; }
    const sx = (x) => PAD + ((x - g.xMin) / (g.xMax - g.xMin)) * (W - 2 * PAD);
    const sy = (y) => H - PAD - ((y - yMin) / (yMax - yMin)) * (H - 2 * PAD);
    const paths = samples.map((ys2) => {
      let d = '', pen = false;
      ys2.forEach((y, k) => {
        const off = !Number.isFinite(y) || y < yMin - (yMax - yMin) || y > yMax + (yMax - yMin);
        if (off) { pen = false; return; }
        d += `${pen ? 'L' : 'M'}${sx(xs[k]).toFixed(1)} ${sy(y).toFixed(1)}`; pen = true;
      });
      return d;
    });
    const xStep = niceStep(g.xMax - g.xMin, g.degrees), yStep = niceStep(yMax - yMin, false);
    const ticks = (lo, hi, s) => { const out = []; for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) out.push(+v.toFixed(6)); return out; };
    return { fns, paths, sx, sy, yMin, yMax, xt: ticks(g.xMin, g.xMax, xStep), yt: ticks(yMin, yMax, yStep) };
  }, [g]);
  const { fns, paths, sx, sy, yMin, yMax, xt, yt } = plot;
  const x0 = g.xMin <= 0 && g.xMax >= 0 ? sx(0) : PAD, y0 = yMin <= 0 && yMax >= 0 ? sy(0) : H - PAD;
  return (
    <figure className="graph enter-up">
      {g.title && <figcaption><RichText text={g.title} /></figcaption>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={g.title || 'graph'}>
        <rect className="g-bg" x={PAD} y={PAD} width={W - 2 * PAD} height={H - 2 * PAD} rx="10" />
        {xt.map((v) => <line key={'gx' + v} className="g-grid" x1={sx(v)} x2={sx(v)} y1={PAD} y2={H - PAD} />)}
        {yt.map((v) => <line key={'gy' + v} className="g-grid" y1={sy(v)} y2={sy(v)} x1={PAD} x2={W - PAD} />)}
        <line className="g-axis" x1={PAD} x2={W - PAD} y1={y0} y2={y0} />
        <line className="g-axis" y1={PAD} y2={H - PAD} x1={x0} x2={x0} />
        {xt.map((v) => <text key={'tx' + v} className="g-tick" x={sx(v)} y={Math.min(H - 8, y0 + 16)} textAnchor="middle">{v}{g.degrees ? '°' : ''}</text>)}
        {yt.map((v) => <text key={'ty' + v} className="g-tick" x={Math.max(6, x0 - 6)} y={sy(v) + 4} textAnchor="end">{v}</text>)}
        {g.lines.map((l, k) => (
          <g key={'l' + k} className="g-line" style={{ animationDelay: `${0.4 + fns.length * 0.9}s` }}>
            <line x1={PAD} x2={W - PAD} y1={sy(l.y)} y2={sy(l.y)} />
            <text x={W - PAD - 4} y={sy(l.y) - 6} textAnchor="end">{l.label || `y = ${l.y}`}</text>
          </g>
        ))}
        {paths.map((d, k) => (
          <path key={k} d={d} pathLength="1" className="g-curve" style={{ stroke: COLORS[k], animationDelay: `${0.3 + k * 0.9}s` }} />
        ))}
      </svg>
      <div className="g-legend">
        {fns.map((f, k) => <span key={k}><i style={{ background: COLORS[k] }} /><RichText text={f.label || `$y = ${f.expr}$`} /></span>)}
      </div>
    </figure>
  );
}
