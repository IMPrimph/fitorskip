import { useState } from 'react';
import {
  ActionIcon, Alert, Anchor, Button, Code, Collapse, CopyButton, Divider, FileButton, Group, Paper, PasswordInput, Radio, Select, Stack,
  Text, TextInput, Title, Tooltip, UnstyledButton,
} from '@mantine/core';
import { IconAlertCircle, IconArrowLeft, IconCheck, IconChevronDown, IconCopy, IconFileTypePdf, IconTrash } from '@tabler/icons-react';
import { send } from './shared.jsx';

const PROVIDER_ORIGINS = { anthropic: 'https://api.anthropic.com/*', openai: 'https://api.openai.com/*', local: 'http://127.0.0.1:47321/*' };
const MODES = [
  ['anthropic', 'Anthropic API key', 'Pay Anthropic per check. Simplest setup.'],
  ['openai', 'OpenAI API key', 'Pay OpenAI per check.'],
  ['local', 'Claude Code or Codex', 'Use the CLI on this computer through FitOrSkip Helper.'],
];

async function requestOrigin(origin) {
  if (await chrome.permissions.contains({ origins: [origin] })) return true;
  return chrome.permissions.request({ origins: [origin] });
}

function Command({ command }) {
  return (
    <Group gap={4} wrap="nowrap" p={4} pl="sm" style={{ border: '1px solid var(--mantine-color-gray-3)', borderRadius: 8, background: '#fff' }}>
      <Code bg="transparent" style={{ flex: 1, whiteSpace: 'nowrap', overflowX: 'auto' }}>{command}</Code>
      <CopyButton value={command} timeout={1500}>
        {({ copied, copy }) => (
          <Tooltip label={copied ? 'Copied' : 'Copy'} withArrow position="left">
            <ActionIcon variant="subtle" color={copied ? 'green' : 'gray'} onClick={copy} aria-label={`Copy ${command}`}>
              {copied ? <IconCheck size={16} stroke={2} /> : <IconCopy size={16} stroke={1.75} />}
            </ActionIcon>
          </Tooltip>
        )}
      </CopyButton>
    </Group>
  );
}

function Disclosure({ title, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <UnstyledButton onClick={() => setOpen(!open)} aria-expanded={open}>
        <Group gap={6}>
          <IconChevronDown size={16} stroke={1.75} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms ease-out' }} />
          <Text size="sm" fw={600}>{title}</Text>
        </Group>
      </UnstyledButton>
      <Collapse expanded={open}><Stack gap={6} mt={6}>{children}</Stack></Collapse>
    </div>
  );
}

