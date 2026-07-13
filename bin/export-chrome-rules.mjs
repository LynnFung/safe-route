#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(new URL(import.meta.url).pathname), "..");
const source = await readFile(`${root}/rules/adult-block-rules.yaml`, "utf8");
const explicitDomains = source.split(/\r?\n/)
  .map((line) => line.match(/^\s*-\s*DOMAIN-SUFFIX,([^,]+),REJECT\s*$/)?.[1])
  .filter(Boolean)
  .map((domain) => domain.toLowerCase());
const category = await readFile(`${root}/rules/category-porn.txt`, "utf8");
const categoryDomains = category.split(/\r?\n/)
  .map((line) => line.replace(/#.*/, "").trim())
  .filter(Boolean);
const domains = [...new Set([...explicitDomains, ...categoryDomains])];
if (domains.length > 30000) throw new Error(`Chrome static rule quota exceeded: ${domains.length} domains.`);
const blockedResourceTypes = [
  "main_frame", "sub_frame", "stylesheet", "script", "image", "font",
  "object", "xmlhttprequest", "ping", "media", "websocket", "other"
];

const rules = domains.map((domain, index) => ({
  id: index + 1,
  priority: 1,
  action: { type: "block" },
  condition: { requestDomains: [domain], resourceTypes: blockedResourceTypes }
}));

await mkdir(`${root}/chrome-extension/rules`, { recursive: true });
await writeFile(`${root}/chrome-extension/rules/adult-block.json`, `${JSON.stringify(rules, null, 2)}\n`, "utf8");
const metadata = {
  version: 1,
  generatedAt: new Date().toISOString(),
  ruleCount: rules.length,
  categoryDomainCount: categoryDomains.length,
  explicitDomainCount: explicitDomains.length,
  categorySourceSha256: createHash("sha256").update(category).digest("hex")
};
await writeFile(`${root}/chrome-extension/rules/build-info.json`, `${JSON.stringify(metadata, null, 2)}\n`, "utf8");
process.stdout.write(`Generated ${rules.length} Chrome block rules.\n`);
