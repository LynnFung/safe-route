const domains = document.querySelector("#domains");
const save = document.querySelector("#save");
const status = document.querySelector("#status");
const builtIn = document.querySelector("#built-in");
const testDomain = document.querySelector("#test-domain");
const testButton = document.querySelector("#test");
const testStatus = document.querySelector("#test-status");

function lines() {
  return domains.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

async function load() {
  const response = await chrome.runtime.sendMessage({ type: "safe-route:get-status" });
  if (!response?.ok) throw new Error(response?.error || "无法读取 Safe Route 状态。");
  domains.value = response.customDomains.join("\n");
  builtIn.textContent = `当前内置 ${response.build.ruleCount.toLocaleString()} 条成人网站拦截规则，已加载 ${response.dynamicRuleCount} 条自定义规则。`;
}

save.addEventListener("click", async () => {
  save.disabled = true;
  status.textContent = "正在应用…";
  const response = await chrome.runtime.sendMessage({ type: "safe-route:set-domains", domains: lines() });
  save.disabled = false;
  if (!response.ok) {
    status.textContent = response.error;
    return;
  }
  domains.value = response.domains.join("\n");
  status.textContent = `已应用 ${response.domains.length} 条自定义规则。`;
});

testButton.addEventListener("click", async () => {
  testButton.disabled = true;
  testStatus.textContent = "正在检查…";
  const response = await chrome.runtime.sendMessage({
    type: "safe-route:test-domain",
    domain: testDomain.value
  });
  testButton.disabled = false;
  if (!response.ok) {
    testStatus.textContent = response.error;
    return;
  }
  testStatus.textContent = response.matchedRules.length
    ? `会拦截 ${response.domain}（匹配 ${response.matchedRules.length} 条规则）。`
    : `不会拦截 ${response.domain}。`;
});

load().catch((error) => {
  builtIn.textContent = `加载失败：${error.message}`;
});
