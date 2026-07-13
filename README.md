# Safe Route

当前版本：`0.1.0` MVP

Safe Route 是一个本地内容安全规则系统。它的目标很直接：在保留国际网站访问能力、兼容代理软件的同时，阻止访问成人网站和用户自定义的不健康导向域名。

第一版包含 macOS / FL Clash 规则守护、Chrome MV3 浏览器扩展、统一成人域名规则库、本地安装包和产品图标。它适合先在个人电脑、家庭设备、小团队环境里测试，不建议直接当作已经完成合规审核的商业正式版分发。

## 主要能力

- 兼容 FL Clash / Mihomo：在代理配置最前面插入 Safe Route 管理规则，不破坏原有代理订阅。
- 兼容 Chrome 代理扩展：通过 Chrome declarativeNetRequest 拦截命中域名，可与 gHelper 等浏览器代理扩展同时使用。
- 成人内容分类库：内置 `6,512` 条成人域名规则，来源为 MetaCubeX GeoSite `category-porn` 分类。
- 明确拦截域名：包含 `javbus.com`、`pornhub.com` 等常见高风险域名。
- 自定义黑名单：支持在 Chrome 扩展选项页或本地规则文件中添加家庭、组织、学校自己的拦截域名。
- 订阅更新守护：FL Clash 订阅覆盖配置后，本地守护会重新恢复 Safe Route 规则层。
- 本机隐私优先：规则判断在本机完成，不上传浏览记录，不要求账号。

## 下载与安装

预构建安装包在 [`dist/`](dist/) 目录：

- `safe-route-local-installer-0.1.0.dmg`：macOS 本地安装包，包含 Safe Route 图标、安装脚本、卸载脚本和 Chrome 扩展包。
- `safe-route-local-installer-0.1.0.zip`：同一安装包的 ZIP 版本。
- `safe-route-chrome-extension-0.1.0.zip`：Chrome 扩展包。
- `SAFE-ROUTE-LOCAL-INSTALLER-SHA256.txt`：DMG 与 ZIP 的 SHA-256 校验值。
- `SafeRoute-MVP-Status.md`：本地验证报告。

macOS 安装包当前未签名。首次打开时，系统可能需要用户在“隐私与安全性”中手动允许。正式商业发布前，应完成 Apple Developer ID 签名和 notarization 公证。

## Chrome 扩展安装

1. 打开 Chrome，进入 `chrome://extensions/`。
2. 打开右上角“开发者模式”。
3. 点击“加载已解压的扩展程序”。
4. 选择本仓库的 `chrome-extension/` 目录，或先解压 `dist/safe-route-chrome-extension-0.1.0.zip` 后选择解压目录。
5. 保持 Safe Route 扩展开启。
6. 在扩展选项页中使用“规则自检”验证 `javbus.com`、`pornhub.com` 等域名。

命中规则后，Chrome 应显示 `ERR_BLOCKED_BY_CLIENT`。这表示请求被浏览器扩展拦截，而不是简单改成“直连”。

## FL Clash / Mihomo 安装

开发环境下可直接执行：

```sh
npm install
node bin/safe-route.mjs install
node bin/safe-route.mjs status
node bin/install-launch-agent.mjs
```

如果 FL Clash 中有多个 YAML 配置文件，请显式指定目标配置：

```sh
node bin/safe-route.mjs install --profile "/path/to/profile.yaml"
```

安装前会创建备份。卸载时只移除 Safe Route 自己管理的规则段，不会清空用户原有代理订阅。

## 开发与验证

```sh
npm test
npm run build:chrome
npm run build:local-installer
```

规则库更新：

```sh
npm run sync:adult-rules
npm run build:chrome
npm test
```

## 产品边界

Safe Route 第一版是域名层和浏览器请求层的防护。它能显著降低访问成人网站的风险，但不能诚实承诺识别互联网上所有不健康内容。新镜像站、IP 直连、网页内部图片/视频、加密 DNS、其他设备代理、非 Chrome 浏览器等场景，需要后续版本继续补强。

推荐的后续产品路线：

1. `0.1.x`：完善本地安装、卸载、更新、规则审计和错误提示。
2. `0.2.x`：增加签名规则更新、更多代理客户端规则包、安装器 UI。
3. `0.3.x`：增加 Windows / Linux 支持和集中管理。
4. `1.0.0`：完成商业合规、签名、公证、隐私政策、用户协议和发布渠道审核。

## 商业许可状态

本仓库当前是 `0.1.0 MVP`，不是已经完成商业合规审核的正式商业版。

Safe Route 自有代码、图标、文档和产品包装目前按 [`LICENSE.txt`](LICENSE.txt) 中的 source-available 条款发布：公开仓库可供查看、测试和内部评估；未经单独书面授权，不默认授予第三方商业再分发、白标销售、应用商店上架或闭源集成授权。

规则数据包含第三方来源：MetaCubeX/meta-rules-dat，许可证为 GNU GPL-3.0。相关说明见 [`THIRD-PARTY-NOTICES.txt`](THIRD-PARTY-NOTICES.txt)。如果要做公开商业分发，需要在发布前完成 GPL-3.0 义务核查，并确认所有上游规则来源的许可边界。

简化判断：

- 内部测试、家庭自用、本机验证：当前版本可以继续使用。
- 公开卖安装包、企业分发、白标、上架商店：需要先完成商业许可和开源合规复核。
- 想做闭源商业版：建议把 GPL 规则库设计成可分离组件，或替换为可商业授权的数据源。

## 隐私

Safe Route 规则判断在本机完成。Chrome 扩展不上传浏览记录，不要求账号，不收集域名访问历史。自定义黑名单使用 Chrome 本地存储，不使用账号同步。规则库更新仅在用户主动执行命令时从公开规则源下载。

详细说明见 [`PRIVACY.txt`](PRIVACY.txt)。

## English Summary

Safe Route is a local, proxy-compatible adult-content blocking system for Mihomo / FL Clash and Chrome. It keeps normal proxy routing intact while adding a managed blocking layer for adult domains and user-defined deny lists.

Version `0.1.0` is a local MVP. It includes a macOS installer, a Chrome MV3 extension, a unified adult-domain rule database, local privacy-first storage, and a subscription-refresh guard for FL Clash profiles.

This repository includes third-party rule data from MetaCubeX/meta-rules-dat under GNU GPL-3.0. Commercial redistribution, white-label use, app-store distribution, or closed-source integration requires a separate licensing and open-source compliance review before release.
