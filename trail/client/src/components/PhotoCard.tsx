import { useState } from 'react';
import { Tex } from './ui';
import type { Line } from '../lib/events';
import type { Tone } from '../lib/sessionState';

/** yRange may be fractions (0..1) or percents; return percents. */
const pct = (r: [number, number]): [number, number] => { const k = Math.max(r[0], r[1]) <= 1 ? 100 : 1; return [r[0] * k, r[1] * k]; };

/** The student's photo with a highlight band over the chosen line. Click to see it full screen. */
export function PhotoPanel({ src, line, tone, onOpen }: { src?: string; line: Line | null; tone: Tone | null; onOpen?: () => void }) {
  if (!src) return <div className="photo missing">Your photo isn't saved on this device.</div>;
  const range = line?.yRange ? pct(line.yRange) : null;
  return (
    <div className={`photo ${onOpen ? 'zoomable' : ''}`} onClick={onOpen} role={onOpen ? 'button' : undefined} aria-label={onOpen ? 'View photo full screen' : undefined}>
      <div className="photo-inner">
        <img src={src} alt="Your handwritten attempt" draggable={false} />
        {range && <div key={`${line?.index}-${tone}`} className={`band tone-${tone ?? 'broken'}`} style={{ top: `${range[0]}%`, height: `${range[1] - range[0]}%` }} aria-hidden />}
      </div>
    </div>
  );
}

/** What we read from the photo, numbered, shown in the chat. The row highlight follows the band on the photo.
    Only the latest card has the Yes / Edit buttons. */
export function TranscriptionCard({ lines, highlight, confirmed, running, latest, onConfirm, onEdit }: {
  lines: Line[]; highlight: { index: number; tone: Tone } | null; confirmed: boolean; running: boolean; latest: boolean;
  onConfirm: () => void; onEdit: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<number, string>>({});
  const save = () => {
    const changed = lines.filter((l) => draft[l.index] !== undefined && draft[l.index].trim() && draft[l.index] !== l.latex);
    setEditing(false); setDraft({});
    if (changed.length) onEdit(changed.map((l) => `Line ${l.index + 1} should be: ${draft[l.index]}`).join('; '));
  };
  const hl = latest ? highlight : null;
  return (
    <section className="transcription art enter-up" aria-label="What we read from your photo">
      <ol>
        {lines.map((l, i) => (
          <li key={l.index} className={`trow ${hl?.index === l.index ? `on tone-${hl.tone}` : ''} ${l.crossedOut ? 'crossed' : ''}`} style={{ animationDelay: `${i * 60}ms` }}>
            <span className="tnum">{l.index + 1}</span>
            {editing
              ? <input className="tinput" aria-label={`Line ${l.index + 1}`} value={draft[l.index] ?? l.latex} onChange={(e) => setDraft({ ...draft, [l.index]: e.target.value })} />
              : <span className="tline"><Tex tex={l.latex} /></span>}
            {l.confidence === 'low' && <span className="tlow">Couldn't read this clearly</span>}
            {l.confidence === 'med' && !editing && <span className="tmed" title="We weren't fully sure about this line">check</span>}
          </li>
        ))}
      </ol>
      {latest && !confirmed && (
        <div className="tbtns">
          {editing
            ? <><button className="chip" onClick={save}>Send my changes</button><button className="chip" onClick={() => { setEditing(false); setDraft({}); }}>Cancel</button></>
            : <><button className="chip yes" disabled={running} onClick={onConfirm}>Yes, that's right</button><button className="chip" disabled={running} onClick={() => setEditing(true)}>Edit</button></>}
        </div>
      )}
    </section>
  );
}
