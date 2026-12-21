// Canonical JSON schemas. Providers get a copy with unsupported keywords stripped; results are trimmed to these locally.

const quote = (maxLength) => ({ type: ['string', 'null'], maxLength });
const nullableText = (maxLength) => ({ type: ['string', 'null'], maxLength });

export const fitSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['decision', 'headline', 'reason', 'facts', 'matches', 'gaps', 'unclear', 'nextStep', 'postingConcern'],
  properties: {
    decision: { enum: ['apply', 'long_shot', 'skip'] },
    headline: { type: 'string', minLength: 1, maxLength: 90 },
    reason: { type: 'string', minLength: 1, maxLength: 260 },
    facts: {
      type: 'object', additionalProperties: false,
      required: ['location', 'workMode', 'hours', 'pay', 'experienceAsked', 'level', 'employmentType'],
      properties: {
        location: nullableText(80),
        workMode: { enum: ['onsite', 'hybrid', 'remote', 'unclear'] },
        hours: nullableText(80),
        pay: nullableText(80),
        experienceAsked: nullableText(60),
        level: nullableText(30),
        employmentType: nullableText(40),
      },
    },
    matches: {
      type: 'array', maxItems: 3,
      items: {
        type: 'object', additionalProperties: false,
        required: ['requirement', 'evidence', 'postingQuote', 'resumeQuote'],
        properties: { requirement: { type: 'string', maxLength: 80 }, evidence: { type: 'string', maxLength: 160 }, postingQuote: quote(220), resumeQuote: quote(220) },
      },
    },
    gaps: {
      type: 'array', maxItems: 3,
      items: {
        type: 'object', additionalProperties: false,
        required: ['requirement', 'severity', 'detail', 'postingQuote', 'resumeQuote'],
        properties: {
          requirement: { type: 'string', maxLength: 80 },
          severity: { enum: ['dealbreaker', 'missing_must_have', 'stretch', 'nice_to_have'] },
          detail: { type: 'string', maxLength: 160 },
          postingQuote: quote(220),
          resumeQuote: quote(220),
        },
      },
    },
    unclear: nullableText(160),
    nextStep: { type: 'string', maxLength: 220 },
    postingConcern: {
      anyOf: [
        { type: 'null' },
        {
          type: 'object', additionalProperties: false,
          required: ['kind', 'note', 'postingQuote', 'verify'],
          properties: {
            kind: { enum: ['upfront_payment', 'early_sensitive_data', 'conflicting_terms'] },
            note: { type: 'string', maxLength: 120 },
            postingQuote: quote(180),
            verify: { type: 'string', maxLength: 160 },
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
