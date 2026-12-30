# Shelved Plan: Downloads Tab & Offline Mode Rework

## Goals
1. Add a **Downloads** tab that the app automatically switches to when the device has no internet connection, using Electron's native OS connectivity APIs (`electron.net.isOnline()` + Chromium `online` / `offline` events — zero HTTP pings to Instructure or external URLs).
2. Rename internal references for the **Course files** tab from `download` / `downloadTab` to `course-files` / `courseFiles`.
3. Enable searching downloaded materials on disk across both **Save Rules** and the OS **Downloads folder**.
4. Reuse a shared **"list save rules for dropdown"** helper (`listSaveRulesForDropdown`) across both the **Course files** dropdown and the **Downloads** dropdown, adding a hardcoded **Downloads folder** entry to the **Downloads** dropdown.
5. Maintain a persisted manifest of **unorganized files downloaded by QuickHandout** (`unorganized-downloads.json` in `userData`), while scanning **organized files** on disk via rule-matching (`testFilterMatch`).

---

## Architecture & File-by-File Plan

### A. Electron Connectivity Detection & Offline Auth Handling
1. **`desktop/main/main.js` & `desktop/main/preload.js`**
   - Import `net` from `"electron"` in `main.js`.
   - Register `ipcMain.handle("net:isOnline", () => net.isOnline())` and expose `window.qh.net.isOnline()` in `preload.js`.
2. **`desktop/main/auth.js`**
   - Persist `userName` alongside `{ baseUrl, cookies, savedAt }` in `persistAuth()`.
   - In `loadAuth()`: check `net.isOnline()` before calling `probeSelf()`. When `!net.isOnline()`, skip `probeSelf()` (so offline startup does not wipe stored cookies or trap the user on the Sign-In screen) and restore `authState` from stored data (`userName: data.userName || "Offline session"`).
3. **`desktop/renderer/ui/auth-shell-ui.js` & `desktop/renderer/actions/auth-actions.js`**
   - Bind `window.addEventListener("offline", ...)` and `window.addEventListener("online", ...)` in `bindAuthShellUi()`, forwarding to `handleNetworkStatusChange()` in `auth-actions.js`.
   - In `handleNetworkStatusChange()` and `bootstrapSignedInSession()`: query `await window.qh.net.isOnline()`, update `appState.isOnline`, and when `!appState.isOnline`:
     - Automatically switch to the `"downloads"` tab (`switchActiveTab("downloads")`) and scan local downloads.
     - Skip `refreshCoursesAndSelection()` while offline so startup does not emit failing Canvas API errors.

### B. Persist Unorganized Downloads Manifest
1. **`desktop/main/store.js`**
   - Add `UNORGANIZED_FILES = "unorganized-downloads.json"` in `userData`.
   - Add `getUnorganizedDownloads()` returning `{ filename, title, downloadedAt }[]`.
   - Add `recordUnorganizedDownload({ filename, title })` (upsert by `filename`, atomic write via `writeJsonAtomic`).
2. **`desktop/main/fs.js`, `desktop/main/main.js`, & `desktop/main/preload.js`**
   - Add `getDownloadsPath()` returning `app.getPath("downloads")`.
   - Inside `downloadDefault({ fileApiUrl, title })`, after `streamDownload` succeeds, call `await store.recordUnorganizedDownload({ filename: result.filename, title: title || result.filename })`.
   - Expose `store:getUnorganizedDownloads` (`window.qh.store.getUnorganizedDownloads()`) and `fs:getDownloadsPath` (`window.qh.fs.getDownloadsPath()`).

### C. Rename Internal `Course files` References to `course-files` / `courseFiles`
1. **`desktop/renderer/index.html`**
   - Change `data-tab="download"` → `data-tab="course-files"` and `id="panel-download"` → `id="panel-course-files"`.
   - Add `<button type="button" role="tab" data-tab="downloads" aria-selected="false">Downloads</button>` and `<section id="panel-downloads" role="tabpanel" hidden></section>`.
