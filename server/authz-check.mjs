// Authorization check: user isolation, chat isolation, the turn lock and the WebFetch gate. No Claude calls:
// the server runs with a stand-in tutor, against a throwaway database (dropped at the end).
//   npm run authz        (needs MongoDB running)
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

process.env.MONGO_DB = 'fink_authz_test';
const PORT = 8799, BASE = `http://127.0.0.1:${PORT}`;
const results = [];
const check = async (name, fn) => {
  try { await fn(); results.push(['ok  ', name]); } catch (e) { results.push(['FAIL', `${name}: ${e.message}`]); }
};

const server = spawn(process.execPath, ['src/server.js'], { env: { ...process.env, PORT: String(PORT), FINK_FAKE_TUTOR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverOut = '';
server.stdout.on('data', (d) => { serverOut += d; });
server.stderr.on('data', (d) => { serverOut += d; });
for (let i = 0; i < 50 && !/Fink server on/.test(serverOut); i++) await new Promise((r) => setTimeout(r, 200));
if (!/Fink server on/.test(serverOut)) { console.error(serverOut); server.kill(); process.exit(1); }

const api = (token) => async (method, path, body) => {
  const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const text = r.headers.get('content-type')?.includes('event-stream') ? '' : await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: r.status, json };
};
const signIn = async (name) => (await api()('POST', '/api/auth/demo', { name })).json.token;
const PNG = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000' + '1f15c4890000000a49444154789c6300010000050001' + '0d0a2db40000000049454e44ae426082', 'hex').toString('base64');

const tokA = await signIn('Asha'), tokB = await signIn('Bilal');
const A = api(tokA), B = api(tokB);
const chatA = (await A('POST', '/api/chats', { language: 'en' })).json.id;
const chatA2 = (await A('POST', '/api/chats', { language: 'en' })).json.id;
const chatB = (await B('POST', '/api/chats', { language: 'en' })).json.id;
const photoA = (await A('POST', '/api/photos', { dataUrl: PNG })).json.id;
const photoA2 = (await A('POST', '/api/photos', { dataUrl: PNG })).json.id;

await check('no token: 401', async () => assert.equal((await api()('GET', '/api/chats')).status, 401));
await check('forged token: 401', async () => assert.equal((await api(`${chatA}.AAAA`)('GET', '/api/chats')).status, 401));
await check("B can't see A's chat", async () => assert.equal((await B('GET', `/api/chats/${chatA}`)).status, 404));
await check("B can't stream A's events", async () => assert.equal((await B('GET', `/api/chats/${chatA}/events`)).status, 404));
await check("B can't send a turn to A's chat", async () => assert.equal((await B('POST', `/api/chats/${chatA}/turns`, { text: 'hi' })).status, 404));
await check("B can't stop A's chat", async () => assert.equal((await B('POST', `/api/chats/${chatA}/stop`)).status, 404));
await check("B's chat list has only B's chat", async () => assert.deepEqual((await B('GET', '/api/chats')).json.map((c) => c.id), [chatB]));
await check("B can't open A's photo", async () => assert.equal((await B('GET', `/api/photos/${photoA}`)).status, 404));
await check('A can open own photo', async () => assert.equal((await A('GET', `/api/photos/${photoA}`)).status, 200));
await check("B can't attach A's photo to B's chat", async () => assert.equal((await B('POST', `/api/chats/${chatB}/photos`, { photoId: photoA })).status, 404));
await check("B can't attach a photo to A's chat", async () => assert.equal((await B('POST', `/api/chats/${chatA}/photos`, { photoId: photoA })).status, 404));
await check("B's turn naming A's photo doesn't attach it", async () => {
  // the turn may start, but the photo must not join B's chat
  await B('POST', `/api/chats/${chatB}/turns`, { text: 'look', photoId: photoA });
  await new Promise((r) => setTimeout(r, 300));
  assert.equal((await B('GET', `/api/chats/${chatB}`)).json.photos, 0);
});
await check('A attaches own photos to two chats', async () => {
  assert.equal((await A('POST', `/api/chats/${chatA}/photos`, { photoId: photoA })).json.n, 1);
  assert.equal((await A('POST', `/api/chats/${chatA2}/photos`, { photoId: photoA2 })).json.n, 1);
});
await check('two turns at once on one chat: one 202, one 409', async () => {
  await new Promise((r) => setTimeout(r, 1500)); // let earlier turns finish
  const codes = (await Promise.all([A('POST', `/api/chats/${chatA}/turns`, { text: 'one' }), A('POST', `/api/chats/${chatA}/turns`, { text: 'two' })]))
    .map((r) => r.status).sort();
  assert.deepEqual(codes, [202, 409]);
});
await check('the reply arrives on the event stream (SSE, replayed from MongoDB)', async () => {
  await new Promise((r) => setTimeout(r, 1500));
  const ctl = new AbortController();
  const r = await fetch(`${BASE}/api/chats/${chatA}/events?from=0`, { headers: { authorization: `Bearer ${tokA}` }, signal: ctl.signal });
  const reader = r.body.getReader(); let text = '';
  const until = Date.now() + 3000;
  while (!text.includes('fake tutor: hello') && Date.now() < until) { const { value, done } = await reader.read(); if (done) break; text += new TextDecoder().decode(value); }
  ctl.abort();
  assert.ok(text.includes('"type":"brain"') && text.includes('fake tutor: hello'), 'no reply on the stream');
});
// Chat isolation inside the tools: a tool made for chat A2 can't reach chat A's photo, nor another user's.
const { tutorToolDefs } = await import('./src/tutorTools.js');
const { loadPhoto } = await import('./src/library.js');
const { db, users, close } = await import('./src/db.js');
const userA = (await db.collection('chats').findOne({ _id: chatA })).userId;
const userB = (await db.collection('chats').findOne({ _id: chatB })).userId;
const viewPhoto = (chatId, userId) => tutorToolDefs({ state: { answers: ['5'] }, turn: { says: 0, said: '' }, publish: async () => {},
  loadPhoto: (n) => loadPhoto(chatId, userId, n), setTitle: async () => {}, log: () => {} }).find((t) => t.name === 'view_photo').handler;
await check('view_photo in chat A: photo 1 is an image', async () => assert.equal((await viewPhoto(chatA, userA)({ n: 1 })).content[0].type, 'image'));
await check('view_photo in chat A: photo 2 does not exist', async () => assert.equal((await viewPhoto(chatA, userA)({ n: 2 })).isError, true));
await check("view_photo made for user B on A's chat: nothing", async () => assert.equal((await viewPhoto(chatA, userB)({ n: 1 })).isError, true));
await check('set_title refuses a title that states the answer', async () => {
  const setTitle = tutorToolDefs({ state: { answers: ['5'] }, turn: { says: 0, said: '' }, publish: async () => {}, loadPhoto: async () => null, setTitle: async () => {}, log: () => {} })
    .find((t) => t.name === 'set_title').handler;
  assert.equal((await setTitle({ title: 'Solve 2x = 10, x = 5' })).isError, true);
  assert.equal((await setTitle({ title: 'Linear equation 2x = 10' })).isError, undefined);
});
await check('events were stored in order with the fake reply', async () => {
  const evs = await db.collection('events').find({ chatId: chatA }).sort({ seq: 1 }).toArray();
  assert.deepEqual(evs.map((e) => e.seq), evs.map((_, i) => i));
  assert.ok(evs.some((e) => e.type === 'say' && e.text === 'fake tutor: hello'));
});

// WebFetch gate
const { fetchRefusal } = await import('./src/harness.js');
await check('WebFetch gate', async () => {
  assert.equal(fetchRefusal('https://en.wikipedia.org/wiki/Quadratic_equation'), null);
  for (const u of ['http://en.wikipedia.org/', 'https://localhost/', 'https://10.0.0.1/', 'https://[::1]/', 'https://example.com/', 'https://wikipedia.org.evil.com/'])
    assert.ok(fetchRefusal(u), u);
});

void users;
server.kill();
await db.dropDatabase();
await close();
for (const [s, n] of results) console.log(s, n);
const failed = results.filter(([s]) => s === 'FAIL').length;
console.log(failed ? `${failed} failed` : `all ${results.length} checks ok`);
process.exit(failed ? 1 : 0);
