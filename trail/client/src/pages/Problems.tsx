import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Button, Modal, Reveal, RichText, Saucy, Seg, go } from '../components/ui';
import { DropZone } from '../components/DropZone';
import { problems, type Problem } from '../data/problems';
import { wavyCircle, PhotoIcon } from '../components/icons';
import { newId, pendingInits, setSettings, settingsStore, useStore } from '../lib/store';

/* ---- scroll area with the custom thumb from the prototype ---- */

/** Scroll area with the custom thumb from the prototype (native bar hidden). */
function ScrollPane({ children }: { children: ReactNode }) {
  const ov = useRef<HTMLDivElement>(null), thumb = useRef<HTMLDivElement>(null);
  const sync = useCallback(() => {
    const o = ov.current, t = thumb.current; if (!o || !t || !t.parentElement) return;
    const track = t.parentElement.clientHeight; if (!track) return;
    const h = Math.max(40, (track * o.clientHeight) / o.scrollHeight);
    t.style.height = h + 'px';
    t.style.top = (o.scrollTop / (o.scrollHeight - o.clientHeight || 1)) * (track - h) + 'px';
    t.parentElement.style.visibility = o.scrollHeight <= o.clientHeight + 1 ? 'hidden' : 'visible';
  }, []);
  useEffect(() => {
    sync(); addEventListener('resize', sync);
    const ro = new ResizeObserver(sync); if (ov.current) ro.observe(ov.current);
    return () => { removeEventListener('resize', sync); ro.disconnect(); };
  }, [sync]);
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const o = ov.current, t = thumb.current; if (!o || !t || !t.parentElement) return;
    t.setPointerCapture(e.pointerId);
    const y0 = e.clientY, s0 = o.scrollTop, track = t.parentElement.clientHeight - t.clientHeight || 1;
    const move = (ev: PointerEvent) => { o.scrollTop = s0 + ((ev.clientY - y0) / track) * (o.scrollHeight - o.clientHeight); };
    t.addEventListener('pointermove', move);
    t.addEventListener('pointerup', () => t.removeEventListener('pointermove', move), { once: true });
  };
  return (
    <>
      <div className="overflow" ref={ov} onScroll={sync}>{children}</div>
      <div className="scroller" aria-hidden><div className="thumb" ref={thumb} onPointerDown={drag} /></div>
    </>
  );
}

/* ---- the start form (opens in a reveal box) ---- */

type StartChoice = { problem: Problem | null; photo: string | null; useSample: boolean; question: string };

/** The "Start: <title>" modal: Reveal box holding the session-start form. `problem` null = "Your own problem". */
function StartModal({ open, problem, onClose, onStart, onDemo }: {
  open: boolean; problem: Problem | null; onClose: () => void; onStart: (c: StartChoice) => void; onDemo: (p: Problem) => void;
}) {
  const settings = useStore(settingsStore);
  const [photo, setPhoto] = useState<string | null>(null);
  const [sample, setSample] = useState(true);
  const [question, setQuestion] = useState('');
  const [tried, setTried] = useState(false);
  const hasSample = !!problem?.demo;
  const useSample = hasSample && sample;
  const ready = useSample || !!photo;

  return (
    <Modal open={open} onClose={onClose}>
      <Reveal className={open ? 'start flat' : 'start flat out'} title={problem ? `Start: ${problem.title}` : 'Start: your own problem'}>
        <form className="start-form" onSubmit={(e) => { e.preventDefault(); if (!ready) { setTried(true); return; } onStart({ problem, photo: useSample ? null : photo, useSample, question }); }}>
          {problem ? (
            <p className="statement"><RichText text={problem.statement} /></p>
          ) : (
            <label className="field">What's the question? <span className="opt">(optional)</span>
              <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. Solve 2x + 3 = 11" />
            </label>
          )}
          <div className="field">Your attempt
            {hasSample && (
              <label className="check"><input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} /> Use the sample attempt</label>
            )}
            <DropZone photo={photo} onPhoto={setPhoto} disabled={useSample} />
          </div>
          <div className="field">Language
            <Seg small label="Language" value={settings.language} onChange={(v) => setSettings({ language: v })}
              options={[{ value: 'english', label: 'English' }, { value: 'hinglish', label: 'Hinglish' }]} />
          </div>
          {tried && !ready && <p className="field-err" role="alert">Add a photo of your attempt to start.</p>}
          <div className="start-btns">
            <Button variant="primary" type="submit" label="Start">Start</Button>
            {problem?.demo && <Button onClick={() => onDemo(problem)} label="Watch the demo student">Watch the demo student</Button>}
          </div>
        </form>
      </Reveal>
    </Modal>
  );
}

const STAR = wavyCircle(27, 27, 22, 4, 6);
/** solvedRatio may be given as 0..1 or as a percent. */
const pct = (r: number) => (r <= 1 ? r * 100 : r);

function Card({ p, onPick }: { p: Problem; onPick: () => void }) {
  const r = pct(p.solvedRatio);
  return (
    <Saucy>
      <button className="pcard" onClick={onPick} aria-label={`Open problem: ${p.title}`}>
        <span className="pthumb" style={{ background: p.tint }}><span className="pthumb-title">{p.title}</span></span>
        <span className="pinfo">
          <span className="ratio" style={{ ['--r' as string]: r } as React.CSSProperties} aria-label={`${Math.round(r)}% of students solved this`} />
          <span className="pchapter">{p.chapter}</span>
          <span className="ptext"><RichText text={p.statement} /></span>
          <span className="start-star" aria-hidden>
            <svg viewBox="0 0 54 54"><path d={STAR} fill="#d4ff4a" stroke="#0f1a24" strokeWidth="2" /></svg>
            <svg className="tri" width="18" height="20" viewBox="0 0 18 20"><path d="M2 2 L16 10 L2 18Z" fill="#0f1a24" stroke="#0f1a24" strokeWidth="3" strokeLinejoin="round" /></svg>
          </span>
        </span>
      </button>
    </Saucy>
  );
}

/** Problem library: cards in a teal panel; a card opens the start form. */
export default function Problems() {
  const [sel, setSel] = useState<Problem | null>(null);
  const [open, setOpen] = useState(false);
  const pick = (p: Problem | null) => { setSel(p); setOpen(true); };

  const start = (c: StartChoice) => {
    const p = c.problem;
    if (c.useSample && p?.demo) { go(`#/app/chat/demo/${p.demo}`); return; }
    const id = newId();
    pendingInits.set(id, { mode: 'own', title: p?.title ?? 'Your own problem', photoUrl: c.photo ?? undefined, question: c.question || undefined,
      statement: p?.statement ?? (c.question || undefined), chapter: p?.chapter, problemId: p?.id });
    go(`#/app/chat/${id}`);
  };
  return (
    <div className="problems">
      <div className="panel-teal">
        <ScrollPane>
          <div className="scrollable">
            <Saucy className="own-wrap">
              <button className="own-card" onClick={() => pick(null)}>
                <span className="own-ic"><PhotoIcon size={34} /></span>
                <span><strong>Your own problem</strong><br />Snap any question from your notebook or textbook.</span>
              </button>
            </Saucy>
            {problems.map((p) => <Card key={p.id} p={p} onPick={() => pick(p)} />)}
          </div>
        </ScrollPane>
      </div>
      <StartModal open={open} problem={sel} onClose={() => setOpen(false)} onStart={(c) => { setOpen(false); start(c); }}
        onDemo={(p) => { setOpen(false); if (p.demo) go(`#/app/chat/demo/${p.demo}`); }} />
    </div>
  );
}
