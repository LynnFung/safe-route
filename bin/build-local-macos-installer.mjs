#!/usr/bin/env node

import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const root = resolve(dirname(new URL(import.meta.url).pathname), "..");
const workspace = resolve(root, "..");
const outputs = join(workspace, "outputs");
const stage = join(outputs, "Safe Route 本地安装包");
const appName = "Safe Route.app";
const app = join(stage, appName);
const resources = join(app, "Contents", "Resources");
const product = join(resources, "safe-route");
const installer = join(resources, "installer");
const iconset = join(stage, "SafeRoute.iconset");
const iconSource = join(root, "assets", "safe-route-icon.png");
const version = JSON.parse(await readFile(join(root, "package.json"), "utf8")).version;

function shellScript(contents) {
  return `#!/bin/zsh\nset -euo pipefail\n\n${contents}`;
}

const appLauncher = shellScript(`
APP_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
open "$APP_ROOT/Resources/installer/安装 Safe Route.command"
`);

const rootInstallerLauncher = shellScript(`
PACKAGE_ROOT="$(cd "$(dirname "$0")" && pwd)"
exec "$PACKAGE_ROOT/Safe Route.app/Contents/Resources/installer/安装 Safe Route.command"
`);

const installerScript = shellScript(`
RESOURCE_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SOURCE="$RESOURCE_ROOT/safe-route"
INSTALL_ROOT="$HOME/Library/Application Support/Safe Route"
FLCLASH_PROFILES="$HOME/Library/Application Support/com.follow.clash/profiles"

echo "=============================================="
echo " Safe Route 本地安装器"
echo "=============================================="
echo ""
echo "本安装器将："
echo "  1. 复制 Safe Route 到：$INSTALL_ROOT"
echo "  2. 在选定的 FL Clash 配置中加入成人内容拦截层"
echo "  3. 安装本机守护服务，以便订阅更新后自动恢复该拦截层"
echo ""
echo "不会修改 macOS 系统 DNS、系统代理或现有代理节点。"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "未找到 Node.js。此本地 MVP 需要 Node.js 20 或更高版本。"
  echo "请先安装 Node.js，再重新运行本安装器。"
  exit 1
fi

NODE_BIN="$(command -v node)"
NODE_MAJOR="$($NODE_BIN -p 'process.versions.node.split(".")[0]')"
if [[ "$NODE_MAJOR" -lt 20 ]]; then
  echo "检测到 Node.js $($NODE_BIN --version)，需要 20 或更高版本。"
  exit 1
fi

if [[ ! -d "$FLCLASH_PROFILES" ]]; then
  echo "未找到 FL Clash 配置目录：$FLCLASH_PROFILES"
  echo "请先启动并配置 FL Clash，然后重新运行本安装器。"
  exit 1
fi

typeset -a profiles
profiles=("$FLCLASH_PROFILES"/*.yaml(N) "$FLCLASH_PROFILES"/*.yml(N))
if [[ "\${#profiles[@]}" -eq 0 ]]; then
  echo "在 FL Clash 配置目录中没有找到 YAML 配置文件。"
  exit 1
fi

if [[ "\${#profiles[@]}" -eq 1 ]]; then
  PROFILE="$profiles[1]"
else
  echo "找到多个 FL Clash 配置，请输入需要保护的配置文件完整路径："
  print -l $profiles
  read "PROFILE?配置路径："
  if [[ ! -f "$PROFILE" ]]; then
    echo "配置文件不存在：$PROFILE"
    exit 1
  fi
fi

echo ""
echo "将保护：$PROFILE"
read "CONFIRM?继续安装吗？[y/N]："
if [[ ! "$CONFIRM" =~ '^[Yy]$' ]]; then
  echo "已取消，未作任何修改。"
  exit 0
fi

mkdir -p "$INSTALL_ROOT"
ditto "$SOURCE" "$INSTALL_ROOT"
mkdir -p "$INSTALL_ROOT/config"
printf '%s\n' "$PROFILE" > "$INSTALL_ROOT/config/profile-path.txt"
"$NODE_BIN" "$INSTALL_ROOT/bin/safe-route.mjs" install --profile "$PROFILE"
"$NODE_BIN" "$INSTALL_ROOT/bin/install-launch-agent.mjs" --profile "$PROFILE"

echo ""
echo "安装完成。"
echo ""
echo "接下来："
echo "  - 在 FL Clash 中重新加载配置。"
echo "  - 打开 Chrome 的 chrome://extensions/，启用开发者模式。"
echo "  - 选择“加载未打包的扩展程序”，并选取："
echo "    $INSTALL_ROOT/chrome-extension"
echo ""
open -R "$INSTALL_ROOT/chrome-extension/manifest.json" 2>/dev/null || true
open -a "Google Chrome" "chrome://extensions/" 2>/dev/null || true
echo "Chrome 扩展目录已在 Finder 中显示，扩展管理页面也已打开。"
echo ""
echo "按回车键退出。"
read
`);

