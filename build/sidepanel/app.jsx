import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionIcon, Box, Group, Image, Text, UnstyledButton } from '@mantine/core';
import { IconSettings } from '@tabler/icons-react';
import { stripContacts } from '../../extension/lib/prompts.js';
import { send } from './shared.jsx';
import { HomeScreen } from './home.jsx';
import { ResultScreen } from './result.jsx';
import { SettingsScreen } from './settings.jsx';

const RESUME_MIN = 200;
const RESUME_MAX = 20000;

// pdf.js is loaded only when someone picks a PDF (a runtime URL, so esbuild leaves it out of the bundle).
async function pdfToText(file) {
  const pdfjs = await import(chrome.runtime.getURL('vendor/pdf.min.mjs'));
  pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('vendor/pdf.worker.min.mjs');
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let pageNumber = 1; pageNumber <= Math.min(pdf.numPages, 10); pageNumber++) {
    const content = await (await pdf.getPage(pageNumber)).getTextContent();
    pages.push(content.items.map((item) => item.str + (item.hasEOL ? '\n' : ' ')).join(''));
  }
  return pages.join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function App() {
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState('home'); // 'home' | 'result' | 'settings'
  const [settings, setSettings] = useState(null);
  const [profile, setProfile] = useState(null); // { revision, resumeText, fileName, preferences }
  const [hasKey, setHasKey] = useState({});
  const [tab, setTab] = useState({ isLinkedIn: false }); // { isLinkedIn, onJobs, stats, job, jobStatus, pageOptions }
  const [tabEntry, setTabEntry] = useState(null); // saved check for the job open in the tab
  const [result, setResult] = useState(null); // { entry, job }
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState(null); // { code, message }
  const [resume, setResume] = useState({ busy: false, error: '' });
  const [prefsOpen, setPrefsOpen] = useState(false);

  const tabRef = useRef(tab);
  tabRef.current = tab;
  const refreshCount = useRef(0);

  useEffect(() => {
    (async () => {
      const stored = await chrome.storage.local.get(['profile', 'apiKeys']);
      setSettings(await loadFosSettings());
      setProfile(stored.profile?.resumeText ? stored.profile : null);
      setHasKey({ anthropic: Boolean(stored.apiKeys?.anthropic), openai: Boolean(stored.apiKeys?.openai) });
      setReady(true);
    })();
  }, []);

  const lookUpTabEntry = useCallback(async () => {
    const { job, jobStatus } = tabRef.current;
    const entry = job && jobStatus === 'ready' ? await send('getCachedFit', { job }).catch(() => null) : null;
    if (tabRef.current.job === job) setTabEntry(entry);
  }, []);

  const refreshTab = useCallback(async () => {
    const refreshId = ++refreshCount.current;
    const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    let next = { isLinkedIn: false };
    if (activeTab?.url?.startsWith('https://www.linkedin.com/')) {
      let reply = null;
      try { reply = await chrome.tabs.sendMessage(activeTab.id, { type: 'fos:status' }); } catch { /* page script not ready yet */ }
      next = { isLinkedIn: true, onJobs: reply?.onJobs ?? false, stats: reply?.stats || null, job: reply?.job || null, jobStatus: reply?.jobStatus || 'none', pageOptions: reply?.pageOptions || null };
    }
    if (refreshId !== refreshCount.current) return;
    const previous = tabRef.current;
    if (JSON.stringify(next) === JSON.stringify(previous)) return;
    tabRef.current = next;
    setTab(next);
    if (JSON.stringify([next.job, next.jobStatus]) !== JSON.stringify([previous.job, previous.jobStatus])) {
      setTabEntry(null);
      lookUpTabEntry();
    }
  }, [lookUpTabEntry]);

  const openRequestedResult = useCallback(async () => {
    const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!activeTab) return;
    const job = await send('takeFullView', { tabId: activeTab.id }).catch(() => null);
    const entry = job && await send('getCachedFit', { job }).catch(() => null);
    if (!entry) return;
    setResult({ entry, job });
    setScreen('result');
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    refreshTab();
    openRequestedResult();
    const onMessage = (message, sender) => {
      if (message?.type === 'fos:fullView') openRequestedResult();
      if (message?.type === 'fos:checked') lookUpTabEntry();
      if (message?.type === 'fos:statusChanged' && sender.tab?.active) refreshTab();
    };
    const onActivated = () => refreshTab();
    const onUpdated = (tabId, changeInfo, changedTab) => { if (changedTab.active && (changeInfo.url || changeInfo.status === 'complete')) refreshTab(); };
    chrome.runtime.onMessage.addListener(onMessage);
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    return () => {
      chrome.runtime.onMessage.removeListener?.(onMessage);
      chrome.tabs.onActivated.removeListener?.(onActivated);
      chrome.tabs.onUpdated.removeListener?.(onUpdated);
    };
  }, [ready, refreshTab, openRequestedResult, lookUpTabEntry]);

  // Show the change at once (a filter chip must not blink out while storage writes), and save one change at a time:
  // saveFosSettings reads, merges and writes, so two overlapping saves could otherwise undo each other.
  // The page script re-hides as soon as settings change; ask it for fresh counts shortly after.
  const saveQueue = useRef(Promise.resolve());
  const pendingSaves = useRef(0);
  function updateSettings(changes) {
    setSettings((current) => ({ ...current, ...changes }));
    pendingSaves.current++;
    saveQueue.current = saveQueue.current.then(() => saveFosSettings(changes))
      .catch((saveError) => console.warn('[FitOrSkip] settings save failed:', saveError))
      .finally(() => { pendingSaves.current--; });
    return saveQueue.current.then(() => setTimeout(refreshTab, 300));
  }

  // Settings also change outside this panel ("Hide company" on the page). Follow them, so a later edit here never
  // saves a stale list over them; skip while this panel's own saves are still queued.
  useEffect(() => {
    const onChanged = (changes, area) => {
      if (area === 'local' && changes.settings && pendingSaves.current === 0) loadFosSettings().then(setSettings);
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener?.(onChanged);
  }, []);

  async function saveProfile(changes) {
    const current = profile || { revision: 0, resumeText: '', fileName: '', preferences: {} };
    const next = { ...current, ...changes, revision: current.revision + 1, savedAt: Date.now() };
    await chrome.storage.local.set({ profile: next });
    setProfile(next);
    return next;
  }

  async function applyResumeText(text, fileName) {
    const cleaned = stripContacts(text).trim().slice(0, RESUME_MAX);
    if (cleaned.length < RESUME_MIN) {
      setResume({ busy: false, error: fileName ? "We couldn't read enough text from this PDF. It may be a scanned image. Paste the text instead." : 'That looks too short. Paste your whole résumé.' });
      return false;
    }
    await saveProfile({ resumeText: cleaned, fileName: fileName || 'Pasted résumé' });
    setResume({ busy: false, error: '' });
    setResult(null);
    return true;
  }

  async function applyResumeFile(file) {
    if (!file) return false;
    setResume({ busy: true, error: '' });
    try {
      return await applyResumeText(await pdfToText(file), file.name);
    } catch (pdfError) {
      console.warn('[FitOrSkip] PDF read failed:', pdfError);
      setResume({ busy: false, error: "We couldn't open this PDF. Paste the text instead." });
      return false;
    }
  }

  async function runCheck(job, force = false) {
    if (checking) return;
    setChecking(true);
    setCheckError(null);
    setScreen('home');
    try {
      setResult({ entry: await send('check', { job, force }), job });
      setScreen('result');
    } catch (failure) {
      setCheckError({ code: failure.code, message: failure.message });
    }
    setChecking(false);
  }

  async function deleteEverything() {
    await chrome.storage.local.clear();
    setSettings(await loadFosSettings());
    setProfile(null);
    setResult(null);
    setHasKey({});
    setScreen('home');
  }

  if (!ready) return null;

  const go = (next) => { setScreen(next); window.scrollTo(0, 0); };
  return (
    <>
      <Group className="topbar" justify="space-between" px="md" h={52}>
        <UnstyledButton onClick={() => go('home')} aria-label="FitOrSkip home">
          <Group gap={8}>
            <Image src="icons/icon32.png" w={20} h={20} alt="" />
            <Text fw={700} size="lg">FitOrSkip</Text>
          </Group>
        </UnstyledButton>
        <ActionIcon variant={screen === 'settings' ? 'light' : 'subtle'} color="gray" size="lg" aria-label="Settings" onClick={() => go('settings')}>
          <IconSettings size={20} stroke={1.75} />
        </ActionIcon>
      </Group>
      <Box p="md" pb="xl">
        {screen === 'home' && (
          <HomeScreen
            settings={settings} profile={profile} tab={tab} tabEntry={tabEntry} checking={checking} checkError={checkError} resume={resume}
            prefsOpen={prefsOpen} onPrefsOpen={setPrefsOpen} onUpdateSettings={updateSettings} onSaveProfile={saveProfile}
            onResumeFile={applyResumeFile} onResumeText={applyResumeText} onCheck={runCheck} onGo={go}
            onShowTabResult={() => { setResult({ entry: tabEntry, job: tab.job }); go('result'); }}
          />
        )}
        {screen === 'result' && result && (
          <ResultScreen result={result} profile={profile} onBack={() => go('home')} onRecheck={() => runCheck(result.job, true)}
            onOpenPrefs={() => { setPrefsOpen(true); go('home'); }} />
        )}
        {screen === 'settings' && (
          <SettingsScreen
            settings={settings} hasKey={hasKey} profile={profile} resume={resume} onBack={() => go('home')}
            onSaved={(nextSettings, nextHasKey) => { setSettings(nextSettings); setHasKey(nextHasKey); go('home'); }}
            onResumeFile={applyResumeFile} onDeleteEverything={deleteEverything}
          />
        )}
      </Box>
    </>
  );
}
