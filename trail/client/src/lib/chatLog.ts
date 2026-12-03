// Saves each chat's full conversation (student messages + tutor events) so it can be reopened later.
import { shrinkDataUrl } from './image';
import type { Action } from './sessionState';

const key = (chatId: string) => `fink.log.${chatId}`;
const small = new Map<string, Promise<string>>(); // photo data URL -> its 1000 px JPEG
const shrink = (u: string) => { if (!small.has(u)) small.set(u, shrinkDataUrl(u)); return small.get(u)!; };
const versions = new Map<string, number>();

export function loadLog(chatId: string): Action[] {
  try { return JSON.parse(localStorage.getItem(key(chatId)) ?? '[]') as Action[]; } catch { return []; }
}

/** Saves the log; photos are shrunk first. If storage is full the photos are dropped but the text stays. */
export async function saveLog(chatId: string, log: Action[]) {
  const v = (versions.get(chatId) ?? 0) + 1; versions.set(chatId, v);
  const withPhotos = await Promise.all(log.map(async (a) => (a.type === 'student' && a.photoUrl ? { ...a, photoUrl: await shrink(a.photoUrl) } : a)));
  if (versions.get(chatId) !== v) return; // a newer save is on its way
  try { localStorage.setItem(key(chatId), JSON.stringify(withPhotos)); } catch {
    try { localStorage.setItem(key(chatId), JSON.stringify(log.map((a) => (a.type === 'student' ? { ...a, photoUrl: undefined } : a)))); } catch { /* give up quietly */ }
  }
}
