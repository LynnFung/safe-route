#!/usr/bin/env node

import { execFile } from "node:child_process";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const label = "com.saferoute.guard";
const projectRoot = resolve(dirname(new URL(import.meta.url).pathname), "..");
const launchAgents = join(homedir(), "Library", "LaunchAgents");
const defaultProfiles = join(homedir(), "Library", "Application Support", "com.follow.clash", "profiles");

function print(message) {
  process.stdout.write(`${message}\n`);
}

async function resolveProfile(value) {
  if (value) return resolve(value);
  const candidates = (await readdir(defaultProfiles)).filter((name) => /\.(yaml|yml)$/i.test(name));
  if (candidates.length !== 1) throw new Error("Pass --profile because more than one FlClash profile was found.");
  return join(defaultProfiles, candidates[0]);
}

function xml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function plist(profilePath, logDir) {
  const values = [process.execPath, join(projectRoot, "bin", "safe-route.mjs"), "watch", "--profile", profilePath];
  const args = values.map((value) => `    <string>${xml(value)}</string>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key><array>
${args}
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>${xml(join(logDir, "guard.log"))}</string>
  <key>StandardErrorPath</key><string>${xml(join(logDir, "guard.error.log"))}</string>
</dict></plist>\n`;
}

async function main() {
  const args = process.argv.slice(2);
  const profileIndex = args.indexOf("--profile");
  const profile = profileIndex === -1 ? undefined : args[profileIndex + 1];
  if (profileIndex !== -1 && !profile) throw new Error("--profile requires a path.");
  const dryRun = args.includes("--dry-run");
  const profilePath = await resolveProfile(profile);
  const logDir = join(projectRoot, "logs");
  const agentPath = join(launchAgents, `${label}.plist`);
  const content = plist(profilePath, logDir);
  if (dryRun) {
    print(`Would install ${agentPath}`);
    print(`Would guard ${profilePath}`);
    return;
  }
  await mkdir(launchAgents, { recursive: true });
  await mkdir(logDir, { recursive: true });
  await writeFile(agentPath, content, "utf8");
  const domain = `gui/${process.getuid()}`;
  try {
    await execFileAsync("launchctl", ["bootout", domain, agentPath]);
  } catch {
    // It is normal on a first install for no prior service to exist.
  }
  await execFileAsync("launchctl", ["bootstrap", domain, agentPath]);
  print(`Installed and started ${label}.`);
  print(`Guarding: ${profilePath}`);
  print(`Logs: ${logDir}`);
}

main().catch((error) => {
  process.stderr.write(`safe-route install-guard: ${error.message}\n`);
  process.exitCode = 1;
});
