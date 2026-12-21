import { Badge } from '@mantine/core';
import { IconCheck, IconArrowUpRight, IconX } from '@tabler/icons-react';

// [text, background] per tone. Mantine's light badges put mid-tone text on tints (about 2-3:1); these are 5.7-6.3:1.
const tones = {
  green: ['#1b6b3a', '#e3f4e9'], orange: ['#8f4300', '#fff0de'], red: ['#b42318', '#fdeceb'], blue: ['#1e4fb8', '#e8efff'],
};

export function ToneBadge({ tone, size = 'md', leftSection, children, style }) {
  const [text, background] = tones[tone];
  return <Badge size={size} variant="light" c={text} bg={background} leftSection={leftSection} style={style}>{children}</Badge>;
}

export const verdictStyle = {
  apply: { tone: 'green', Icon: IconCheck },
  long_shot: { tone: 'orange', Icon: IconArrowUpRight },
  skip: { tone: 'red', Icon: IconX },
};

// The verdict always carries its word and icon, never colour alone.
export function VerdictBadge({ decision, size = 'lg' }) {
  const { tone, Icon } = verdictStyle[decision] || verdictStyle.long_shot;
  return (
    <ToneBadge tone={tone} size={size} leftSection={<Icon size={size === 'xl' ? 16 : 14} stroke={2.25} />}>
      {FOS_COPY.decisions[decision]?.word}
    </ToneBadge>
  );
}

export const capitalize = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

export async function send(type, payload = {}) {
  const reply = await chrome.runtime.sendMessage({ type, ...payload });
  if (!reply?.ok) {
    const failure = new Error(reply?.error || 'Something went wrong.');
    failure.code = reply?.code || 'unknown';
    throw failure;
  }
  return reply.result;
}

// Filter lists are saved as arrays; older builds saved comma-separated text.
export function listValue(value) {
  return (Array.isArray(value) ? value : String(value ?? '').split(/[,;\n]/)).map((item) => String(item).trim()).filter(Boolean);
}

export function providerName(connection) {
  if (connection.mode === 'anthropic') return 'Anthropic';
  if (connection.mode === 'openai') return 'OpenAI';
  if (connection.mode === 'local') return connection.localProvider === 'codex' ? 'Codex on this computer' : 'Claude Code on this computer';
  return 'your AI provider';
}
