// Shared defaults for the content script, background worker and popup.
const FOS_DEFAULT_SETTINGS = {
  hideViewed: true,
  hideApplied: true,
  hidePromoted: false,
  fitEnabled: false, // optional AI fit check via the local companion
  autoFit: false,
  provider: 'claude', // 'claude' (Claude Code) or 'codex' (Codex CLI), run on the user's own login
  model: '', // '' = provider default
  profile: '', // resume + preferences + constraints, written by the user
  pairingCode: '',
};

async function loadFosSettings() {
  const stored = await chrome.storage.local.get('settings');
  return { ...FOS_DEFAULT_SETTINGS, ...(stored.settings || {}) };
}
