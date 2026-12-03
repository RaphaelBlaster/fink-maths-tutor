import { useEffect, useRef, useState } from 'react';
import { Button, Grid, Notification, Saucy, Seg, go } from '../components/ui';
import { AppIcon, BirdK, Wordmark } from '../components/brand';
import { MovesTree } from '../components/MovesTree';
import { SoundIcon } from '../components/icons';
import { mouse, onFrame } from '../lib/motion';
import { applyMoveEvent, newMovesView, type MovesView } from '../lib/sessionState';
import type { TutorEvent } from '../lib/events';
import { motionOff, profileStore, setSettings, settingsStore, useStore } from '../lib/store';

/* ---------- hero logo: four sticker pieces; layers follow the mouse (strength 50/20/30/40 px) ---------- */
const STRENGTH = [50, 20, 30, 40];
function HeroLogo({ ready }: { ready: boolean }) {
  const layers = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    // per layer: current strength `mi` (0 until the mouse first moves) eased to its target over 1 s, linear
    const st = STRENGTH.map(() => ({ mi: 0, mt: 0, from: [0, 0], to: [-1, -1], t0: 0 }));
    return onFrame((spx, spy, vx, vy, now) => {
      layers.current.forEach((l, i) => {
        if (!l) return;
        const s = st[i], tgt = mouse.moved ? [STRENGTH[i], 1] : [0, 0];
        if (s.to[0] !== tgt[0] || s.to[1] !== tgt[1]) { s.from = [s.mi, s.mt]; s.to = tgt; s.t0 = now; }
        const k = Math.min(1, (now - s.t0) / 1000);
        s.mi = s.from[0] + (s.to[0] - s.from[0]) * k; s.mt = s.from[1] + (s.to[1] - s.from[1]) * k;
        l.style.transform = `translate(${spx * s.mi}px, ${spy * s.mi}px) rotate(${vx * 5e-4 * s.mt}deg) scaleY(${1 - Math.abs(vx / 200000) * s.mt}) scaleX(${1 - Math.abs(vy / 200000) * s.mt})`;
      });
    });
  }, []);
  const ref = (i: number) => (el: HTMLDivElement | null) => { layers.current[i] = el; };
  return (
    <div className={`hero-logo ${ready ? 'ready' : ''}`} role="img" aria-label="fink: snap your attempt, find the broken step">
      <div className="layer" ref={ref(0)}><div className="piece p-top"><Saucy><div className="sticker st-top">snap your attempt</div></Saucy></div></div>
      <div className="layer" ref={ref(1)}><div className="piece p-mark1"><Saucy><div className="badge b-x">✕</div></Saucy></div></div>
      <div className="layer" ref={ref(2)}><div className="piece p-mark2"><Saucy><div className="badge b-ok">✓</div></Saucy></div></div>
      <div className="layer" ref={ref(3)}><div className="piece p-bottom"><Saucy><div className="sticker st-bottom"><span>fink</span><BirdK size={96} /></div></Saucy></div></div>
    </div>
  );
}

/* ---------- live mini moves demo with a canned trail ---------- */
const ROOT = '\\dfrac{\\sin\\theta}{1+\\cos\\theta}+\\dfrac{1+\\cos\\theta}{\\sin\\theta}';
const DEMO_VIEW = () => newMovesView('walk', 'Other moves to try', ROOT, [
  { id: 'm1', label: 'Multiply by the conjugate', steps: ['\\dfrac{\\sin\\theta(1-\\cos\\theta)}{1-\\cos^2\\theta}', '\\dfrac{\\sin\\theta(1-\\cos\\theta)}{\\sin^2\\theta}\\ldots'], outcome: 'dead' },
  { id: 'm2', label: 'Take a common denominator', steps: ['\\dfrac{\\sin^2\\theta+(1+\\cos\\theta)^2}{\\sin\\theta(1+\\cos\\theta)}', '\\text{use } \\sin^2\\theta+\\cos^2\\theta=1'], outcome: 'ok' },
  { id: 'm3', label: 'Try a test angle', steps: ['\\theta=45^\\circ'], outcome: 'unexplored' },
]);
const SCRIPT: [number, TutorEvent][] = [
  [600, { type: 'walk_move', id: 'm1' }], [2400, { type: 'mark_dead_end', id: 'm1', reason: 'each line gets longer, not simpler.' }],
  [3400, { type: 'rewind', id: 'm1' }], [4300, { type: 'walk_move', id: 'm2' }], [6000, { type: 'mark_working', id: 'm2' }],
];
function MovesDemo() {
  const [view, setView] = useState<MovesView>(DEMO_VIEW);
  const [playing, setPlaying] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const play = () => {
    timers.current.forEach(clearTimeout);
    setView(DEMO_VIEW()); setPlaying(true);
    timers.current = SCRIPT.map(([t, e]) => window.setTimeout(() => setView((v) => applyMoveEvent(v, e)), t));
    timers.current.push(window.setTimeout(() => setPlaying(false), 7200));
  };
  return (
    <div className="demo-card">
      <MovesTree view={view} />
      <div className="demo-btn"><Button variant="primary" waiting={playing} onClick={play} label="Play the demo">{playing ? 'Walking…' : 'Play'}</Button></div>
    </div>
  );
}

const Hex = ({ name, icon }: { name: string; icon: string }) => (
  <div className="badge-item earned"><span className="hex" aria-hidden>{icon}</span><b>{name}</b></div>
);

