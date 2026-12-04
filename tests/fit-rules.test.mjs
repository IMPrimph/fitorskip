import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitSchema } from '../extension/lib/schemas.js';
import { checkFitRules, validateSchema } from '../extension/lib/validate.js';

const resume = 'Built production Node.js APIs for a workflow platform.';
const profile = `${resume}\nRemote in India only.`;
const required = 'Production Java backend experience is required.';
const flexible = 'Production backend experience in any language is welcome.';
const optional = 'Familiarity with Go is a plus.';
const remote = 'This role is remote.';

const javaBlocker = {
  topic: 'Production Java experience',
  status: 'required_experience_not_shown',
  postingExcerpt: required,
  profileEvidence: 'You built production Node.js APIs. Your résumé does not show production Java work.',
  profileExcerpt: resume,
};
const nodeMatch = {
  topic: 'Production backend work',
  status: 'supported',
  postingExcerpt: flexible,
  profileEvidence: 'You built production Node.js APIs for a workflow platform.',
  profileExcerpt: resume,
};
const goGap = {
  topic: 'Optional Go experience',
  status: 'unverified',
  postingExcerpt: optional,
  profileEvidence: 'Your résumé does not mention Go.',
  profileExcerpt: null,
};
const remoteQuestion = {
  topic: 'Remote hiring locations',
  status: 'material_uncertainty',
  postingExcerpt: remote,
  profileEvidence: 'You can work remotely from India only.',
  profileExcerpt: 'Remote in India only.',
};
const common = { reason: 'A plain-language recommendation.', evidenceCoverage: 'enough', unanswered: [], postingConcern: null };

function validate(fit, posting) {
  assert.deepEqual(validateSchema(fitSchema, fit), []);
  return checkFitRules(fit, posting, profile);
}

test('an explicit core requirement can be a skip when the résumé shows a different stack', () => {
  const fit = { ...common, decision: 'skip', nextStep: { kind: 'move_on', text: 'Look for roles accepting Node.js.' },
    supportingItems: [], itemsToReview: [javaBlocker] };
  assert.deepEqual(validate(fit, required), []);
  assert.match(validate({ ...fit, itemsToReview: [{ ...javaBlocker, postingExcerpt: null }] }, required).join(), /without posting/);
  assert.match(validate({ ...fit, itemsToReview: [{ ...javaBlocker, status: 'unverified' }] }, required).join(), /decisive blocker/);
});

test('a job that accepts any language can be worth applying to with an optional Go gap', () => {
  const fit = { ...common, decision: 'apply', nextStep: { kind: 'lead_with', text: 'Lead with your workflow APIs.' },
    supportingItems: [nodeMatch], itemsToReview: [goGap] };
  assert.deepEqual(validate(fit, `${flexible}\n${optional}`), []);
  assert.match(validate({ ...fit, supportingItems: [] }, flexible).join(), /without supporting evidence/);
});

test('an explicitly optional skill cannot be used as a missing requirement', () => {
  const fit = { ...common, decision: 'skip', nextStep: { kind: 'move_on', text: 'Look for jobs without Go experience.' },
    supportingItems: [], itemsToReview: [{ ...goGap, status: 'required_experience_not_shown', postingExcerpt: 'Familiarity with Go' }] };
  assert.match(validate(fit, optional).join(), /optional qualification/);
});

test('a check requires a concrete uncertainty that could change the verdict', () => {
  const fit = { ...common, decision: 'check_first', nextStep: { kind: 'verify_detail', text: 'Check whether remote work from India is allowed.' },
    supportingItems: [], itemsToReview: [remoteQuestion] };
  assert.deepEqual(validate(fit, remote), []);
  assert.match(validate({ ...fit, itemsToReview: [goGap] }, optional).join(), /decision-changing question/);
});

test('invented posting or résumé excerpts fail validation', () => {
  const fit = { ...common, decision: 'apply', nextStep: { kind: 'lead_with', text: 'Lead with your API work.' },
    supportingItems: [{ ...nodeMatch, profileExcerpt: 'Shipped production Spring services.', postingExcerpt: 'Any programming language.' }],
    itemsToReview: [] };
  assert.deepEqual(validate(fit, flexible), [
    'quote not found in posting: "Any programming language."',
    'quote not found in the résumé or preferences',
  ]);
});
