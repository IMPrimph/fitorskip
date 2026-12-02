// Local-only HTTP server the FitOrSkip extension talks to. Binds 127.0.0.1, requires the pairing code,
// rejects requests from web pages, and runs one grading job at a time.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { grade, isInstalled, defaultModels } from './providers.mjs';

export const version = '1.0.0';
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
    if (body.length > 300_000) throw new Error('request too large');
  }
  return JSON.parse(body || '{}');
}

export async function startServer({ dataDirectory, port }) {
  await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
  const code = await pairingCode(dataDirectory);
  const fallbackProfilePath = join(dataDirectory, 'profile.md');
  const inFlight = new Map();
  let queue = Promise.resolve();

  const server = createServer(async (request, response) => {
    const origin = request.headers.origin || '';
    if (origin && !origin.startsWith('chrome-extension://')) return sendJson(response, 403, { error: 'requests from web pages are not allowed' });
    if (request.headers['x-fitorskip-code'] !== code) return sendJson(response, 401, { error: 'wrong pairing code' });

    if (request.method === 'GET' && request.url === '/health') {
      const [claude, codex] = await Promise.all([isInstalled('claude'), isInstalled('codex')]);
      return sendJson(response, 200, { ok: true, version, providers: { claude, codex }, defaultModels, hasProfileFile: existsSync(fallbackProfilePath) });
    }

    if (request.method === 'POST' && request.url === '/fit') {
      try {
        const { provider = 'claude', model = '', profile = '', job = {} } = await readJsonBody(request);
        if (!allowedProviders.has(provider)) return sendJson(response, 400, { error: 'provider must be claude or codex' });
        if (!modelPattern.test(model)) return sendJson(response, 400, { error: 'invalid model name' });
        if (!job.description || String(job.description).length < 100) return sendJson(response, 400, { error: 'job description missing' });
        const effectiveProfile = profile.trim() || (existsSync(fallbackProfilePath) ? await readFile(fallbackProfilePath, 'utf8') : '');
        if (effectiveProfile.trim().length < 200) return sendJson(response, 400, { error: 'add your resume/profile in the FitOrSkip popup first' });

        const runKey = `${provider}|${model}|${job.id}`;
        if (!inFlight.has(runKey)) {
          const run = queue.then(() => grade(dataDirectory, { provider, model, profile: effectiveProfile, job }));
          queue = run.catch(() => {});
          inFlight.set(runKey, run);
          run.finally(() => inFlight.delete(runKey));
        }
        const startedAt = Date.now();
        const fit = await inFlight.get(runKey);
        console.log(`[fit] ${provider}${model ? '/' + model : ''} · ${job.title} @ ${job.company} -> ${fit.score} ${fit.verdict} (${Math.round((Date.now() - startedAt) / 1000)}s)`);
        return sendJson(response, 200, { fit });
      } catch (fitError) {
        console.error('[fit] failed:', fitError.message);
        return sendJson(response, 500, { error: fitError.message });
      }
    }
    sendJson(response, 404, { error: 'not found' });
  });

  await new Promise((resolve, reject) => {
    server.once('error', (listenError) => reject(listenError.code === 'EADDRINUSE'
      ? new Error(`port ${port} is already in use (is FitOrSkip already running?)`)
      : listenError));
    server.listen(port, '127.0.0.1', resolve);
  });
  return { server, code };
}
