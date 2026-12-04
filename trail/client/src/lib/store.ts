import { useSyncExternalStore } from 'react';

/* Tiny localStorage-backed stores (chats, clues, settings) readable with useStore(). */
type Store<T> = { get: () => T; set: (v: T) => void; subscribe: (f: () => void) => () => void };
function makeStore<T>(key: string, initial: T): Store<T> {
  let value = initial;
  try { const raw = localStorage.getItem(key); if (raw) value = JSON.parse(raw) as T; } catch { /* corrupt or blocked storage: start fresh */ }
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set: (v) => { value = v; try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full: keep in memory */ } subs.forEach((f) => f()); },
    subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
  };
}
export function useStore<T>(s: Store<T>): T { return useSyncExternalStore(s.subscribe, s.get); }

export type Mode = 'student-a' | 'student-b' | 'own';
export type Chat = { id: string; title: string; date: number; mode: Mode; problemId?: string; statement?: string; chapter?: string; state: 'in progress' | 'solved'; level: number; skills: string[]; skillTitles: string[] };
export type Clue = { id: string; chatId: string; chapter: string; title: string; cue: string; deadEndSignal: string; backtrackNote: string; thinkAhead?: string };
export type Settings = { language: 'english' | 'hinglish'; reduceMotion: boolean };

/** Local demo account. The password is never stored. */
export type Profile = { name: string; email: string; class: '9' | '10'; board: 'CBSE' | 'ICSE' | 'State board'; language: 'english' | 'hinglish' };
export const profileStore = makeStore<Profile | null>('fink.profile', null);

export const chatsStore = makeStore<Chat[]>('fink.chats', []);
export const cluesStore = makeStore<Clue[]>('fink.clues', []);
export const settingsStore = makeStore<Settings>('fink.settings', { language: 'english', reduceMotion: false });

export function upsertChat(patch: Partial<Chat> & { id: string }) {
  const list = chatsStore.get();
  const i = list.findIndex((c) => c.id === patch.id);
  if (i < 0) chatsStore.set([{ title: 'Your own problem', date: Date.now(), mode: 'own', state: 'in progress', level: -1, skills: [], skillTitles: [], ...patch }, ...list]);
  else { const next = list.slice(); next[i] = { ...next[i], ...patch }; chatsStore.set(next); }
}
export function addClue(c: Clue) {
  if (!cluesStore.get().some((x) => x.id === c.id)) cluesStore.set([c, ...cluesStore.get()]);
}
export function clearHistory() {
  chatsStore.set([]); cluesStore.set([]);
  try { Object.keys(localStorage).filter((k) => k.startsWith('fink.log.')).forEach((k) => localStorage.removeItem(k)); } catch { /* storage blocked */ }
}
export function setSettings(p: Partial<Settings>) { settingsStore.set({ ...settingsStore.get(), ...p }); }

/** What a new chat needs to start. Photos are too big for localStorage, so they live only in memory. */
export type SessionInit = { mode: Mode; title: string; photoUrl?: string; question?: string; statement?: string; chapter?: string; problemId?: string };
export const pendingInits = new Map<string, SessionInit>();
export const newId = () => Math.random().toString(36).slice(2, 9);

/** Plays the "burst" star effect unless the student turned motion down in Settings. */
export const motionOff = () => settingsStore.get().reduceMotion;
