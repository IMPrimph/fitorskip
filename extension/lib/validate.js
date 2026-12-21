// Small JSON-schema validator (the subset our schemas use), plus repairs that keep a usable fit result
// instead of discarding it over one bad field.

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

// Case-, whitespace- and formatting-insensitive text, so a real quote survives LinkedIn styling:
// Unicode bold letters (NFKC), bullets, emoji, curly quotes and odd dashes.
function normalize(text) {
  return String(text).normalize('NFKC').toLowerCase()
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑‒–—―−]/g, '-').replace(/\s*-\s*/g, '-')
    .replace(/[\p{Extended_Pictographic}•●▪◦‣∙·*]/gu, ' ')
    .replace(/\s+/g, ' ').trim();
}

export function quoteFound(quote, sourceText) {
  const needle = normalize(quote);
  return Boolean(needle) && normalize(sourceText).includes(needle);
}

function truncate(text, maxLength) {
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  return `${cut.replace(/\s+\S*$/, '') || cut}…`;
}

// Providers ignore length limits, so cut over-long text at a word and drop extra list items instead of failing.
function fitToSchema(schema, value) {
  if (schema.anyOf) return value === null ? null : fitToSchema(schema.anyOf.find((option) => option.type !== 'null'), value);
  if (typeof value === 'string' && schema.maxLength) return truncate(value, schema.maxLength);
  if (Array.isArray(value)) return value.slice(0, schema.maxItems ?? value.length).map((item) => (schema.items ? fitToSchema(schema.items, item) : item));
  if (value && typeof value === 'object' && schema.properties) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, schema.properties[key] ? fitToSchema(schema.properties[key], item) : item]));
  }
  return value;
}

// Makes a model answer safe to show instead of discarding it over one bad field. Returns { fit, repairs };
// fit is null only when there is no usable decision, headline and reason, or the shape is wrong.
export function repairFit(answer, schema, postingText, profileText) {
  if (!answer || typeof answer !== 'object' || !['apply', 'long_shot', 'skip'].includes(answer.decision)
    || !String(answer.headline || '').trim() || !String(answer.reason || '').trim()) {
    return { fit: null, repairs: ['no usable decision, headline or reason'] };
  }
  const repairs = [];
  const fit = fitToSchema(schema, structuredClone(answer));
  const items = [...(Array.isArray(fit.matches) ? fit.matches : []), ...(Array.isArray(fit.gaps) ? fit.gaps : [])];
  for (const item of items) {
    if (item.postingQuote && !quoteFound(item.postingQuote, postingText)) {
      repairs.push(`posting quote not found: "${item.postingQuote.slice(0, 40)}"`);
      item.postingQuote = null;
    }
    if (item.resumeQuote && !quoteFound(item.resumeQuote, profileText)) {
      repairs.push(`résumé quote not found: "${item.resumeQuote.slice(0, 40)}"`);
      item.resumeQuote = null;
    }
  }
  // A scam-style warning must point at real posting text.
  if (fit.postingConcern && !(fit.postingConcern.postingQuote && quoteFound(fit.postingConcern.postingQuote, postingText))) {
    repairs.push('posting concern without a real quote: dropped');
    fit.postingConcern = null;
  }
  const gaps = Array.isArray(fit.gaps) ? fit.gaps : [];
  // The headline and reason explain the decision, so keep the decision and soften a contradicting gap.
  for (const gap of gaps) {
    if (gap.severity === 'dealbreaker' && fit.decision !== 'skip') {
      repairs.push(`dealbreaker gap under ${fit.decision}: now missing_must_have`);
      gap.severity = 'missing_must_have';
    }
  }
  const errors = validateSchema(schema, fit);
  return errors.length ? { fit: null, repairs: [...repairs, ...errors] } : { fit, repairs };
}
