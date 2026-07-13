const CUSTOM_RULE_ID_START = 100000;
const MAX_CUSTOM_DOMAINS = 200;
const BLOCKED_RESOURCE_TYPES = [
  "main_frame", "sub_frame", "stylesheet", "script", "image", "font",
  "object", "xmlhttprequest", "ping", "media", "websocket", "other"
];

function normalizeDomain(value) {
  const domain = String(value).trim().toLowerCase().replace(/^\*\./, "");
  if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
    throw new Error(`无效域名：${value}`);
  }
  return domain;
}

async function applyCustomDomains(values) {
  const domains = [...new Set(values.map(normalizeDomain))];
  if (domains.length > MAX_CUSTOM_DOMAINS) throw new Error(`最多保存 ${MAX_CUSTOM_DOMAINS} 个自定义域名。`);
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing
    .filter((rule) => rule.id >= CUSTOM_RULE_ID_START && rule.id < CUSTOM_RULE_ID_START + MAX_CUSTOM_DOMAINS)
    .map((rule) => rule.id);
  const addRules = domains.map((domain, index) => ({
    id: CUSTOM_RULE_ID_START + index,
    priority: 2,
    action: { type: "block" },
    // Omitting resourceTypes excludes top-level navigations in Chrome. Include
    // main_frame explicitly so a site is blocked before any page loads.
    condition: { requestDomains: [domain], resourceTypes: BLOCKED_RESOURCE_TYPES }
  }));
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  await chrome.storage.local.set({ customDomains: domains });
  return domains;
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get("customDomains")
    .then(({ customDomains = [] }) => applyCustomDomains(customDomains))
    .catch((error) => console.error("Safe Route installation failed:", error));
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "safe-route:get-status") {
    Promise.all([
      chrome.storage.local.get("customDomains"),
      fetch(chrome.runtime.getURL("rules/build-info.json")).then((response) => response.json()),
      chrome.declarativeNetRequest.getDynamicRules()
    ])
      .then(([{ customDomains = [] }, build, dynamicRules]) => sendResponse({ ok: true, customDomains, build, dynamicRuleCount: dynamicRules.length }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === "safe-route:get-domains") {
    chrome.storage.local.get("customDomains")
      .then(({ customDomains = [] }) => sendResponse({ ok: true, domains: customDomains }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === "safe-route:set-domains") {
    applyCustomDomains(message.domains ?? [])
      .then((domains) => sendResponse({ ok: true, domains }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === "safe-route:test-domain") {
    let domain;
    try {
      domain = normalizeDomain(message.domain);
    } catch (error) {
      sendResponse({ ok: false, error: error.message });
      return;
    }
    chrome.declarativeNetRequest.testMatchOutcome({
      url: `https://${domain}/`,
      type: "main_frame"
    }).then((result) => sendResponse({
      ok: true,
      domain,
      matchedRules: result.matchedRules
    })).catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
});
