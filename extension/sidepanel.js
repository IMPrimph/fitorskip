// FitOrSkip side panel: LinkedIn hiding status first, then the fit check (résumé + AI), result and settings.
import './settings.js';
import { stripContacts } from './lib/prompts.js';

const view = document.getElementById('view');
const LINKEDIN_JOBS_URL = 'https://www.linkedin.com/jobs/';
const PROVIDER_ORIGINS = { anthropic: 'https://api.anthropic.com/*', openai: 'https://api.openai.com/*', local: 'http://127.0.0.1:47321/*' };
const RESUME_MIN = 200;
const RESUME_MAX = 20000;

const state = {
  screen: 'home', // 'home' | 'result' | 'settings'
  settings: null,
  profile: null, // { revision, resumeText, fileName, preferences: { where, minimumPay, dealBreakers } }
  hasKey: {},
  tab: { isLinkedIn: false }, // { isLinkedIn, onJobs, stats, job, jobStatus }
  tabEntry: null, // saved check for the job open in the tab, if any
  resumePaste: false,
  resumeDraft: '',
  resumeBusy: false,
  resumeError: '',
  prefsDraft: { where: '', minimumPay: '', dealBreakers: '' },
  prefsOpen: false,
  prefsSaved: false,
  pasteMode: false,
  pastedJob: { title: '', company: '', description: '' },
  checking: false,
  result: null, // { entry, job }
  error: null, // { code, message }
  settingsNotice: null,
  connectionDraft: null, // what Settings shows; saved settings change only on Save
  confirmDelete: false,
  openaiModels: [],
};

// ---------- helpers ----------

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

async function send(type, payload = {}) {
  const reply = await chrome.runtime.sendMessage({ type, ...payload });
  if (!reply?.ok) {
    const failure = new Error(reply?.error || 'Something went wrong.');
    failure.code = reply?.code || 'unknown';
    throw failure;
  }
  return reply.result;
}

function setPath(target, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((node, key) => node[key], target)[last] = value;
}

function connected() { return state.settings.connection.mode !== 'none'; }

function providerName(connection) {
  if (connection.mode === 'anthropic') return 'Anthropic';
  if (connection.mode === 'openai') return 'OpenAI';
  if (connection.mode === 'local') return connection.localProvider === 'codex' ? 'Codex on this computer' : 'Claude Code on this computer';
  return 'your AI provider';
}

async function saveProfile(changes) {
  const current = state.profile || { revision: 0, resumeText: '', fileName: '', preferences: {} };
  state.profile = { ...current, ...changes, revision: current.revision + 1, savedAt: Date.now() };
  await chrome.storage.local.set({ profile: state.profile });
}

// pdf.js is loaded only when someone picks a PDF.
async function pdfToText(file) {
  const pdfjs = await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('vendor/pdf.worker.min.mjs');
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let pageNumber = 1; pageNumber <= Math.min(pdf.numPages, 10); pageNumber++) {
    const content = await (await pdf.getPage(pageNumber)).getTextContent();
    pages.push(content.items.map((item) => item.str + (item.hasEOL ? '\n' : ' ')).join(''));
  }
  return pages.join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function useResumeText(text, fileName) {
  const cleaned = stripContacts(text).trim().slice(0, RESUME_MAX);
  if (cleaned.length < RESUME_MIN) {
    state.resumeError = fileName
      ? "We couldn't read enough text from this PDF. It may be a scanned image. Paste the text instead."
      : 'That looks too short. Paste your whole résumé.';
    state.resumePaste = true;
    return;
  }
  await saveProfile({ resumeText: cleaned, fileName: fileName || 'Pasted résumé' });
  Object.assign(state, { resumeError: '', resumePaste: false, resumeDraft: '', result: null });
}

// ---------- rendering ----------

function render() {
  const screens = { home: renderHome, result: renderResult, settings: renderSettings };
  view.innerHTML = screens[state.screen]();
}

function go(screen) {
  state.screen = screen;
  state.confirmDelete = false;
  state.settingsNotice = screen === 'settings' ? state.settingsNotice : null;
  if (screen === 'settings') state.connectionDraft = { ...state.settings.connection };
  render();
  window.scrollTo(0, 0);
}

