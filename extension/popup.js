const COMPANION_ORIGIN = 'http://127.0.0.1:47321/*';
const checkboxIds = ['hideViewed', 'hideApplied', 'hidePromoted', 'autoFit'];
const statusElement = document.getElementById('status');
const fitSection = document.getElementById('fitSection');
const fitCheckbox = document.getElementById('fitEnabled');
const modelHints = {
  claude: 'Blank = sonnet. Examples: sonnet, opus, haiku.',
  codex: 'Blank = the model in your Codex config. Pick one your login supports (codex debug models).',
};

document.getElementById('version').textContent = 'v' + chrome.runtime.getManifest().version;

function selectedProvider() {
  return document.querySelector('input[name=provider]:checked')?.value || 'claude';
}

async function saveSettings() {
  const settings = await loadFosSettings();
  for (const checkboxId of checkboxIds) settings[checkboxId] = document.getElementById(checkboxId).checked;
  settings.fitEnabled = fitCheckbox.checked;
  settings.provider = selectedProvider();
  settings.model = document.getElementById('model').value.trim();
  settings.profile = document.getElementById('profile').value;
  settings.pairingCode = document.getElementById('pairingCode').value.trim();
  await chrome.storage.local.set({ settings });
  document.getElementById('modelHint').textContent = modelHints[settings.provider];
}

async function testConnection() {
  statusElement.className = '';
  statusElement.textContent = 'Checking…';
  const reply = await chrome.runtime.sendMessage({ type: 'health' });
  if (!reply.ok) {
    statusElement.className = 'bad';
    statusElement.textContent = reply.error;
    return;
  }
  const provider = selectedProvider();
  const installed = reply.body.providers?.[provider];
  const hasProfile = document.getElementById('profile').value.trim().length >= 200 || reply.body.hasProfileFile;
  statusElement.className = installed && hasProfile ? 'ok' : 'bad';
  statusElement.textContent = !installed
    ? `Connected, but "${provider}" isn't installed on this computer.`
    : !hasProfile ? 'Connected. Add your profile above (at least a few lines).' : `Connected · grading with ${provider === 'codex' ? 'Codex' : 'Claude Code'}`;
}

fitCheckbox.addEventListener('change', async () => {
  if (fitCheckbox.checked) {
    // Ask for access to the local companion only when the user turns the feature on.
    const granted = await chrome.permissions.request({ origins: [COMPANION_ORIGIN] });
    if (!granted) fitCheckbox.checked = false;
  }
  fitSection.hidden = !fitCheckbox.checked;
  await saveSettings();
});

loadFosSettings().then((settings) => {
  for (const checkboxId of checkboxIds) {
    const checkbox = document.getElementById(checkboxId);
    checkbox.checked = settings[checkboxId];
    checkbox.onchange = saveSettings;
  }
  fitCheckbox.checked = settings.fitEnabled;
  fitSection.hidden = !settings.fitEnabled;
  document.querySelector(`input[name=provider][value=${settings.provider}]`).checked = true;
  document.getElementById('model').value = settings.model;
  document.getElementById('profile').value = settings.profile;
  document.getElementById('pairingCode').value = settings.pairingCode;
  document.getElementById('modelHint').textContent = modelHints[settings.provider];
  for (const radio of document.querySelectorAll('input[name=provider]')) radio.onchange = saveSettings;
  for (const fieldId of ['model', 'profile', 'pairingCode']) document.getElementById(fieldId).onchange = saveSettings;
  document.getElementById('test').onclick = async () => { await saveSettings(); testConnection(); };
  if (settings.fitEnabled && settings.pairingCode) testConnection();
});
