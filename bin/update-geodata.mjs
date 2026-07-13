#!/usr/bin/env node

import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

const BASE_URL = "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest";
const target = join(homedir(), "Library", "Application Support", "com.follow.clash", "GEOSITE.dat");

function hash(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function fetchBytes(url) {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

async function remoteChecksum() {
  const text = (await fetchBytes(`${BASE_URL}/geosite.dat.sha256sum`)).toString("utf8");
  const match = text.match(/\b([a-f0-9]{64})\b/i);
  if (!match) throw new Error("The upstream checksum file did not contain a SHA-256 digest.");
  return match[1].toLowerCase();
}

async function main() {
  const checkOnly = process.argv.includes("--check");
  const expected = await remoteChecksum();
  const local = await readFile(target);
  const localHash = hash(local);
  if (localHash === expected) {
    process.stdout.write("GeoSite database is already current and checksum-verified.\n");
    return;
  }
  if (checkOnly) {
    process.stdout.write("GeoSite database update available. Run without --check to install the verified update.\n");
    return;
  }
  const candidate = await fetchBytes(`${BASE_URL}/geosite.dat`);
  if (hash(candidate) !== expected) throw new Error("Downloaded GeoSite database checksum did not match the upstream checksum.");
  const backupDir = join(dirname(target), ".safe-route-geodata-backups");
  await mkdir(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(":", "-");
  await copyFile(target, join(backupDir, `${basename(target)}.${stamp}.bak`));
  const temp = `${target}.safe-route-new`;
  await writeFile(temp, candidate);
  await rename(temp, target);
  process.stdout.write("GeoSite database updated and SHA-256 verified. Restart FL Clash to load it.\n");
}

main().catch((error) => {
  process.stderr.write(`safe-route geodata: ${error.message}\n`);
  process.exitCode = 1;
});
