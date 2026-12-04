#!/usr/bin/env node
// FitOrSkip companion: lets the browser extension grade jobs with your own Claude Code or Codex login.
import { homedir, platform } from 'node:os';
import { join, resolve } from 'node:path';
import { writeFile, rm, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { startServer, pairingCode, version } from '../src/server.mjs';

const dataDirectory = resolve(process.env.FITORSKIP_HOME || join(homedir(), '.fitorskip'));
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
Data lives in ${dataDirectory} (pairing code, temporary work files, server.log).`;

function escapeXml(text) {
  return text.replace(/[<>&]/g, (character) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[character]));
}

function isServiceLoaded(target) {
  try {
    execFileSync('/bin/launchctl', ['print', target], { stdio: 'ignore' });
    return true;
  } catch { return false; }
}

async function loadService(domain) {
  const target = `${domain}/${serviceLabel}`;
  if (isServiceLoaded(target)) {
    try {
      execFileSync('/bin/launchctl', ['bootout', target], { stdio: 'pipe' });
    } catch (error) {
      if (isServiceLoaded(target)) throw new Error('macOS could not stop the existing FitOrSkip login service.', { cause: error });
    }
  }

  // bootout can return while launchd is still removing the service. During that window bootstrap reports error 5.
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      execFileSync('/bin/launchctl', ['bootstrap', domain, launchAgentPath], { encoding: 'utf8', stdio: 'pipe' });
      return;
    } catch (error) {
      const retry = /Bootstrap failed: 5:/.test(error.stderr || '') && attempt < 11;
      if (!retry) throw new Error(`macOS could not load the FitOrSkip login service. Run "fitorskip" to start it in Terminal. LaunchAgent: ${launchAgentPath}`, { cause: error });
      await delay(200);
    }
  }
}

async function waitForService(code) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const response = await fetch(`http://127.0.0.1:${port}/ready`, {
      headers: { 'x-fitorskip-code': code },
      signal: AbortSignal.timeout(400),
    }).catch(() => null);
    if (response?.ok && (await response.json().catch(() => null))?.version === version) return;
    await delay(200);
  }
  throw new Error(`The login service was loaded, but the helper did not start on port ${port}. If a copy is running in Terminal, stop it and retry. Logs: ${join(dataDirectory, 'server.log')}`);
}

async function installService() {
  if (platform() !== 'darwin') throw new Error('install-service is macOS-only for now; run "fitorskip" in a terminal instead.');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('FITORSKIP_PORT must be between 1 and 65535 for the login service.');
  const scriptPath = fileURLToPath(import.meta.url);
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${serviceLabel}</string>
  <key>ProgramArguments</key><array><string>${escapeXml(process.execPath)}</string><string>${escapeXml(scriptPath)}</string></array>
  <key>EnvironmentVariables</key><dict>
    <key>PATH</key><string>${escapeXml(process.env.PATH || '/usr/local/bin:/usr/bin:/bin')}</string>
    <key>FITORSKIP_HOME</key><string>${escapeXml(dataDirectory)}</string>
    <key>FITORSKIP_PORT</key><string>${port}</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>StandardOutPath</key><string>${escapeXml(join(dataDirectory, 'server.log'))}</string>
  <key>StandardErrorPath</key><string>${escapeXml(join(dataDirectory, 'server.log'))}</string>
</dict></plist>
`;
  const code = await pairingCode(dataDirectory);
  await mkdir(join(homedir(), 'Library', 'LaunchAgents'), { recursive: true });
  await writeFile(launchAgentPath, plist);
  await loadService(`gui/${process.getuid()}`);
  await waitForService(code);
  console.log(`FitOrSkip is running and will start at login. Logs: ${join(dataDirectory, 'server.log')}`);
  console.log(`Pairing code: ${code}`);
}

async function removeService() {
  try { execFileSync('/bin/launchctl', ['bootout', `gui/${process.getuid()}/${serviceLabel}`], { stdio: 'ignore' }); } catch { /* not loaded */ }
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
    console.log(`Pairing code (paste into FitOrSkip Settings): ${code}`);
  } else { console.error(`Unknown command "${command}".\n\n${help}`); process.exit(2); }
} catch (commandError) {
  console.error(`fitorskip: ${commandError.message}`);
  process.exit(1);
}