const eyeSlash = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/><path d="M4 20 20 4"/></svg>';

function renderHiding() {
  const { tab, settings } = state;
  const switches = [['hideViewed', 'Viewed'], ['hideApplied', 'Applied'], ['hidePromoted', 'Promoted']]
    .map(([key, label]) => `<label class="chip-check"><input type="checkbox" data-hide="${key}" ${settings[key] ? 'checked' : ''}>${label}</label>`).join('');
  const anyOn = settings.hideViewed || settings.hideApplied || settings.hidePromoted;
  let status;
  if (tab.isLinkedIn && tab.onJobs && tab.stats) {
    const { hidden, viewed, applied, promoted } = tab.stats;
    const parts = [[viewed, 'viewed'], [applied, 'applied'], [promoted, 'promoted']].filter(([count]) => count).map(([count, label]) => `${count} ${label}`);
    status = hidden
      ? `<div class="hide-count"><span class="number">${hidden}</span><span>${promoted ? `job${hidden === 1 ? '' : 's'} hidden on this page` : `job${hidden === 1 ? '' : 's'} you've seen, hidden on this page`}</span></div><p class="muted small">${parts.join(' · ')}. Use <b>Peek</b> on the page to see them.</p>`
      : `<p class="hide-lead">${anyOn ? 'Nothing to hide on this page yet. Every job here is new to you.' : 'Hiding is off. Pick what to hide below.'}</p>`;
  } else {
    status = `<p class="hide-lead">LinkedIn keeps showing jobs you've already opened or applied to. FitOrSkip hides them so you only scroll through new ones.</p>
      <a class="button secondary" href="${LINKEDIN_JOBS_URL}" target="_blank" rel="noopener">Open LinkedIn Jobs</a>`;
  }
  return `<section class="card hide-card" aria-labelledby="hide-title">
    <h2 id="hide-title"><span class="hide-icon">${eyeSlash}</span>Only new jobs on LinkedIn</h2>
    ${status}
    <div class="switch-row"><span class="field-label">Hide jobs marked</span><div class="checks">${switches}</div></div>
  </section>`;
}


function renderSetup() {
  const hasResume = Boolean(state.profile?.resumeText);
  const resumeStep = hasResume
    ? `<div class="step-row done"><span class="tick" aria-hidden="true">✓</span><div class="body"><b>Résumé added</b><div class="muted small">${escapeHtml(state.profile.fileName)}</div></div></div>`
    : `<div class="step-row"><span class="tick" aria-hidden="true">1</span><div class="body"><b>Add your résumé</b>
        <div class="row" style="margin-top:8px"><label class="button ${state.resumeBusy ? 'disabled' : ''}"><input type="file" accept="application/pdf,.pdf" data-resume-file class="file-input" ${state.resumeBusy ? 'disabled' : ''}>${state.resumeBusy ? 'Reading…' : 'Upload PDF'}</label>
        <button class="link shrink" data-action="resume-paste">Paste text instead</button></div>
        ${state.resumePaste ? `<textarea data-bind-root="resumeDraft" placeholder="Paste your résumé text">${escapeHtml(state.resumeDraft)}</textarea><button class="button secondary" style="margin-top:8px" data-action="resume-save-paste">Use this text</button>` : ''}
        ${state.resumeError ? `<div class="notice error" style="margin-top:8px">${escapeHtml(state.resumeError)}</div>` : ''}
        <small class="hint">Read on your computer. Emails and phone numbers are removed before it's saved.</small></div></div>`;
  const aiStep = connected()
    ? `<div class="step-row done"><span class="tick" aria-hidden="true">✓</span><div class="body"><b>AI connected</b><div class="muted small">${escapeHtml(providerName(state.settings.connection))}</div></div></div>`
    : `<div class="step-row"><span class="tick" aria-hidden="true">2</span><div class="body"><b>Connect your AI</b><div class="muted small">Your Anthropic or OpenAI key, or Claude Code/Codex on this computer. Checks use your own account.</div>
        <button class="button secondary" style="margin-top:8px" data-go="settings">Connect AI</button></div></div>`;
  return `<p class="muted">Compare the job's requirements with the work shown in your résumé.</p>${resumeStep}${aiStep}`;
}

