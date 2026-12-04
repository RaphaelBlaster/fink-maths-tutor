// MongoDB: the one place a chat lives, so any server process can pick it up again.
//
//   users       { _id, name, createdAt }
//   chats       { _id, userId, sessionId, started, busyUntil, nextSeq, title, photoIds[], state, createdAt, updatedAt }
//   events      { chatId, seq, ...event }        what the browser draws, in order
//   photos      { _id, userId, mime, data, createdAt }   the student's photo library (kept; owner-only)
//   transcript  { key, at, i, entry }            Claude Code's own history, through the SDK's sessionStore
//   config      { _id: 'auth', secret }
import { MongoClient } from 'mongodb';
import { randomBytes } from 'node:crypto';

const client = new MongoClient(process.env.MONGO_URL || 'mongodb://127.0.0.1:27017', { serverSelectionTimeoutMS: 5000 });
await client.connect();
export const db = client.db(process.env.MONGO_DB || 'fink');
export const users = db.collection('users');
export const chats = db.collection('chats');
export const events = db.collection('events');
export const photos = db.collection('photos');
export const transcript = db.collection('transcript');
const config = db.collection('config');

await Promise.all([
  events.createIndex({ chatId: 1, seq: 1 }, { unique: true }),
  chats.createIndex({ userId: 1, updatedAt: -1 }),
  photos.createIndex({ userId: 1, createdAt: -1 }),
  transcript.createIndex({ key: 1, at: 1, i: 1 }),
  transcript.createIndex({ sid: 1 }),
  transcript.createIndex({ key: 1, uuid: 1 }, { unique: true, partialFilterExpression: { uuid: { $type: 'string' } } }),
]);

/** The secret that signs sign-in tokens: from the environment, or made once and kept in the database. */
export async function authSecret() {
  if (process.env.FINK_AUTH_SECRET) return process.env.FINK_AUTH_SECRET;
  const fresh = randomBytes(32).toString('hex');
  const doc = await config.findOneAndUpdate({ _id: 'auth' }, { $setOnInsert: { secret: fresh } }, { upsert: true, returnDocument: 'after' });
  return doc.secret;
}

// Claude Code's history, mirrored into MongoDB so a chat can be resumed after a restart or on another server.
const keyOf = (k) => `${k.projectKey}/${k.sessionId}/${k.subpath ?? ''}`;
let tick = 0; // keeps rows from one millisecond in order
export const sessionStore = {
  async append(key, entries) {
    if (!entries?.length) return;
    const k = keyOf(key), at = Date.now() * 1000 + (tick++ % 1000);
    // An entry's uuid makes a retried batch harmless: the same uuid is written once.
    await transcript.bulkWrite(entries.map((entry, i) => (entry.uuid
      ? { updateOne: { filter: { key: k, uuid: entry.uuid }, update: { $setOnInsert: { key: k, sid: key.sessionId, uuid: entry.uuid, at, i, entry } }, upsert: true } }
      : { insertOne: { document: { key: k, sid: key.sessionId, at, i, entry } } })), { ordered: true });
  },
  async load(key) {
    const rows = await transcript.find({ key: keyOf(key) }).sort({ at: 1, i: 1 }).toArray();
    return rows.length ? rows.map((r) => r.entry) : null;
  },
};

/** Has Claude Code saved anything for this session (so it can be resumed)? */
export const hasHistory = async (sessionId) => !!(await transcript.findOne({ sid: sessionId }, { projection: { _id: 1 } }));

export const close = () => client.close();
