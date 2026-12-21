import { Alert, Anchor, Button, Group, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import {
  IconAlertTriangle, IconArrowLeft, IconBriefcase, IconBuilding, IconCash, IconClock, IconHelpCircle, IconMapPin, IconStairs, IconUserCheck,
} from '@tabler/icons-react';
import { ToneBadge, VerdictBadge, capitalize } from './shared.jsx';

const severityTone = { dealbreaker: 'red', missing_must_have: 'red', stretch: 'orange', nice_to_have: 'blue' };

function Fact({ Icon, label, value }) {
  return (
    <Group gap={8} wrap="nowrap" align="flex-start">
      <Icon size={18} stroke={1.75} style={{ flex: 'none', marginTop: 2, color: 'var(--mantine-color-dimmed)' }} aria-hidden />
      <div style={{ minWidth: 0 }}>
        <Text size="xs" c="dimmed">{label}</Text>
        <Text size="sm" fw={600} style={{ overflowWrap: 'anywhere' }}>{capitalize(value)}</Text>
      </div>
    </Group>
  );
}

// A gap (it has a severity) or a match, with the posting's words next to the résumé's.
function Evidence({ item }) {
  const yours = item.evidence ?? item.detail;
  return (
    <Stack gap={6} py="sm" style={{ borderTop: '1px solid var(--mantine-color-gray-2)' }}>
      <Group gap={8} wrap="nowrap" align="flex-start" justify="space-between">
        <Text fw={650}>{item.requirement}</Text>
        {item.severity
          ? <ToneBadge tone={severityTone[item.severity]} style={{ flex: 'none' }}>{FOS_COPY.severityLabels[item.severity]}</ToneBadge>
          : <ToneBadge tone="green" style={{ flex: 'none' }}>Matches</ToneBadge>}
      </Group>
      {item.postingQuote && <Text size="sm"><Text span c="dimmed">The posting: </Text>“{item.postingQuote}”</Text>}
      {yours && <Text size="sm"><Text span c="dimmed">You: </Text>{yours}</Text>}
      {item.resumeQuote && <Text size="sm" c="dimmed">From your résumé: “{item.resumeQuote}”</Text>}
    </Stack>
  );
}

export function ResultScreen({ result, profile, onBack, onRecheck, onOpenPrefs }) {
  const { entry, job } = result;
  const fit = entry.fit;
  const evidence = fit.decision === 'apply' ? [...fit.matches, ...fit.gaps] : [...fit.gaps, ...fit.matches];
  const facts = [
    [IconMapPin, 'Location', fit.facts.location], [IconBuilding, 'Work mode', FOS_COPY.workModes[fit.facts.workMode]], [IconCash, 'Pay', fit.facts.pay],
    [IconStairs, 'Experience asked', fit.facts.experienceAsked], [IconUserCheck, 'Level', fit.facts.level],
    [IconBriefcase, 'Employment', fit.facts.employmentType], [IconClock, 'Hours', fit.facts.hours],
  ].filter(([, , value]) => value);
  const preferences = profile?.preferences || {};
  const nudge = !preferences.minimumPay ? 'Add your minimum pay so low-paying jobs get flagged.'
    : !preferences.where ? 'Add where you can work so jobs in the wrong place get flagged.' : '';

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Button variant="subtle" color="gray" size="compact-sm" leftSection={<IconArrowLeft size={16} stroke={1.75} />} onClick={onBack}>Back</Button>
      </Group>
      <Paper>
        <Text size="sm" c="dimmed" mb={8} lineClamp={2}>{job.title || 'Pasted job posting'}{job.company ? ` · ${job.company}` : ''}</Text>
        <VerdictBadge decision={fit.decision} size="xl" />
        <Title order={1} mt="sm">{fit.headline}</Title>
        <Text mt={6}>{fit.reason}</Text>
        {facts.length > 0 && (
          <SimpleGrid cols={2} spacing="sm" verticalSpacing="sm" mt="md" pt="md" style={{ borderTop: '1px solid var(--mantine-color-gray-2)' }}>
            {facts.map(([Icon, label, value]) => <Fact key={label} Icon={Icon} label={label} value={value} />)}
          </SimpleGrid>
        )}
      </Paper>
      {fit.unclear && (
        <Alert variant="light" color="gray" icon={<IconHelpCircle size={18} stroke={1.75} />}>
          <Text size="sm">{fit.unclear}</Text>
        </Alert>
      )}
      {fit.postingConcern && (
        <Alert variant="light" color="red" title="Check this before applying" icon={<IconAlertTriangle size={18} stroke={1.75} />}>
          <Text size="sm">{fit.postingConcern.note}</Text>
          <Text size="sm" mt={4}>{fit.postingConcern.verify}</Text>
        </Alert>
      )}
      {evidence.length > 0 && (
        <Paper pt={4}>
          <Title order={2} py="sm">How it compares</Title>
          {evidence.map((item) => <Evidence key={`${item.requirement}-${item.severity || 'match'}`} item={item} />)}
        </Paper>
      )}
      {fit.nextStep && (
        <Paper>
          <Title order={2} mb={6}>Next step</Title>
          <Text>{fit.nextStep}</Text>
        </Paper>
      )}
      {nudge && <Text size="sm" c="dimmed">{nudge} <Anchor component="button" type="button" size="sm" onClick={onOpenPrefs}>Add it</Anchor></Text>}
      <Group justify="space-between">
        <Text size="sm" c="dimmed">{entry.cached ? 'Saved check' : 'Checked'} · {new Date(entry.checkedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Text>
        <Button variant="default" size="compact-sm" onClick={onRecheck}>Check again</Button>
      </Group>
    </Stack>
  );
}
