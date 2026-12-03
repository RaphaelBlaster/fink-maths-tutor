import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import katex from 'katex';
import { AppIcon } from './brand';
import 'katex/dist/katex.min.css';
import { easeIn, elasticOut, mouse, reducedMotion, tween } from '../lib/motion';

/* ---------- Saucy: lift with a hard drop shadow and a small random tilt on hover, squash on press.
   Formula from the reference: translateY(-max(0,dy)) scale(1+min(0,dy/99.5)) rotate(dy/8*dir);
   hover → dy 10, press → dy -10 (elastic, 1 s); leave → 0 (ease-in, 0.2 s). ---------- */
export function Saucy({ children, flood = '#0f1a24', inline, className = '' }: { children: ReactNode; flood?: string; inline?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el || reducedMotion) return;
    const s: { dy: number; dir: number; _tid?: number } & Record<string, number | undefined> = { dy: 0, dir: 1 };
    let hover = false, active = false, last = 'initial';
    const paint = () => {
      const dy = s.dy;
      el.style.transform = `translateY(${-Math.max(0, dy)}px) scale(${1 + Math.min(0, dy / 99.5)}) rotate(${(dy / 8) * s.dir}deg)`;
      el.style.filter = Math.max(0, dy) ? `drop-shadow(0 ${Math.max(0, dy)}px 0 ${flood})` : 'none';
    };
    const update = () => {
      const now = active ? 'active' : hover ? 'hover' : 'initial';
      if (now === last) return; last = now;
      if (now === 'hover') { s.dir = Math.random() < 0.5 ? -1 : 1; tween(s, 'dy', 10, 1, elasticOut, paint); }
      else if (now === 'active') tween(s, 'dy', -10, 1, elasticOut, paint);
      else tween(s, 'dy', 0, 0.2, easeIn, paint);
    };
    const enter = (e: PointerEvent) => { if (e.pointerType === 'mouse') { hover = true; update(); } };
    const down = () => { active = true; update(); };
    const leave = () => { hover = false; active = false; update(); };
    const up = () => { active = false; update(); };
    el.addEventListener('pointerenter', enter); el.addEventListener('pointerdown', down);
    el.addEventListener('pointerleave', leave); el.addEventListener('pointerup', up);
    return () => { s._tid = (s._tid ?? 0) + 1; el.removeEventListener('pointerenter', enter); el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerleave', leave); el.removeEventListener('pointerup', up); };
  }, [flood]);
  return <div ref={ref} className={`saucy ${inline ? 'inline' : ''} ${className}`}>{children}</div>;
}

/* ---------- Button ---------- */
type BtnProps = { children: ReactNode; onClick?: () => void; variant?: 'plain' | 'primary' | 'dark'; size?: 'round' | 'small';
  waiting?: boolean; disabled?: boolean; label?: string; type?: 'button' | 'submit'; className?: string; flood?: string };
export function Button({ children, onClick, variant = 'plain', size, waiting, disabled, label, type = 'button', className = '', flood }: BtnProps) {
  return (
    <div className={`btn ${variant !== 'plain' ? variant : ''} ${size ?? ''} ${waiting ? 'waiting' : ''} ${className}`} aria-disabled={disabled || undefined}>
      <Saucy flood={flood}>
        <button type={type} className="btn-inner" onClick={onClick} aria-label={label} disabled={disabled} aria-busy={waiting || undefined}>{children}</button>
      </Saucy>
    </div>
  );
}

/* ---------- Segmented toggle ---------- */
export function Seg<T extends string>({ value, options, onChange, small, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; small?: boolean; label: string }) {
  return (
    <div className={`seg ${small ? 'small' : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={o.value === value} className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/* ---------- Grid paper: zooms while the mouse is held ---------- */
export function Grid({ small, faded }: { small?: boolean; faded?: boolean }) {
  const [down, setDown] = useState(false);
  useEffect(() => {
    const d = () => { mouse.down = true; setDown(true); }, u = () => { mouse.down = false; setDown(false); };
    addEventListener('mousedown', d); addEventListener('mouseup', u); addEventListener('blur', u);
    return () => { removeEventListener('mousedown', d); removeEventListener('mouseup', u); removeEventListener('blur', u); };
  }, []);
  return <div className={`grid ${down ? 'down' : ''} ${small ? 'small' : ''} ${faded ? 'faded' : ''}`} aria-hidden />;
}

/* ---------- Maths: KaTeX, never throws ---------- */
export function Tex({ tex, display }: { tex: string; display?: boolean }) {
  const html = katex.renderToString(tex, { throwOnError: false, displayMode: !!display, strict: false });
  return <span className="tex" dangerouslySetInnerHTML={{ __html: html }} />;
}
/** Text with $...$ maths inside. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(\$[^$]+\$)/g);
  return <>{parts.map((p, i) => (p.startsWith('$') && p.endsWith('$') && p.length > 2 ? <Tex key={i} tex={p.slice(1, -1)} /> : <span key={i}>{p}</span>))}</>;
}

/* ---------- Reveal box: dot → line → card → tilt (0.8 s) ---------- */
export function Reveal({ title, children, tone, width, className = '' }: { title: ReactNode; children: ReactNode; tone?: 'clue' | 'plain'; width?: number; className?: string }) {
  return (
    <div className={`reveal-wrap play ${tone ?? ''} ${className}`} style={width ? ({ '--width': width + 'px' } as React.CSSProperties) : undefined}>
      <div className="reveal">
        <span className="h tl" /><span className="h tr" /><span className="h bl" /><span className="h br" />
        <div className="reveal-body">
          <h2 className="reveal-title">{title}</h2>
          <div className="reveal-content">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function Modal({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const [closing, setClosing] = useState(false);
  const [shown, setShown] = useState(open);
  useLayoutEffect(() => { if (open) { setShown(true); setClosing(false); } else if (shown) { setClosing(true); const t = setTimeout(() => setShown(false), 800); return () => clearTimeout(t); } }, [open]); // eslint-disable-line
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!shown) return null;
  return (
    <div className={`modal ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true">
      <div className="modal-bg" onClick={onClose} />
      <div className={closing ? 'modal-out' : ''}>{children}</div>
    </div>
  );
}

/* ---------- Dock ---------- */
export type DockItem = { id: string; label: string; icon: ReactNode };
export function Dock({ items, active, onPick, visible }: { items: DockItem[]; active: string; onPick: (id: string) => void; visible: boolean }) {
  const [hover, setHover] = useState<string | null>(null);
  return (
    <nav className={`menu-wrap ${visible ? 'visible' : ''}`} aria-label="Main">
      <div className="menu">
        {items.map((it) => (
          <button key={it.id} className={`menu-item ${hover === it.id ? 'hover' : ''} ${active === it.id ? 'active' : ''}`} aria-label={it.label}
            aria-current={active === it.id || undefined}
            onPointerEnter={() => setHover(it.id)} onPointerLeave={() => setHover(null)} onClick={() => onPick(it.id)}>
            {it.icon}<span className="tip">{it.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

/* ---------- Fink-style notification card: "Fink · New key clue · now" ---------- */
export function Notification({ title, body, time = 'now' }: { title: string; body: ReactNode; time?: string }) {
  return (
    <div className="notif">
      <AppIcon size={40} />
      <div>
        <div className="notif-top"><b>Fink</b> · {title} · {time}</div>
        <div className="notif-body">{body}</div>
      </div>
    </div>
  );
}

/** Navigate: routes are just the URL hash (see App.tsx). */
export const go = (hash: string) => { location.hash = hash; };
