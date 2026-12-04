import { ReactNode, useEffect, useRef, useState } from 'react';
import { Button, Dock, Seg, type DockItem, go } from './ui';
import { AppIcon, Wordmark } from './brand';

export type Tab = 'home' | 'chat' | 'problems' | 'clues' | 'progress' | 'settings';
const tabHash = (t: string) => (t === 'home' ? '#/app' : '#/app/' + t);
import { SoundIcon } from './icons';
import { chatsStore, profileStore, setSettings, settingsStore, useStore } from '../lib/store';

const ic = (d: React.ReactNode) => <svg viewBox="0 0 100 100" aria-hidden>{d}</svg>;
const S = { stroke: '#0f1a24', strokeWidth: 6, strokeLinejoin: 'round' as const };
const ICONS: Record<string, React.ReactNode> = {
  home: ic(<><path d="M24 48 L50 26 L76 48 V74 H24Z" fill="#fff" {...S} /><rect x="43" y="54" width="14" height="20" fill="#00d4ff" {...S} /></>),
  chat: ic(<><path d="M22 28h56v34H48l-14 12V62H22z" fill="#fff" {...S} /><path d="M34 40h32M34 50h20" stroke="#0f1a24" strokeWidth="6" strokeLinecap="round" /></>),
  problems: ic(<><circle cx="50" cy="50" r="28" fill="#fff" {...S} /><path d="M43 37 L64 50 L43 63Z" fill="#0f1a24" /></>),
  clues: ic(<><path d="M50 22a18 18 0 0 1 9 33v8H41v-8a18 18 0 0 1 9-33z" fill="#d4ff4a" {...S} /><path d="M42 72h16" stroke="#0f1a24" strokeWidth="6" strokeLinecap="round" /></>),
  progress: ic(<><path d="M32 28h36v14a18 18 0 0 1-36 0z" fill="#5fe0b5" {...S} /><path d="M50 60v10M38 74h24" stroke="#0f1a24" strokeWidth="6" strokeLinecap="round" /></>),
  settings: ic(<><circle cx="50" cy="50" r="22" fill="#fff" {...S} /><circle cx="50" cy="50" r="8" fill="#0f1a24" /></>),
  logout: ic(<><path d="M58 26H30v48h28" fill="none" stroke="#0f1a24" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /><path d="M44 50h34M66 38l12 12-12 12" fill="none" stroke="#0f1a24" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /></>),
};
const DOCK: DockItem[] = (['home', 'chat', 'problems', 'clues', 'progress'] as const).map((id) => ({ id, label: id[0].toUpperCase() + id.slice(1), icon: ICONS[id] }));
const NAV: { id: Tab | 'logout'; label: string }[] = [
  { id: 'home', label: 'Home' }, { id: 'chat', label: 'Chat' }, { id: 'problems', label: 'Problems' }, { id: 'clues', label: 'Clues' },
  { id: 'progress', label: 'Progress' }, { id: 'settings', label: 'Settings' }, { id: 'logout', label: 'Log out' },
];

/** Left sidebar: stacked rounded cards (brand + new chat, nav, recent chats, promo). Becomes a drawer under 900 px. */
function Sidebar({ tab, chatId, open, close, collapsed, toggle }: { tab: Tab; chatId?: string; open: boolean; close: () => void; collapsed: boolean; toggle: () => void }) {
  const chats = useStore(chatsStore).filter((c) => !c.id.startsWith('demo/')).slice(0, 8);
  const row = (id: string, title: string) => (
    <li key={id}><a href={`#/app/chat/${id}`} className={chatId === id ? 'on' : ''} onClick={close}>{title}</a></li>
  );
  return (
    <>
      {open && <div className="scrim" onClick={close} />}
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Sidebar">
        <div className="sb-card brand">
          <div className="brand-row">
            <a className="brand-link" href="#/app" onClick={close}><AppIcon size={38} /><span className="sb-word"><Wordmark size={30} /></span></a>
            <button className="sb-collapse" onClick={toggle} aria-label={collapsed ? 'Keep sidebar open' : 'Collapse sidebar'} title={collapsed ? 'Keep open' : 'Collapse'}>{collapsed ? '»' : '«'}</button>
          </div>
          <Button variant="dark" className="block" onClick={() => { close(); go('#/app/chat'); }} label="New chat">+ New chat</Button>
        </div>
        <nav className="sb-card nav" aria-label="Main">
          {NAV.map((n) => (
            <button key={n.id} className={`nav-row ${n.id === tab ? 'active' : ''}`} aria-current={n.id === tab || undefined}
              onClick={() => { close(); if (n.id === 'logout') { profileStore.set(null); go('#/'); } else go(tabHash(n.id)); }}>
              <span className="nav-ic">{ICONS[n.id]}</span><span className="nav-label">{n.label}</span>
            </button>
          ))}
        </nav>
        <div className="sb-card recent">
          <h2>Recent chats</h2>
          <ul className="recent-list">{row('demo/student-a', 'Student A demo')}{row('demo/student-b', 'Student B demo')}{chats.map((c) => row(c.id, c.title))}</ul>
        </div>
        <div className="sb-card promo">
          <b>Try a demo student</b><span>Watch a stuck student find the broken step.</span>
          <button className="white-pill" onClick={() => { close(); go('#/app/chat/demo/student-b'); }}>Watch Student B</button>
        </div>
      </aside>
    </>
  );
}

