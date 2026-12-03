import { useEffect, useRef, useState } from 'react';
import { chatsStore, profileStore, settingsStore, useStore } from './lib/store';
import { problems } from './data/problems';
import { Shell, type Tab } from './components/Shell';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Chat from './pages/Chat';
import Problems from './pages/Problems';
import Clues from './pages/Clues';
import Progress from './pages/Progress';
import Settings from './pages/Settings';
import NotFound from './pages/NotFound';

type Phase = 'idle' | 'out' | 'in';
type Route = { page: 'landing' } | { page: 'login'; next?: string } | { page: 'app'; tab: Tab; chatId?: string } | { page: '404' };

/** Routes are the URL hash: #/ , #/login?next=, #/app (home), #/app/<tab>, #/app/chat/<id>, #/app/chat/demo/student-a|b. */
function parseHash(h: string): Route {
  const [path, query = ''] = h.replace(/^#\/?/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  if (parts.length === 0) return { page: 'landing' };
  if (parts[0] === 'login') return { page: 'login', next: new URLSearchParams(query).get('next') ?? undefined };
  if (parts[0] !== 'app') return { page: '404' };
  const tab = (parts[1] ?? 'home') as Tab;
  if (!['home', 'chat', 'problems', 'clues', 'progress', 'settings'].includes(tab)) return { page: '404' };
  return { page: 'app', tab, chatId: tab === 'chat' && parts.length > 2 ? parts.slice(2).join('/') : undefined };
}

/** Signed-out visitors can't see #/app; they go to the login page with a ?next= to come back to. */
const guard = (r: Route, hash: string): string | null =>
  r.page === 'app' && !profileStore.get() ? `#/login?next=${encodeURIComponent(hash)}` : null;

export default function App() {
  const [route, setRoute] = useState<Route>(() => {
    const h = location.hash, g = guard(parseHash(h), h);
    if (g) { history.replaceState(null, '', g); return parseHash(g); }
    return parseHash(h);
  });
  const [phase, setPhase] = useState<Phase>('in');
  const current = useRef(JSON.stringify(route));
  const timer = useRef(0);
  const settings = useStore(settingsStore);
  const profile = useStore(profileStore);
  const chats = useStore(chatsStore);

  useEffect(() => { document.documentElement.classList.toggle('reduce-motion', settings.reduceMotion); }, [settings.reduceMotion]);
  useEffect(() => { document.body.dataset.page = route.page; }, [route.page]);

  useEffect(() => {
    const settle = () => requestAnimationFrame(() => requestAnimationFrame(() => setPhase('idle')));
    settle();
    // Page transition from the prototype: the old page leaves first, then the new one flies in with the spring.
    const onHash = () => {
      let h = location.hash;
      const g = guard(parseHash(h), h);
      if (g) { history.replaceState(null, '', g); h = g; }
      const r = parseHash(h);
      if (JSON.stringify(r) === current.current) return;
      current.current = JSON.stringify(r);
      clearTimeout(timer.current);
      setPhase('out');
      timer.current = window.setTimeout(() => { setRoute(r); setPhase('in'); window.scrollTo(0, 0); settle(); }, 350);
    };
    addEventListener('hashchange', onHash);
    return () => { removeEventListener('hashchange', onHash); clearTimeout(timer.current); };
  }, []);

  let body: React.ReactNode;
  switch (route.page) {
    case 'landing': body = <Landing />; break;
    case 'login': body = <Login next={route.next} />; break;
    case '404': body = <NotFound />; break;
    case 'app': {
      const t = route.tab;
      body = t === 'home' ? <Dashboard /> : t === 'chat' ? <Chat key={route.chatId ?? 'new'} chatId={route.chatId} />
        : t === 'problems' ? <Problems /> : t === 'clues' ? <Clues /> : t === 'progress' ? <Progress /> : <Settings />;
    }
  }
  const page = <div className={`page ${phase} pg-${route.page === 'app' ? route.tab : route.page}`}>{body}</div>;
  if (route.page !== 'app') return page;
  const id = route.chatId;
  const demoP = id?.startsWith('demo/') ? problems.find((p) => p.demo === id.slice(5)) : undefined;
  const title = route.tab === 'home' ? `Hi ${profile?.name ?? 'there'}`
    : route.tab === 'chat' ? (id ? demoP?.title ?? chats.find((c) => c.id === id)?.title ?? 'Chat' : 'New chat')
    : route.tab[0].toUpperCase() + route.tab.slice(1);
  return <Shell tab={route.tab} title={title} chatId={id}>{page}</Shell>;
}