function renderCheck() {
  if (state.checking) return `<div class="thinking"><span class="spinner" aria-hidden="true"></span><span>Checking against your résumé. Usually 10–30 seconds.</span></div>`;
  let errorBlock = '';
  if (state.error) {
    const { title, body, fix } = fosErrorCopy(state.error.code, state.error.message);
    errorBlock = `<div class="notice error" role="alert"><div>${escapeHtml(title)}</div><div style="font-weight:400">${escapeHtml(body)}</div>${fix === 'settings' ? '<button class="link" data-go="settings">Open Settings</button>' : ''}</div>`;
  }
  const { tab } = state;
  const tabJob = tab.isLinkedIn && tab.jobStatus !== 'none' && !state.pasteMode;
  if (tabJob) {
    return `${errorBlock}<div class="job-card"><div class="body"><div class="muted small">Open in this tab</div>
        <div class="title">${escapeHtml(tab.job?.title || 'LinkedIn job')}</div><div class="company">${escapeHtml(tab.job?.company || '')}</div></div></div>
      ${tab.jobStatus === 'loading' ? '<p class="muted small">Waiting for the job description to load…</p>' : ''}
      ${state.tabEntry ? `<div class="verdict ${state.tabEntry.fit.decision} compact"><div class="verdict-word"><span aria-hidden="true">${FOS_COPY.decisions[state.tabEntry.fit.decision].icon}</span>${FOS_COPY.decisions[state.tabEntry.fit.decision].word}</div><p>${escapeHtml(state.tabEntry.fit.reason)}</p></div>
        <button class="button full" data-action="show-tab-result">See full result</button>`
      : `<button class="button full" data-action="check-tab" ${tab.jobStatus === 'ready' ? '' : 'disabled'}>Check this job</button>`}
      <p class="small" style="margin:10px 0 0"><button class="link" data-action="paste-mode">Paste a different job</button></p>`;
  }
  return `${errorBlock}<p class="muted small">${tab.isLinkedIn ? 'Open any job on LinkedIn to check it, or paste one below.' : 'Open a job on LinkedIn to check it in one click, or paste one here.'}</p>
    ${state.pasteMode || !tab.isLinkedIn ? `
      <label class="field"><span>Job title (optional)</span><input type="text" data-bind-root="pastedJob.title" value="${escapeHtml(state.pastedJob.title)}"></label>
      <label class="field"><span>Company (optional)</span><input type="text" data-bind-root="pastedJob.company" value="${escapeHtml(state.pastedJob.company)}"></label>
      <label class="field"><span>Job description</span><textarea data-bind-root="pastedJob.description" style="min-height:160px" placeholder="Paste the responsibilities, requirements, pay and work details.">${escapeHtml(state.pastedJob.description)}</textarea></label>
      <button class="button full" data-action="check-paste" ${state.pastedJob.description.trim().length >= 200 ? '' : 'disabled'}>Check this job</button>
      ${tab.isLinkedIn && tab.jobStatus !== 'none' ? '<p class="small" style="margin:10px 0 0"><button class="link" data-action="tab-mode">Use the job open in this tab</button></p>' : ''}`
    : '<p class="small"><button class="link" data-action="paste-mode">Paste a job</button></p>'}
    <p class="notice small" style="margin-top:12px">You don't need this panel open: on any LinkedIn job, click <b>Fit or skip?</b> at the bottom right of the page.</p>
    <p class="muted small" style="margin-top:12px">Your résumé and the job go to ${escapeHtml(providerName(state.settings.connection))}. Each new check uses your own usage there.</p>`;
}

function renderPreferences() {
  const draft = state.prefsDraft;
  return `<details class="card prefs" ${state.prefsOpen ? 'open' : ''} data-prefs>
    <summary><b>Make checks smarter</b> <span class="muted small">(optional)</span></summary>
    <p class="muted small">Your résumé says what you've done. These say what you'll accept, so jobs that break them get flagged.</p>
    <label class="field"><span>Where can you work?</span><input type="text" data-bind-root="prefsDraft.where" value="${escapeHtml(draft.where)}" placeholder="e.g. Remote in India, or hybrid in Bengaluru"><small>Write "only" if nothing else works.</small></label>
    <label class="field"><span>Minimum pay</span><input type="text" data-bind-root="prefsDraft.minimumPay" value="${escapeHtml(draft.minimumPay)}" placeholder="e.g. ₹30 lakh a year base, or $120k total"><small>Jobs whose whole posted range is below this are marked "Skip".</small></label>
    <label class="field"><span>Deal-breakers</span><input type="text" data-bind-root="prefsDraft.dealBreakers" value="${escapeHtml(draft.dealBreakers)}" placeholder="e.g. no night shifts, no sales targets"><small>Separate with commas.</small></label>
    <div class="row"><button class="button secondary shrink" data-action="save-prefs">Save</button>${state.prefsSaved ? '<span class="ok-text">Saved</span>' : ''}</div>
  </details>`;
}

