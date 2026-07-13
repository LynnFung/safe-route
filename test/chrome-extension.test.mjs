import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";

const root = resolve(new URL("..", import.meta.url).pathname);

test("Chrome static rules cover every explicit adult domain in the unified rule source", async () => {
  const source = await readFile(`${root}/rules/adult-block-rules.yaml`, "utf8");
  const expected = source.split(/\r?\n/)
    .map((line) => line.match(/^\s*-\s*DOMAIN-SUFFIX,([^,]+),REJECT\s*$/)?.[1])
    .filter(Boolean);
  const rules = JSON.parse(await readFile(`${root}/chrome-extension/rules/adult-block.json`, "utf8"));
  const domains = new Set(rules.map((rule) => rule.condition.requestDomains?.[0]));
  assert.ok(rules.every((rule) => rule.condition.resourceTypes?.includes("main_frame")), "every rule must block top-level navigation");
  for (const domain of expected) assert.ok(domains.has(domain), `missing ${domain}`);
});

test("Chrome static rules include the synced adult-category domain list", async () => {
  const category = await readFile(`${root}/rules/category-porn.txt`, "utf8");
  const domains = category.split(/\r?\n/).map((line) => line.replace(/#.*/, "").trim()).filter(Boolean);
  const rules = JSON.parse(await readFile(`${root}/chrome-extension/rules/adult-block.json`, "utf8"));
  const ruleDomains = new Set(rules.map((rule) => rule.condition.requestDomains?.[0]));
  assert.ok(domains.length >= 100, "category source is unexpectedly small");
  for (const domain of domains) assert.ok(ruleDomains.has(domain), `missing ${domain}`);
});

test("build metadata matches the generated Chrome rule set", async () => {
  const metadata = JSON.parse(await readFile(`${root}/chrome-extension/rules/build-info.json`, "utf8"));
  const rules = JSON.parse(await readFile(`${root}/chrome-extension/rules/adult-block.json`, "utf8"));
  assert.equal(metadata.ruleCount, rules.length);
  assert.ok(metadata.categoryDomainCount >= 100);
  assert.equal(metadata.categorySourceSha256.length, 64);
});

test("manifest declares a blocking ruleset and the minimum permissions it needs", async () => {
  const manifest = JSON.parse(await readFile(`${root}/chrome-extension/manifest.json`, "utf8"));
  const background = await readFile(`${root}/chrome-extension/background.js`, "utf8");
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.permissions.includes("declarativeNetRequest"));
  assert.ok(!manifest.permissions.includes("declarativeNetRequestFeedback"));
  assert.equal(manifest.declarative_net_request.rule_resources[0].path, "rules/adult-block.json");
  assert.match(background, /chrome\.storage\.local/);
  assert.doesNotMatch(background, /chrome\.storage\.sync/);
  for (const iconPath of Object.values(manifest.icons)) {
    await access(`${root}/chrome-extension/${iconPath}`);
  }
});
