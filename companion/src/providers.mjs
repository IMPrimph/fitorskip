// Runs the grader through the user's own coding-agent CLI (their own subscription/login).
import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import { join } from 'node:path';
import { fitSchema, groundingPrompt, jobPrompt } from './grader.mjs';

export const defaultModels = { claude: 'sonnet', codex: '' }; // '' = whatever the user's Codex config uses

function run(command, commandArguments, { cwd, input, timeoutMs = 180_000 }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, commandArguments, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let standardOutput = '';
    let standardError = '';
    const timer = setTimeout(() => { child.kill('SIGTERM'); reject(new Error(`${command} timed out after ${timeoutMs / 1000}s`)); }, timeoutMs);
    child.stdout.on('data', (chunk) => { standardOutput += chunk; });
    child.stderr.on('data', (chunk) => { standardError += chunk; });
    child.on('error', (spawnError) => {
      clearTimeout(timer);
      reject(spawnError.code === 'ENOENT' ? new Error(`"${command}" is not installed or not on PATH`) : spawnError);
    });
    child.on('close', (exitCode) => { clearTimeout(timer); resolve({ exitCode, standardOutput, standardError }); });
    child.stdin.end(input ?? '');
  });
}

export async function isInstalled(command) {
  try {
    const { exitCode } = await run(command, ['--version'], { timeoutMs: 15_000 });
    return exitCode === 0;
  } catch { return false; }
}

// ---------- Claude Code ----------
// One grounded "base" session per (model, profile); each job is graded in a throwaway fork of it,
// so every job starts from the same grounding and nothing accumulates.

const claudeFlags = ['--tools', '', '--strict-mcp-config', '--setting-sources', '', '--output-format', 'json'];

async function runClaude(workDirectory, model, extraArguments, prompt) {
  const { exitCode, standardOutput, standardError } = await run('claude', ['-p', '--model', model, ...extraArguments, ...claudeFlags], { cwd: workDirectory, input: prompt });
  let parsed;
  try { parsed = JSON.parse(standardOutput); } catch { throw new Error(`claude exit ${exitCode}: ${standardError.slice(0, 300) || standardOutput.slice(0, 300)}`); }
  if (parsed.is_error) throw new Error(parsed.result || 'claude reported an error');
  return parsed;
}

const baseSessionPromises = new Map();

async function claudeBaseSession(dataDirectory, model, profile) {
  const workDirectory = join(dataDirectory, 'grader');
  await mkdir(workDirectory, { recursive: true });
  const sessionsPath = join(dataDirectory, 'claude-sessions.json');
  const key = createHash('sha256').update(model + '\n' + groundingPrompt(profile)).digest('hex').slice(0, 16);
  const sessions = existsSync(sessionsPath) ? JSON.parse(await readFile(sessionsPath, 'utf8')) : {};
  if (sessions[key]) return { sessionId: sessions[key].sessionId, workDirectory };
  if (!baseSessionPromises.has(key)) {
    baseSessionPromises.set(key, (async () => {
      const sessionId = randomUUID();
      await runClaude(workDirectory, model, ['--session-id', sessionId], `${groundingPrompt(profile)}\n\nRead this carefully; it's the grounding for every job I send. Reply with a 3-bullet summary of the candidate's hard constraints.`);
      const latest = existsSync(sessionsPath) ? JSON.parse(await readFile(sessionsPath, 'utf8')) : {};
      latest[key] = { sessionId, model, createdAt: new Date().toISOString() };
      await writeFile(sessionsPath, JSON.stringify(latest, null, 2));
      return sessionId;
    })().finally(() => baseSessionPromises.delete(key)));
  }
  return { sessionId: await baseSessionPromises.get(key), workDirectory };
}

async function gradeWithClaude(dataDirectory, model, profile, job) {
  const { sessionId, workDirectory } = await claudeBaseSession(dataDirectory, model, profile);
  const result = await runClaude(workDirectory, model, ['--resume', sessionId, '--fork-session', '--no-session-persistence', '--json-schema', JSON.stringify(fitSchema)], jobPrompt(job));
  if (!result.structured_output) throw new Error(result.result || 'claude returned no structured output');
  return result.structured_output;
}

// ---------- Codex ----------
// Codex can't fork a session, so each job is graded in one ephemeral run with the full grounding.

async function gradeWithCodex(dataDirectory, model, profile, job) {
  const workDirectory = join(dataDirectory, 'grader');
  await mkdir(workDirectory, { recursive: true });
  const runId = randomUUID();
  const schemaPath = join(workDirectory, `schema-${runId}.json`);
  const outputPath = join(workDirectory, `fit-${runId}.json`);
  await writeFile(schemaPath, JSON.stringify(fitSchema));
  const codexArguments = ['exec', '--skip-git-repo-check', '--ephemeral', '--sandbox', 'read-only', '-c', 'mcp_servers={}', '-c', 'model_reasoning_effort="low"',
    '--output-schema', schemaPath, '-o', outputPath, ...(model ? ['-m', model] : []), '-'];
  const { exitCode, standardError } = await run('codex', codexArguments, { cwd: workDirectory, input: `${groundingPrompt(profile)}\n\n${jobPrompt(job)}` });
  try {
    return JSON.parse(await readFile(outputPath, 'utf8'));
  } catch {
    const apiMessage = standardError.match(/"message":"([^"]+)"/)?.[1];
    throw new Error(`codex exit ${exitCode}: ${apiMessage || standardError.trim().split('\n').pop()?.slice(0, 300) || 'no output'}`);
  } finally {
    const { rm } = await import('node:fs/promises');
    await rm(schemaPath, { force: true });
    await rm(outputPath, { force: true });
  }
}

export async function grade(dataDirectory, { provider, model, profile, job }) {
  const chosenModel = model || defaultModels[provider];
  if (provider === 'claude') return gradeWithClaude(dataDirectory, chosenModel, profile, job);
  if (provider === 'codex') return gradeWithCodex(dataDirectory, chosenModel, profile, job);
  throw new Error(`unknown provider "${provider}"`);
}