2. **Rename files**
   - `desktop/renderer/ui/download-tab-ui.js` → `desktop/renderer/ui/course-files-tab-ui.js` (`buildCourseFilesTabUi`, `updateCourseFilesControlsDisabled`, `renderCourseFilesNoSelectionState`, `renderCourseFilesLoadingState`, `addSectionsToCourseFilesList`)
   - `desktop/renderer/actions/download-actions.js` → `desktop/renderer/actions/course-files-actions.js` (`filterCourseFilesDropdownOptions`, `syncCourseFilesDropdownSelection`, `renderActiveCourseFilesView`, `selectCourseForCourseFiles`, `selectRuleForCourseFiles`, `updateCourseFilesSearchQuery`, `syncCourseFilesTabAfterRuleChange`, etc.)
3. **Update state & imports**
   - `desktop/renderer/state/app-state.js`: `activeTab: "course-files"`, `appState.download` → `appState.courseFiles`, `appState.ui.downloadTab` → `appState.ui.courseFilesTab`, plus `isOnline: true`, `appState.downloads`, and `appState.ui.downloadsTab`.
   - Update imports/usages across `app.js`, `auth-shell-ui.js`, `auth-actions.js`, `rule-actions.js`, `shortcut-actions.js`, `course-files-view-ui.js`, and `rule-matched-files-ui.js`.

### D. Shared Save-Rules Dropdown Helper & New `Downloads` Tab
1. **Shared Save-Rules Dropdown Option Builder (`desktop/renderer/core/rules-model.js`)**
   - Add `listSaveRulesForDropdown(rules, courses, rawQuery = "")` filtering via `filterRulesByQuery` and mapping to `{ value: { kind: "rule", id: rule.id, courseId: rule.courseId }, label: rule.name, sublabel }`.
   - Reuse in both `filterCourseFilesDropdownOptions` and `filterDownloadsDropdownOptions`.
2. **Pure Local-Downloads Filtering Helpers (new `desktop/renderer/core/downloads-model.js`)**
   - `buildDownloadsFolderDropdownSpecs(downloadsPath, rawQuery = "")`: returns the hardcoded **Downloads folder** dropdown entry (`{ value: { kind: "downloads-folder", id: "downloads" }, label: "Downloads folder", sublabel: downloadsPath }`).
   - `matchOnDiskFilesForRule(rule, diskFilenames)`: returns sorted filenames in `diskFilenames` where `isRuleComplete(rule) && testFilterMatch(rule, filename)`.
   - `matchTrackedUnorganizedFilesOnDisk(trackedEntries, diskFilenames)`: intersects `trackedEntries` against `diskFilenames` present on disk.
   - `filterDownloadedSectionsByQuery(sections, rawQuery)`: filters sections/files by section heading or filename.
3. **Downloads Tab UI (new `desktop/renderer/ui/downloads-tab-ui.js`)**
   - `buildDownloadsTabUi(containerEl)`: toolbar (`buildSearchableDropdown` + `Refresh`), search input, file list container, and counter line.
   - `createDownloadedFileSectionElement(sectionHeading, dirPath, filenames)`: builds `<section>` rows with an `Open` button per on-disk file.
   - `addSectionsToDownloadsList(downloadsUi, sectionEls, { emptyMessage, counterText })`.
4. **Downloads Tab Actions (new `desktop/renderer/actions/downloads-actions.js`)**
   - `filterDownloadsDropdownOptions(rawQuery)`: populates dropdown with hardcoded `Downloads folder` + `listSaveRulesForDropdown(...)` (and optional default `"All downloads"` scope).
   - `refreshDownloadsView()` / `selectDownloadsSource(selection)`: scans tracked unorganized downloads + rule folders on disk and renders via `filterDownloadedSectionsByQuery → createDownloadedFileSectionElement → addSectionsToDownloadsList`.
   - Sync automatically after downloads complete or save rules change, and support `Ctrl/Cmd+F` + quick-type search in `shortcut-actions.js`.

### E. Open UX Decisions Noted When Shelved
1. **Default scope in `Downloads` tab**: default `"All downloads"` view across Downloads folder + all complete Save Rules vs single-source selection (`"Downloads folder"` or a specific Save Rule).
2. **Reconnect behavior**: stay on current tab when `online` fires (silently refreshing courses if empty) vs auto-switching back to `Course files`.
3. **Tab bar order & toolbar**: `Course files` | `Downloads` | `Save rules` with `[Dropdown] [Refresh]` in `Downloads`.
