Safe Route 0.1.0
统一内容安全规则库：在保留国际网站访问能力的同时，拒绝访问成人网站及自定义黑名单域名。

一、这是什么

Safe Route 由两部分组成：

1. macOS / FL Clash 规则守护
   在 FL Clash（Mihomo）配置最前面插入受管理的拦截规则。订阅更新覆盖配置后，守护程序会自动检查并恢复规则。

2. Chrome 浏览器扩展
   在浏览器网络请求阶段拦截域名。它可与 gHelper 等浏览器代理扩展同时使用：命中黑名单时执行“拒绝”，不是“直连”。

二、已内置的保护

- 成人内容分类库：6,512 条域名规则，来源为 MetaCubeX GeoSite 的 category-porn 分类。
- 明确域名：包含 91porn、JavBus、JavDB、Pornhub、XVideos、XNXX、RedTube、YouPorn、XHamster、SpankBang、MissAV 等。
- 自定义黑名单：可在 Chrome 扩展设置页面逐行添加域名；规则同时匹配该域名及其子域名。

三、已完成的本机验证

- javbus.com：Chrome 显示 ERR_BLOCKED_BY_CLIENT。
- pornhub.com：Chrome 显示 ERR_BLOCKED_BY_CLIENT。
- wikipedia.org：可正常打开。
- 验证时 gHelper 保持启用。
- 本地自动化测试：7 项全部通过。

四、安装 Chrome 扩展

1. 打开 Chrome，输入 chrome://extensions/。
2. 打开右上角“开发者模式”。
3. 点击“加载未打包的扩展程序”。
4. 选择本产品目录中的 chrome-extension 文件夹。
5. 确认“Safe Route — 内容安全规则”处于开启状态。
6. 点击扩展详情页的“扩展程序选项”，在“自定义屏蔽域名”中每行加入一个域名，然后点“保存并应用”。

无需为成人网站在 gHelper 中配置“直连”。“直连”只是不走代理，不等于拦截。Safe Route 会直接拒绝命中的请求。

五、验证方法

在扩展选项页面的“规则自检”中输入域名，例如：

javbus.com
pornhub.com

页面会显示“会拦截”。随后在浏览器中访问该域名，应显示“已被屏蔽”及 ERR_BLOCKED_BY_CLIENT。

六、更新规则库

在本产品目录执行：

npm run sync:adult-rules
npm run build:chrome
npm test

同步会从 MetaCubeX 的公开规则源下载分类域名；构建会重新生成 Chrome 静态规则。更新后，请在 chrome://extensions/ 中点击 Safe Route 的“重新加载”。

七、产品边界

域名分类库能大幅降低成人网站访问风险，但无法诚实保证识别互联网中的全部不健康内容。新出现的域名、镜像站、IP 直连、网页内部内容、加密 DNS 与其他设备上的代理，都需要后续版本的多层防护。

八、文件说明

assets/safe-route-icon.png              产品主图标
chrome-extension/                       可加载到 Chrome 的扩展目录
chrome-extension/icons/                 Chrome 所需的多尺寸图标
rules/category-porn.txt                 同步后的成人域名分类库
rules/adult-block-rules.yaml            明确拦截规则
bin/safe-route.mjs                      FL Clash 规则注入与守护核心
outputs/safe-route-chrome-extension-0.1.0.zip  Chrome 扩展安装包
outputs/safe-route-0.1.0.tgz            完整 MVP 打包文件

九、隐私说明

规则判断在本机完成。Chrome 扩展不上传浏览记录、不要求账号，也不收集域名访问历史。自定义黑名单使用 Chrome 本地存储，不使用账号同步。规则库更新仅在用户主动执行更新命令时从公开规则源下载。

十、本地 macOS 安装包

执行 npm run build:local-installer 后，会生成带图标的 DMG 与 ZIP 本地安装包。安装包会检查 FL Clash 和 Node.js 20+，显示将要保护的配置文件，并在用户输入 y 确认后才写入规则和安装守护服务。当前 MVP 安装包未签名；正式商业发布需要 Apple Developer ID 签名和公证。

十一、商业许可状态

Safe Route 0.1.0 是本地 MVP，不是已经完成商业合规审核的正式商业版。本产品自有代码、图标、文档和包装目前按 LICENSE.txt 中的 source-available 条款发布；未经单独书面授权，不默认授予第三方商业再分发、白标销售、应用商店上架或闭源集成授权。

规则数据包含 MetaCubeX/meta-rules-dat 来源，许可证为 GPL-3.0。公开商业分发前，应先完成 GPL-3.0 义务核查和全部上游规则来源复核。
