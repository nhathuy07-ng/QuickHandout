# QuickHandout

Per-module PDF downloader & organizer desktop app for use with Canvas LMS.

## Disclaimer

QuickHandout is a personal, independent open-source project and is not affiliated with, endorsed by, or sponsored by Canvas or Instructure.

"Canvas", "Canvas LMS", and "Instructure" are trademarks or registered trademarks of Instructure, Inc. All product names, logos, and brands are property of their respective owners and are used here strictly for identification and compatibility purposes.

## Uses...
- Node >=22.12.0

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