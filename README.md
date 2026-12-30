# QuickHandout

Desktop app to download, organize, and bookmark course files for Canvas LMS.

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

