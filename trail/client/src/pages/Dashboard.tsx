import { useEffect, useState } from 'react';
import { Saucy, Button, Notification, go } from '../components/ui';
import { Badges } from './Progress';
import { chatsStore, cluesStore, profileStore, useStore } from '../lib/store';

const SEEN = 'fink.seenClues';
const Panel = ({ tone, title, children, className = '' }: { tone: 'sky' | 'fresh' | 'teal'; title: string; children: React.ReactNode; className?: string }) => (
  <section className={`dpanel ${tone} ${className}`}><h2>{title}</h2>{children}</section>
);

/** Home: greeting, start a chat, continue, quick actions, recent chats, clues, progress. */
export default function Dashboard() {
  const profile = useStore(profileStore);
  const chats = useStore(chatsStore), clues = useStore(cluesStore);
  const [seen] = useState(() => Number(localStorage.getItem(SEEN) ?? clues.length)); // clues known at last visit
  useEffect(() => { localStorage.setItem(SEEN, String(cluesStore.get().length)); }, []);
  const unfinished = chats.find((c) => c.state === 'in progress');
  const solved = chats.filter((c) => c.state === 'solved').length;
  const found = chats.filter((c) => c.skills.length > 0).length;
  return (
    <div className="dash">
      <header className="dash-hi enter-up">
        <h1>Hi {profile?.name ?? 'there'}</h1>
        <p>{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      </header>
      {clues.length > seen && <Notification title="New key clue" body="You unlocked a new clue since your last visit." />}
      <div className="dgrid">
        <Panel tone="sky" title="Start" className="span2">
          <Saucy><button className="big-cta" onClick={() => go('#/app/chat')}><b>Start a new chat</b><span>Snap your working</span></button></Saucy>
          {unfinished && (
            <a className="dcard cont" href={`#/app/chat/${unfinished.id}`}><small>Continue where you left off</small><b>{unfinished.title}</b></a>
          )}
        </Panel>
        <Panel tone="fresh" title="Quick actions">
          <div className="qa">
            <Saucy><button className="dcard" onClick={() => go('#/app/chat/demo/student-a')}><b>Watch Student A (quick)</b></button></Saucy>
            <Saucy><button className="dcard" onClick={() => go('#/app/chat/demo/student-b')}><b>Watch Student B (stuck)</b></button></Saucy>
            <Saucy><button className="dcard" onClick={() => go('#/app/problems')}><b>Browse problems</b></button></Saucy>
          </div>
        </Panel>
        <Panel tone="teal" title="Recent chats">
          {chats.length === 0 ? <p className="light">No chats yet.</p> : chats.slice(0, 5).map((c) => (
            <a key={c.id} className="dcard row" href={`#/app/chat/${c.id}`}><b>{c.title}</b><span className={`pill ${c.state === 'solved' ? 'ok' : ''}`}>{c.state}</span></a>))}
        </Panel>
        <Panel tone="sky" title="Your key clues">
          {clues.length === 0 ? <p>Solve a problem to unlock your first key clue.</p> : clues.slice(0, 3).map((c) => <div key={c.id} className="dcard clue-mini"><small>{c.chapter}</small><p>{c.cue}</p></div>)}
          {clues.length > 0 && <Button size="small" onClick={() => go('#/app/clues')} label="See all clues">See all</Button>}
        </Panel>
        <Panel tone="fresh" title="Your progress" className="span2">
          <p className="stats"><b>{solved}</b> chats solved · <b>{found}</b> broken steps found</p>
          <Badges chats={chats} />
        </Panel>
      </div>
    </div>
  );
}
