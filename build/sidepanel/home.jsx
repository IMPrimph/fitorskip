import { useState } from 'react';
import {
  Alert, Anchor, Button, Collapse, Divider, FileButton, Group, Paper, Skeleton, Stack, Switch, TagsInput, Text, Textarea,
  TextInput, ThemeIcon, Title, UnstyledButton,
} from '@mantine/core';
import { IconAlertCircle, IconCheck, IconChevronDown, IconExternalLink, IconFileTypePdf } from '@tabler/icons-react';
import { VerdictBadge, listValue, providerName } from './shared.jsx';

const LINKEDIN_JOBS_URL = 'https://www.linkedin.com/jobs/';

export function HomeScreen(props) {
  const { settings, profile } = props;
  const ready = Boolean(profile?.resumeText) && settings.connection.mode !== 'none';
  return (
    <Stack gap="md">
      <HidingSection {...props} />
      <FiltersSection {...props} />
      <Paper>
        <Title order={2} mb="sm">Is this job worth applying to?</Title>
        {ready ? <CheckSection {...props} /> : <SetupSection {...props} />}
      </Paper>
      {profile?.resumeText && <PreferencesSection {...props} />}
    </Stack>
  );
}

function HidingSection({ tab, settings, onUpdateSettings }) {
  const stats = tab.isLinkedIn && tab.onJobs ? tab.stats : null;
  const filtersOn = [settings.onlyLocations, settings.hideLocations, settings.hideCompanies, settings.hideTitles].some((value) => listValue(value).length);
  const anyOn = settings.hideViewed || settings.hideApplied || settings.hidePromoted || filtersOn;
  let status;
  if (!stats) {
    status = (
      <>
        <Text>FitOrSkip hides LinkedIn jobs you&apos;ve already opened or applied to, so you only scroll new ones.</Text>
        <Button component="a" href={LINKEDIN_JOBS_URL} target="_blank" rel="noopener" variant="default" mt="sm" leftSection={<IconExternalLink size={16} stroke={1.75} />}>
          Open LinkedIn Jobs
        </Button>
      </>
    );
  } else if (!stats.hidden) {
    status = <Text>{anyOn ? 'Nothing hidden here yet. Every job on this page is new to you.' : 'Hiding is off. Turn on what to hide below.'}</Text>;
  } else {
    const { hidden, viewed = 0, applied = 0, promoted, location, company, title } = stats;
    const parts = [[viewed, 'viewed'], [applied, 'applied'], [promoted, 'promoted'], [location, 'by location'], [company, 'from hidden companies'], [title, 'with hidden title words']]
      .filter(([count]) => count).map(([count, label]) => `${count} ${label}`);
    status = (
      <>
        <Text size="lg"><Text span fw={700} className="tabular">{hidden}</Text> job{hidden === 1 ? '' : 's'} hidden on this page</Text>
        <Text size="sm" c="dimmed" mt={2}>{parts.join(' · ')}. <b>Peek</b> on the page shows them.</Text>
      </>
    );
  }
  const toggle = (key) => (event) => onUpdateSettings({ [key]: event.currentTarget.checked });
  return (
    <Paper>
      <Title order={2} mb="xs">On this page</Title>
      {status}
      <Divider my="md" />
      <Stack gap="sm">
        <Switch label="Hide viewed jobs" checked={settings.hideViewed} onChange={toggle('hideViewed')} />
        <Switch label="Hide applied jobs" checked={settings.hideApplied} onChange={toggle('hideApplied')} />
        <Switch label="Hide promoted jobs" checked={settings.hidePromoted} onChange={toggle('hidePromoted')} />
      </Stack>
    </Paper>
  );
}

function FiltersSection({ tab, settings, onUpdateSettings }) {
  const options = tab.pageOptions || {};
  const tags = (key, label, placeholder, data, description) => {
    const value = listValue(settings[key]);
    return (
      <TagsInput
        label={label} description={description} placeholder={value.length ? 'Add another' : placeholder}
        data={(data || []).filter((option) => !value.some((item) => item.toLowerCase() === option.toLowerCase()))}
        value={value} onChange={(next) => onUpdateSettings({ [key]: next })}
        // Suggestions appear once you type, not on focus: removing a chip refocuses the box, and an open list
        // would cover the field below it.
        splitChars={[',', ';']} acceptValueOnBlur clearable limit={8} maxDropdownHeight={240} openOnFocus={false}
      />
    );
  };
  return (
    <Paper>
      <Title order={2} mb="sm">Filters</Title>
      <Stack gap="md">
        {tags('onlyLocations', 'Only show jobs in', 'Type a city and press Enter', options.locations,
          'Other spellings (Bangalore) and nearby areas (Greater Chennai Area) count. Jobs that name only a state or country still show.')}
        {tags('hideLocations', 'Hide jobs in', 'Type a city and press Enter', options.locations, 'Other spellings and nearby areas count here too.')}
        <Switch label="Keep remote jobs from any city" checked={settings.keepRemote} onChange={(event) => onUpdateSettings({ keepRemote: event.currentTarget.checked })} />
        {tags('hideCompanies', 'Hide companies', 'Type a company and press Enter', options.companies)}
        {tags('hideTitles', 'Hide titles with', 'Type a word and press Enter', [], 'Whole words, so “Java” doesn’t hide JavaScript jobs.')}
      </Stack>
    </Paper>
  );
}

