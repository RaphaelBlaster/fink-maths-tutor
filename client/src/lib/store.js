import { useSyncExternalStore } from 'react';

function makeStore(key, initial) {
  let value = initial;
  try {
    const raw = localStorage.getItem(key);
    if (raw)
      value = JSON.parse(raw);
  }
  catch { /* corrupt or blocked storage: start fresh */ }
  const subs = new Set();
  return {
    get: () => value,
    set: (v) => {
      value = v; try {
        localStorage.setItem(key, JSON.stringify(v));
      }
        catch { /* storage full: keep in memory */ } subs.forEach((f) => f());
    },
    subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
  };
}

export function useStore(s) { return useSyncExternalStore(s.subscribe, s.get); }

export const profileStore = makeStore('fink.profile', null);

export const chatsStore = makeStore('fink.chats', []);

export const cluesStore = makeStore('fink.clues', []);

export const settingsStore = makeStore('fink.settings', { language: 'english', reduceMotion: false });

export function upsertChat(patch) {
  const list = chatsStore.get();
  const i = list.findIndex((c) => c.id === patch.id);
  if (i < 0)
    chatsStore.set([{ title: 'Your own problem', date: Date.now(), mode: 'own', state: 'in progress', level: -1, skills: [], skillTitles: [], ...patch }, ...list]);
  else {
    const next = list.slice();
    next[i] = { ...next[i], ...patch };
    chatsStore.set(next);
  }
}

export function addClue(c) {
  if (!cluesStore.get().some((x) => x.id === c.id))
    cluesStore.set([c, ...cluesStore.get()]);
}

export function clearHistory() {
  chatsStore.set([]);
  cluesStore.set([]);
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('fink.log.')).forEach((k) => localStorage.removeItem(k));
  }
  catch { /* storage blocked */ }
}

export function setSettings(p) { settingsStore.set({ ...settingsStore.get(), ...p }); }

export const pendingInits = new Map();

export const newId = () => Math.random().toString(36).slice(2, 9);

/** Plays the "burst" star effect unless the student turned motion down in Settings. */
export const motionOff = () => settingsStore.get().reduceMotion;
