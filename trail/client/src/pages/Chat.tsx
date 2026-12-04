import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { problems } from '../data/problems';
import { Button, Notification, Reveal, RichText, go } from '../components/ui';
import { BirdK } from '../components/brand';
import { Composer } from '../components/Composer';
import { downscaleImage } from '../lib/image';
import { PhotoPanel, TranscriptionCard } from '../components/PhotoCard';
import { SidePanel, type PanelTab } from '../components/SidePanel';
import { Lightbox } from '../components/Lightbox';
import { brainFor, tutorLive } from '../lib/scriptedBrain';
import type { Brain, StudentInput } from '../lib/events';
import { initialState, reducer, replay, type Action, type Item } from '../lib/sessionState';
import { loadLog, saveLog } from '../lib/chatLog';
import { attemptPhoto, attemptText } from '../lib/attemptPhoto';
import { burst } from '../lib/motion';
import { addClue, chatsStore, motionOff, newId, pendingInits, profileStore, settingsStore, upsertChat, useStore, type SessionInit } from '../lib/store';

/** Resolves what a chat id needs to start: demo, a fresh start from memory, or a saved record (photo is gone). */
function resolveInit(chatId: string): SessionInit | null {
  if (chatId.startsWith('demo/')) {
    const demo = chatId.slice(5) as 'student-a' | 'student-b';
    const p = problems.find((x) => x.demo === demo);
    return p ? { mode: demo, title: p.title, statement: p.statement, chapter: p.chapter, problemId: p.id } : null;
  }
  const pending = pendingInits.get(chatId);
  if (pending) return pending;
  const rec = chatsStore.get().find((c) => c.id === chatId);
  return rec ? { mode: 'own', title: rec.title, statement: rec.statement, chapter: rec.chapter, problemId: rec.problemId } : null;
}

/** A blank chat: the first thing the student sends (text and/or a photo) starts the conversation. */
function NewChat() {
  const name = useStore(profileStore)?.name.split(' ')[0] ?? 'there';
  const [photo, setPhoto] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const start = (text?: string, photoUrl?: string) => {
    const id = newId();
    pendingInits.set(id, { mode: 'own', title: text ? text.slice(0, 40) : 'Photo check', photoUrl, question: text });
    go(`#/app/chat/${id}`);
  };
  return (
    <div className="newchat">
      <div className="blank">
        <span className="t-avatar big"><BirdK size={34} /></span>
        <h2>Hi {name}, what do you want to do today?</h2>
        <div className="suggest">
          <button className="chip" onClick={() => picker.current?.click()}>Check my working (send a photo)</button>
          <button className="chip" onClick={() => go('#/app/chat/demo/student-a')}>Watch a demo student</button>
        </div>
        <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void downscaleImage(f).then(setPhoto, () => undefined); e.target.value = ''; }} />
      </div>
      <Composer running={false} photo={photo} onPhoto={setPhoto} onSend={(input) => { if (!input.forceSkill) start(input.text, input.photoUrl); }} />
    </div>
  );
}

export default function Chat({ chatId }: { chatId?: string }) {
  const init = chatId ? resolveInit(chatId) : null;
  return (
    <div className="chat-shell">
      {!chatId ? <NewChat />
        : init ? <Session key={chatId} chatId={chatId} init={init} />
        : <div className="empty"><p>We couldn't find that chat.</p><Button variant="primary" onClick={() => go('#/app/chat')}>Start a new chat</Button></div>}
    </div>
  );
}

/* ---- the conversation ---- */

/** Tutor text appears word by word (about 25 ms a word); maths like $x^2$ stays whole. Instant with reduce motion. */
function Say({ text }: { text: string }) {
  const tokens = useMemo(() => text.split(/(\$[^$]+\$|\s+)/).filter(Boolean), [text]);
  const [n, setN] = useState(motionOff() ? tokens.length : 0);
  useEffect(() => {
    if (n >= tokens.length) return;
    const t = window.setTimeout(() => setN(n + 1), /^\s+$/.test(tokens[n]) ? 0 : 25);
    return () => clearTimeout(t);
  }, [n, tokens]);
  return <RichText text={tokens.slice(0, n).join('')} />;
}
/** Copy button that shows on hover (plain text, without the $ signs). */
function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  const copy = () => { void navigator.clipboard?.writeText(text.replace(/\$/g, '')).catch(() => undefined); setDone(true); window.setTimeout(() => setDone(false), 1200); };
  return <button className="copy" onClick={copy} aria-label="Copy message">{done ? 'Copied' : 'Copy'}</button>;
}

