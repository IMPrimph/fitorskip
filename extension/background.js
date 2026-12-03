// Service worker: opens the side panel, runs AI requests, caches results, and passes LinkedIn switches to tabs.
import './settings.js';
import { runModel, ProviderError, companionHealth, listOpenAIModels } from './lib/providers.js';
import { fitSchema } from './lib/schemas.js';
import { validateSchema, checkFitRules } from './lib/validate.js';
import { FIT_INSTRUCTIONS, PROMPT_VERSION, fitInput } from './lib/prompts.js';

const LINKEDIN_ORIGIN = 'https://www.linkedin.com/*';
const CACHE_DAYS = 14;

// API keys live in chrome.storage.local, so keep it away from content scripts (they get settings by message).
chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  injectIntoOpenTabs();
});

// Content scripts get only the hide switches and whether the fit check is set up, never keys, résumé or connection.
async function contentSettings() {
  const settings = await loadFosSettings();
  const { profile } = await chrome.storage.local.get('profile');
  return {
    hideViewed: settings.hideViewed, hideApplied: settings.hideApplied, hidePromoted: settings.hidePromoted,
    fitReady: Boolean(profile?.resumeText) && settings.connection.mode !== 'none',
  };
}

async function pushSettingsToTabs() {
  const settings = await contentSettings();
  for (const tab of await chrome.tabs.query({ url: LINKEDIN_ORIGIN })) chrome.tabs.sendMessage(tab.id, { type: 'fos:settings', settings }).catch(() => {});
}

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

function connectionLabel(connection) {
  if (connection.mode === 'anthropic') return `anthropic:${connection.anthropicModel}`;
  if (connection.mode === 'openai') return `openai:${connection.openaiModel}`;
  return `local:${connection.localProvider}:${connection.localModel}`;
}

async function secrets() {
  return (await chrome.storage.local.get('apiKeys')).apiKeys || {};
}

// Chrome doesn't inject manifest content scripts into tabs that were open before install, so do it once.
async function injectIntoOpenTabs() {
  for (const tab of await chrome.tabs.query({ url: LINKEDIN_ORIGIN })) {
    chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['content.css'] }).catch(() => {});
    chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['settings.js', 'content.js', 'fitcard.js'] }).catch(() => {});
  }
}

chrome.storage.onChanged.addListener((changes) => { if (changes.settings || changes.profile) pushSettingsToTabs(); });

// ---------- AI requests ----------

// A check from the page card or the panel should show up in the other one.
async function notifyChecked() {
  chrome.runtime.sendMessage({ type: 'fos:checked' }).catch(() => {}); // side panel, if open
  for (const tab of await chrome.tabs.query({ url: LINKEDIN_ORIGIN })) chrome.tabs.sendMessage(tab.id, { type: 'fos:checked' }).catch(() => {});
}

async function checkJob(job, { force, cacheOnly }) {
  const settings = await loadFosSettings();
  const { profile } = await chrome.storage.local.get('profile');
  if (!profile?.resumeText) { if (cacheOnly) return null; throw new ProviderError('no_profile', 'Add your résumé first.'); }
  const description = String(job.description || '').trim();
  if (cacheOnly && (description.length < 200 || description.length > 30000)) return null;
  if (description.length < 200) throw new ProviderError('job_short', 'Paste the main responsibilities and requirements so there is enough to check.');
  if (description.length > 30000) throw new ProviderError('job_long', 'This posting is too long. Keep the responsibilities, requirements, pay and work details.');

  const cacheKey = 'fit:' + await sha256([PROMPT_VERSION, connectionLabel(settings.connection), profile.revision, job.title, job.company, description].join('|'));
  if (!force) {
    const cached = (await chrome.storage.local.get(cacheKey))[cacheKey];
    if (cached && Date.now() - cached.checkedAt < CACHE_DAYS * 86_400_000) return { ...cached, cached: true };
  }
  if (cacheOnly) return null; // the panel and the on-page card only ask what's already known
  const fit = await runModel(settings.connection, await secrets(), { instructions: FIT_INSTRUCTIONS, input: fitInput(profile, job), schema: fitSchema });
  const schemaErrors = validateSchema(fitSchema, fit);
  const ruleProblems = schemaErrors.length ? [] : checkFitRules(fit, `${job.title || ''}\n${description}\n${job.aboutCompany || ''}`);
  if (schemaErrors.length || ruleProblems.length) {
    console.warn('[FitOrSkip] discarded result:', [...schemaErrors, ...ruleProblems].join('; '));
    throw new ProviderError('bad_output', 'The check came back incomplete.');
  }
  const entry = { fit, checkedAt: Date.now(), title: job.title || '', company: job.company || '', profileRevision: profile.revision };
  await chrome.storage.local.set({ [cacheKey]: entry });
  notifyChecked();
  return entry;
}

async function pruneCache() {
  const everything = await chrome.storage.local.get(null);
  const stale = Object.entries(everything).filter(([key, value]) => key.startsWith('fit:') && Date.now() - (value?.checkedAt || 0) > CACHE_DAYS * 86_400_000).map(([key]) => key);
  if (stale.length) await chrome.storage.local.remove(stale);
}

const handlers = {
  check: (message) => checkJob(message.job, message),
  health: async () => {
    const settings = await loadFosSettings();
    return settings.connection.mode === 'local' ? companionHealth(settings.connection.pairingCode) : { ok: true };
  },
  openaiModels: (message) => listOpenAIModels(message.apiKey),
  contentSettings,
  // Called from a click on the page. sidePanel.open must run before any await or Chrome drops the user gesture.
  openPanel: (message, sender) => chrome.sidePanel.open({ tabId: sender.tab.id }),
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handler = handlers[message?.type];
  if (!handler || sender.id !== chrome.runtime.id) return false;
  let pending; // call the handler synchronously so openPanel keeps the click's user gesture
  try { pending = Promise.resolve(handler(message, sender)); } catch (handlerError) { pending = Promise.reject(handlerError); }
  pending
    .then((result) => sendResponse({ ok: true, result }))
    .catch((handlerError) => sendResponse({ ok: false, code: handlerError.code || 'unknown', error: handlerError.message }));
  return true;
});

pruneCache();