const uninstallScript = shellScript(`
INSTALL_ROOT="$HOME/Library/Application Support/Safe Route"
PLIST="$HOME/Library/LaunchAgents/com.saferoute.guard.plist"
PROFILE_FILE="$INSTALL_ROOT/config/profile-path.txt"

echo "Safe Route 卸载器"
echo "这会从 FL Clash 配置中移除 Safe Route 管理的规则，并停止守护服务。"
read "CONFIRM?继续吗？[y/N]："
if [[ ! "$CONFIRM" =~ '^[Yy]$' ]]; then
  echo "已取消。"
  exit 0
fi

if [[ ! -d "$INSTALL_ROOT" ]]; then
  echo "未找到已安装的 Safe Route。"
  exit 0
fi

if command -v node >/dev/null 2>&1; then
  NODE_BIN="$(command -v node)"
  if [[ -f "$PROFILE_FILE" ]]; then
    PROFILE="$(head -n 1 "$PROFILE_FILE")"
    "$NODE_BIN" "$INSTALL_ROOT/bin/safe-route.mjs" uninstall --profile "$PROFILE" || true
  else
    "$NODE_BIN" "$INSTALL_ROOT/bin/safe-route.mjs" uninstall || true
  fi
fi

if [[ -f "$PLIST" ]]; then
  launchctl bootout "gui/$(id -u)" "$PLIST" 2>/dev/null || true
  mv "$PLIST" "$PLIST.disabled.$(date +%Y%m%d%H%M%S)"
fi

echo "已停止守护服务并移除 Safe Route 规则。"
echo "为保留备份与诊断资料，程序文件未删除：$INSTALL_ROOT"
echo "按回车键退出。"
read
`);

const installReadme = `Safe Route 本地安装包 ${version}

安装方法

1. 双击“Safe Route.app”，或直接双击“安装 Safe Route.command”。
2. 安装器会显示将要修改的 FL Clash 配置，并要求输入 y 确认。
3. 安装完成后，在 FL Clash 中重新加载配置。
4. 在 Chrome 中打开 chrome://extensions/，开启开发者模式，选择“加载未打包的扩展程序”，并选择安装后目录中的 chrome-extension 文件夹。

安装结束时会自动在 Finder 中显示该文件夹，并打开 Chrome 扩展管理页面。

本地安装前提

- macOS
- 已安装并配置 FL Clash
- Node.js 20 或更高版本

本包不会更改系统 DNS 或系统代理；它只对用户确认的 FL Clash 配置写入 Safe Route 管理区块，并先创建备份。

卸载方法

双击“卸载 Safe Route.command”。它会移除 Safe Route 管理的规则、停止守护服务，并保留程序文件和备份供审计。

图标说明

深蓝色地球表示国际网站访问；白色盾牌与青色路径表示本地、安全、可解释的内容过滤。
`;

const infoPlist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Safe Route</string>
  <key>CFBundleDisplayName</key><string>Safe Route</string>
  <key>CFBundleIdentifier</key><string>local.saferoute.installer</string>
  <key>CFBundleVersion</key><string>${version}</string>
  <key>CFBundleShortVersionString</key><string>${version}</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>SafeRoute</string>
  <key>CFBundleIconFile</key><string>SafeRoute</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