/** Plain text of the conversation so far, used if the server forgot this chat (after a restart). */
function transcriptOf(items: Item[]): string {
  return items.flatMap((i) => (i.kind === 'student' ? [`Student: ${i.text}`] : i.kind === 'tutor' ? [`Tutor: ${i.text}`] : [])).slice(-40).join('\n');
}

/** The tutor: the conversation in the middle; the photo and the moves tree open in a panel on the right. */
function Session({ chatId, init }: { chatId: string; init: SessionInit }) {
  const demo = init.mode !== 'own';
  // a chat that was saved is rebuilt from its events (a scripted demo just replays itself again)
  const saved = useMemo(() => (demo && !tutorLive ? [] : loadLog(chatId)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const restored = saved.some((a) => a.type === 'student');
  const [state, rawDispatch] = useReducer(reducer, null, () => (restored ? replay(saved) : initialState));
  const log = useRef<Action[]>(restored ? saved : []);
  const dispatch = useCallback((a: Action) => { log.current.push(a); rawDispatch(a); }, []);
  const brain = useRef<Brain | null>(null);
  const lastInput = useRef<StudentInput>({});
  const startState = useRef(state);
  const leftRef = useRef<HTMLElement>(null), endRef = useRef<HTMLDivElement>(null);
  const [slow, setSlow] = useState(false);
  const [clueToast, setClueToast] = useState(false);
  const [typing, setTyping] = useState(false);
  const [zoom, setZoom] = useState<string | null>(null);
  const [panel, setPanel] = useState<{ open: boolean; tab: PanelTab }>({ open: false, tab: 'moves' });
  const firstPhoto = state.items.find((i) => i.kind === 'student' && i.photoUrl);
  const demoPhoto = useMemo(() => (demo ? attemptPhoto(attemptText[init.mode as 'student-a' | 'student-b']) : undefined), [demo, init.mode]);
  const photo = demo ? demoPhoto : (firstPhoto && firstPhoto.kind === 'student' ? firstPhoto.photoUrl : undefined) ?? init.photoUrl;
  const movesItem = [...state.items].reverse().find((i) => i.kind === 'moves');
  const movesId = movesItem?.id ?? 0;

  // create the chat record once, then create the brain and start it
  useEffect(() => {
    if (!chatsStore.get().some((c) => c.id === chatId)) upsertChat({ id: chatId, title: init.title, mode: init.mode, problemId: init.problemId, statement: init.statement, chapter: init.chapter });
    const prof = profileStore.get();
    const s0 = startState.current;
    const resume = restored ? { serverId: s0.brain?.serverId, seen: s0.seen, transcript: transcriptOf(s0.items) } : undefined;
    const b = brainFor(init.mode, { name: prof?.name?.split(' ')[0], language: settingsStore.get().language }, resume); brain.current = b; let alive = true;
    b.start((ev) => { if (alive) dispatch({ type: 'event', e: ev }); });
    if (!restored && !demo && (init.question || init.photoUrl)) { // own chat: the first message goes to the tutor
      const input: StudentInput = { photoUrl: init.photoUrl, text: init.question };
      lastInput.current = input;
      dispatch({ type: 'student', text: init.question || 'Here is my photo.', photoUrl: init.photoUrl });
      b.send(input);
    } else if (!restored && tutorLive) { // live demo: send the demo notebook photo
      const input: StudentInput = { photoUrl: demoPhoto, text: 'Problem: ' + (init.statement || init.title).replace(/\$/g, '') };
      lastInput.current = input;
      dispatch({ type: 'student', text: "Here's my working", photoUrl: demoPhoto });
      b.send(input);
    }
    return () => { alive = false; b.stop(); };
  }, [chatId]); // eslint-disable-line react-hooks/exhaustive-deps

  // save the whole conversation (photos shrunk) a moment after anything changes
  useEffect(() => {
    if (!log.current.length) return;
    const t = window.setTimeout(() => void saveLog(chatId, log.current), 300);
    return () => clearTimeout(t);
  }, [chatId, state.items, state.activity, state.lines]);

  // a new moves tree opens the panel by itself (not when an old chat is reopened)
  const seenMoves = useRef(movesId);
  useEffect(() => {
    if (movesId && movesId !== seenMoves.current) setPanel({ open: true, tab: 'moves' });
    seenMoves.current = movesId;
  }, [movesId]);

  // keep the saved chat (progress page) in step with the session
  useEffect(() => {
    upsertChat({ id: chatId, level: state.level, state: state.solved ? 'solved' : 'in progress', skills: state.skills.map((s) => s.name), skillTitles: state.skills.map((s) => s.title) });
  }, [chatId, state.level, state.solved, state.skills]);

  // key clue: save it and slide in the notification
  useEffect(() => {
    if (!state.clueTick) return;
    const c = [...state.items].reverse().find((i) => i.kind === 'clue');
    if (c && c.kind === 'clue') addClue({ id: `${chatId}:${c.cue}`, chatId, chapter: init.chapter ?? 'Class 10 maths', title: init.title, cue: c.cue, deadEndSignal: c.deadEndSignal, backtrackNote: c.backtrackNote, thinkAhead: c.thinkAhead });
    setClueToast(true); const t = window.setTimeout(() => setClueToast(false), 5000);
    return () => clearTimeout(t);
  }, [state.clueTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // star burst when the student fixes it or solves it
  useEffect(() => {
    if (!state.celebrate || motionOff()) return;
    const r = leftRef.current?.getBoundingClientRect();
    burst(r && r.width ? r.left + r.width / 2 : innerWidth / 2, r && r.height ? r.top + Math.min(r.height / 2, 260) : 200);
  }, [state.celebrate]);

  // 60 s watchdog: restarts whenever an event arrives
  useEffect(() => {
    setSlow(false);
    if (!state.running) return;
    const t = window.setTimeout(() => setSlow(true), 60000);
    return () => clearTimeout(t);
  }, [state.running, state.activity]);

  const firstScroll = useRef(true);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: motionOff() || firstScroll.current ? 'auto' : 'smooth', block: 'end' });
    firstScroll.current = false;
  }, [state.items.length, state.running, state.replies.length]);

  const send = useCallback((input: StudentInput, display: string) => {
    lastInput.current = input; setTyping(false);
    dispatch({ type: 'student', text: display, photoUrl: input.photoUrl, confirm: input.confirmTranscript });
    brain.current?.send(input);
  }, [dispatch]);
  const retry = () => { brain.current?.stop(); dispatch({ type: 'stopped' }); brain.current?.send(lastInput.current); };
  const stop = () => { brain.current?.stop(); dispatch({ type: 'stopped' }); };

  const line = state.highlight ? state.lines[state.highlight.index] ?? null : null;
  const tone = state.highlight?.tone ?? null;
  const b = state.brain;
  const pill = b ? (b.kind === 'live' ? `Live tutor · Claude ${b.model ?? ''}`.trim() : b.kind === 'scripted' ? 'Scripted replay' : 'Tutor offline') : null;
  const lastTx = [...state.items].reverse().find((i) => i.kind === 'transcript')?.id;
  const skill = state.skills[state.skills.length - 1];
  const panelView = movesItem && movesItem.kind === 'moves' ? movesItem.view : null;
  const showPanel = panel.open && (!!panelView || !!photo);

  return (
    <div className={`session ${showPanel ? 'with-side' : ''}`}>
      <div className="chat-col">
        <div className="chat-top">
          {pill && <span className={`status-pill ${b?.kind}`}><i />{pill}</span>}
          {!showPanel && (photo || panelView) && <button className="side-open" onClick={() => setPanel({ open: true, tab: panelView ? 'moves' : 'work' })}>{panelView ? 'Moves' : 'Your working'} ›</button>}
        </div>
        <div className="convo">
          <div className="convo-inner" aria-live="polite" ref={leftRef as React.RefObject<HTMLDivElement>}>
            {init.statement && <div className="pinned"><b>Problem</b> <RichText text={init.statement} /></div>}
            {state.items.map((it) => {
              switch (it.kind) {
                case 'tutor': return <div key={it.id} className="msg tutor"><span className="t-avatar"><BirdK size={20} /></span><div className="mbody"><Say text={it.text} /><Copy text={it.text} /></div></div>;
                case 'student': return (
                  <div key={it.id} className="msg student enter-up"><div className="sbubble">
                    {it.photoUrl && <PhotoPanel src={it.photoUrl} line={it.id === firstPhoto?.id ? line : null} tone={tone} onOpen={() => setZoom(it.photoUrl!)} />}
                    <RichText text={it.text} /></div><Copy text={it.text} /></div>);
                case 'transcript': return (
                  <TranscriptionCard key={it.id} lines={it.lines} highlight={state.highlight} confirmed={state.confirmed} running={state.running} latest={it.id === lastTx}
                    onConfirm={() => send({ confirmTranscript: true }, 'Yes, that is what I wrote.')} onEdit={(t) => send({ text: t }, t)} />);
                case 'moves': return (
                  <button key={it.id} className="moves-card enter-up" onClick={() => setPanel({ open: true, tab: 'moves' })}>
                    <span>Moves tree: {it.view.mode === 'recap' ? 'other ways you could have gone' : it.view.title}</span><b>{showPanel && it.id === movesId ? 'Showing' : 'Open'} ›</b>
                  </button>);
                case 'clue': return (
                  <Reveal key={it.id} className="fit clue flat" title="Key clue for this kind of problem">
                    <p className="clue-cue"><RichText text={it.cue} /></p>
                    <h4>Signal it's a dead end</h4><p><RichText text={it.deadEndSignal} /></p>
                    <h4>What to do</h4><p><RichText text={it.backtrackNote} /></p>
                    {it.thinkAhead && <><h4>Next time</h4><p><RichText text={it.thinkAhead} /></p></>}
                  </Reveal>);
                case 'error': return (
                  <div key={it.id} className="msg-error enter-up" role="alert"><span>{it.message}</span>
                    {it.retryable && <Button size="small" onClick={retry} label="Retry">Retry</Button>}</div>);
              }
            })}
            {!state.running && !typing && state.replies.length > 0 && (
              <div className="replies">
                <div className="opts">
                  {state.replies.map((r, i) => (
                    <button key={r.text} className="opt enter" style={{ animationDelay: `${i * 70}ms` }} onClick={() => send({ text: r.text }, r.text)}>
                      <b><RichText text={r.text} /></b>{r.why && <span><RichText text={r.why} /></span>}
                    </button>
                  ))}
                  <button className="opt other enter" style={{ animationDelay: `${state.replies.length * 70}ms` }}
                    onClick={() => document.querySelector<HTMLTextAreaElement>('.cbar textarea')?.focus()}>
                    <b>Other</b><span>I have my own idea, I'll type it</span>
                  </button>
                </div>
              </div>
            )}
            {state.running && <div className="thinking" role="status"><span className="shimmer">{state.label || 'Thinking…'}</span>{skill && <small className="using">Using: {skill.title.toLowerCase()}</small>}</div>}
            {slow && <div className="msg-error" role="alert"><span>This is taking longer than usual.</span><Button size="small" onClick={retry} label="Retry">Retry</Button></div>}
            <div ref={endRef} />
          </div>
        </div>
        <Composer running={state.running} onSend={send} onStop={stop} onDraft={(t) => setTyping(t.length > 0)} />
      </div>
      {showPanel && <SidePanel tab={panel.tab === 'moves' && !panelView ? 'work' : panel.tab} onTab={(t) => setPanel({ open: true, tab: t })} onClose={() => setPanel({ ...panel, open: false })}
        photo={photo} line={line} tone={tone} view={panelView} viewId={movesId} onZoom={setZoom} />}
      {zoom && <Lightbox src={zoom} onClose={() => setZoom(null)} />}
      {clueToast && <div className="toast-host" role="status"><Notification title="New key clue" body="Saved to your Clues." /></div>}
    </div>
  );
}
