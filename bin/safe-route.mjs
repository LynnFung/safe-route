#!/usr/bin/env node

import { access, appendFile, copyFile, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { constants as fsConstants } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const MARKER_START = "# SAFE-ROUTE-START: adult-content-block";
const MARKER_END = "# SAFE-ROUTE-END: adult-content-block";
const DEFAULT_PROFILE_DIR = join(homedir(), "Library", "Application Support", "com.follow.clash", "profiles");
const DEFAULT_RUNTIME_CONFIG = process.env.SAFE_ROUTE_RUNTIME_CONFIG
  || join(homedir(), "Library", "Application Support", "com.follow.clash", "config.json");

const CUSTOM_BLOCKLIST_PATH = new URL("../rules/custom-blocklist.txt", import.meta.url);
const defaultRules = [
  "GEOSITE,CATEGORY-PORN,REJECT",
  "DOMAIN-SUFFIX,91porn.com,REJECT",
  "DOMAIN-SUFFIX,javbus.com,REJECT",
  "DOMAIN-SUFFIX,javdb.com,REJECT",
  "DOMAIN-SUFFIX,pornhub.com,REJECT",
  "DOMAIN-SUFFIX,phncdn.com,REJECT",
  "DOMAIN-SUFFIX,xvideos.com,REJECT",
  "DOMAIN-SUFFIX,xnxx.com,REJECT",
  "DOMAIN-SUFFIX,redtube.com,REJECT",
  "DOMAIN-SUFFIX,youporn.com,REJECT",
  "DOMAIN-SUFFIX,youjizz.com,REJECT",
  "DOMAIN-SUFFIX,xhamster.com,REJECT",
  "DOMAIN-SUFFIX,spankbang.com,REJECT",
  "DOMAIN-SUFFIX,missav.com,REJECT"
];

function print(message) {
  process.stdout.write(`${message}\n`);
}

function usage() {
  print("Usage: safe-route <status|install|uninstall|watch|list|add-domain|remove-domain> [value] [--profile <path>] [--interval <seconds>]");
}

async function exists(path) {
  try {
    await access(path, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function resolveProfile(value) {
  if (value) return resolve(value);
  const entries = await readdir(DEFAULT_PROFILE_DIR);
  const candidates = entries.filter((name) => /\.(yaml|yml)$/i.test(name));
  if (candidates.length !== 1) {
    throw new Error(`Expected exactly one FlClash profile in ${DEFAULT_PROFILE_DIR}; pass --profile explicitly.`);
  }
  return join(DEFAULT_PROFILE_DIR, candidates[0]);
}

function normalizeDomain(value) {
  const domain = value.trim().toLowerCase().replace(/^\*\./, "");
  if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
    throw new Error(`Invalid domain: ${value}`);
  }
  return domain;
}

async function loadRules() {
  let custom = "";
  try {
    custom = await readFile(CUSTOM_BLOCKLIST_PATH, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const domains = [...new Set(custom.split(/\r?\n/)
    .map((line) => line.replace(/#.*/, "").trim())
    .filter(Boolean)
    .map(normalizeDomain))];
  return [...defaultRules, ...domains.map((domain) => `DOMAIN-SUFFIX,${domain},REJECT`)];
}

function ruleSetHash(activeRules) {
  return createHash("sha256").update(activeRules.join("\n")).digest("hex");
}

function block(activeRules) {
  return [MARKER_START, `# SAFE-ROUTE-RULESET-SHA256:${ruleSetHash(activeRules)}`, ...activeRules.map((rule) => `- ${rule}`), MARKER_END].join("\n");
}

function removeBlock(text) {
  const expression = new RegExp(`^${MARKER_START.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\n[\\s\\S]*?^${MARKER_END.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\n?`, "m");
  return text.replace(expression, "");
}

function installBlock(text, activeRules) {
  const cleaned = removeBlock(text);
  const lines = cleaned.split(/\r?\n/);
  const index = lines.findIndex((line) => /^rules:\s*$/.test(line));
  if (index === -1) throw new Error("This profile has no top-level rules: section.");
  lines.splice(index + 1, 0, block(activeRules));
  return `${lines.join("\n").replace(/\n*$/, "")}\n`;
}

function validate(text, activeRules) {
  const start = text.indexOf(MARKER_START);
  const end = text.indexOf(MARKER_END);
  const rulesIndex = text.search(/^rules:\s*$/m);
  if (rulesIndex === -1) return { ok: false, reason: "Missing top-level rules: section." };
  if (start === -1 || end === -1 || end < start) return { ok: false, reason: "Safe Route block is not installed." };
  if (start < rulesIndex) return { ok: false, reason: "Safe Route block is not inside rules: section." };
  const managed = text.slice(start, end);
  if (!managed.includes(`SAFE-ROUTE-RULESET-SHA256:${ruleSetHash(activeRules)}`)) {
    return { ok: false, reason: "Safe Route policy has changed and needs to be reapplied." };
  }
  const missing = activeRules.filter((rule) => !managed.includes(rule));
  if (missing.length) return { ok: false, reason: `Missing rule(s): ${missing.join(", ")}` };
  return { ok: true, reason: "Adult category and explicit domain rules are installed before subscription rules." };
}

function runtimeRuleKey(config) {
  if (Array.isArray(config.rules)) return "rules";
  if (Array.isArray(config.rule)) return "rule";
  return undefined;
}

async function ensureRuntimeConfig(configPath, activeRules, { quiet = false } = {}) {
  if (!(await exists(configPath))) return false;
  const current = await readFile(configPath, "utf8");
  const config = JSON.parse(current);
  const key = runtimeRuleKey(config);
  if (!key) return false;
  const existing = config[key];
  const missing = activeRules.filter((rule) => !existing.includes(rule));
  const ordered = activeRules.every((rule, index) => existing[index] === rule);
  if (!missing.length && ordered) return false;
  const activeSet = new Set(activeRules);
  config[key] = [...activeRules, ...existing.filter((rule) => !activeSet.has(rule))];
  const backupPath = await backup(configPath);
  await writeFile(configPath, `${JSON.stringify(config)}\n`, "utf8");
  if (!quiet) {
    print(`Restored Safe Route runtime rules in ${configPath}`);
    print(`Backup: ${backupPath}`);
  }
  return true;
}

async function backup(path) {
  const backupDir = join(dirname(path), ".safe-route-backups");
  await mkdir(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(":", "-");
  const target = join(backupDir, `${basename(path)}.${stamp}.bak`);
  await copyFile(path, target);
  return target;
}

async function ensureInstalled(profilePath, { quiet = false } = {}) {
  const current = await readFile(profilePath, "utf8");
  const activeRules = await loadRules();
  if (validate(current, activeRules).ok) return false;
  const next = installBlock(current, activeRules);
  const result = validate(next, activeRules);
  if (!result.ok) throw new Error(result.reason);
  const backupPath = await backup(profilePath);
  await writeFile(profilePath, next, "utf8");
  if (!quiet) {
    print(`Restored Safe Route rules in ${profilePath}`);
    print(`Backup: ${backupPath}`);
  }
  return true;
}

async function watchProfile(profilePath, intervalSeconds) {
  print(`Checking ${profilePath} every ${intervalSeconds}s. Press Ctrl+C to stop.`);
  let lastCheck = 0;
  let working = false;
  const reconcile = async () => {
    if (working || Date.now() - lastCheck < intervalSeconds * 1000) return;
    working = true;
    lastCheck = Date.now();
    try {
      const activeRules = await loadRules();
      const profileChanged = await ensureInstalled(profilePath, { quiet: true });
      const runtimeChanged = await ensureRuntimeConfig(DEFAULT_RUNTIME_CONFIG, activeRules, { quiet: true });
      if (profileChanged || runtimeChanged) {
        print("Subscription/runtime change detected; Safe Route rules restored.");
      }
    } catch (error) {
      print(`Watch warning: ${error.message}`);
    } finally {
      working = false;
    }
  };
  await reconcile();
  // Polling is deliberate: macOS launch agents do not always receive a usable
  // file-system event when a subscription client replaces a YAML file in place.
  // A small local-only interval is more predictable than silently losing policy.
  await new Promise((resolve) => {
    const timer = setInterval(reconcile, intervalSeconds * 1000);
    const stop = () => {
      clearInterval(timer);
      resolve();
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const profileFlag = rest.indexOf("--profile");
  const profile = profileFlag === -1 ? undefined : rest[profileFlag + 1];
  const intervalFlag = rest.indexOf("--interval");
  const interval = intervalFlag === -1 ? 5 : Number(rest[intervalFlag + 1]);
  if (!command || (profileFlag !== -1 && !profile)) {
    usage();
    process.exitCode = 2;
    return;
  }

  const profilePath = await resolveProfile(profile);
  if (!(await exists(profilePath))) throw new Error(`Profile not found: ${profilePath}`);
  const file = await stat(profilePath);
  if (!file.isFile()) throw new Error(`Not a profile file: ${profilePath}`);
  const current = await readFile(profilePath, "utf8");
  const activeRules = await loadRules();

  if (command === "status") {
    const result = validate(current, activeRules);
    let runtime = "runtime config not found";
    if (await exists(DEFAULT_RUNTIME_CONFIG)) {
      const config = JSON.parse(await readFile(DEFAULT_RUNTIME_CONFIG, "utf8"));
      const key = runtimeRuleKey(config);
      const rules = key ? config[key] : [];
      runtime = key && activeRules.every((rule, index) => rules[index] === rule)
        ? "runtime rules are installed"
        : "runtime rules need to be reapplied";
    }
    print(`${result.ok ? "OK" : "NOT INSTALLED"}: ${result.reason} (${runtime})`);
    return;
  }
  if (command === "install") {
    const installed = await ensureInstalled(profilePath);
    const runtimeInstalled = await ensureRuntimeConfig(DEFAULT_RUNTIME_CONFIG, activeRules);
    if (!installed && !runtimeInstalled) print("Safe Route rules are already installed.");
    return;
  }
  if (command === "uninstall") {
    const next = removeBlock(current);
    const backupPath = await backup(profilePath);
    await writeFile(profilePath, next, "utf8");
    print(`Removed Safe Route rules from ${profilePath}`);
    print(`Backup: ${backupPath}`);
    return;
  }
  if (command === "watch") {
    if (!Number.isFinite(interval) || interval < 1) throw new Error("--interval must be a positive number of seconds.");
    await watchProfile(profilePath, interval);
    return;
  }
  if (command === "list") {
    const custom = activeRules.slice(defaultRules.length).map((rule) => rule.split(",")[1]);
    print(`Built-in rules: ${defaultRules.length}`);
    print(`Custom domains: ${custom.length ? custom.join(", ") : "(none)"}`);
    return;
  }
  if (command === "add-domain") {
    const domain = rest.find((value) => !value.startsWith("--") && value !== profile) ?? "";
    const normalized = normalizeDomain(domain);
    const existing = await readFile(CUSTOM_BLOCKLIST_PATH, "utf8");
    if (!existing.split(/\r?\n/).map((line) => line.trim().toLowerCase()).includes(normalized)) {
      await appendFile(CUSTOM_BLOCKLIST_PATH, `${normalized}\n`, "utf8");
    }
    await ensureInstalled(profilePath);
    print(`Added and applied custom block: ${normalized}`);
    return;
  }
  if (command === "remove-domain") {
    const domain = rest.find((value) => !value.startsWith("--") && value !== profile) ?? "";
    const normalized = normalizeDomain(domain);
    const existing = await readFile(CUSTOM_BLOCKLIST_PATH, "utf8");
    const next = existing.split(/\r?\n/)
      .filter((line) => line.trim().toLowerCase() !== normalized)
      .join("\n")
      .replace(/\n*$/, "\n");
    await writeFile(CUSTOM_BLOCKLIST_PATH, next, "utf8");
    await ensureInstalled(profilePath);
    print(`Removed and applied custom block: ${normalized}`);
    return;
  }
  usage();
  process.exitCode = 2;
}

main().catch((error) => {
  process.stderr.write(`safe-route: ${error.message}\n`);
  process.exitCode = 1;
});
