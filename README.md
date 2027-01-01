# QuickHandout

Desktop app to download, organize, and bookmark course files for Canvas LMS.

## Uses...
- Node v26.15.1 (requires Node >=22.12.0)

## To run the project...

```bash
cd desktop
npm install
npm start
```

## To build executables...

```bash
cd desktop
npm run build --linux # for Linux (AppImage), or...
npm run build --windows # for Windows (.exe installer)
```

The corresponding executables are written to `desktop/dist/`. App data (`rules.json`, `auth.bin`) persists outside the AppImage in `~/.config/quickhandout/` (Linux), `~/Library/Application Support/QuickHandout/` (macOS), or `%APPDATA%\QuickHandout\` (Windows).

## Why desktop app (not extension)?
I experimented with the web extension approach. While it worked great as a file downloader and can do rule-based organization (using `File System Access API`), strict browser security makes features like Launching file in default viewer or Viewing file in Explorer/file manager impossible to implement, at least without requiring an on-device companion app. Also, distributing a standalone desktop app takes less time than submitting a Chrome extension for review. 