import { cluesStore, useStore } from '../lib/store';

/** Clues: every key clue unlocked so far. */
export default function Clues() {
  const clues = useStore(cluesStore);
  return (
    <div className="tab-page">
      <h1>Clues</h1>
      {clues.length === 0 ? <p className="empty-note">Solve a problem to unlock your first key clue.</p> : (
        <div className="clue-grid">
          {clues.map((c, i) => (
            <article key={c.id} className="clue-card enter-up" style={{ animationDelay: `${i * 60}ms`, ['--tilt' as string]: i % 2 ? '1deg' : '-1deg' } as React.CSSProperties}>
              <span className="pchapter">{c.chapter}</span>
              <h3>Key clue for this kind of problem</h3>
              <p className="clue-cue">{c.cue}</p>
              <h4>Signal it's a dead end</h4><p>{c.deadEndSignal}</p>
              <h4>What to do</h4><p>{c.backtrackNote}</p>
              {c.thinkAhead && <><h4>Next time</h4><p>{c.thinkAhead}</p></>}
              <a className="back-link" href={`#/app/chat/${c.chatId}`}>Back to the chat</a>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

