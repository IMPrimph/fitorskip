import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runModel } from '../extension/lib/providers.js';

const request = { instructions: 'grade', input: '{}', schema: { type: 'object', properties: {} } };

async function failWith(helperError, localProvider = 'claude') {
  globalThis.fetch = async () => new Response(JSON.stringify({ error: helperError }), { status: 500 });
  return runModel({ mode: 'local', pairingCode: 'code', localProvider, localModel: '' }, {}, request).catch((runError) => runError);
}

test('expired Claude Code login tells the user how to sign in again', async () => {
  const runError = await failWith('Failed to authenticate: OAuth session expired and could not be refreshed');
  assert.equal(runError.code, 'cli_login');
  assert.match(runError.message, /claude auth login/);
});

test('signed-out Codex points at codex login', async () => {
  const runError = await failWith('codex exit 1: Not logged in', 'codex');
  assert.equal(runError.code, 'cli_login');
  assert.match(runError.message, /codex login/);
});

test('other helper errors keep the raw message', async () => {
  const runError = await failWith('claude timed out after 180s');
  assert.equal(runError.code, 'provider');
  assert.equal(runError.message, 'claude timed out after 180s');
});