</dict></plist>
`;

async function command(command, args) {
  await execFileAsync(command, args);
}

async function writeExecutable(path, content) {
  await writeFile(path, content, { encoding: "utf8", mode: 0o755 });
}

async function removeBuildMetadata(path) {
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const target = join(path, entry.name);
    if (entry.name === ".DS_Store" || entry.name === "_metadata" || entry.name === "__MACOSX") {
      await rm(target, { recursive: true, force: true });
    } else if (entry.isDirectory()) {
      await removeBuildMetadata(target);
    }
  }
}

async function main() {
  await rm(stage, { recursive: true, force: true });
  await mkdir(join(app, "Contents", "MacOS"), { recursive: true });
  await mkdir(join(resources, "installer"), { recursive: true });

  await mkdir(join(product, "bin"), { recursive: true });
  await cp(join(root, "README.txt"), join(product, "README.txt"));
  await cp(join(root, "LICENSE.txt"), join(product, "LICENSE.txt"));
  await cp(join(root, "PRIVACY.txt"), join(product, "PRIVACY.txt"));
  await cp(join(root, "THIRD-PARTY-NOTICES.txt"), join(product, "THIRD-PARTY-NOTICES.txt"));
  await cp(join(root, "chrome-extension"), join(product, "chrome-extension"), { recursive: true });
  await cp(join(root, "rules"), join(product, "rules"), { recursive: true });
  for (const file of ["safe-route.mjs", "install-launch-agent.mjs", "update-geodata.mjs"]) {
    await cp(join(root, "bin", file), join(product, "bin", file));
  }

  await writeFile(join(app, "Contents", "Info.plist"), infoPlist, "utf8");
  await writeExecutable(join(app, "Contents", "MacOS", "SafeRoute"), appLauncher);
  await writeExecutable(join(resources, "installer", "安装 Safe Route.command"), installerScript);
  await writeExecutable(join(stage, "安装 Safe Route.command"), rootInstallerLauncher);
  await writeExecutable(join(stage, "卸载 Safe Route.command"), uninstallScript);
  await writeFile(join(stage, "README 本地安装.txt"), installReadme, "utf8");
  await cp(join(root, "LICENSE.txt"), join(stage, "商业许可说明.txt"));
  await cp(join(root, "PRIVACY.txt"), join(stage, "隐私说明.txt"));
  await cp(join(root, "THIRD-PARTY-NOTICES.txt"), join(stage, "第三方规则来源.txt"));

  await command("plutil", ["-lint", join(app, "Contents", "Info.plist")]);
  for (const script of [
    join(app, "Contents", "MacOS", "SafeRoute"),
    join(resources, "installer", "安装 Safe Route.command"),
    join(stage, "安装 Safe Route.command"),
    join(stage, "卸载 Safe Route.command")
  ]) {
    await command("zsh", ["-n", script]);
  }

  await mkdir(iconset, { recursive: true });
  for (const [size, suffix] of [[16, "16x16"], [32, "16x16@2x"], [32, "32x32"], [64, "32x32@2x"], [128, "128x128"], [256, "128x128@2x"], [256, "256x256"], [512, "256x256@2x"], [512, "512x512"], [1024, "512x512@2x"]]) {
    await command("sips", ["-z", String(size), String(size), iconSource, "--out", join(iconset, `icon_${suffix}.png`)]);
  }
  await command("iconutil", ["-c", "icns", iconset, "-o", join(resources, "SafeRoute.icns")]);
  await rm(iconset, { recursive: true, force: true });

  await removeBuildMetadata(stage);
  const cleanZipOptions = ["-c", "-k", "--norsrc", "--noextattr", "--noqtn", "--noacl", "--keepParent"];
  await command("ditto", [...cleanZipOptions, join(product, "chrome-extension"), join(stage, "Chrome 扩展.zip")]);
  await command("ditto", [...cleanZipOptions, stage, join(outputs, `safe-route-local-installer-${version}.zip`)]);
  await command("hdiutil", ["create", "-volname", "Safe Route", "-srcfolder", stage, "-ov", "-format", "UDZO", join(outputs, `safe-route-local-installer-${version}.dmg`)]);

  const files = [
    `safe-route-local-installer-${version}.zip`,
    `safe-route-local-installer-${version}.dmg`
  ];
  const checksums = await Promise.all(files.map(async (file) => {
    const bytes = await readFile(join(outputs, file));
    return `${createHash("sha256").update(bytes).digest("hex")}  ${file}`;
  }));
  await writeFile(join(outputs, "SAFE-ROUTE-LOCAL-INSTALLER-SHA256.txt"), `${checksums.join("\n")}\n`, "utf8");
  await rm(stage, { recursive: true, force: true });
  process.stdout.write(`Built local installer: ${join(outputs, `safe-route-local-installer-${version}.dmg`)}\n`);
}

main().catch((error) => {
  process.stderr.write(`build-local-macos-installer: ${error.message}\n`);
  process.exitCode = 1;
});