function renderHome() {
  const ready = state.profile?.resumeText && connected();
  return `${renderHiding()}
    <section class="card" aria-labelledby="fit-title"><h2 id="fit-title">Is this job worth applying to?</h2>${ready ? renderCheck() : renderSetup()}</section>
    ${state.profile?.resumeText ? renderPreferences() : ''}`;
}

function evidenceHtml(item) {
  return `<div class="evidence"><div class="topic">${escapeHtml(item.topic)}<span class="status ${item.status}">${FOS_COPY.statusLabels[item.status]}</span></div>
    ${item.postingExcerpt ? `<div class="quote"><b>The posting:</b> "${escapeHtml(item.postingExcerpt)}"</div>` : '<div class="quote"><b>The posting</b> leaves this unclear.</div>'}
    ${item.profileEvidence ? `<div class="quote"><b>Your profile:</b> ${escapeHtml(item.profileEvidence)}
      ${item.profileExcerpt ? `<div class="profile-excerpt">“${escapeHtml(item.profileExcerpt)}”</div>` : ''}</div>` : ''}</div>`;
}

function nudge() {
  const preferences = state.profile?.preferences || {};
  if (!preferences.minimumPay) return 'Add your minimum pay so low-paying jobs get flagged.';
  if (!preferences.where) return 'Add where you can work so jobs in the wrong place get flagged.';
  return '';
}

function renderResult() {
  const { entry, job } = state.result;
  const fit = entry.fit;
  const decision = FOS_COPY.decisions[fit.decision];
  const evidence = fit.decision === 'apply' ? [...fit.supportingItems, ...fit.itemsToReview] : [...fit.itemsToReview, ...fit.supportingItems];
  const hint = nudge();
  return `<button class="link back" data-action="back-home">← Back</button>
    <div class="result-job">${escapeHtml(job.title || 'Pasted job posting')}${job.company ? ` · ${escapeHtml(job.company)}` : ''}</div>
    <section class="verdict ${fit.decision}" aria-label="Recommendation">
      <h1 class="verdict-word"><span aria-hidden="true">${decision.icon}</span>${decision.word}</h1>
      <p>${escapeHtml(fit.reason)}</p>
      ${fit.evidenceCoverage === 'limited' ? '<div class="limited">Evidence is limited</div>' : ''}
    </section>
    ${fit.postingConcern ? `<div class="concern"><b>Verify this first.</b> ${escapeHtml(fit.postingConcern.note)}<div style="margin-top:4px">${escapeHtml(fit.postingConcern.verify)}</div></div>` : ''}
    ${evidence.length || fit.unanswered.length ? `<section class="why" aria-label="How the job compares to your profile">
      ${evidence.map(evidenceHtml).join('')}
      ${fit.unanswered.length ? `<div class="evidence"><div class="topic">Still to confirm</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${fit.unanswered.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div>` : ''}
    </section>` : ''}
    <section class="next-step"><h3>${FOS_COPY.nextStepTitles[fit.nextStep.kind]}</h3><p>${escapeHtml(fit.nextStep.text)}</p>
      ${fit.nextStep.kind === 'ask_recruiter' ? '<button class="button secondary" data-action="copy-question">Copy question</button>' : ''}</section>
    ${hint ? `<div class="notice" style="margin-top:12px">${hint} <button class="link" data-action="open-prefs">Add it</button></div>` : ''}
    <div class="result-foot"><span>${entry.cached ? 'Saved check' : 'Checked'} · ${new Date(entry.checkedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span><button class="link" data-action="recheck">Check again</button></div>`;
}

