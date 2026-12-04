// Local-only HTTP server the FitOrSkip extension talks to in "Claude Code or Codex on this computer" mode.
// Binds 127.0.0.1, requires the pairing code, rejects requests from web pages, runs one request at a time.
// The extension owns the prompts and schemas; this only executes them through the user's CLI.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { runStructured, isInstalled } from './providers.mjs';

export const version = '2.0.1';
const allowedProviders = new Set(['claude', 'codex']);
const modelPattern = /^[\w.:\-/]{0,80}$/;

export async function pairingCode(dataDirectory) {
  const codePath = join(dataDirectory, 'pairing-code');
  if (existsSync(codePath)) return (await readFile(codePath, 'utf8')).trim();
  await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
  const code = randomBytes(12).toString('hex');
  await writeFile(codePath, code + '\n', { mode: 0o600 });
  return code;
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 400_000) throw new Error('request too large');
  }
  return JSON.parse(body || '{}');
}

export async function startServer({ dataDirectory, port }) {
  await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
  const code = await pairingCode(dataDirectory);
  let queue = Promise.resolve();

  const server = createServer(async (request, response) => {
    const origin = request.headers.origin || '';
    if (origin && !origin.startsWith('chrome-extension://')) return sendJson(response, 403, { error: 'requests from web pages are not allowed' });
    if (request.headers['x-fitorskip-code'] !== code) return sendJson(response, 401, { error: 'wrong pairing code' });

    if (request.method === 'GET' && request.url === '/ready') return sendJson(response, 200, { version });

    if (request.method === 'GET' && request.url === '/health') {
      const [claude, codex] = await Promise.all([isInstalled('claude'), isInstalled('codex')]);
      return sendJson(response, 200, { ok: true, version, providers: { claude, codex } });
    }

    if (request.method === 'POST' && request.url === '/run') {
      try {
        const { provider, model = '', instructions, input, schema } = await readJsonBody(request);
        if (!allowedProviders.has(provider)) return sendJson(response, 400, { error: 'provider must be claude or codex' });
        if (!modelPattern.test(model)) return sendJson(response, 400, { error: 'invalid model name' });
        if (typeof instructions !== 'string' || typeof input !== 'string' || !schema || typeof schema !== 'object') return sendJson(response, 400, { error: 'instructions, input and schema are required' });
        const startedAt = Date.now();
        const job = queue.then(() => runStructured(dataDirectory, { provider, model, instructions, input, schema }));
        queue = job.catch(() => {});
        const result = await job;
        console.log(`[run] ${provider}${model ? '/' + model : ''} ok in ${Math.round((Date.now() - startedAt) / 1000)}s`);
        return sendJson(response, 200, { result });
      } catch (runError) {
        console.error('[run] failed:', runError.message);
        return sendJson(response, 500, { error: runError.message });
      }
    }
    sendJson(response, 404, { error: 'not found' });
  });

  await new Promise((resolve, reject) => {
    server.once('error', (listenError) => reject(listenError.code === 'EADDRINUSE'
      ? new Error(`port ${port} is already in use (is FitOrSkip Helper already running?)`)
      : listenError));
    server.listen(port, '127.0.0.1', resolve);
  });
  return { server, code };
}
