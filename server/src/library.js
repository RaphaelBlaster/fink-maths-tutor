// The student's photo library. A photo belongs to a user; a chat can see only the photos attached to it.
import { randomUUID } from 'node:crypto';
import { Binary } from 'mongodb';
import { chats, photos } from './db.js';

const TYPES = { png: 'image/png', jpeg: 'image/jpeg', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

export function parsePhoto(dataUrl) {
  const m = /^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/.exec(dataUrl || '');
  if (!m) return null;
  const data = Buffer.from(m[2], 'base64');
  return data.length && data.length <= 12 * 1024 * 1024 ? { mime: TYPES[m[1]], data } : null;
}

/** Add a photo to the user's library; returns its id, or null if it isn't an image we accept. */
export async function savePhoto(userId, dataUrl) {
  const p = parsePhoto(dataUrl);
  if (!p) return null;
  const { insertedId } = await photos.insertOne({ _id: randomUUID(), userId, mime: p.mime, data: new Binary(p.data), createdAt: new Date() });
  return insertedId;
}

/** Attach one of the user's photos to their chat; returns its number in the chat (1, 2, ...) or null.
    Both the photo and the chat must belong to userId. */
export async function attachPhoto(chatId, userId, photoId) {
  const photo = await photos.findOne({ _id: String(photoId), userId }, { projection: { _id: 1 } });
  if (!photo) return null;
  const c = await chats.findOneAndUpdate({ _id: chatId, userId }, { $addToSet: { photoIds: photo._id } },
    { returnDocument: 'after', projection: { photoIds: 1 } });
  return c ? c.photoIds.indexOf(photo._id) + 1 : null;
}

/** Photo n of this chat, re-checked against the chat's owner. */
export async function loadPhoto(chatId, userId, n) {
  const c = await chats.findOne({ _id: chatId, userId }, { projection: { photoIds: 1 } });
  const id = c?.photoIds?.[n - 1];
  const p = id && (await photos.findOne({ _id: id, userId }));
  return p ? { mime: p.mime, data: Buffer.from(p.data.buffer) } : null;
}

/** One photo by id, only for its owner. */
export const ownPhoto = (userId, id) => photos.findOne({ _id: String(id), userId });
