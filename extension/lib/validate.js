// Small JSON-schema validator (the subset our schemas use) plus the fit result's cross-field rules.

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (Number.isInteger(value)) return 'integer';
  return typeof value;
}

function typeMatches(expected, value) {
  const actual = typeOf(value);
  const allowed = Array.isArray(expected) ? expected : [expected];
  return allowed.some((type) => type === actual || (type === 'number' && actual === 'integer'));
}

export function validateSchema(schema, value, path = '$') {
  const errors = [];
  if (schema.anyOf) {
    if (!schema.anyOf.some((option) => validateSchema(option, value, path).length === 0)) errors.push(`${path}: matches no allowed shape`);
    return errors;
  }
  if (schema.type && !typeMatches(schema.type, value)) return [`${path}: expected ${schema.type}`];
  if (schema.enum && !schema.enum.includes(value)) return [`${path}: unexpected value`];
  if (typeof value === 'string') {
    if (schema.minLength && value.length < schema.minLength) errors.push(`${path}: too short`);
    if (schema.maxLength && value.length > schema.maxLength) errors.push(`${path}: too long`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: bad format`);
  }
  if (Array.isArray(value)) {
    if (schema.maxItems && value.length > schema.maxItems) errors.push(`${path}: too many items`);
    if (schema.items) value.forEach((item, index) => errors.push(...validateSchema(schema.items, item, `${path}[${index}]`)));
  }
  if (typeOf(value) === 'object' && schema.properties) {
    for (const key of schema.required || []) if (!(key in value)) errors.push(`${path}.${key}: missing`);
    for (const key of Object.keys(value)) {
      if (!schema.properties[key]) { if (schema.additionalProperties === false) errors.push(`${path}.${key}: not allowed`); continue; }
      errors.push(...validateSchema(schema.properties[key], value[key], `${path}.${key}`));
    }
  }
  return errors;
}

// Whitespace-, case- and quote-insensitive containment, so a real excerpt survives minor formatting differences.
function normalize(text) {
  return String(text).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
}

export function excerptIsInPosting(excerpt, postingText) {
  const needle = normalize(excerpt);
  return Boolean(needle) && normalize(postingText).includes(needle);
}

const nextStepsByDecision = {
  apply: ['lead_with'],
  check_first: ['ask_recruiter', 'verify_detail', 'edit_profile'],
  skip: ['move_on', 'verify_detail'],
};

// Returns a list of problems; empty means the result is safe to show.
const blockerStatuses = ['confirmed_blocker', 'required_experience_not_shown'];
const optionalQualification = /^(?:preferred|optional|nice[- ]to[- ]have|bonus)(?:\s+(?:skills?|qualifications?|experience))?\s*:|\b(?:is|would be)\s+(?:a plus|a bonus|optional|preferred|nice to have)\b/i;
const requiredQualification = /\b(?:must|is required|are required|mandatory)\b/i;

function explicitlyOptional(excerpt, postingText) {
  const clauses = postingText.split(/[\n;]+|(?<=[.!?])\s+/);
  const matches = clauses.filter((clause) => excerptIsInPosting(excerpt, clause));
  return matches.length > 0 && matches.every((clause) => optionalQualification.test(clause.trim()) && !requiredQualification.test(clause));
}

export function checkFitRules(fit, postingText, profileText) {
  const problems = [];
  if (!nextStepsByDecision[fit.decision]?.includes(fit.nextStep.kind)) problems.push('next step does not fit the decision');
  const blockers = fit.itemsToReview.filter((item) => blockerStatuses.includes(item.status));
  const uncertainties = fit.itemsToReview.filter((item) => item.status === 'material_uncertainty');
  const first = fit.itemsToReview[0];
  if (fit.decision === 'skip') {
    if (!blockerStatuses.includes(first?.status)) problems.push('skip without a decisive blocker');
  } else if (blockers.length) problems.push('blocker outside a skip');
  for (const item of blockers) {
    if (!item.postingExcerpt || !item.profileEvidence || (item.status === 'confirmed_blocker' && !item.profileExcerpt)) {
      problems.push('blocker without posting and profile evidence');
    }
    if (item.status === 'required_experience_not_shown' && item.postingExcerpt && explicitlyOptional(item.postingExcerpt, postingText)) {
      problems.push('an optional qualification cannot be required experience');
    }
  }
  if (fit.decision === 'check_first') {
    if (first?.status !== 'material_uncertainty' || uncertainties.length !== 1) problems.push('check first without one decision-changing question');
  } else if (uncertainties.length) problems.push('unresolved decision-changing question outside check first');
  if (fit.decision === 'apply' && !fit.supportingItems.length) problems.push('apply without supporting evidence');
  for (const item of fit.supportingItems) {
    if (!item.postingExcerpt || !item.profileEvidence || !item.profileExcerpt) problems.push(`supporting item "${item.topic}" lacks evidence`);
  }
  const excerpts = [...fit.supportingItems, ...fit.itemsToReview].map((item) => item.postingExcerpt).filter(Boolean);
  if (fit.postingConcern) excerpts.push(fit.postingConcern.postingExcerpt);
  for (const excerpt of excerpts) if (!excerptIsInPosting(excerpt, postingText)) problems.push(`quote not found in posting: "${excerpt.slice(0, 40)}"`);
  for (const { profileExcerpt } of [...fit.supportingItems, ...fit.itemsToReview]) {
    if (profileExcerpt && !excerptIsInPosting(profileExcerpt, profileText)) problems.push('quote not found in the résumé or preferences');
  }
  return problems;
}
