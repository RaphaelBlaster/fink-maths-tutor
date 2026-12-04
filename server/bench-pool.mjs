// Pool benchmark: N chats send two turns at the same moment; reports time to the first reply, turn time and the
// memory of the Claude processes. Real Claude calls (about 2N turns).
//   node bench-pool.mjs <keepWarmMs> [chats=3] [maxLive=2]
import { spawn, execFileSync } from 'node:child_process';

const KEEP = Number(process.argv[2] || 0), N = Number(process.argv[3] || 3), MAX = Number(process.argv[4] || 2);
const PORT = 8790, BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, ['src/server.js'], {
  env: { ...process.env, PORT: String(PORT), MAX_LIVE: String(MAX), KEEP_WARM_MS: String(KEEP), MONGO_DB: 'fink_bench' }, stdio: ['ignore', 'pipe', 'pipe'] });
let out = ''; server.stdout.on('data', (d) => { out += d; }); server.stderr.on('data', (d) => { out += d; });
for (let i = 0; i < 100 && !/claude check: \w+/.test(out); i++) await new Promise((r) => setTimeout(r, 200));

// memory of the SDK's Claude processes, sampled every 500 ms
const mem = [];
const sampler = setInterval(() => {
  try {
    const csv = execFileSync('powershell', ['-NoProfile', '-Command',
      "Get-Process | Where-Object { $_.Path -like '*claude-agent-sdk-win32*' } | ForEach-Object { $_.WorkingSet64 }"], { encoding: 'utf8' });
    const sizes = csv.split(/\s+/).filter(Boolean).map(Number);
    mem.push({ n: sizes.length, mb: sizes.reduce((a, b) => a + b, 0) / 2 ** 20, each: sizes.map((s) => Math.round(s / 2 ** 20)) });
  } catch { /* sampling only */ }
}, 500);

const token = (await (await fetch(`${BASE}/api/auth/demo`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"name":"Bench"}' })).json()).token;
const H = { 'content-type': 'application/json', authorization: `Bearer ${token}` };
const chats = [];
for (let i = 0; i < N; i++) chats.push((await (await fetch(`${BASE}/api/chats`, { method: 'POST', headers: H, body: '{}' })).json()).id);

/** Send a turn and wait for its turn_done; returns { firstSayMs, totalMs, queued }. */
async function turn(chatId, text) {
  const from = (await (await fetch(`${BASE}/api/chats/${chatId}`, { headers: H })).json()).events;
  const ctl = new AbortController();
  const stream = await fetch(`${BASE}/api/chats/${chatId}/events?from=${from}`, { headers: H, signal: ctl.signal });
  const t0 = Date.now();
  const r = await fetch(`${BASE}/api/chats/${chatId}/turns`, { method: 'POST', headers: H, body: JSON.stringify({ text }) });
  if (r.status !== 202) throw new Error(`turn: ${r.status}`);
  const reader = stream.body.getReader(); let buf = '', firstSay = null, queued = false, error = null;
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    buf += new TextDecoder().decode(value);
    let k; while ((k = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, k); buf = buf.slice(k + 2);
      const e = JSON.parse(/data: (.*)/.exec(block)?.[1] ?? 'null'); if (!e) continue;
      if (e.type === 'say' && firstSay === null) firstSay = Date.now() - t0;
      if (e.type === 'progress' && /free tutor/.test(e.label)) queued = true;
      if (e.type === 'error') error = e.message;
      if (e.type === 'turn_done') { ctl.abort(); return { firstSayMs: firstSay, totalMs: Date.now() - t0, queued, error }; }
    }
  }
  return { error: 'stream ended' };
}

const rounds = [];
for (const [i, text] of ['solve x^2 - 7x + 12 = 0, how do i start?', 'i think i should factor it. what should i look for?'].entries()) {
  const t0 = Date.now();
  const res = await Promise.all(chats.map((c) => turn(c, text)));
  rounds.push({ round: i + 1, wallMs: Date.now() - t0, turns: res });
}
clearInterval(sampler);
const health = await (await fetch(`${BASE}/api/health`)).json();
server.kill();
process.env.MONGO_DB = 'fink_bench';
const { db, close } = await import('./src/db.js');
await db.dropDatabase(); await close();

const peak = mem.reduce((m, s) => (s.mb > m.mb ? s : m), { mb: 0, n: 0, each: [] });
console.log(JSON.stringify({ keepWarmMs: KEEP, chats: N, maxLive: MAX, rounds, peakProcesses: Math.max(...mem.map((s) => s.n)), peakMemoryMB: Math.round(peak.mb),
  perProcessMB: peak.each, poolAtEnd: health.pool }, null, 1));
process.exit(0);