function commandRow(command) {
  return `<div class="command-row"><code>${escapeHtml(command)}</code><button class="command-copy" data-action="copy-command" aria-label="Copy ${escapeHtml(command)}">Copy</button></div>`;
}

function renderSettings() {
  const connection = state.connectionDraft;
  const notice = state.settingsNotice ? `<div class="notice ${state.settingsNotice.kind}" role="status">${escapeHtml(state.settingsNotice.text)}</div>` : '';
  const radio = (mode, title, help) => `<label class="radio-card"><input type="radio" name="mode" value="${mode}" ${connection.mode === mode ? 'checked' : ''} data-connection-mode><span><b>${title}</b><br><span class="muted small">${help}</span></span></label>`;
  let modeFields = '';
  if (connection.mode === 'anthropic') {
    modeFields = `<label class="field"><span>Anthropic API key</span><input type="password" id="anthropic-key" placeholder="${state.hasKey.anthropic ? 'Saved. Paste to replace' : 'sk-ant-…'}" autocomplete="off">
      <small>Create one at console.anthropic.com and give it a monthly spend limit. Stored only in this browser and sent only to Anthropic.</small></label>
      <label class="field"><span>Model</span><input type="text" id="anthropic-model" value="${escapeHtml(connection.anthropicModel)}"><small>Default claude-sonnet-5-5. Cheaper: claude-haiku-5-5.</small></label>`;
  } else if (connection.mode === 'openai') {
    modeFields = `<label class="field"><span>OpenAI API key</span><input type="password" id="openai-key" placeholder="${state.hasKey.openai ? 'Saved. Paste to replace' : 'sk-…'}" autocomplete="off">
      <small>Create one at platform.openai.com and give it a budget. Stored only in this browser and sent only to OpenAI.</small></label>
      <div class="field"><span class="field-label">Model</span><div class="row"><select id="openai-model">${(state.openaiModels.length ? state.openaiModels : [connection.openaiModel].filter(Boolean)).map((model) => `<option ${model === connection.openaiModel ? 'selected' : ''}>${escapeHtml(model)}</option>`).join('') || '<option value="">Load your models first</option>'}</select>
      <button class="button secondary shrink" data-action="load-openai-models">Load models</button></div></div>`;
  } else if (connection.mode === 'local') {
    modeFields = `<section class="card helper-setup" aria-labelledby="helper-title">
      <h3 id="helper-title">Start FitOrSkip Helper</h3>
      <p>Run this in Terminal and keep it open while you use FitOrSkip.</p>
      ${commandRow('npx fitorskip')}
      <details><summary>Start automatically at login on macOS</summary>
        <p>If the helper is already running in Terminal, press Ctrl+C there first. Then run these in order.</p>
        <ol><li><span>Install the helper</span>${commandRow('npm install -g fitorskip')}</li>
          <li><span>Start the login service</span>${commandRow('fitorskip install-service')}</li></ol>
      </details>
      <details><summary>Show the pairing code again</summary>
        <p>Run this in another Terminal tab if the helper is already running.</p>
        ${commandRow('npx fitorskip code')}
      </details>
      <span class="visually-hidden" role="status" data-copy-status></span>
      </section>
      <label class="field"><span>Pairing code</span><input type="text" id="pairing-code" value="${escapeHtml(connection.pairingCode)}" spellcheck="false" autocomplete="off" autocapitalize="off" required>
        <small>Paste the pairing code printed in Terminal.</small></label>
      <label class="field"><span>Use</span><select id="local-provider"><option value="claude" ${connection.localProvider === 'claude' ? 'selected' : ''}>Claude Code</option><option value="codex" ${connection.localProvider === 'codex' ? 'selected' : ''}>Codex</option></select></label>
      <label class="field"><span>Model (optional)</span><input type="text" id="local-model" value="${escapeHtml(connection.localModel)}" placeholder="Blank = the tool's default"></label>`;
  }
  const resume = state.profile?.resumeText
    ? `<p class="small">${escapeHtml(state.profile.fileName)} · ${state.profile.resumeText.length.toLocaleString()} characters</p>
       <label class="button secondary"><input type="file" accept="application/pdf,.pdf" data-resume-file class="file-input">Replace with a PDF</label>`
    : '<p class="muted small">No résumé yet. Add one on the home screen.</p>';
  return `<button class="link back" data-action="back-home">← Back</button><h1>Settings</h1>${notice}
    <h2>AI for fit checks</h2>
    ${radio('anthropic', 'Anthropic API key', 'Pay Anthropic per check. Simplest setup.')}
    ${radio('openai', 'OpenAI API key', 'Pay OpenAI per check.')}
    ${radio('local', 'Claude Code or Codex', 'Use your local CLI with FitOrSkip Helper.')}
    ${modeFields}
    ${connection.mode !== 'none' ? '<button class="button full" data-action="save-connection">Save connection</button>' : ''}
    <h2>Your résumé</h2>${resume}
    ${state.resumeError ? `<div class="notice error" style="margin-top:8px">${escapeHtml(state.resumeError)}</div>` : ''}
    <hr>
    ${state.confirmDelete
      ? '<div class="notice error">This deletes your résumé, preferences, saved checks, API keys and settings from this browser. It can\'t be undone.</div><div class="row" style="margin-top:8px"><button class="button secondary" data-action="cancel-delete">Cancel</button><button class="button danger" data-action="delete-all">Delete everything</button></div>'
      : '<button class="link danger" data-action="ask-delete">Delete my data</button>'}
    <p class="muted small" style="margin-top:16px">FitOrSkip ${chrome.runtime.getManifest().version} · <a class="link" href="https://github.com/IMPrimph/fitorskip/blob/main/PRIVACY.md" target="_blank" rel="noopener">Privacy</a></p>`;
}

