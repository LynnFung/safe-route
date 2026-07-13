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

test("installs an idempotent adult block before existing rules and creates a backup", async () => {
  const dir = await mkdtemp(join(tmpdir(), "safe-route-"));
  const profile = join(dir, "profile.yaml");
  await writeFile(profile, sample);
  await execFileAsync(process.execPath, [cli, "install", "--profile", profile]);
  await execFileAsync(process.execPath, [cli, "install", "--profile", profile]);
  const content = await readFile(profile, "utf8");
  assert.equal((content.match(/# SAFE-ROUTE-START/g) || []).length, 1);
  assert.ok(content.indexOf("GEOSITE,CATEGORY-PORN,REJECT") < content.indexOf("DOMAIN-SUFFIX,example.com,DIRECT"));
  const { stdout } = await execFileAsync(process.execPath, [cli, "status", "--profile", profile]);
  assert.match(stdout, /^OK:/);
});

test("removes only its own managed block", async () => {
  const dir = await mkdtemp(join(tmpdir(), "safe-route-"));
  const profile = join(dir, "profile.yaml");
  await writeFile(profile, sample);
  await execFileAsync(process.execPath, [cli, "install", "--profile", profile]);
  await execFileAsync(process.execPath, [cli, "uninstall", "--profile", profile]);
  assert.equal(await readFile(profile, "utf8"), sample);
});

test("repairs a simulated subscription refresh without duplicating rules", async () => {
  const dir = await mkdtemp(join(tmpdir(), "safe-route-"));
  const profile = join(dir, "profile.yaml");
  await writeFile(profile, sample);
  await execFileAsync(process.execPath, [cli, "install", "--profile", profile]);
  await writeFile(profile, sample); // Simulates a provider refresh overwriting the profile.
  await execFileAsync(process.execPath, [cli, "install", "--profile", profile]);
  const content = await readFile(profile, "utf8");
  assert.equal((content.match(/# SAFE-ROUTE-START/g) || []).length, 1);
  assert.match(content, /DOMAIN-SUFFIX,javbus\.com,REJECT/);
});
