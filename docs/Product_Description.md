# Course file downloader and organizer for Canvas

---

# Iteration 1

## Working form & constraints
- A web extension. For simplicity, limits support to Chromium-based browsers first.
- Code should be executed in the same context as the host website (e.g akin to running fetch() commands in DevTools) so that the request fires off as if they're being issued by the main webpage, removing authentication-related issues, and only requests permission to send requests and interact with `*.instructure.com`.
- The extension shall NOT embed any UI elements into Canvas' main UI, spawning its own pop-up style window.
- The ext shall NOT also use HTML/DOM scraping, using Canvas APIs only. 
- Top-level project structure should initialize and build the Chromium extension project within the `/web_extension` directory.

## What it should do

### Listing & Downloading
- When initialized, Extension populate a "Courses" dropdown with courses fetched from the `/api/v1/courses` API. Only include active courses.
- List all course modules and module items via the `modules` API (`"/api/v1/courses/:courseId/modules?include[]=items&include[]=content_details"`) using fetch(), including query parameters neccessary to list all module items and their URLs. Filter for those of type "file" only. Maintain module section grouping as returned by the API, but do not use accordion for grouping module sections.
- Each file entry contains a button to jump to that file's preview page in Canvas and a button to either update/download the material on user's disk.
- Use web extension file system access API for file downloading & organization.
- On download: request the file URL via the API (fetch URL at `[0].items[1].url` from `modules` return), then check the response body's `url` and `display_name` and `content-type` fields. trigger a download on the URL stored at `url` (use normal download flow for unorganized file, and FS access for organised file.)

### Organizing
- By default, unorganized file downloads should follow Chrome's default download behavior (but in extension context instead of site's context).
- Organisation works as follow:
    + Each filter holds course (stored by course ID) and filename regex as the source, and a chosen on-device folder as destination.
    + On download with custom-organized courses, ask for permission to access the directory. the program shall NOT prompt the user to choose the directory again, and this shall be persisted across extension and browser restarts.
    + the "update" feature fetches and overrides file (prompting the user before doing so) if an organized file is found to be within that directory, and should be allowed for files with custom-organisation rule only. Request FS access if loaded course material list contains.
    + for files matched with multiple filters, apply the last matching filter.
    + In each file entry, if file is organized, the on-disk directory where the file is sorted to shall be shown.

### Bookmark
- This is simple, though it might require breaking rules on scraping.
- It allows user to one-click save the current Canvas URL (either the one shown by browser or the recently copied URL in clipboard) under the course name. in case of copied URL, infer the Canvas course id under the current page URL, or "General" if current course id cannot be parsed (e.g in dashboard view)

## UI
- Use raw HTML/CSS/JS
- Font: use system default font
- Should be kept simple, akin to that of a desktop utility. No subtext/subtitles, branding or on-screen guide.
- Top bar: Two tabs: Download/Organize/Bookmarks
- UI style: Flat, black/white, respects browser light/dark mode setting, with no border use unless necessary.
- Download:
    + Course dropdown with search bar + Refresh button
    + File material list with links. 
- Organize
    + List to add new filter and preview fetched files.
    + List of existing filters (within a fixed-height container)

## Auto file open
- [Open question] Look into options to launch downloaded file or show it in Explorer/file manager, for both files downloaded thru the ordinary downloading flow and organized files.

## Storage
- Configuration (in this case: filters), bookmarks and FS handler data should be kept in IndexedDB.
- Do NOT retain session cookies or such from Canvas in extension's store.
- Allow configuration to be exported. For cross-platform compatibility, storage destinations for file organization should be omitted from export. On restore, prompt user to re-select the directory.
- Bookmarks can be exported in full.
-  Courses shall be ref'd by ID, not by name for both configuration and bookmark. should course names be necessary, fetch course names from the Canvas API. unmappable course IDs shall be rendered as `Unknown course #<id>`
- [Open question] Look into options to check if a directory exists, and maintain compat across Linux home dir, Windows home dir and macOS home dir.

---

# Iteration 2

## Added feature

