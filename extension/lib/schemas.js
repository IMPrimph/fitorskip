// Canonical JSON schemas. Providers get a copy with unsupported keywords stripped; results are validated against these.

const evidenceProperties = (statuses) => ({
  type: 'object', additionalProperties: false,
  required: ['topic', 'status', 'postingExcerpt', 'profileEvidence', 'profileExcerpt'],
  properties: {
    topic: { type: 'string', minLength: 1, maxLength: 120 },
    status: { enum: statuses },
    postingExcerpt: { type: ['string', 'null'], maxLength: 400 },
    profileEvidence: { type: ['string', 'null'], maxLength: 300 },
    profileExcerpt: { type: ['string', 'null'], minLength: 1, maxLength: 300 },
  },
});

export const fitSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['decision', 'reason', 'evidenceCoverage', 'nextStep', 'supportingItems', 'itemsToReview', 'unanswered', 'postingConcern'],
  properties: {
    decision: { enum: ['apply', 'check_first', 'skip'] },
    reason: { type: 'string', minLength: 1, maxLength: 400 },
    evidenceCoverage: { enum: ['enough', 'limited'] },
    nextStep: {
      type: 'object', additionalProperties: false,
      required: ['kind', 'text'],
      properties: {
        kind: { enum: ['lead_with', 'ask_recruiter', 'verify_detail', 'edit_profile', 'move_on'] },
        text: { type: 'string', minLength: 1, maxLength: 500 },
      },
    },
    supportingItems: { type: 'array', maxItems: 2, items: evidenceProperties(['supported', 'transferable']) },
    itemsToReview: { type: 'array', maxItems: 2, items: evidenceProperties(['unverified', 'material_uncertainty', 'confirmed_blocker', 'required_experience_not_shown']) },
    unanswered: { type: 'array', maxItems: 2, items: { type: 'string', minLength: 1, maxLength: 160 } },
    postingConcern: {
      anyOf: [
        { type: 'null' },
        {
          type: 'object', additionalProperties: false,
          required: ['kind', 'note', 'postingExcerpt', 'verify'],
          properties: {
            kind: { enum: ['upfront_payment', 'early_sensitive_data', 'conflicting_terms'] },
            note: { type: 'string', minLength: 1, maxLength: 120 },
            postingExcerpt: { type: 'string', minLength: 1, maxLength: 180 },
            verify: { type: 'string', minLength: 1, maxLength: 160 },
          },
        },
      ],
    },
  },
};

// Keywords the providers' structured-output modes don't accept; we still enforce them locally.
const unsupportedKeywords = new Set(['minLength', 'maxLength', 'maxItems', 'minItems', 'pattern', 'format', 'minimum', 'maximum', 'uniqueItems']);

export function providerSchema(schema) {
  if (Array.isArray(schema)) return schema.map(providerSchema);
  if (!schema || typeof schema !== 'object') return schema;
  const copy = {};
  for (const [key, value] of Object.entries(schema)) {
    if (unsupportedKeywords.has(key)) continue;
    copy[key] = providerSchema(value);
  }
  // Strict modes want an explicit type next to enum.
  if (copy.enum && !copy.type) copy.type = 'string';
  return copy;
}
