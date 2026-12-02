// Talks to the local FitOrSkip companion (content scripts can't reach 127.0.0.1) and caches results.
importScripts('settings.js');

const COMPANION_URL = 'http://127.0.0.1:47321';
const FIT_CACHE_DAYS = 14;

async function callCompanion(path, settings, options = {}) {
  let response;
  try {
    response = await fetch(COMPANION_URL + path, {
      ...options,
      headers: { 'content-type': 'application/json', 'x-fitorskip-code': settings.pairingCode, ...(options.headers || {}) },
    });
  } catch {
    throw new Error('Can\'t reach the FitOrSkip companion on this computer.');
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `companion returned ${response.status}`);
  return body;
}

// A cached result is only reused while provider, model and profile are unchanged.
async function graderKey(settings) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${settings.provider}|${settings.model}|${settings.profile}`));
  return [...new Uint8Array(digest)].slice(0, 8).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function cachedFit(jobId, settings) {
  const cacheKey = `fit:${jobId}`;
  const cached = (await chrome.storage.local.get(cacheKey))[cacheKey];
  const fresh = cached && cached.graderKey === (await graderKey(settings)) && Date.now() - cached.checkedAt < FIT_CACHE_DAYS * 86_400_000;
  return fresh ? { ...cached, cached: true } : null;
}

async function getFit(job, force) {
  const settings = await loadFosSettings();
  if (!force) {
    const cached = await cachedFit(job.id, settings);
    if (cached) return cached;
  }
  const { fit } = await callCompanion('/fit', settings, {
    method: 'POST',
    body: JSON.stringify({ provider: settings.provider, model: settings.model, profile: settings.profile, job }),
  });
  const entry = { fit, checkedAt: Date.now(), graderKey: await graderKey(settings), title: job.title, company: job.company };
  await chrome.storage.local.set({ [`fit:${job.id}`]: entry });
  return entry;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'fit') {
    getFit(message.job, message.force).then((entry) => sendResponse({ ok: true, entry }), (fitError) => sendResponse({ ok: false, error: fitError.message }));
    return true;
  }
  if (message.type === 'cachedFit') {
    loadFosSettings().then((settings) => cachedFit(message.jobId, settings)).then((entry) => sendResponse({ entry }), () => sendResponse({ entry: null }));
    return true;
  }
  if (message.type === 'health') {
    loadFosSettings().then((settings) => callCompanion('/health', settings))
      .then((body) => sendResponse({ ok: true, body }), (healthError) => sendResponse({ ok: false, error: healthError.message }));
    return true;
  }
  return false;
});