function SetupStep({ number, done, title, children }) {
  return (
    <Group align="flex-start" wrap="nowrap" gap="sm">
      <ThemeIcon radius="xl" size={26} variant={done ? 'filled' : 'light'} color={done ? 'green' : 'ink'}>
        {done ? <IconCheck size={15} stroke={2.5} /> : <Text size="sm" fw={700}>{number}</Text>}
      </ThemeIcon>
      <Stack gap={6} style={{ flex: 1, minWidth: 0 }}>
        <Text fw={650}>{title}</Text>
        {children}
      </Stack>
    </Group>
  );
}

function SetupSection({ settings, profile, resume, onResumeFile, onResumeText, onGo }) {
  const [pasting, setPasting] = useState(false);
  const [draft, setDraft] = useState('');
  const hasResume = Boolean(profile?.resumeText);
  const connected = settings.connection.mode !== 'none';
  return (
    <Stack gap="md">
      <Text c="dimmed" size="sm">Compares the job&apos;s requirements with the work shown in your résumé, using your own AI.</Text>
      <SetupStep number={1} done={hasResume} title={hasResume ? 'Résumé added' : 'Add your résumé'}>
        {hasResume ? <Text size="sm" c="dimmed">{profile.fileName}</Text> : (
          <>
            <Group gap="sm">
              <FileButton onChange={onResumeFile} accept="application/pdf,.pdf">
                {(buttonProps) => <Button {...buttonProps} loading={resume.busy} leftSection={<IconFileTypePdf size={16} stroke={1.75} />}>Upload PDF</Button>}
              </FileButton>
              <Anchor component="button" type="button" size="sm" onClick={() => setPasting((open) => !open)}>Paste text instead</Anchor>
            </Group>
            <Collapse expanded={pasting}>
              <Stack gap="xs" mt="xs">
                <Textarea placeholder="Paste your résumé text" autosize minRows={5} maxRows={12} value={draft} onChange={(event) => setDraft(event.currentTarget.value)} />
                <Button variant="default" onClick={async () => { if (await onResumeText(draft, '')) setDraft(''); }}>Use this text</Button>
              </Stack>
            </Collapse>
            {resume.error && <Alert color="red" icon={<IconAlertCircle size={18} />}>{resume.error}</Alert>}
            <Text size="xs" c="dimmed">Read on your computer. Emails and phone numbers are removed before it&apos;s saved.</Text>
          </>
        )}
      </SetupStep>
      <SetupStep number={2} done={connected} title={connected ? 'AI connected' : 'Connect your AI'}>
        {connected ? <Text size="sm" c="dimmed">{providerName(settings.connection)}</Text> : (
          <>
            <Text size="sm" c="dimmed">An Anthropic or OpenAI key, or Claude Code or Codex on this computer. Checks run on your own account.</Text>
            <Button variant="default" w="fit-content" onClick={() => onGo('settings')}>Connect AI</Button>
          </>
        )}
      </SetupStep>
    </Stack>
  );
}

function CheckError({ checkError, onGo }) {
  if (!checkError) return null;
  const { title, body, fix } = fosErrorCopy(checkError.code, checkError.message);
  return (
    <Alert color="red" title={title} icon={<IconAlertCircle size={18} />}>
      <Text size="sm">{body}</Text>
      {fix === 'settings' && <Anchor component="button" type="button" size="sm" mt={6} onClick={() => onGo('settings')}>Open Settings</Anchor>}
    </Alert>
  );
}

