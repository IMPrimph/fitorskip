// Runs the fit prompt on the fictional cases in fit-cases.json through your local Claude Code or Codex CLI,
// using the helper's own provider code, and checks each verdict.
// Manual, not part of `node --test`: node tests/eval-fit.mjs [claude|codex] [model]   (default: claude, the tool's default model)
import { readFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runStructured } from '../companion/src/providers.mjs';
import { FIT_INSTRUCTIONS, fitInput } from '../extension/lib/prompts.js';
import { fitSchema, providerSchema } from '../extension/lib/schemas.js';
import { repairFit } from '../extension/lib/validate.js';

const [provider = 'claude', model = ''] = process.argv.slice(2);
const cases = JSON.parse(await readFile(new URL('./fit-cases.json', import.meta.url), 'utf8'));
const dataDirectory = await mkdtemp(join(tmpdir(), 'fitorskip-eval-')); // like the helper: no project files around

async function evaluate(fitCase) {
  const input = fitInput({ resumeText: fitCase.resume, preferences: fitCase.preferences }, fitCase.job);
  const answer = await runStructured(dataDirectory, { provider, model, instructions: FIT_INSTRUCTIONS, input, schema: providerSchema(fitSchema) })
    .catch((runError) => { console.error(`[${fitCase.name}] ${runError.message.slice(0, 200)}`); return null; });
  const postingText = [fitCase.job.title, fitCase.job.description, fitCase.job.aboutCompany, ...Object.values(fitCase.job.topCard || {})].filter(Boolean).join('\n');
  const profileText = [fitCase.resume, ...Object.values(fitCase.preferences)].join('\n');
  return { fitCase, ...repairFit(answer, fitSchema, postingText, profileText) };
}

const results = [];
// Two at a time: more trips provider rate limits (Codex answered 429 at four).
for (let start = 0; start < cases.length; start += 2) results.push(...await Promise.all(cases.slice(start, start + 2).map(evaluate)));

let passed = 0;
for (const { fitCase, fit, repairs } of results) {
  const ok = fit?.decision === fitCase.expected;
  if (ok) passed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${fitCase.name}: expected ${fitCase.expected}, got ${fit?.decision ?? 'no result'}`);
  if (fit) console.log(`      ${fit.headline} | facts: ${[fit.facts.location, fit.facts.workMode, fit.facts.pay, fit.facts.experienceAsked].filter(Boolean).join(' · ')}${fit.unclear ? ` | not stated: ${fit.unclear}` : ''}`);
  if (repairs.length) console.log(`      repairs: ${repairs.join('; ')}`);
}
console.log(`\n${passed}/${cases.length} verdicts as expected (${provider}${model ? `/${model}` : ', default model'})`);
process.exitCode = passed === cases.length ? 0 : 1;
