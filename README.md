# QuickHandout

Chromium Manifest V3 web extension to download, organize, and bookmark course files for Canvas LMS.

## Local Development Setup (Chromium)

1. Open Chrome (or any Chromium-based browser) and navigate to `chrome://extensions`.
2. Toggle **Developer mode** on (top-right corner).
3. Click **Load unpacked** and select the `web_extension/` folder in this repository.
4. Pin **QuickHandout** to the toolbar if desired.
5. Open and sign in to your Canvas site (`https://*.instructure.com`) in any tab.
6. Click the extension toolbar icon to open the standalone popup window.

## Reloading After Code Changes

Because this extension uses raw HTML/CSS/ES modules with no build step:

- **UI changes (`ui/`, `tabs/`, `core/`):** Close and reopen the extension popup window (or press `Ctrl+R` / `Cmd+R` while focused inside the popup window).
- **Manifest or service worker changes (`manifest.json`, `background/`):** Click the **Reload** (circular arrow) icon on the extension card at `chrome://extensions`.

### Optional: Automatic Reload

If you want automatic reload on file save during development, you can install a Chromium dev-reloader extension (e.g. *Extensions Reloader*) from the Chrome Web Store, or load `web_extension/` normally and use `Ctrl+R` / `Cmd+R` inside the popup window (which is usually fastest since no build step is involved).

## Desktop App (Electron)

```bash
cd desktop
npm install
npm start
```

### Building Linux AppImage

```bash
cd desktop
npm run build
```

The AppImage is written to `desktop/dist/`. App data (`rules.json`, `auth.bin`) persists outside the AppImage in `~/.config/quickhandout/` (Linux), `~/Library/Application Support/QuickHandout/` (macOS), or `%APPDATA%\QuickHandout\` (Windows).

