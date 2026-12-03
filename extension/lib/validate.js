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
  return normalize(postingText).includes(normalize(excerpt).replace(/\.{3}|…/g, '').trim());
}

const nextStepsByDecision = {
  apply: ['lead_with'],
  check_first: ['ask_recruiter', 'verify_detail', 'edit_profile'],
  skip: ['move_on', 'verify_detail'],
};

// Returns a list of problems; empty means the result is safe to show.
export function checkFitRules(fit, postingText) {
  const problems = [];
  if (!nextStepsByDecision[fit.decision]?.includes(fit.nextStep.kind)) problems.push('next step does not fit the decision');
  const blockers = fit.itemsToReview.filter((item) => item.status === 'confirmed_blocker');
  if (fit.decision === 'skip') {
    const first = fit.itemsToReview[0];
    if (!first || first.status !== 'confirmed_blocker' || !first.postingExcerpt || !first.profileEvidence) problems.push('skip without a sourced conflict');
  } else if (blockers.length) problems.push('blocker outside a skip');
  if (fit.decision === 'apply' && !fit.supportingItems.length) problems.push('apply without supporting evidence');
  for (const item of fit.supportingItems) {
    if (!item.postingExcerpt || !item.profileEvidence) problems.push(`supporting item "${item.topic}" lacks evidence`);
  }
  const excerpts = [...fit.supportingItems, ...fit.itemsToReview].map((item) => item.postingExcerpt).filter(Boolean);
  if (fit.postingConcern) excerpts.push(fit.postingConcern.postingExcerpt);
  for (const excerpt of excerpts) if (!excerptIsInPosting(excerpt, postingText)) problems.push(`quote not found in posting: "${excerpt.slice(0, 40)}"`);
  return problems;
}
