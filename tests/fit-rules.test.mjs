import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitSchema } from '../extension/lib/schemas.js';
import { repairFit, quoteFound, validateSchema } from '../extension/lib/validate.js';

const resume = 'Built production Node.js APIs for a workflow platform.';
const posting = 'Production Java backend experience is required.\nFamiliarity with Go is a plus.';
const facts = { location: 'Bengaluru', workMode: 'onsite', hours: null, pay: null, experienceAsked: '5+ years', level: 'senior', employmentType: 'employee' };
const javaGap = {
  requirement: 'Production Java', severity: 'dealbreaker', detail: 'Your résumé shows Node.js, not Java.',
  postingQuote: 'Production Java backend experience is required.', resumeQuote: resume,
};
const nodeMatch = { requirement: 'Backend APIs', evidence: 'You built production APIs.', postingQuote: null, resumeQuote: resume };
const base = {
  decision: 'skip', headline: 'Java is required and not shown', reason: 'The role requires production Java; your résumé shows Node.js only.',
  facts, matches: [nodeMatch], gaps: [javaGap], unclear: null, nextStep: 'Look for backend roles that accept Node.js.', postingConcern: null,
};
const repair = (fit, postingText = posting) => repairFit(fit, fitSchema, postingText, resume);

test('a consistent answer passes through unchanged', () => {
  const { fit, repairs } = repair(base);
  assert.deepEqual(repairs, []);
  assert.deepEqual(fit, base);
  assert.deepEqual(validateSchema(fitSchema, fit), []);
});

test('an invented quote is dropped, and the result is kept', () => {
  const { fit, repairs } = repair({ ...base, matches: [{ ...nodeMatch, postingQuote: 'Any programming language.', resumeQuote: 'Shipped Spring services.' }] });
  assert.equal(fit.decision, 'skip');
  assert.equal(fit.matches[0].postingQuote, null);
  assert.equal(fit.matches[0].resumeQuote, null);
  assert.equal(repairs.length, 2);
});

test('a quote is verified before anything is shortened, and an over-long quote is dropped, never cut', () => {
  const longQuote = `${'Production Java backend experience is required. '.repeat(5)}`.trim();
  const { fit, repairs } = repair({ ...base, gaps: [{ ...javaGap, postingQuote: longQuote }] }, longQuote);
  assert.equal(fit.gaps[0].postingQuote, null);
  assert.match(repairs.join(), /too long/);
  assert.equal(repair(base).fit.gaps[0].postingQuote, javaGap.postingQuote); // a real, short quote is kept as is
});

test('over-long text is cut at a word instead of failing', () => {
  const { fit } = repair({ ...base, headline: 'word '.repeat(40).trim() });
  assert.ok(fit.headline.length <= 90);
  assert.match(fit.headline, /word…$/);
});

// Models often explain a preference conflict (pay below the minimum, night shifts) in the reason, not as a gap.
test('a skip is kept even without a blocking gap', () => {
  const { fit, repairs } = repair({ ...base, gaps: [] });
  assert.equal(fit.decision, 'skip');
  assert.deepEqual(repairs, []);
});

test('a dealbreaker under another decision is softened, and the decision is kept', () => {
  const { fit } = repair({ ...base, decision: 'apply' });
  assert.equal(fit.decision, 'apply');
  assert.equal(fit.gaps[0].severity, 'missing_must_have');
});

test('a posting concern needs a real quote from the posting', () => {
  const concern = { kind: 'upfront_payment', note: 'Asks for a fee.', postingQuote: 'pay a training fee of ₹5,000', verify: 'Check the careers site.' };
  assert.equal(repair({ ...base, postingConcern: concern }).fit.postingConcern, null);
  assert.deepEqual(repair({ ...base, postingConcern: concern }, `${posting}\nPlease pay a training fee of ₹5,000 before joining.`).fit.postingConcern, concern);
});

test('no decision, headline or reason means there is nothing to show', () => {
  assert.equal(repair({ ...base, decision: 'check_first' }).fit, null);
  assert.equal(repair({ ...base, reason: '  ' }).fit, null);
  assert.equal(repair(null).fit, null);
});

test('quotes match through LinkedIn formatting: Unicode bold, bullets, curly quotes, dashes', () => {
  assert.ok(quoteFound('Required: 5+ years', '𝗥𝗲𝗾𝘂𝗶𝗿𝗲𝗱: 𝟱+ 𝘆𝗲𝗮𝗿𝘀'));
  assert.ok(quoteFound('Build agents - end to end', '● Build agents — end to end'));
  assert.ok(quoteFound('Jan 2022–present', 'Senior Engineer (Jan 2022 – present)'));
  assert.ok(quoteFound("the team's roadmap", 'Own the team’s roadmap'));
  assert.ok(!quoteFound('Kubernetes', posting));
});