function CheckSection({ settings, tab, tabEntry, checking, checkError, onCheck, onGo, onShowTabResult }) {
  const tabHasJob = tab.isLinkedIn && tab.jobStatus !== 'none';
  // null = follow the tab (paste only when no job is open); true/false once the user picks.
  const [pasteChoice, setPasteChoice] = useState(null);
  const pasteMode = !tabHasJob || (pasteChoice ?? false);
  const setPasteMode = setPasteChoice;
  const [pasted, setPasted] = useState({ title: '', company: '', description: '' });

  if (checking) {
    return (
      <Stack gap="xs" aria-busy="true">
        <Text size="sm" role="status">Checking against your résumé. Usually 10–30 seconds.</Text>
        <Skeleton height={22} width={120} radius="xl" />
        <Skeleton height={14} />
        <Skeleton height={14} width="80%" />
      </Stack>
    );
  }
  return (
    <Stack gap="sm">
      <CheckError checkError={checkError} onGo={onGo} />
      {tabHasJob && !pasteMode ? (
        <>
          <Paper p="sm" radius="md" bg="gray.0">
            <Text size="xs" c="dimmed">Open in this tab</Text>
            <Text fw={650} lineClamp={2}>{tab.job?.title || 'LinkedIn job'}</Text>
            {tab.job?.company && <Text size="sm" c="dimmed">{tab.job.company}</Text>}
          </Paper>
          {tab.jobStatus === 'loading' && <Text size="sm" c="dimmed">Waiting for the job description to load…</Text>}
          {tabEntry ? (
            <Stack gap={6}>
              <VerdictBadge decision={tabEntry.fit.decision} />
              <Text fw={600}>{tabEntry.fit.headline}</Text>
              <Button variant="default" onClick={onShowTabResult}>See full result</Button>
            </Stack>
          ) : (
            <Button fullWidth disabled={tab.jobStatus !== 'ready'} onClick={() => onCheck(tab.job)}>Check this job</Button>
          )}
          <Anchor component="button" type="button" size="sm" w="fit-content" onClick={() => setPasteMode(true)}>Paste a different job</Anchor>
        </>
      ) : (
        <>
          {!tab.isLinkedIn && <Text size="sm" c="dimmed">Open a job on LinkedIn to check it in one click, or paste one here.</Text>}
          <TextInput label="Job title" placeholder="Optional" value={pasted.title} onChange={(event) => setPasted({ ...pasted, title: event.currentTarget.value })} />
          <TextInput label="Company" placeholder="Optional" value={pasted.company} onChange={(event) => setPasted({ ...pasted, company: event.currentTarget.value })} />
          <Textarea label="Job description" placeholder="Paste the responsibilities, requirements, pay and work details." autosize minRows={6} maxRows={14}
            value={pasted.description} onChange={(event) => setPasted({ ...pasted, description: event.currentTarget.value })} />
          <Button fullWidth disabled={pasted.description.trim().length < 200} onClick={() => onCheck({ ...pasted })}>Check this job</Button>
          {tabHasJob && <Anchor component="button" type="button" size="sm" w="fit-content" onClick={() => setPasteMode(false)}>Use the job open in this tab</Anchor>}
        </>
      )}
      <Divider />
      <Text size="xs" c="dimmed">
        On any LinkedIn job, <b>Fit or skip?</b> at the bottom right checks it without this panel. Your résumé and the job go to {providerName(settings.connection)}.
      </Text>
    </Stack>
  );
}

function PreferencesSection({ profile, prefsOpen, onPrefsOpen, onSaveProfile }) {
  const [draft, setDraft] = useState({ where: '', minimumPay: '', dealBreakers: '', ...(profile.preferences || {}) });
  const [saved, setSaved] = useState(false);
  const field = (key) => ({ value: draft[key], onChange: (event) => { setDraft({ ...draft, [key]: event.currentTarget.value }); setSaved(false); } });
  return (
    <Paper>
      <UnstyledButton w="100%" onClick={() => onPrefsOpen(!prefsOpen)} aria-expanded={prefsOpen}>
        <Group justify="space-between" wrap="nowrap">
          <div>
            <Title order={2}>Make checks smarter</Title>
            <Text size="sm" c="dimmed">Where you can work, your minimum pay and deal-breakers.</Text>
          </div>
          <IconChevronDown size={18} stroke={1.75} style={{ transform: prefsOpen ? 'rotate(180deg)' : 'none', transition: 'transform 150ms ease-out', flex: 'none' }} />
        </Group>
      </UnstyledButton>
      <Collapse expanded={prefsOpen}>
        <Stack gap="sm" mt="md">
          <TextInput label="Where can you work?" placeholder="e.g. Remote in India, or hybrid in Bengaluru" description="Write “only” if nothing else works." {...field('where')} />
          <TextInput label="Minimum pay" placeholder="e.g. ₹30 lakh a year base, or $120k total" description="Jobs whose whole posted range is below this are marked Skip." {...field('minimumPay')} />
          <TextInput label="Deal-breakers" placeholder="e.g. no night shifts, no contract roles" description="Separate with commas." {...field('dealBreakers')} />
          <Group gap="sm">
            <Button variant="default" onClick={async () => {
              await onSaveProfile({ preferences: Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, String(value).trim()])) });
              setSaved(true);
            }}>Save</Button>
            {saved && <Group gap={4} c="green.8"><IconCheck size={16} stroke={2.25} /><Text size="sm" fw={600}>Saved</Text></Group>}
          </Group>
        </Stack>
      </Collapse>
    </Paper>
  );
}
