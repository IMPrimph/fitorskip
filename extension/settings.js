// Shared defaults (classic script: works in content scripts, pages and the module service worker via globalThis).
globalThis.FOS_DEFAULT_SETTINGS = {
  // LinkedIn hiding works from install.
  hideViewed: true,
  hideApplied: true,
  hidePromoted: false,
  // More filters (empty = off): lists of cities, company names and title words.
  onlyLocations: [],
  keepRemote: true,
  hideCompanies: [],
  hideTitles: [],
  // AI connection
  connection: {
    mode: 'none', // 'anthropic' | 'openai' | 'local' | 'none'
    anthropicModel: 'claude-sonnet-5-5',
    openaiModel: '',
    localProvider: 'claude', // 'claude' (Claude Code) | 'codex'
    localModel: '',
    pairingCode: '',
  },
};

globalThis.loadFosSettings = async function loadFosSettings() {
  const stored = await chrome.storage.local.get('settings');
  const saved = stored.settings || {};
  return { ...FOS_DEFAULT_SETTINGS, ...saved, connection: { ...FOS_DEFAULT_SETTINGS.connection, ...(saved.connection || {}) } };
};

globalThis.saveFosSettings = async function saveFosSettings(changes) {
  const current = await loadFosSettings();
  const next = { ...current, ...changes, connection: { ...current.connection, ...(changes.connection || {}) } };
  await chrome.storage.local.set({ settings: next });
  return next;
};

// Result wording, shared by the side panel and the on-page card.
globalThis.FOS_COPY = {
  decisions: {
    apply: { word: 'Worth applying', icon: '✓' },
    long_shot: { word: 'Long shot', icon: '↗' },
    skip: { word: 'Skip', icon: '✕' },
  },
  severityLabels: {
    dealbreaker: 'Deal-breaker', missing_must_have: 'Required, not shown', stretch: 'Stretch', nice_to_have: 'Nice to have',
  },
  workModes: { onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote' },
};

// "Bengaluru · On-site · ₹40–60L · 5+ years": the facts a person checks first, in one line.
globalThis.fosFactsLine = function fosFactsLine(facts) {
  if (!facts) return '';
  return [facts.location, FOS_COPY.workModes[facts.workMode], facts.pay, facts.experienceAsked].filter(Boolean).join(' · ');
};

globalThis.fosErrorCopy = function fosErrorCopy(code, message) {
  const copies = {
    companion_down: ["FitOrSkip Helper isn't running", 'Start it on this computer (npx fitorskip), then try again.', 'settings'],
    pairing: ['Connect FitOrSkip Helper', 'Paste the pairing code the helper printed in Settings.', 'settings'],
    cli_login: ['Sign in to your AI again', message, null],
    auth: ['Check your API key', message, 'settings'],
    config: ['Finish connecting AI', message, 'settings'],
    limit: ["You've reached your usage limit", message, null],
    network: ["We couldn't finish this check", 'Check your connection or try again later.', null],
    refusal: ["We couldn't check this job", message, null],
    bad_output: ["We couldn't use this result", 'The check came back incomplete. Try again.', null],
    job_short: ['Add the job description', message, null],
    job_long: ['This posting is too long to check', message, null],
    no_profile: ['Add your résumé first', message, 'setup'],
  };
  const [title, body, fix] = copies[code] || ["We couldn't finish this check", message, null];
  return { title, body, fix };
};
