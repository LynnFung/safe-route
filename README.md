# Safe Route MVP

Safe Route is a local, proxy-compatible adult-content blocking rule pack for Mihomo / FlClash. It keeps normal proxy routing intact and inserts its managed rules **before** all subscription rules.

## Download the local build

Prebuilt local-install artifacts are stored in [`dist/`](dist/):

- `safe-route-local-installer-0.1.0.dmg` — macOS local installer with the Safe Route icon
- `safe-route-local-installer-0.1.0.zip` — ZIP version of the same local installer
- `safe-route-chrome-extension-0.1.0.zip` — Chrome unpacked-extension package
- `SAFE-ROUTE-LOCAL-INSTALLER-SHA256.txt` — SHA-256 checksums
- `SafeRoute-MVP-Status.md` — local verification report

The macOS MVP is unsigned and requires Node.js 20+ plus an existing FL Clash installation. Review [`PRIVACY.txt`](PRIVACY.txt) and [`THIRD-PARTY-NOTICES.txt`](THIRD-PARTY-NOTICES.txt) before distribution.

## What this MVP does

- Blocks Mihomo's `CATEGORY-PORN` GeoSite category.
- Pins an explicit block list for high-risk domains such as `javbus.com` and `pornhub.com`.
- Creates a timestamped backup before every change.
- Is idempotent: reinstalling updates its own managed section without duplicating rules.
- Can remove only its own rules with `uninstall`.
- Watches subscription-driven profile changes and restores the policy layer.
- Supports a local, explainable custom domain blocklist without editing YAML.

## Development test

```sh
cd safe-route-mvp
npm test
```

## Local macOS installer package

Build a Finder-friendly local installer (an unsigned `.dmg` and `.zip`) with the product icon, a guided installer, an uninstaller, and the Chrome extension package:

```sh
npm run build:local-installer
```

The installer checks for FL Clash and Node.js 20+, asks the user to confirm the exact profile it will protect, then installs the local guard. It does not alter macOS system DNS or system proxy settings. The generated files are in `../outputs/`:

- `safe-route-local-installer-0.1.0.dmg`
- `safe-route-local-installer-0.1.0.zip`
- `SAFE-ROUTE-LOCAL-INSTALLER-SHA256.txt`

This MVP package is intentionally unsigned. A commercial release should use a Developer ID certificate and Apple notarization.

## Install into FlClash

```sh
node bin/safe-route.mjs install
node bin/safe-route.mjs status
```

The default target is the single YAML profile in FL Clash's profiles directory. If there is more than one profile, pass a path explicitly:

```sh
node bin/safe-route.mjs install --profile "/path/to/profile.yaml"
```

After installation, reload the profile in FL Clash. Subscription updates may overwrite the profile, so the product version should later add a scheduled re-apply service and signed rule-list updates.

## Keep protection after a subscription refresh

```sh
node bin/safe-route.mjs watch
```

The watcher only modifies the managed `SAFE-ROUTE` section, and takes a backup before restoring it. `launchd/com.saferoute.guard.plist` is a packaging template for turning this watcher into a persistent macOS background service. It intentionally contains placeholders and is not installed automatically.

For the tested macOS MVP, install the local background guard with:

```sh
node bin/install-launch-agent.mjs
```

Use `--dry-run` to inspect the target before installing. The guard is local-only: it watches the FL Clash profile and never uploads browsing data, profiles, or logs.

## Add an organisation- or family-specific site

```sh
node bin/safe-route.mjs add-domain example.com
node bin/safe-route.mjs remove-domain example.com
node bin/safe-route.mjs list
```

The command validates the domain, stores it in `rules/custom-blocklist.txt`, then reapplies the managed rule block. The running guard detects policy changes through a ruleset fingerprint and keeps the profile aligned.

## Keep the adult classification database current

```sh
node bin/update-geodata.mjs --check
node bin/update-geodata.mjs
```

Safe Route downloads the GeoSite database only from the official MetaCubeX release endpoint configured by FL Clash, reads its published SHA-256 checksum, verifies the downloaded data, then atomically replaces the local copy after making a backup. A restart of FL Clash loads the updated database.

## Product path

1. **MVP now** — rule pack + idempotent installer + subscription-update guard for FL Clash/Mihomo.
2. **Desktop product** — signed macOS menu-bar app that detects profile updates, reapplies the overlay, offers allow/block controls, and shows audit logs.
3. **Cross-platform** — use Mihomo as the local traffic engine on macOS/Windows/Linux; browser extensions become optional UX helpers only.
4. **Defense in depth** — category rules, curated overrides, encrypted filtering DNS, and a local on-device classifier for unclassified domains. No single domain list can guarantee all adult content, especially through encrypted or IP-only traffic.
