import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from './ui';
import { ArrowUp, CloseIcon, PlusIcon, StopIcon } from './icons';
import { downscaleImage } from '../lib/image';
import type { StudentInput } from '../lib/events';

// Commands in the "/" palette. `id` goes out as forceSkill.
const COMMANDS = [
  { id: 'hint', label: 'Give me a hint' },
  { id: 'explain_rule', label: 'Explain the rule' },
  { id: 'show_moves', label: 'Show me other moves' },
  { id: 'i_fixed_it', label: 'I fixed it' },
  { id: 'start_over', label: 'Start over', danger: true },
];
const LINE = 24, MAX_LINES = 8;

type Props = {
  running: boolean; replies?: string[];
  onSend: (input: StudentInput, display: string) => void; onStop?: () => void;
  photo?: string | null; onPhoto?: (url: string | null) => void; // controlled photo (optional)
  requirePhoto?: boolean; onDraft?: (text: string) => void;
};

/** A normal chat composer: one rounded bar, growing textarea, + to attach, round send that turns into stop. */
export function Composer({ running, replies = [], onSend, onStop, photo, onPhoto, requirePhoto, onDraft }: Props) {
  const [text, setText] = useState('');
  const [ownPhoto, setOwnPhoto] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [active, setActive] = useState(0);
  const [closed, setClosed] = useState(false);
  const [drag, setDrag] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null), file = useRef<HTMLInputElement>(null);
  const pic = photo !== undefined ? photo : ownPhoto;
  const setPic = onPhoto ?? setOwnPhoto;

  // The palette is open while the whole text is a slash command; it filters as you type.
  const m = /^\/([^\n]*)$/.exec(text);
  const matches = m ? COMMANDS.filter((c) => (c.label + c.id).toLowerCase().includes(m[1].toLowerCase().trim())) : [];
  const paletteOpen = !!m && !running && !closed && matches.length > 0;

  // Grow with the text up to 8 lines, then scroll. Setting an explicit height lets the CSS spring animate it.
  useLayoutEffect(() => {
    const t = ta.current; if (!t) return;
    const prev = t.offsetHeight;
    t.style.transition = 'none'; t.style.height = 'auto';
    const next = Math.min(t.scrollHeight, LINE * MAX_LINES);
    t.style.height = prev + 'px'; void t.offsetHeight;
    t.style.transition = ''; t.style.height = next + 'px';
    t.style.overflowY = t.scrollHeight > LINE * MAX_LINES ? 'auto' : 'hidden';
  }, [text]);
  useEffect(() => { setActive(0); setClosed(false); }, [text]);

  const hasContent = text.trim().length > 0 || !!pic;
  const submit = () => {
    if (running || !hasContent) return;
    if (requirePhoto && !pic) { setErr('Add a photo of your working first.'); return; }
    onSend({ text: text.trim() || undefined, photoUrl: pic ?? undefined }, text.trim() || 'Here is my photo.');
    setText(''); onDraft?.(''); if (!requirePhoto) setPic(null);
  };
  const choose = (i: number) => { const c = matches[i]; if (c) { onSend({ forceSkill: c.id }, c.label); setText(''); } };
  const onKey = (e: React.KeyboardEvent) => {
    if (paletteOpen) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % matches.length); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + matches.length) % matches.length); return; }
      if (e.key === 'Enter') { e.preventDefault(); choose(active); return; }
      if (e.key === 'Escape') { e.preventDefault(); setClosed(true); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
  };
  const attach = async (f: File | undefined) => {
    if (!f) return;
    setErr('');
    try { setPic(await downscaleImage(f)); } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't read that photo."); }
  };

  return (
    <div className="composer">
      {!running && replies.length > 0 && (
        <div className="replies">
          {replies.map((r, i) => <button key={r} className="chip enter" style={{ animationDelay: `${i * 60}ms` }} onClick={() => onSend({ text: r }, r)}>{r}</button>)}
        </div>
      )}
      <div className={`cbar ${running ? 'locked' : ''} ${drag ? 'drag' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void attach(e.dataTransfer.files[0]); }}>
        {paletteOpen && (
          <ul className="palette" role="listbox" aria-label="Commands">
            {matches.map((c, i) => (
              <li key={c.id} role="option" aria-selected={i === active} className={`${i === active ? 'on' : ''} ${c.danger ? 'danger' : ''}`}
                onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); choose(i); }}>{c.label}</li>
            ))}
          </ul>
        )}
        {pic && (
          <div className="cthumbs">
            <span className="thumb-chip"><img src={pic} alt="Attached photo" />
              <button type="button" className="thumb-x" aria-label="Remove photo" onClick={() => setPic(null)}><CloseIcon size={14} /></button></span>
          </div>
        )}
        <div className="crow">
          <Button size="round" className="c-btn" label="Attach a photo" disabled={running} onClick={() => file.current?.click()}><PlusIcon /></Button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = ''; }} />
          <textarea ref={ta} rows={1} value={text} disabled={running} placeholder="Message Fink…" aria-label="Message"
            onChange={(e) => { setText(e.target.value); setErr(''); onDraft?.(e.target.value); }} onKeyDown={onKey}
            onPaste={(e) => { const f = e.clipboardData.files[0]; if (f?.type.startsWith('image/')) { e.preventDefault(); void attach(f); } }} />
          <Button variant="dark" size="round" className="c-btn" disabled={!running && !hasContent} label={running ? 'Stop' : 'Send'} onClick={running ? onStop : submit}>
            {running ? <StopIcon /> : <ArrowUp />}
          </Button>
        </div>
      </div>
      {err && <p className="field-err" role="alert">{err}</p>}
      <p className="chint">Fink can make mistakes. It never gives you the final answer.</p>
    </div>
  );
}
