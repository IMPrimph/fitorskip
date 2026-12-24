// Shared defaults (classic script: works in content scripts, pages and the module service worker via globalThis).
globalThis.FOS_DEFAULT_SETTINGS = {
  // LinkedIn hiding works from install.
  hideViewed: true,
  hideApplied: true,
  hidePromoted: false,
  // More filters (empty = off): lists of cities, company names and title words.
  onlyLocations: [],
  hideLocations: [],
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
    apply: { word: 'Worth applying' },
    long_shot: { word: 'Long shot' },
    skip: { word: 'Skip' },
  },
  severityLabels: {
    dealbreaker: 'Deal-breaker', missing_must_have: 'Required, not shown', stretch: 'Stretch', nice_to_have: 'Nice to have',
  },
  workModes: { onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote' },
};

// Tabler outline icons (MIT), inlined for the on-page UI. The side panel uses the same set from @tabler/icons-react.
// No top-level const/let in this file: the extension re-runs it in open LinkedIn tabs on install and update,
// and a redeclared const would stop the whole file from running there.
globalThis.fosIcon = (() => {
  const paths = {
  eyeOff: 'M10.585 10.587a2 2 0 0 0 2.829 2.828 M16.681 16.673a8.717 8.717 0 0 1 -4.681 1.327c-3.6 0 -6.6 -2 -9 -6c1.272 -2.12 2.712 -3.678 4.32 -4.674m2.86 -1.146a9.055 9.055 0 0 1 1.82 -.18c3.6 0 6.6 2 9 6c-.666 1.11 -1.379 2.067 -2.138 2.87 M3 3l18 18',
  check: 'M5 12l5 5l10 -10',
  arrowUpRight: 'M17 7l-10 10 M8 7l9 0l0 9',
  x: 'M18 6l-12 12 M6 6l12 12',
  mapPin: 'M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0 M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0',
  building: 'M3 21l18 0 M9 8l1 0 M9 12l1 0 M9 16l1 0 M14 8l1 0 M14 12l1 0 M14 16l1 0 M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16',
  cash: 'M7 15h-3a1 1 0 0 1 -1 -1v-8a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v3 M7 10a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v8a1 1 0 0 1 -1 1h-12a1 1 0 0 1 -1 -1l0 -8 M12 14a2 2 0 1 0 4 0a2 2 0 0 0 -4 0',
  stairs: 'M22 5h-5v5h-5v5h-5v5h-5',
  helpCircle: 'M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0 M12 16v.01 M12 13a2 2 0 0 0 .914 -3.782a1.98 1.98 0 0 0 -2.414 .483',
  alertTriangle: 'M12 9v4 M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0 M12 16h.01',
  alertCircle: 'M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0 M12 8v4 M12 16h.01',
  };
  return function fosIcon(name, size = 16, stroke = 1.75) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  };
})();

// [text, background] per verdict, matching the side panel's badges (5.7-6.3:1 contrast).
globalThis.FOS_TONES = { apply: ['#1b6b3a', '#e3f4e9', 'check'], long_shot: ['#8f4300', '#fff0de', 'arrowUpRight'], skip: ['#b42318', '#fdeceb', 'x'] };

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