// ---------- LinkedIn tab ----------

let tabRefresh = 0;
let initialized = false;
async function refreshTab() {
  const refreshId = ++tabRefresh;
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  let next = { isLinkedIn: false };
  if (tab?.url?.startsWith('https://www.linkedin.com/')) {
    let reply = null;
    try { reply = await chrome.tabs.sendMessage(tab.id, { type: 'fos:status' }); } catch { /* script not ready yet */ }
    next = { isLinkedIn: true, onJobs: reply?.onJobs ?? false, stats: reply?.stats || null, job: reply?.job || null, jobStatus: reply?.jobStatus || 'none' };
  }
  if (refreshId !== tabRefresh) return;
  const changed = JSON.stringify(next) !== JSON.stringify(state.tab);
  const jobChanged = changed && JSON.stringify([next.job, next.jobStatus]) !== JSON.stringify([state.tab.job, state.tab.jobStatus]);
  state.tab = next;
  if (jobChanged) {
    state.tabEntry = null;
    await lookUpTabEntry();
  }
  if (refreshId !== tabRefresh) return;
  // Don't re-render under someone who is typing.
  const typing = view.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if (changed && state.screen === 'home' && !typing) render();
}

// Same cache the on-page card uses, so both show the same answer.
async function lookUpTabEntry() {
  const { job, jobStatus } = state.tab;
  const entry = job && jobStatus === 'ready' ? await send('getCachedFit', { job }).catch(() => null) : null;
  if (state.tab.job === job) state.tabEntry = entry;
}

async function openRequestedResult() {
  if (!initialized) return;
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab) return;
  const job = await send('takeFullView', { tabId: tab.id }).catch(() => null);
  if (!job) return;
  const entry = await send('getCachedFit', { job }).catch(() => null);
  if (!entry) return;
  state.result = { entry, job };
  go('result');
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === 'fos:fullView') openRequestedResult();
  if (message?.type !== 'fos:checked') return;
  lookUpTabEntry().then(() => { if (state.screen === 'home' && !state.checking) render(); });
});

chrome.tabs.onActivated.addListener(() => refreshTab());
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => { if (tab.active && (changeInfo.url || changeInfo.status === 'complete')) refreshTab(); });
// The LinkedIn script says when its counts or open job change.
chrome.runtime.onMessage.addListener((message, sender) => { if (message?.type === 'fos:statusChanged' && sender.tab?.active) refreshTab(); });

// ---------- actions ----------

async function runCheck(job, force = false) {
  if (state.checking) return;
  Object.assign(state, { checking: true, error: null, screen: 'home' });
  render();
  try {
    state.result = { entry: await send('check', { job, force }), job };
    state.screen = 'result';
  } catch (checkError) {
    state.error = { code: checkError.code, message: checkError.message };
  }
  state.checking = false;
  render();
  window.scrollTo(0, 0);
}