/** App shell: sidebar + one big rounded main panel with a big title and small actions. */
export function Shell({ tab, title, chatId, children }: { tab: Tab; title: string; chatId?: string; children: ReactNode }) {
  const profile = useStore(profileStore), settings = useStore(settingsStore);
  const [dock, setDock] = useState(false), [menu, setMenu] = useState(false), [muted, setMuted] = useState(false);
  const [drawer, setDrawer] = useState(false), [copied, setCopied] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('fink.sidebar') === 'collapsed');
  const toggle = () => setCollapsed((c) => { localStorage.setItem('fink.sidebar', c ? 'open' : 'collapsed'); return !c; });
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = requestAnimationFrame(() => requestAnimationFrame(() => setDock(true))); return () => cancelAnimationFrame(t); }, []);
  useEffect(() => setDrawer(false), [tab, chatId]);
  useEffect(() => {
    if (!menu) return;
    const out = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    addEventListener('mousedown', out); addEventListener('keydown', esc);
    return () => { removeEventListener('mousedown', out); removeEventListener('keydown', esc); };
  }, [menu]);
  const copy = () => { void navigator.clipboard?.writeText(location.href).catch(() => undefined); setCopied(true); window.setTimeout(() => setCopied(false), 1500); };
  const pick = (hash: string) => { setMenu(false); go(hash); };
  return (
    <div className={`app ${collapsed ? 'collapsed' : ''}`}>
      <Sidebar tab={tab} chatId={chatId} open={drawer} close={() => setDrawer(false)} collapsed={collapsed} toggle={toggle} />
      <section className="main-panel">
        <header className="main-head">
          <button className="hamburger" aria-label="Open menu" aria-expanded={drawer} onClick={() => setDrawer(true)}><span /><span /><span /></button>
          <h1 className="main-title">{title}</h1>
          <div className="head-actions">
            <span className="hide-phone"><Seg small label="Language" value={settings.language === 'english' ? 'EN' : 'HI'} onChange={(v) => setSettings({ language: v === 'EN' ? 'english' : 'hinglish' })} options={[{ value: 'EN', label: 'EN' }, { value: 'HI', label: 'HI' }]} /></span>
            <button className="pill-act hide-phone" aria-label={muted ? 'Sound off' : 'Sound on'} onClick={() => setMuted(!muted)}><SoundIcon muted={muted} /></button>
            <button className="pill-act hide-phone" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
            <button className="pill-act" aria-label="Your clues" onClick={() => go('#/app/clues')}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M7 4h10v16l-5-4-5 4z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" /></svg></button>
            <div className="avatar-wrap" ref={menuRef}>
              <button className="pill-act" aria-label="Account menu" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>⋮</button>
              {menu && (
                <div className="avatar-menu enter-up" role="menu">
                  <div className="who"><b>{profile?.name}</b><small>{profile?.email || 'Guest'}</small></div>
                  <button role="menuitem" onClick={() => pick('#/app/settings')}>Profile</button>
                  <button role="menuitem" onClick={() => pick('#/app/settings')}>Settings</button>
                  <button role="menuitem" className="danger" onClick={() => { profileStore.set(null); setMenu(false); go('#/'); }}>Sign out</button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="app-main">{children}</main>
      </section>
      <Dock visible={dock} active={tab === 'settings' ? '' : tab} items={DOCK} onPick={(id) => go(tabHash(id as Tab))} />
    </div>
  );
}
