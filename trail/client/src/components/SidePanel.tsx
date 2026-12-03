import { useRef, useState } from 'react';
import { MovesTree } from './MovesTree';
import { PhotoPanel } from './PhotoCard';
import type { Line } from '../lib/events';
import type { MovesView, Tone } from '../lib/sessionState';

export type PanelTab = 'work' | 'moves';

/** Right-hand panel on desktop, bottom sheet on a phone: "Your working" (photo + highlight) and "Moves" (the tree). */
export function SidePanel({ tab, onTab, onClose, photo, line, tone, view, viewId, onZoom }: {
  tab: PanelTab; onTab: (t: PanelTab) => void; onClose: () => void;
  photo?: string; line: Line | null; tone: Tone | null; view: MovesView | null; viewId: number; onZoom: (src: string) => void;
}) {
  const [dy, setDy] = useState(0);
  const start = useRef<number | null>(null);
  const tabs = [photo && { id: 'work' as const, label: 'Your working' }, view && { id: 'moves' as const, label: 'Moves' }].filter(Boolean) as { id: PanelTab; label: string }[];
  return (
    <aside className="side" style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined} aria-label="Working and moves">
      <div className="grip" onPointerDown={(e) => { start.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (start.current !== null) setDy(Math.max(0, e.clientY - start.current)); }}
        onPointerUp={() => { const far = dy > 90; start.current = null; setDy(0); if (far) onClose(); }}><span /></div>
      <div className="side-head">
        <div className="side-tabs" role="tablist">
          {tabs.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => onTab(t.id)}>{t.label}</button>)}
        </div>
        <button className="side-x" aria-label="Close panel" onClick={onClose}>✕</button>
      </div>
      <div className="side-body">
        {photo && <div hidden={tab !== 'work'}><PhotoPanel src={photo} line={line} tone={tone} onOpen={() => onZoom(photo)} /></div>}
        {view && <div hidden={tab !== 'moves'}><MovesTree key={viewId} view={view} /></div>}
      </div>
    </aside>
  );
}
