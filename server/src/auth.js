// Who is asking. A token is "<userId>.<signature>"; the browser keeps it in an httpOnly cookie (an EventSource
// can't send headers), other clients send "Authorization: Bearer <token>".
//
// DEMO sign-in: the server makes a user from a name and never sees a password. Replace with real sign-in
// (OAuth, Cognito, ...) before real students use it; requireUser stays the same.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { users, authSecret } from './db.js';

const SECRET = await authSecret();
const COOKIE = 'fink_token';
const sign = (userId) => createHmac('sha256', SECRET).update(userId).digest('base64url');

export function userFromToken(token) {
  const [userId, sig] = String(token || '').split('.');
  if (!userId || !sig) return null;
  const want = Buffer.from(sign(userId)), got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? userId : null;
}

function tokenOf(req) {
  const h = req.get('authorization');
  if (h?.startsWith('Bearer ')) return h.slice(7);
  const m = /(?:^|;\s*)fink_token=([^;]+)/.exec(req.get('cookie') || '');
  return m ? decodeURIComponent(m[1]) : null;
}

export function requireUser(req, res, next) {
  const id = userFromToken(tokenOf(req));
  if (!id) return res.status(401).json({ error: 'sign in first' });
  req.user = { id };
  next();
}

export async function demoSignIn(req, res) {
  // Signed in already (same browser): keep the same user, so their chats and photos stay theirs.
  const existing = userFromToken(tokenOf(req));
  const name = String(req.body?.name || '').trim().slice(0, 60);
  let id = existing && (await users.findOne({ _id: existing })) ? existing : null;
  if (id) { if (name) await users.updateOne({ _id: id }, { $set: { name } }); }
  else { id = randomUUID(); await users.insertOne({ _id: id, name, createdAt: new Date() }); }
  const token = `${id}.${sign(id)}`;
  res.setHeader('set-cookie', `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${60 * 60 * 24 * 365}`);
  res.json({ userId: id, token });
}