export default function Landing() {
  const profile = useStore(profileStore);
  const settings = useStore(settingsStore);
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setReady(true), 60); return () => clearTimeout(t); }, []);
  const cta = () => go(profile ? '#/app/chat' : '#/login');
  const demo = (s: 'a' | 'b') => go(profile ? `#/app/chat/demo/student-${s}` : `#/login?next=${encodeURIComponent(`#/app/chat/demo/student-${s}`)}`);
  return (
    <div className="landing">
      <header className="site-header">
        <a className="brand-link" href="#/" aria-label="Fink home"><AppIcon size={38} /><Wordmark size={32} /></a>
        <div className="site-right">
          <span className="hide-phone"><Seg small label="Language" value={settings.language === 'english' ? 'EN' : 'HI'} onChange={(v) => setSettings({ language: v === 'EN' ? 'english' : 'hinglish' })} options={[{ value: 'EN', label: 'EN' }, { value: 'HI', label: 'HI' }]} /></span>
          <Button size="round" className="small-round" label={muted ? 'Sound off' : 'Sound on'} onClick={() => setMuted(!muted)}><SoundIcon muted={muted} /></Button>
          {profile ? <Button onClick={() => go('#/app')} label="Open dashboard">Open dashboard</Button> : <Button onClick={() => go('#/login')} label="Sign in">Sign in</Button>}
        </div>
      </header>

      <section className="hero">
        <Grid />
        <div className="hero-inner">
          <HeroLogo ready={ready} />
          <h1>The maths tutor that never hands you the answer.</h1>
          <p className="hero-sub">Snap your working. Fink finds the first broken line, asks the right question, and shows you the moves you skipped.</p>
          <div className="hero-cta">
            <Button variant="primary" onClick={cta} label="Try a problem">Try a problem</Button>
            <Button onClick={() => document.getElementById('how')?.scrollIntoView({ behavior: motionOff() ? 'auto' : 'smooth' })} label="See how it works">See how it works</Button>
          </div>
        </div>
      </section>

      <section id="how" className="land-sec">
        <div className="panel-teal-s">
          <h2 className="sec-title light">How it works</h2>
          <div className="how-grid">
            <Saucy><div className="how-card"><span className="how-n">1</span>
              <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden><path d="M8 20h12l4-7h16l4 7h12v32H8z" fill="#dff8ff" stroke="#0f1a24" strokeWidth="3" strokeLinejoin="round" /><circle cx="32" cy="35" r="9" fill="#fff" stroke="#0f1a24" strokeWidth="3" /></svg>
              <h3>Snap your attempt</h3><p>Take a photo of your handwritten working. No typing out the maths.</p></div></Saucy>
            <Saucy><div className="how-card"><span className="how-n">2</span>
              <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden><rect x="10" y="8" width="44" height="48" rx="6" fill="#fff" stroke="#0f1a24" strokeWidth="3" /><rect x="14" y="26" width="36" height="9" fill="#d4ff4a" /><path d="M18 18h24M18 31h28M18 44h18" stroke="#0f1a24" strokeWidth="3" strokeLinecap="round" /></svg>
              <h3>We mark the first broken line</h3><p>One line, highlighted on your own photo. Not a clean solution that replaces your work.</p></div></Saucy>
            <Saucy><div className="how-card"><span className="how-n">3</span>
              <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden><path d="M8 12h48v30H30l-10 10v-10H8z" fill="#c9f6e6" stroke="#0f1a24" strokeWidth="3" strokeLinejoin="round" /><path d="M26 22q6-6 12 0 0 5-6 7M32 36v1" stroke="#0f1a24" strokeWidth="3" strokeLinecap="round" fill="none" /></svg>
              <h3>You fix it, with questions not answers</h3><p>Small nudges first. More help only if you need it.</p></div></Saucy>
          </div>
        </div>
      </section>

      <section className="land-sec">
        <h2 className="sec-title">Teach the search, not the answer</h2>
        <p className="sec-sub">Most first ideas are fine moves that go nowhere. Watch Fink try them, back up to the fork, and find the one that works.</p>
        <MovesDemo />
      </section>

      <section className="land-sec">
        <h2 className="sec-title">Two kinds of students</h2>
        <div className="two-grid">
          <div className="kind sky"><h3>Quick</h3><p>Spots the slip after one nudge. Then an optional look at <em>Other ways you could have gone</em>.</p>
            <Button onClick={() => demo('a')} label="Watch Student A">Watch Student A</Button></div>
          <div className="kind fresh"><h3>Stuck</h3><p>Fink gives smaller and smaller steps, walks the moves with them, and they take away a key clue.</p>
            <Button onClick={() => demo('b')} label="Watch Student B">Watch Student B</Button></div>
        </div>
      </section>

      <section className="land-sec">
        <div className="panel-fresh">
          <div className="notif-stack">
            <Notification title="New key clue" body="When tan and cot appear together, write cot as 1/tan first." />
            <Notification title="Badge earned" body="Sign detective: you found a sign slip yourself." time="2m" />
            <Notification title="Back to this step" body="Try the move you skipped." time="1h" />
          </div>
          <div><h2 className="sec-title">Clues and badges that stick</h2>
            <div className="badges"><Hex name="Sign detective" icon="±" /><Hex name="Back-tracker" icon="↩" /><Hex name="Identity checker" icon="=" /></div></div>
        </div>
      </section>

      <section className="land-sec">
        <div className="cta-band"><h2>Ready to find your first broken line?</h2>
          <Button variant="dark" onClick={cta} label="Try a problem">Try a problem</Button></div>
      </section>

      <footer className="site-footer">
        <p>Interactions inspired by Design Quiz by Caffè Design · Brand from Fink Brand Identity by Alena Orlova for Geex Arts (free to use)</p>
      </footer>
    </div>
  );
}
