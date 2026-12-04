import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Tex } from './ui';
import { burst } from '../lib/motion';
import { motionOff } from '../lib/store';
import type { MoveFill, MovesView } from '../lib/sessionState';

// One branch's animation state. Nodes are numbered 0 (the move's label) .. n-1 (its last step).
type Anim = {
  drawn: number;   // how many nodes have been reached
  going: number;   // edge the dot is travelling down right now (-1 = none); edge k leads into node k
  cur: number;     // node the cursor sits on (-1 = the fork at the top)
  fill: MoveFill;  // colour shown so far (lags the real one until its animation plays)
  back: boolean;   // walked, found a dead end and came back: shown faded
};
type Box = { x: number; t: number; b: number }; // a node's centre x, top and bottom inside the tree
type Dot = { id: number; from?: Box; to?: Box; ms: number; up: boolean };

const STEP = 650;   // ms to travel one edge going down
const CLIMB = 220;  // ms per edge going back up

/** A branching tree that plays like a search: the branches sprout from the fork, a dot travels down a
    branch one edge at a time and each step lands as the dot reaches it, a dead end shakes and turns red,
    the dot climbs back to the fork, and a branch that works turns green from top to bottom.
    Every change is queued, so animations play one after another even when events arrive together. */
export function MovesTree({ view }: { view: MovesView }) {
  const recap = view.mode === 'recap';
  const [anim, setAnim] = useState<Anim[]>(() => view.moves.map((mv) => {
    const seen = recap || mv.walkId > 0 || mv.edge || mv.fill !== 'none';
    return { drawn: seen ? mv.move.steps.length + 1 : 0, going: -1, cur: -1, fill: mv.fill, back: mv.fill === 'red' && !mv.edge };
  }));
  const [active, setActive] = useState(-1);
  const [caption, setCaption] = useState(recap ? '' : 'From this line, these are the moves you could make.');
  const [pulse, setPulse] = useState(0);
  const [dot, setDot] = useState<Dot | null>(null);
  const [geo, setGeo] = useState<{ root?: Box; nodes: Record<string, Box> }>({ nodes: {} });
  const geoRef = useRef(geo); geoRef.current = geo;
  const prev = useRef(view);
  const tree = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, h: 0 }); // a tree wider than the panel is shrunk to fit (down to 60%)
  const timers = useRef<number[]>([]);
  const queue = useRef<{ ms: number; fn: () => void }[]>([]);
  const busy = useRef(false);
  const last = useRef('');
  useEffect(() => () => { timers.current.forEach(clearTimeout); queue.current = []; }, []);

  const patch = (i: number, p: Partial<Anim>) => setAnim((a) => a.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const at = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, motionOff() ? 0 : ms)); };
  const pump = () => {
    if (busy.current) return;
    const t = queue.current.shift(); if (!t) return;
    busy.current = true; t.fn();
    at(t.ms, () => { busy.current = false; pump(); });
  };
  const run = (ms: number, fn: () => void) => { queue.current.push({ ms, fn }); pump(); };
  const box = (i: number, k: number) => (k < 0 ? geoRef.current.root : geoRef.current.nodes[`${i}:${k}`]);
  const travel = (i: number, k: number, up: boolean, ms: number) =>
    setDot({ id: Math.random(), from: box(i, k - 1), to: box(i, k), ms, up });

  // each change in the view (one tutor event) becomes a queued animation
  useEffect(() => {
    const before = prev.current; prev.current = view;
    view.moves.forEach((mv, i) => {
      const p = before.moves[i]; if (!p) return;
      const n = mv.move.steps.length + 1;
      if (mv.walkId !== p.walkId && mv.walkId > 0) run(n * STEP + 250, () => { // walk: the dot travels node by node
        setActive(i); setCaption(`Trying: ${mv.move.label}`);
        if (!recap) patch(i, { drawn: 0, cur: -1 });
        for (let k = 0; k < n; k++) {
          at(k * STEP, () => { travel(i, k, false, STEP); patch(i, { going: k }); });
          at((k + 1) * STEP, () => patch(i, recap ? { cur: k, going: -1 } : { drawn: k + 1, cur: k, going: -1 }));
        }
      });
      if (p.fill !== 'red' && mv.fill === 'red') run(n * 120 + 1100, () => { // dead end: red runs down, the leaf shakes
        setActive(i); patch(i, { fill: 'red', drawn: n, cur: n - 1 });
        setCaption(`Dead end${mv.reason ? `: ${mv.reason.replace(/^Looks right, goes nowhere:?\s*/i, '')}` : ''}`);
      });
      if (p.edge && !mv.edge) run(n * CLIMB + 500, () => { // rewind: the dot climbs back to the fork
        setActive(i); setCaption('Back to the fork. What else could we try?');
        for (let k = n - 1; k >= 0; k--) {
          at((n - 1 - k) * CLIMB, () => { travel(i, k, true, CLIMB); patch(i, { cur: k - 1 }); });
        }
        at(n * CLIMB, () => { setPulse((x) => x + 1); patch(i, { back: true }); setDot(null); });
      });
      if (p.fill !== 'green' && mv.fill === 'green') run(n * 200 + 700, () => { // works: green from top to bottom, then a burst
        setActive(i); patch(i, { fill: 'green', drawn: n, cur: n - 1, back: false }); setCaption(`This one works: ${mv.move.label}`);
        at(n * 200 + 200, () => {
          const el = tree.current?.querySelector<HTMLElement>(`[data-nid="${i}:${n - 1}"]`)?.getBoundingClientRect();
          if (el && !motionOff()) burst(el.left + el.width / 2, el.top + el.height / 2);
        });
      });
    });
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  // keep the node under the cursor in view inside the panel
  const cur = active >= 0 ? anim[active]?.cur : -2;
  useEffect(() => {
    if (cur === -2) return;
    const el = tree.current?.querySelector<HTMLElement>(cur < 0 ? '[data-nid="root"]' : `[data-nid="${active}:${cur}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: motionOff() ? 'auto' : 'smooth' });
  }, [active, cur]);

  // measure where every node really is (offset* ignores animation transforms)
  const measure = useCallback(() => {
    const el = tree.current; if (!el) return;
    const nodes: Record<string, Box> = {}; let root: Box | undefined;
    el.querySelectorAll<HTMLElement>('[data-nid]').forEach((n) => {
      // add up offsets until we reach the tree: a faded column can become the offsetParent
      let x = 0, y = 0;
      for (let p: HTMLElement | null = n; p && p !== el; p = p.offsetParent as HTMLElement | null) { x += p.offsetLeft; y += p.offsetTop; }
      const b = { x: x + n.offsetWidth / 2, t: y, b: y + n.offsetHeight };
      if (n.dataset.nid === 'root') root = b; else nodes[n.dataset.nid!] = b;
    });
    const sig = JSON.stringify([root, nodes]);
    if (sig !== last.current) { last.current = sig; setGeo({ root, nodes }); }
    const w = wrap.current?.clientWidth ?? 0;
    const scale = w && el.offsetWidth > w ? Math.max(0.6, w / el.offsetWidth) : 1, h = Math.round(el.offsetHeight * scale);
    setFit((f) => (Math.abs(f.scale - scale) < 0.005 && f.h === h ? f : { scale, h }));
  }, []);
  useLayoutEffect(measure);
  useEffect(() => {
    const el = tree.current; if (!el || !('ResizeObserver' in window)) return;
    const ro = new ResizeObserver(measure); ro.observe(el); if (wrap.current) ro.observe(wrap.current); el.querySelectorAll('[data-nid]').forEach((n) => ro.observe(n));
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure, anim, view.moves.length]);

  const edge = (a?: Box, b?: Box) => { if (!a || !b) return ''; const d = (b.t - a.b) / 2; return `M${a.x} ${a.b} C${a.x} ${a.b + d} ${b.x} ${b.t - d} ${b.x} ${b.t}`; };

  return (
    <div className="moves">
      <div className="moves-head">
        <h3 className="moves-title">{recap ? 'Other ways you could have gone' : view.title}</h3>
        {view.rewinds > 0 && <span key={view.rewinds} className="tag-flash">Back to this step</span>}
      </div>
      {caption && <p key={caption} className="tree-cap" aria-live="polite">{caption}</p>}
      <div className="tree-wrap" ref={wrap} style={fit.scale < 1 ? { height: fit.h, overflowX: fit.scale > 0.6 ? 'hidden' : 'auto' } : undefined}>
      <div className="tree" ref={tree} style={fit.scale < 1 ? { transform: `scale(${fit.scale})`, transformOrigin: 'top left' } : undefined}>
        <svg className="tree-svg" aria-hidden>
          {view.moves.map((mv, i) => {
            const a = anim[i], n = mv.move.steps.length + 1;
            return (
              <g key={mv.move.id} className={`br f-${a.fill} ${a.back ? 'back' : ''}`} style={{ ['--b' as string]: i }}>
                {Array.from({ length: n }, (_, k) => {
                  const d = edge(k === 0 ? geo.root : geo.nodes[`${i}:${k - 1}`], geo.nodes[`${i}:${k}`]);
                  if (!d) return null;
                  return (
                    <g key={k}>
                      <path d={d} className={`edge-base ${k === 0 ? 'sprout' : 'later'}`} />
                      {(a.drawn > k || a.going === k) && (
                        <path d={d} pathLength={1} className="edge on" style={{ animationDuration: `${STEP}ms` }} />
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
          {dot && <Traveller key={dot.id} d={edge(dot.from, dot.to)} ms={dot.ms} up={dot.up} />}
        </svg>
        <div className="tn root pop" data-nid="root">
          <Tex tex={view.rootLatex} />
          {pulse > 0 && <span key={pulse} className="pulse-ring" aria-hidden />}
        </div>
        <div className="cols">
          {view.moves.map((mv, i) => {
            const a = anim[i], S = mv.move.steps.length, done = a.drawn >= S + 1;
            const cls = (k: number) => {
              const lit = a.drawn >= k + 1;
              return `tn ${lit ? 'lit' : 'idle'} ${lit && a.fill === 'red' ? 'red' : ''} ${lit && a.fill === 'green' ? 'green' : ''} ${active === i && a.cur === k ? 'cur' : ''}`;
            };
            return (
              <div key={mv.move.id} className={`col ${a.back ? 'back' : ''}`} style={{ ['--b' as string]: i }}>
                <div className={`${cls(0)} head sprout ${recap && mv.move.studentOwn ? 'mine' : ''}`} data-nid={`${i}:0`} style={{ ['--i' as string]: 0 }}>
                  {mv.move.studentOwn && <span className="own-tag">{recap ? 'Your route' : 'Your move'}</span>}
                  <span className="tn-label">{mv.move.label}</span>
                </div>
                {mv.move.steps.map((s, j) => {
                  const k = j + 1;
                  if (a.drawn < k + 1) return <div key={`g${k}`} className="tn ghost" data-nid={`${i}:${k}`} style={{ ['--i' as string]: k }}>?</div>;
                  return (
                    <div key={`s${k}`} className={`${cls(k)} step land ${k === S && a.fill === 'red' ? 'leaf' : ''}`} data-nid={`${i}:${k}`} style={{ ['--i' as string]: k }}>
                      <Tex tex={s} />
                      {k === S && done && a.fill === 'red' && <span className="leaf-x" role="img" aria-label="dead end">✕</span>}
                    </div>
                  );
                })}
                {done && a.fill === 'green' && <span className="leaf-ok">Works</span>}
                {done && a.fill === 'red' && (
                  <p className="tn-note"><b>Looks right, goes nowhere</b>{mv.reason ? ` — ${mv.reason.replace(/^Looks right, goes nowhere:?\s*/i, '')}` : ''}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
      </div>
    </div>
  );
}

/** The cursor: a dot that glides along one edge (down, or back up). */
function Traveller({ d, ms, up }: { d: string; ms: number; up: boolean }) {
  const path = useRef<SVGPathElement>(null);
  const dotEl = useRef<SVGGElement>(null);
  useEffect(() => {
    const p = path.current, g = dotEl.current; if (!p || !g || !d) return;
    const len = p.getTotalLength(), start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = motionOff() ? 1 : Math.min(1, (now - start) / ms);
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // ease in and out
      const pt = p.getPointAtLength(len * (up ? 1 - e : e));
      g.setAttribute('transform', `translate(${pt.x} ${pt.y})`);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [d, ms, up]);
  if (!d) return null;
  return (
    <>
      <path ref={path} d={d} fill="none" stroke="none" />
      <g ref={dotEl} className="traveller"><circle r="11" className="halo" /><circle r="6" /></g>
    </>
  );
}