async function requestOrigin(origin) {
  if (await chrome.permissions.contains({ origins: [origin] })) return true;
  return chrome.permissions.request({ origins: [origin] });
}

const actions = {
  'back-home': () => go('home'),
  'resume-paste': () => { state.resumePaste = !state.resumePaste; render(); },
  'resume-save-paste': async () => { await useResumeText(state.resumeDraft, ''); render(); },
  'check-tab': () => runCheck(state.tab.job),
  'show-tab-result': () => { state.result = { entry: state.tabEntry, job: state.tab.job }; go('result'); },
  'check-paste': () => runCheck({ ...state.pastedJob }),
  'paste-mode': () => { state.pasteMode = true; render(); },
  'tab-mode': () => { state.pasteMode = false; render(); },
  recheck: () => runCheck(state.result.job, true),
  'copy-question': async (button) => { await navigator.clipboard.writeText(state.result.entry.fit.nextStep.text); button.textContent = 'Question copied'; },
  'copy-command': async (button) => {
    const code = button.previousElementSibling;
    const status = view.querySelector('[data-copy-status]');
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Copied';
      status.textContent = 'Command copied.';
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(code);
      status.textContent = 'Command selected. Copy it with your keyboard.';
    }
  },
  'open-prefs': () => { state.prefsOpen = true; go('home'); view.querySelector('[data-prefs]')?.scrollIntoView(); view.querySelector('[data-bind-root="prefsDraft.minimumPay"]')?.focus(); },
  'save-prefs': async () => {
    const preferences = Object.fromEntries(Object.entries(state.prefsDraft).map(([key, value]) => [key, value.trim()]));
    await saveProfile({ preferences });
    Object.assign(state, { prefsSaved: true, prefsOpen: true });
    render();
  },
  'save-connection': async () => {
    const connection = { ...state.connectionDraft };
    const keys = (await chrome.storage.local.get('apiKeys')).apiKeys || {};
    if (connection.mode === 'anthropic') {
      const key = document.getElementById('anthropic-key').value.trim();
      if (key) keys.anthropic = key;
      connection.anthropicModel = document.getElementById('anthropic-model').value.trim() || 'claude-sonnet-5-5';
    } else if (connection.mode === 'openai') {
      const key = document.getElementById('openai-key').value.trim();
      if (key) keys.openai = key;
      connection.openaiModel = document.getElementById('openai-model').value;
      if (!connection.openaiModel) { state.settingsNotice = { kind: 'error', text: 'Load your models and pick one first.' }; return render(); }
    } else if (connection.mode === 'local') {
      connection.pairingCode = document.getElementById('pairing-code').value.trim();
      connection.localProvider = document.getElementById('local-provider').value;
      connection.localModel = document.getElementById('local-model').value.trim();
      state.connectionDraft = connection;
      if (!connection.pairingCode) {
        state.settingsNotice = { kind: 'error', text: 'Paste the pairing code printed in Terminal.' };
        render();
        return document.getElementById('pairing-code').focus();
      }
    }
    if (!(await requestOrigin(PROVIDER_ORIGINS[connection.mode]))) { state.settingsNotice = { kind: 'error', text: 'Chrome permission is needed to reach your AI provider.' }; return render(); }
    const hasKey = connection.mode === 'local' || (connection.mode === 'anthropic' ? keys.anthropic : keys.openai);
    if (!hasKey) { state.settingsNotice = { kind: 'error', text: 'Paste your API key.' }; return render(); }
    if (connection.mode === 'local') {
      const health = await send('health', { pairingCode: connection.pairingCode }).catch((healthError) => ({ ok: false, code: healthError.code }));
      if (!health.ok || !health.providers?.[connection.localProvider]) {
        const provider = connection.localProvider === 'claude' ? 'Claude Code' : 'Codex';
        const text = health.ok ? `FitOrSkip Helper is running but couldn't find ${provider}.`
          : health.code === 'pairing' ? 'That pairing code did not match. Copy the current code from Terminal.'
          : 'FitOrSkip Helper is unreachable. Start it in Terminal and try again.';
        state.settingsNotice = { kind: 'error', text };
        return render();
      }
    }
    await chrome.storage.local.set({ apiKeys: keys });
    state.settings = await saveFosSettings({ connection });
    state.hasKey = { anthropic: Boolean(keys.anthropic), openai: Boolean(keys.openai) };
    state.settingsNotice = null;
    go('home');
  },
  'load-openai-models': async () => {
    const typed = document.getElementById('openai-key').value.trim();
    const keys = (await chrome.storage.local.get('apiKeys')).apiKeys || {};
    const apiKey = typed || keys.openai;
    if (!apiKey) { state.settingsNotice = { kind: 'error', text: 'Paste your OpenAI key first.' }; return render(); }
    if (!(await requestOrigin(PROVIDER_ORIGINS.openai))) return;
    try {
      state.openaiModels = await send('openaiModels', { apiKey });
      if (typed) { keys.openai = typed; await chrome.storage.local.set({ apiKeys: keys }); state.hasKey = { ...state.hasKey, openai: true }; }
      state.settingsNotice = { kind: 'ok', text: `Found ${state.openaiModels.length} models. Pick one and save.` };
    } catch (modelsError) { state.settingsNotice = { kind: 'error', text: modelsError.message }; }
    render();
  },
  'ask-delete': () => { state.confirmDelete = true; render(); },
  'cancel-delete': () => { state.confirmDelete = false; render(); },
  'delete-all': async () => {
    await chrome.storage.local.clear();
    Object.assign(state, { settings: await loadFosSettings(), profile: null, result: null, hasKey: {}, prefsDraft: { where: '', minimumPay: '', dealBreakers: '' } });
    go('home');
  },
};

