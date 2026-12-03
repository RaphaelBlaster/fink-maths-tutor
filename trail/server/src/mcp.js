#!/usr/bin/env node
// tutor-ui MCP server (stdio, newline-delimited JSON-RPC 2.0). Spawned by Claude Code for one tutoring session.
// Every tool call is forwarded to the Fink server's /internal/ui, which validates it, stamps it with the
// active turn, runs the answer guard and pushes it to the browser over SSE. A rejection comes back to
// Claude as an error result so it can reword before anything reaches the student.
import { createInterface } from 'node:readline';
import { TOOLS } from './tools.js';

const URL_ = process.env.FINK_URL;          // e.g. http://127.0.0.1:8787/internal/ui
const SESSION = process.env.FINK_SESSION;
const SECRET = process.env.FINK_SECRET;

const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
const reply = (id, result) => send({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => send({ jsonrpc: '2.0', id, error: { code, message } });

async function callTool(name, args) {
  try {
    const r = await fetch(URL_, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-fink-secret': SECRET },
      body: JSON.stringify({ session: SESSION, tool: name, args: args ?? {} }),
    });
    const body = await r.json().catch(() => ({}));
    if (r.ok && body.ok) return { content: [{ type: 'text', text: body.note || 'shown to the student' }] };
    return { content: [{ type: 'text', text: body.error || `rejected (${r.status})` }], isError: true };
  } catch (e) {
    return { content: [{ type: 'text', text: `the Fink server is unreachable: ${e.message}` }], isError: true };
  }
}

const rl = createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let msg; try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  if (id === undefined || id === null) return; // notifications (initialized, cancelled): nothing to do
  switch (method) {
    case 'initialize':
      return reply(id, {
        protocolVersion: params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'tutor', version: '0.1.0' },
        instructions: 'Tools that draw on the student\'s screen. Only `say` text reaches the student.',
      });
    case 'ping': return reply(id, {});
    case 'tools/list': return reply(id, { tools: TOOLS });
    case 'tools/call': return reply(id, await callTool(params?.name, params?.arguments));
    case 'resources/list': return reply(id, { resources: [] });
    case 'prompts/list': return reply(id, { prompts: [] });
    default: return fail(id, -32601, `method not found: ${method}`);
  }
});