export function SettingsScreen({ settings, hasKey, profile, resume, onBack, onSaved, onResumeFile, onDeleteEverything }) {
  const [draft, setDraft] = useState({ ...settings.connection });
  const [keys, setKeys] = useState({ anthropic: '', openai: '' });
  const [models, setModels] = useState([]);
  const [notice, setNotice] = useState(null); // { color, text }
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (changes) => { setDraft({ ...draft, ...changes }); setNotice(null); };

  async function saveConnection() {
    setSaving(true);
    try {
      const connection = { ...draft };
      const savedKeys = (await chrome.storage.local.get('apiKeys')).apiKeys || {};
      if (connection.mode === 'anthropic') {
        if (keys.anthropic.trim()) savedKeys.anthropic = keys.anthropic.trim();
        connection.anthropicModel = connection.anthropicModel.trim() || 'claude-sonnet-5-5';
      } else if (connection.mode === 'openai') {
        if (keys.openai.trim()) savedKeys.openai = keys.openai.trim();
        if (!connection.openaiModel) return setNotice({ color: 'red', text: 'Load your models and pick one first.' });
      } else if (connection.mode === 'local') {
        connection.pairingCode = connection.pairingCode.trim();
        connection.localModel = connection.localModel.trim();
        if (!connection.pairingCode) return setNotice({ color: 'red', text: 'Paste the pairing code printed in Terminal.' });
      }
      if (!(await requestOrigin(PROVIDER_ORIGINS[connection.mode]))) return setNotice({ color: 'red', text: 'Chrome permission is needed to reach your AI provider.' });
      const hasModeKey = connection.mode === 'local' || (connection.mode === 'anthropic' ? savedKeys.anthropic : savedKeys.openai);
      if (!hasModeKey) return setNotice({ color: 'red', text: 'Paste your API key.' });
      if (connection.mode === 'local') {
        const health = await send('health', { pairingCode: connection.pairingCode }).catch((healthError) => ({ ok: false, code: healthError.code }));
        if (!health.ok || !health.providers?.[connection.localProvider]) {
          const tool = connection.localProvider === 'claude' ? 'Claude Code' : 'Codex';
          return setNotice({
            color: 'red',
            text: health.ok ? `FitOrSkip Helper is running but couldn't find ${tool}.`
              : health.code === 'pairing' ? 'That pairing code did not match. Copy the current code from Terminal.'
                : 'FitOrSkip Helper is unreachable. Start it in Terminal and try again.',
          });
        }
      }
      await chrome.storage.local.set({ apiKeys: savedKeys });
      onSaved(await saveFosSettings({ connection }), { anthropic: Boolean(savedKeys.anthropic), openai: Boolean(savedKeys.openai) });
    } finally {
      setSaving(false);
    }
  }

  async function loadOpenAIModels() {
    const savedKeys = (await chrome.storage.local.get('apiKeys')).apiKeys || {};
    const apiKey = keys.openai.trim() || savedKeys.openai;
    if (!apiKey) return setNotice({ color: 'red', text: 'Paste your OpenAI key first.' });
    if (!(await requestOrigin(PROVIDER_ORIGINS.openai))) return undefined;
    try {
      const found = await send('openaiModels', { apiKey });
      if (keys.openai.trim()) await chrome.storage.local.set({ apiKeys: { ...savedKeys, openai: keys.openai.trim() } });
      setModels(found);
      setNotice({ color: 'green', text: `Found ${found.length} models. Pick one and save.` });
    } catch (modelsError) {
      setNotice({ color: 'red', text: modelsError.message });
    }
    return undefined;
  }

  return (
    <Stack gap="md">
      <Group><Button variant="subtle" color="gray" size="compact-sm" leftSection={<IconArrowLeft size={16} stroke={1.75} />} onClick={onBack}>Back</Button></Group>
      <Title order={1}>Settings</Title>
      <Paper>
        <Title order={2} mb="sm">AI for fit checks</Title>
        <Radio.Group value={draft.mode === 'none' ? null : draft.mode} onChange={(mode) => set({ mode })}>
          <Stack gap="xs">
            {MODES.map(([mode, label, help]) => (
              <Radio.Card key={mode} value={mode} radius="md" p="sm">
                <Group wrap="nowrap" align="flex-start" gap="sm">
                  <Radio.Indicator mt={2} />
                  <div><Text fw={650}>{label}</Text><Text size="sm" c="dimmed">{help}</Text></div>
                </Group>
              </Radio.Card>
            ))}
          </Stack>
        </Radio.Group>
        {draft.mode === 'anthropic' && (
          <Stack gap="sm" mt="md">
            <PasswordInput label="Anthropic API key" placeholder={hasKey.anthropic ? 'Saved. Paste to replace' : 'sk-ant-…'} autoComplete="off"
              description="Create one at console.anthropic.com with a monthly spend limit. Stored only in this browser and sent only to Anthropic."
              value={keys.anthropic} onChange={(event) => setKeys({ ...keys, anthropic: event.currentTarget.value })} />
            <TextInput label="Model" description="Default claude-sonnet-5-5. Cheaper: claude-haiku-5-5." value={draft.anthropicModel} onChange={(event) => set({ anthropicModel: event.currentTarget.value })} />
          </Stack>
        )}
        {draft.mode === 'openai' && (
          <Stack gap="sm" mt="md">
            <PasswordInput label="OpenAI API key" placeholder={hasKey.openai ? 'Saved. Paste to replace' : 'sk-…'} autoComplete="off"
              description="Create one at platform.openai.com with a budget. Stored only in this browser and sent only to OpenAI."
              value={keys.openai} onChange={(event) => setKeys({ ...keys, openai: event.currentTarget.value })} />
            <Group align="flex-end" gap="sm" wrap="nowrap">
              <Select label="Model" style={{ flex: 1 }} placeholder="Load your models first" searchable
                data={models.length ? models : [draft.openaiModel].filter(Boolean)} value={draft.openaiModel || null} onChange={(openaiModel) => set({ openaiModel: openaiModel || '' })} />
              <Button variant="default" onClick={loadOpenAIModels}>Load models</Button>
            </Group>
          </Stack>
        )}
        {draft.mode === 'local' && (
          <Stack gap="sm" mt="md">
            <Paper bg="gray.0" withBorder={false} p="sm">
              <Text fw={650} size="sm">Start FitOrSkip Helper</Text>
              <Text size="sm" c="dimmed" mb={8}>Run this in Terminal and keep it open while you use FitOrSkip.</Text>
              <Command command="npx fitorskip" />
              <Stack gap="xs" mt="sm">
                <Disclosure title="Start automatically at login on macOS">
                  <Text size="sm" c="dimmed">If the helper is running in Terminal, press Ctrl+C there first. Then run these in order.</Text>
                  <Command command="npm install -g fitorskip" />
                  <Command command="fitorskip install-service" />
                </Disclosure>
                <Disclosure title="Show the pairing code again">
                  <Command command="npx fitorskip code" />
                </Disclosure>
              </Stack>
            </Paper>
            <TextInput label="Pairing code" description="The code printed in Terminal." autoComplete="off" spellCheck={false}
              value={draft.pairingCode} onChange={(event) => set({ pairingCode: event.currentTarget.value })} />
            <Select label="Use" data={[{ value: 'claude', label: 'Claude Code' }, { value: 'codex', label: 'Codex' }]} allowDeselect={false}
              value={draft.localProvider} onChange={(localProvider) => set({ localProvider })} />
            <TextInput label="Model" placeholder="Blank = the tool's default" description="If the tool says its default model isn't supported on your login, enter one your account can use."
              value={draft.localModel} onChange={(event) => set({ localModel: event.currentTarget.value })} />
          </Stack>
        )}
        {notice && <Alert mt="md" color={notice.color} icon={notice.color === 'red' ? <IconAlertCircle size={18} /> : <IconCheck size={18} />}>{notice.text}</Alert>}
        {draft.mode !== 'none' && <Button fullWidth mt="md" loading={saving} onClick={saveConnection}>Save connection</Button>}
      </Paper>
      <Paper>
        <Title order={2} mb="xs">Your résumé</Title>
        {profile?.resumeText
          ? <Text size="sm" mb="sm">{profile.fileName} · {profile.resumeText.length.toLocaleString()} characters</Text>
          : <Text size="sm" c="dimmed" mb="sm">No résumé yet. Add one on the home screen.</Text>}
        <FileButton onChange={onResumeFile} accept="application/pdf,.pdf">
          {(buttonProps) => <Button {...buttonProps} variant="default" loading={resume.busy} leftSection={<IconFileTypePdf size={16} stroke={1.75} />}>{profile?.resumeText ? 'Replace with a PDF' : 'Upload PDF'}</Button>}
        </FileButton>
        {resume.error && <Alert mt="sm" color="red" icon={<IconAlertCircle size={18} />}>{resume.error}</Alert>}
      </Paper>
      <Divider />
      {confirmDelete ? (
        <Alert color="red" title="Delete everything?" icon={<IconTrash size={18} stroke={1.75} />}>
          <Text size="sm">This deletes your résumé, preferences, saved checks, API keys and settings from this browser. It can&apos;t be undone.</Text>
          <Group gap="sm" mt="sm">
            <Button variant="default" onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button color="red" onClick={onDeleteEverything}>Delete everything</Button>
          </Group>
        </Alert>
      ) : (
        <Button variant="subtle" color="red" w="fit-content" leftSection={<IconTrash size={16} stroke={1.75} />} onClick={() => setConfirmDelete(true)}>Delete my data</Button>
      )}
      <Text size="xs" c="dimmed">
        FitOrSkip {chrome.runtime.getManifest().version} · <Anchor size="xs" href="https://github.com/IMPrimph/fitorskip/blob/main/PRIVACY.md" target="_blank" rel="noopener">Privacy</Anchor>
      </Text>
    </Stack>
  );
}
