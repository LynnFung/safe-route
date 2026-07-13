#!/usr/bin/env node

import { writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const sourceUrl = "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/category-porn.yaml";
const root = resolve(dirname(new URL(import.meta.url).pathname), "..");

function normalize(value) {
  const domain = value.trim().replace(/^\+\./, "").toLowerCase();
  if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) return null;
  return domain;
}

const response = await fetch(sourceUrl, { redirect: "follow" });
if (!response.ok) throw new Error(`Adult category download failed: ${response.status}`);
const upstream = await response.text();
const domains = [...new Set(upstream.split(/\r?\n/)
  .map((line) => line.match(/^\s*-\s+(.+?)\s*$/)?.[1])
  .filter(Boolean)
  .map(normalize)
  .filter(Boolean))].sort();

if (domains.length < 100) throw new Error(`Unexpectedly small category list (${domains.length} entries); refusing to replace local rules.`);
await writeFile(`${root}/rules/category-porn.txt`, `# Source: ${sourceUrl}\n# Synced: ${new Date().toISOString()}\n${domains.join("\n")}\n`, "utf8");
process.stdout.write(`Synced ${domains.length} adult-category domains.\n`);
