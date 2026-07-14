import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);
const cli = new URL("../bin/safe-route.mjs", import.meta.url).pathname;
const sample = ["mode: rule", "rules:", "- DOMAIN-SUFFIX,example.com,DIRECT", "- MATCH,Proxy", ""].join("\n");

function run(args, runtimeConfig) {
  return execFileAsync(process.execPath, [cli, ...args], {
    env: { ...process.env, SAFE_ROUTE_RUNTIME_CONFIG: runtimeConfig }
  });
}

test("installs an idempotent adult block before existing rules and creates a backup", async () => {
  const dir = await mkdtemp(join(tmpdir(), "safe-route-"));
  const profile = join(dir, "profile.yaml");
  const runtimeConfig = join(dir, "missing-config.json");
  await writeFile(profile, sample);
  await run(["install", "--profile", profile], runtimeConfig);
  await run(["install", "--profile", profile], runtimeConfig);
  const content = await readFile(profile, "utf8");
  assert.equal((content.match(/# SAFE-ROUTE-START/g) || []).length, 1);
  assert.ok(content.indexOf("GEOSITE,CATEGORY-PORN,REJECT") < content.indexOf("DOMAIN-SUFFIX,example.com,DIRECT"));
  const { stdout } = await run(["status", "--profile", profile], runtimeConfig);
  assert.match(stdout, /^OK:/);
});

test("removes only its own managed block", async () => {
  const dir = await mkdtemp(join(tmpdir(), "safe-route-"));
  const profile = join(dir, "profile.yaml");
  const runtimeConfig = join(dir, "missing-config.json");
  await writeFile(profile, sample);
  await run(["install", "--profile", profile], runtimeConfig);
  await run(["uninstall", "--profile", profile], runtimeConfig);
  assert.equal(await readFile(profile, "utf8"), sample);
});

test("repairs a simulated subscription refresh without duplicating rules", async () => {
  const dir = await mkdtemp(join(tmpdir(), "safe-route-"));
  const profile = join(dir, "profile.yaml");
  const runtimeConfig = join(dir, "missing-config.json");
  await writeFile(profile, sample);
  await run(["install", "--profile", profile], runtimeConfig);
  await writeFile(profile, sample); // Simulates a provider refresh overwriting the profile.
  await run(["install", "--profile", profile], runtimeConfig);
  const content = await readFile(profile, "utf8");
  assert.equal((content.match(/# SAFE-ROUTE-START/g) || []).length, 1);
  assert.match(content, /DOMAIN-SUFFIX,91porn\.com,REJECT/);
  assert.match(content, /DOMAIN-SUFFIX,javbus\.com,REJECT/);
});

test("repairs the FlClash runtime config rule array", async () => {
  const dir = await mkdtemp(join(tmpdir(), "safe-route-"));
  const profile = join(dir, "profile.yaml");
  const runtimeConfig = join(dir, "config.json");
  await writeFile(profile, sample);
  await writeFile(runtimeConfig, `${JSON.stringify({
    mode: "rule",
    rule: ["DOMAIN-SUFFIX,example.com,DIRECT", "MATCH,Proxy"]
  })}\n`);
  await run(["install", "--profile", profile], runtimeConfig);
  const config = JSON.parse(await readFile(runtimeConfig, "utf8"));
  assert.equal(config.rule[0], "GEOSITE,CATEGORY-PORN,REJECT");
  assert.equal(config.rule[1], "DOMAIN-SUFFIX,91porn.com,REJECT");
  assert.ok(config.rule.includes("DOMAIN-SUFFIX,example.com,DIRECT"));
});