document.body.addEventListener('click', (clickEvent) => {
  const target = clickEvent.target.closest('[data-action], [data-go]');
  if (!target || target.disabled) return;
  clickEvent.preventDefault();
  if (target.dataset.go) return go(target.dataset.go);
  actions[target.dataset.action]?.(target);
});

view.addEventListener('input', (inputEvent) => {
  const field = inputEvent.target;
  if (!field.dataset.bindRoot) return;
  setPath(state, field.dataset.bindRoot, field.value);
  if (field.dataset.bindRoot.startsWith('prefsDraft')) state.prefsSaved = false;
  const pasteButton = view.querySelector('[data-action="check-paste"]');
  if (pasteButton) pasteButton.disabled = state.pastedJob.description.trim().length < 200;
});

view.addEventListener('toggle', (toggleEvent) => { if (toggleEvent.target.matches('[data-prefs]')) state.prefsOpen = toggleEvent.target.open; }, true);

view.addEventListener('change', async (changeEvent) => {
  const field = changeEvent.target;
  if (field.matches('[data-connection-mode]')) {
    state.connectionDraft = { ...state.connectionDraft, mode: field.value };
    state.settingsNotice = null;
    return render();
  }
  if (field.dataset.hide) {
    state.settings = await saveFosSettings({ [field.dataset.hide]: field.checked });
    return setTimeout(refreshTab, 300);
  }
  if (field.matches('[data-resume-file]') && field.files[0]) {
    Object.assign(state, { resumeBusy: true, resumeError: '' });
    render();
    try {
      await useResumeText(await pdfToText(field.files[0]), field.files[0].name);
    } catch (pdfError) {
      console.warn('[FitOrSkip] PDF read failed:', pdfError);
      Object.assign(state, { resumeError: "We couldn't open this PDF. Paste the text instead.", resumePaste: true });
    }
    state.resumeBusy = false;
    render();
  }
});

// ---------- start ----------

(async () => {
  const stored = await chrome.storage.local.get(['profile', 'apiKeys']);
  state.settings = await loadFosSettings();
  state.profile = stored.profile?.resumeText ? stored.profile : null; // v2 structured profiles are replaced by a résumé
  state.prefsDraft = { where: '', minimumPay: '', dealBreakers: '', ...(state.profile?.preferences || {}) };
  state.hasKey = { anthropic: Boolean(stored.apiKeys?.anthropic), openai: Boolean(stored.apiKeys?.openai) };
  initialized = true;
  render();
  refreshTab();
  openRequestedResult();
})();
