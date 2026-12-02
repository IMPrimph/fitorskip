#!/usr/bin/env node
// FitOrSkip companion: lets the browser extension grade jobs with your own Claude Code or Codex login.
import { homedir, platform } from 'node:os';
import { join } from 'node:path';
import { writeFile, rm, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer, pairingCode, version } from '../src/server.mjs';

const dataDirectory = process.env.FITORSKIP_HOME || join(homedir(), '.fitorskip');
const port = Number(process.env.FITORSKIP_PORT || 47321);
const serviceLabel = 'dev.fitorskip.companion';
const launchAgentPath = join(homedir(), 'Library', 'LaunchAgents', `${serviceLabel}.plist`);
const command = process.argv[2] || 'start';

const help = `fitorskip ${version} — companion for the FitOrSkip browser extension

Usage:
  fitorskip                 start the local server (127.0.0.1:${port}) and print the pairing code
  fitorskip code            print the pairing code
  fitorskip install-service macOS: start automatically at login (run after "npm i -g fitorskip")
  fitorskip remove-service  macOS: stop and remove the login service

Grading runs through the "claude" (Claude Code) or "codex" CLI you already have, on your own login.
Data lives in ${dataDirectory} (pairing code, Claude session ids, optional profile.md fallback).`;

function escapeXml(text) {
  return text.replace(/[<>&]/g, (character) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[character]));
}

async function installService() {
  if (platform() !== 'darwin') throw new Error('install-service is macOS-only for now; run "fitorskip" in a terminal instead.');
  const scriptPath = fileURLToPath(import.meta.url);
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${serviceLabel}</string>
  <key>ProgramArguments</key><array><string>${escapeXml(process.execPath)}</string><string>${escapeXml(scriptPath)}</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${escapeXml(process.env.PATH || '/usr/local/bin:/usr/bin:/bin')}</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>StandardOutPath</key><string>${escapeXml(join(dataDirectory, 'server.log'))}</string>
  <key>StandardErrorPath</key><string>${escapeXml(join(dataDirectory, 'server.log'))}</string>
</dict></plist>
`;
  await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
  await mkdir(join(homedir(), 'Library', 'LaunchAgents'), { recursive: true });
  try { execFileSync('launchctl', ['bootout', `gui/${process.getuid()}/${serviceLabel}`], { stdio: 'ignore' }); } catch { /* not loaded yet */ }
  await writeFile(launchAgentPath, plist);
  execFileSync('launchctl', ['bootstrap', `gui/${process.getuid()}`, launchAgentPath]);
  console.log(`Installed. FitOrSkip starts at login; logs: ${join(dataDirectory, 'server.log')}`);
  console.log(`Pairing code: ${await pairingCode(dataDirectory)}`);
}

async function removeService() {
  try { execFileSync('launchctl', ['bootout', `gui/${process.getuid()}/${serviceLabel}`], { stdio: 'ignore' }); } catch { /* not loaded */ }
  await rm(launchAgentPath, { force: true });
  console.log('Removed the FitOrSkip login service.');
}

try {
  if (command === 'help' || command === '--help' || command === '-h') console.log(help);
  else if (command === 'code') console.log(await pairingCode(dataDirectory));
  else if (command === 'install-service') await installService();
  else if (command === 'remove-service') await removeService();
  else if (command === 'start') {
    const { code } = await startServer({ dataDirectory, port });
    console.log(`FitOrSkip companion ${version} on http://127.0.0.1:${port}`);
    console.log(`Pairing code (paste into the extension popup): ${code}`);
  } else { console.error(`Unknown command "${command}".\n\n${help}`); process.exit(2); }
} catch (commandError) {
  console.error(`fitorskip: ${commandError.message}`);
  process.exit(1);
}
