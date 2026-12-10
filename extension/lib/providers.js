// AI connections: the user's own Anthropic or OpenAI API key (called straight from the extension),
// or the local FitOrSkip companion that runs the user's own Claude Code / Codex CLI.
import { Anthropic } from '../vendor/anthropic.js';
import { providerSchema } from './schemas.js';

export const COMPANION_URL = 'http://127.0.0.1:47321';
export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5-5';

export class ProviderError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

function parseJsonText(text) {
  try { return JSON.parse(text); } catch { throw new ProviderError('bad_output', 'The AI returned something that was not valid JSON.'); }
}

async function runAnthropic({ apiKey, model }, { instructions, input, schema }) {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 0 });
  let response;
  try {
    response = await client.beta.messages.create({
      model: model || DEFAULT_ANTHROPIC_MODEL,
      max_tokens: 16000,
      system: instructions,
      messages: [{ role: 'user', content: input }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: providerSchema(schema) } },
      // If the model declines on safety grounds, let the API retry on its default fallback model.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
  } catch (requestError) {
    if (requestError instanceof Anthropic.AuthenticationError) throw new ProviderError('auth', 'Your Anthropic API key was rejected.');
    if (requestError instanceof Anthropic.RateLimitError) throw new ProviderError('limit', 'Anthropic says you hit a rate or usage limit. Try again later.');
    if (requestError instanceof Anthropic.APIConnectionError) throw new ProviderError('network', 'Could not reach Anthropic. Check your connection.');
    if (requestError instanceof Anthropic.APIError) throw new ProviderError('provider', `Anthropic error: ${requestError.message}`);
    throw requestError;
  }
  if (response.stop_reason === 'refusal') throw new ProviderError('refusal', 'The AI declined to answer this one.');
  if (response.stop_reason === 'max_tokens') throw new ProviderError('bad_output', 'The answer was cut off.');
  const text = response.content.filter((block) => block.type === 'text').map((block) => block.text).join('');
  return parseJsonText(text);
}

async function runOpenAI({ apiKey, model }, { instructions, input, schema }) {
  if (!model) throw new ProviderError('config', 'Choose an OpenAI model in Settings.');
  let response;
  try {
    response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        instructions,
        input,
        text: { format: { type: 'json_schema', name: 'result', strict: true, schema: providerSchema(schema) } },
      }),
    });
  } catch { throw new ProviderError('network', 'Could not reach OpenAI. Check your connection.'); }
  const body = await response.json().catch(() => ({}));
  if (response.status === 401) throw new ProviderError('auth', 'Your OpenAI API key was rejected.');
  if (response.status === 429) throw new ProviderError('limit', 'OpenAI says you hit a rate or usage limit. Try again later.');
  if (!response.ok) throw new ProviderError('provider', `OpenAI error: ${body.error?.message || response.status}`);
  const message = (body.output || []).find((item) => item.type === 'message');
  const refusal = message?.content?.find((part) => part.type === 'refusal');
  if (refusal) throw new ProviderError('refusal', 'The AI declined to answer this one.');
  const text = message?.content?.find((part) => part.type === 'output_text')?.text;
  if (!text) throw new ProviderError('bad_output', 'OpenAI returned no answer.');
  return parseJsonText(text);
}

async function runCompanion({ pairingCode, localProvider, localModel }, { instructions, input, schema }) {
  let response;
  try {
    response = await fetch(`${COMPANION_URL}/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-fitorskip-code': pairingCode },
      body: JSON.stringify({ provider: localProvider, model: localModel, instructions, input, schema: providerSchema(schema) }),
    });
  } catch { throw new ProviderError('companion_down', 'FitOrSkip Helper is not running on this computer.'); }
  const body = await response.json().catch(() => ({}));
  if (response.status === 401) throw new ProviderError('pairing', 'The pairing code is wrong or expired.');
  // The helper passes the CLI's own error through; a lapsed CLI login is fixed in Terminal, not in Settings.
  if (!response.ok && /oauth|failed to authenticate|not logged in|\/login|please log ?in/i.test(body.error || '')) {
    const [cliName, loginCommand] = localProvider === 'codex' ? ['Codex', 'codex login'] : ['Claude Code', 'claude auth login'];
    throw new ProviderError('cli_login', `${cliName} is signed out on this computer. Run "${loginCommand}" in Terminal, then try again.`);
  }
  if (!response.ok) throw new ProviderError('provider', body.error || `Helper error ${response.status}`);
  return body.result;
}

export async function runModel(connection, secrets, request) {
  if (connection.mode === 'anthropic') {
    if (!secrets.anthropic) throw new ProviderError('config', 'Add your Anthropic API key in Settings.');
    return runAnthropic({ apiKey: secrets.anthropic, model: connection.anthropicModel }, request);
  }
  if (connection.mode === 'openai') {
    if (!secrets.openai) throw new ProviderError('config', 'Add your OpenAI API key in Settings.');
    return runOpenAI({ apiKey: secrets.openai, model: connection.openaiModel }, request);
  }
  if (connection.mode === 'local') {
    if (!connection.pairingCode) throw new ProviderError('pairing', 'Paste the pairing code from FitOrSkip Helper in Settings.');
    return runCompanion(connection, request);
  }
  throw new ProviderError('config', 'Connect an AI provider in Settings.');
}

export async function listOpenAIModels(apiKey) {
  const response = await fetch('https://api.openai.com/v1/models', { headers: { authorization: `Bearer ${apiKey}` } });
  if (!response.ok) throw new ProviderError(response.status === 401 ? 'auth' : 'provider', 'Could not list OpenAI models with this key.');
  const body = await response.json();
  return body.data.map((model) => model.id).filter((id) => /^(gpt|o\d|chatgpt)/.test(id) && !/(audio|realtime|transcribe|tts|image|search|embedding)/.test(id)).sort();
}

export async function companionHealth(pairingCode) {
  try {
    const response = await fetch(`${COMPANION_URL}/health`, { headers: { 'x-fitorskip-code': pairingCode } });
    const body = await response.json().catch(() => ({}));
    if (response.status === 401) return { ok: false, code: 'pairing' };
    return response.ok ? { ok: true, ...body } : { ok: false, code: 'provider' };
  } catch { return { ok: false, code: 'companion_down' }; }
}
