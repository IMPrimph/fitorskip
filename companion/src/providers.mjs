// Runs one structured request through the user's own coding-agent CLI (their own login), with no tools.
import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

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

// Claude Code: one fresh, non-persisted print-mode run with no tools, MCP servers or settings.
async function runClaude(workDirectory, { model, instructions, input, schema }) {
  const claudeArguments = ['-p', '--model', model || 'sonnet', '--system-prompt', instructions, '--tools', '', '--strict-mcp-config', '--setting-sources', '',
    '--no-session-persistence', '--output-format', 'json', '--json-schema', JSON.stringify(schema)];
  const { exitCode, standardOutput, standardError } = await run('claude', claudeArguments, { cwd: workDirectory, input });
  let parsed;
  try { parsed = JSON.parse(standardOutput); } catch { throw new Error(`claude exit ${exitCode}: ${(standardError || standardOutput).slice(0, 300)}`); }
  if (parsed.is_error) throw new Error(parsed.result || 'claude reported an error');
  if (!parsed.structured_output) throw new Error('claude returned no structured output');
  return parsed.structured_output;
}

// Codex: one ephemeral, read-only exec run.
async function runCodex(workDirectory, { model, instructions, input, schema }) {
  const runId = randomUUID();
  const schemaPath = join(workDirectory, `schema-${runId}.json`);
  const outputPath = join(workDirectory, `out-${runId}.json`);
  await writeFile(schemaPath, JSON.stringify(schema));
  const codexArguments = ['exec', '--skip-git-repo-check', '--ephemeral', '--sandbox', 'read-only', '-c', 'mcp_servers={}', '-c', 'model_reasoning_effort="low"',
    '--output-schema', schemaPath, '-o', outputPath, ...(model ? ['-m', model] : []), '-'];
  try {
    const { exitCode, standardError } = await run('codex', codexArguments, { cwd: workDirectory, input: `${instructions}\n\nINPUT (JSON):\n${input}` });
    try { return JSON.parse(await readFile(outputPath, 'utf8')); } catch {
      const apiMessage = standardError.match(/"message":"([^"]+)"/)?.[1];
      throw new Error(`codex exit ${exitCode}: ${apiMessage || standardError.trim().split('\n').pop()?.slice(0, 300) || 'no output'}`);
    }
  } finally {
    await rm(schemaPath, { force: true });
    await rm(outputPath, { force: true });
  }
}

export async function runStructured(dataDirectory, request) {
  const workDirectory = join(dataDirectory, 'work');
  await mkdir(workDirectory, { recursive: true });
  if (request.provider === 'claude') return runClaude(workDirectory, request);
  if (request.provider === 'codex') return runCodex(workDirectory, request);
  throw new Error(`unknown provider "${request.provider}"`);
}
