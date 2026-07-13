# Safe Route Chrome Extension

This Manifest V3 extension translates the shared adult-category domain list and explicit domain overrides into Chrome `declarativeNetRequest` block rules. A `block` action cancels a request before it can be sent through gHelper or another browser proxy.

## Load locally in Chrome

1. Run `npm run sync:adult-rules` and `npm run build:chrome` from the Safe Route project.
2. Open `chrome://extensions`.
3. Enable Developer mode.
4. Choose **Load unpacked** and select this `chrome-extension` directory.

The extension options page manages a separate browser-local custom block list. The canonical adult rules are generated from `../rules/category-porn.txt` plus `../rules/adult-block-rules.yaml`.
