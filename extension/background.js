// Service worker: opens the side panel, runs AI requests, caches results, and passes LinkedIn switches to tabs.
import './settings.js';
import { runModel, ProviderError, companionHealth, listOpenAIModels } from './lib/providers.js';
import { fitSchema } from './lib/schemas.js';
import { repairFit } from './lib/validate.js';
import { FIT_INSTRUCTIONS, PROMPT_VERSION, fitInput } from './lib/prompts.js';

const LINKEDIN_ORIGIN = 'https://www.linkedin.com/*';
const CACHE_DAYS = 14;
const pendingChecks = new Map();
const fullViewRequests = new Map();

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
    onlyLocations: settings.onlyLocations, hideLocations: settings.hideLocations, keepRemote: settings.keepRemote, hideCompanies: settings.hideCompanies, hideTitles: settings.hideTitles,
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
    chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['settings.js', 'filters.js', 'content.js', 'fitcard.js'] }).catch(() => {});
  }
}

chrome.storage.onChanged.addListener((changes) => { if (changes.settings || changes.profile) pushSettingsToTabs(); });

// ---------- AI requests ----------

async function checkJob(job, { force, cacheOnly }) {
  const settings = await loadFosSettings();
  const { profile } = await chrome.storage.local.get('profile');
  if (!profile?.resumeText) { if (cacheOnly) return null; throw new ProviderError('no_profile', 'Add your résumé first.'); }
  const description = String(job.description || '').trim();
  if (cacheOnly && (description.length < 200 || description.length > 30000)) return null;
  if (description.length < 200) throw new ProviderError('job_short', 'Paste the main responsibilities and requirements so there is enough to check.');
  if (description.length > 30000) throw new ProviderError('job_long', 'This posting is too long. Keep the responsibilities, requirements, pay and work details.');

  // The top card's stable facts are in the key (a check made before they loaded isn't reused); posted-ago and
  // applicant counts are not, since they change by the hour.
  const { location, workplaceType, salary, employmentType } = job.topCard || {};
  const cacheKey = 'fit:' + await sha256(JSON.stringify([PROMPT_VERSION, connectionLabel(settings.connection), profile.revision,
    job.id, job.title, job.company, description, job.aboutCompany, location, workplaceType, salary, employmentType]));
  if (!force) {
    const cached = (await chrome.storage.local.get(cacheKey))[cacheKey];
    if (cached && Date.now() - cached.checkedAt < CACHE_DAYS * 86_400_000) return { ...cached, cached: true };
  }
  if (cacheOnly) return null;
  if (!pendingChecks.has(cacheKey)) {
    const pending = runCheck(settings, profile, job, description, cacheKey).finally(() => pendingChecks.delete(cacheKey));
    pendingChecks.set(cacheKey, pending);
  }
  return pendingChecks.get(cacheKey);
}

async function runCheck(settings, profile, job, description, cacheKey) {
  const answer = await runModel(settings.connection, await secrets(), { instructions: FIT_INSTRUCTIONS, input: fitInput(profile, job), schema: fitSchema });
  const postingText = [job.title, description, job.aboutCompany, ...Object.values(job.topCard || {})].filter(Boolean).join('\n');
  const profileText = [profile.resumeText, ...Object.values(profile.preferences || {})].join('\n');
  const { fit, repairs } = repairFit(answer, fitSchema, postingText, profileText);
  if (repairs.length) console.info('[FitOrSkip] adjusted result:', repairs.join('; '));
  if (!fit) throw new ProviderError('bad_output', 'The check came back incomplete.');
  const entry = { fit, checkedAt: Date.now(), title: job.title || '', company: job.company || '', profileRevision: profile.revision };
  await chrome.storage.local.set({ [cacheKey]: entry });
  chrome.runtime.sendMessage({ type: 'fos:checked' }).catch(() => {}); // side panel, if open
  return entry;
}

async function editHiddenCompanies(company, hide) {
  const name = String(company || '').trim();
  if (!name) throw new ProviderError('no_company', 'This job has no company name to hide.');
  const settings = await loadFosSettings();
  const current = (Array.isArray(settings.hideCompanies) ? settings.hideCompanies : String(settings.hideCompanies || '').split(/[,;\n]/))
    .map((item) => String(item).trim()).filter(Boolean);
  const listed = current.some((item) => item.toLowerCase() === name.toLowerCase());
  if (hide === listed) return { changed: false };
  await saveFosSettings({ hideCompanies: hide ? [...current, name] : current.filter((item) => item.toLowerCase() !== name.toLowerCase()) });
  return { changed: true };
}

async function pruneCache() {
  const everything = await chrome.storage.local.get(null);
  const stale = Object.entries(everything).filter(([key, value]) => key.startsWith('fit:') && Date.now() - (value?.checkedAt || 0) > CACHE_DAYS * 86_400_000).map(([key]) => key);
  if (stale.length) await chrome.storage.local.remove(stale);
}

const handlers = {
  check: (message) => checkJob(message.job, { force: message.force }),
  getCachedFit: (message) => checkJob(message.job, { cacheOnly: true }),
  // "Hide company" on the page. The page script can't write storage, so it asks here; the settings change then
  // reaches every LinkedIn tab through storage.onChanged and the jobs disappear.
  hideCompany: (message) => editHiddenCompanies(message.company, true),
  unhideCompany: (message) => editHiddenCompanies(message.company, false),
  health: (message) => companionHealth(message.pairingCode),
  openaiModels: (message) => listOpenAIModels(message.apiKey),
  contentSettings,
  // Called from a click on the page. sidePanel.open must run before any await or Chrome drops the user gesture.
  openPanel: (message, sender) => {
    const tabId = sender.tab.id;
    const request = { job: message.job, expiresAt: Date.now() + 30_000 };
    if (request.job) fullViewRequests.set(tabId, request);
    return chrome.sidePanel.open({ tabId }).then(() => {
      if (request.job) chrome.runtime.sendMessage({ type: 'fos:fullView' }).catch(() => {});
    }, (error) => {
      if (fullViewRequests.get(tabId) === request) fullViewRequests.delete(tabId);
      throw error;
    });
  },
  takeFullView: (message) => {
    const request = fullViewRequests.get(message.tabId);
    fullViewRequests.delete(message.tabId);
    return request?.expiresAt > Date.now() ? request.job : null;
  },
};

chrome.tabs.onRemoved.addListener((tabId) => fullViewRequests.delete(tabId));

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
