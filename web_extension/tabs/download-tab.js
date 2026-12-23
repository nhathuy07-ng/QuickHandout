import { fetchCourseFileModules } from "../core/canvas-api.js";
import { downloadCourseFile } from "../core/downloader.js";
import { isFilterComplete, matchFilter } from "../core/filter-matcher.js";
import { ensureDirPermission, listFilesInDir, queryDirPermission } from "../core/fs.js";
import { createCourseDropdown } from "../ui/course-dropdown.js";
import { createStatusBar } from "../ui/status-bar.js";

/**
 * Initializes the Download tab: mounts the custom searchable course dropdown,
 * Refresh button, transient status line, and flat module/file list.
 *
 * @param {HTMLElement} container - #panel-download
 * @param {object} ctx
 * @param {() => object[]} ctx.getCourses
 * @param {() => Promise<void>} ctx.refreshCourses
 * @param {() => object[]} ctx.getFilters
 * @param {() => Map<string, object>} ctx.getHandlesById
 * @returns {{
 *   refreshCoursesUI: (courses: object[]) => void,
 *   refreshFilterBadges: () => void,
 *   setStatus: (message: string, isError?: boolean) => void,
 *   setLoading: (loading: boolean) => void
 * }}
 */
export function initDownloadTab(container, ctx) {
  container.textContent = "";

  const toolbar = document.createElement("div");
  toolbar.className = "toolbar";

  const dropdownSlot = document.createElement("div");
  dropdownSlot.className = "toolbar-grow";

  const refreshBtn = document.createElement("button");
  refreshBtn.type = "button";
  refreshBtn.className = "btn";
  refreshBtn.textContent = "Refresh";

  toolbar.append(dropdownSlot, refreshBtn);

  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.className = "input list-search";
  searchInput.placeholder = "Search files by title or module…";
  searchInput.setAttribute("aria-label", "Search files by title or module");
  searchInput.hidden = true;

  const listArea = document.createElement("div");
  listArea.className = "file-list";

  const counterLine = document.createElement("div");
  counterLine.className = "list-counter";
  counterLine.hidden = true;

  container.append(toolbar);
  const statusBar = createStatusBar(container);
  container.append(searchInput, listArea, counterLine);

  let activeLoadId = 0;
  let currentCourseId = null;
  let currentModules = [];
  let existingFilesByHandle = new Map();

  const dropdown = createCourseDropdown(dropdownSlot, {
    placeholder: "Select a course",
    onSelect(courseId) {
      loadCourseFiles(courseId, { requestPermission: true });
    }
  });

  function setStatus(content, tone = "neutral", options) {
    statusBar.set(content, tone, options);
  }

  function clearStatus() {
    statusBar.clear();
  }

  function setLoading(loading) {
    refreshBtn.disabled = loading;
    dropdown.setDisabled(loading);
    refreshBtn.textContent = loading ? "Loading…" : "Refresh";
  }

  /**
   * Checks permissions and lists existing files in every directory referenced by
   * complete filters for the currently selected course.
   */
  async function scanExistingFiles(courseId, { requestPermission = false } = {}) {
    const nextMap = new Map();
    if (courseId === null) {
      existingFilesByHandle = nextMap;
      return;
    }

    const filters = ctx.getFilters();
    const handlesById = ctx.getHandlesById();
    const handleIds = new Set();

    for (const filter of filters) {
      if (filter.courseId !== courseId) continue;
      if (!isFilterComplete(filter, handlesById)) continue;
      handleIds.add(filter.handleId);
    }

    for (const handleId of handleIds) {
      const handle = handlesById.get(handleId)?.handle ?? null;
      if (!handle) continue;

      let state = await queryDirPermission(handle);
      if (state === "prompt" && requestPermission) {
        try {
          const granted = await ensureDirPermission(handle);
          state = granted ? "granted" : "denied";
        } catch {
          // Browser may block requestPermission without an active user gesture.
          state = "prompt";
        }
      }

      if (state !== "granted") continue;

      const files = await listFilesInDir(handle);
      if (files) {
        nextMap.set(handleId, files);
      }
    }

    existingFilesByHandle = nextMap;
  }

  async function handleDownload(file, matchedFilter, button, { confirmOverwrite = false } = {}) {
    button.disabled = true;
    button.classList.add("is-loading");
    const originalIcon = button.querySelector("svg");
    const throbberIcon = createIcon("spinner");
    if (originalIcon) {
      originalIcon.replaceWith(throbberIcon);
    }
    setStatus(`${confirmOverwrite ? "Re-downloading" : "Downloading"} ${file.title}…`, "neutral", {
      autoClearMs: 0,
      dismissible: false
    });

    try {
      const result = await downloadCourseFile(file, matchedFilter, {
        handlesById: ctx.getHandlesById(),
        confirmOverwrite,
        onConfirmOverwrite: async (filename, folderName) =>
          window.confirm(`Overwrite "${filename}" in "${folderName}"?`)
      });

      if (result.skipped) {
        setStatus(`Skipped: ${result.filename}`, "neutral");
      } else if (result.mode === "fs") {
        const fileEm = document.createElement("em");
        fileEm.textContent = result.filename;
        const folderEm = document.createElement("em");
        folderEm.textContent = matchedFilter.name;
        setStatus(["Saved ", fileEm, " to ", folderEm], "success");
        await scanExistingFiles(currentCourseId);
        rerender();
      } else {
        setStatus(`Downloaded: ${result.filename}`, "success");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setStatus(message, "error");
    } finally {
      button.disabled = false;
      button.classList.remove("is-loading");
      if (originalIcon && throbberIcon.isConnected) {
        throbberIcon.replaceWith(originalIcon);
      }
    }
  }

  function getFilteredModules() {
    const q = searchInput.value.trim().toLowerCase();
    if (!q) return currentModules;

    const out = [];
    for (const mod of currentModules) {
      if (mod.name.toLowerCase().includes(q)) {
        out.push(mod);
        continue;
      }
      const files = mod.files.filter((file) => file.title.toLowerCase().includes(q));
      if (files.length > 0) {
        out.push({ ...mod, files });
      }
    }
    return out;
  }

  function renderDefaultState() {
    listArea.textContent = "";
    const box = document.createElement("div");
    box.className = "empty-state empty-state-lg";
    box.textContent = "Choose a course from the dropdown above.";
    listArea.append(box);
  }

  function renderEmptyState(label) {
    listArea.textContent = "";
    const box = document.createElement("div");
    box.className = "empty-state empty-state-lg";
    box.textContent = label;
    listArea.append(box);
  }

  function rerender() {
    if (currentCourseId === null) {
      renderDefaultState();
      counterLine.hidden = true;
      return;
    }

    const filteredModules = getFilteredModules();
    const totalFiles = filteredModules.reduce((sum, mod) => sum + mod.files.length, 0);
    const modCount = filteredModules.length;

    if (totalFiles === 0) {
      const hasQuery = searchInput.value.trim().length > 0;
      renderEmptyState(hasQuery ? "No matching files." : "No files in this course.");
    } else {
      renderModules(
        listArea,
        currentCourseId,
        filteredModules,
        ctx.getFilters(),
        ctx.getHandlesById(),
        existingFilesByHandle,
        handleDownload
      );
    }

    counterLine.textContent = `${totalFiles} file${totalFiles === 1 ? "" : "s"} (${modCount} module${modCount === 1 ? "" : "s"})`;
    counterLine.hidden = false;
  }

  searchInput.addEventListener("input", rerender);

  async function loadCourseFiles(courseId, { requestPermission = false } = {}) {
    const loadId = ++activeLoadId;
    currentCourseId = courseId;
    currentModules = [];
    existingFilesByHandle = new Map();
    searchInput.value = "";
    searchInput.hidden = false;
    listArea.textContent = "";
    counterLine.hidden = true;
    setStatus("Loading files…", "neutral", { autoClearMs: 0, dismissible: false });

    try {
      const [modules] = await Promise.all([
        fetchCourseFileModules(courseId),
        scanExistingFiles(courseId, { requestPermission })
      ]);
      if (loadId !== activeLoadId) return;

      currentModules = modules;
      rerender();
      clearStatus();
    } catch (err) {
      if (loadId !== activeLoadId) return;
      const message = err instanceof Error ? err.message : String(err);
      setStatus(message, "error");
    }
  }

  refreshBtn.addEventListener("click", async () => {
    await ctx.refreshCourses();
    const selectedId = dropdown.getSelected();
    if (selectedId !== null) {
      await loadCourseFiles(selectedId, { requestPermission: true });
    }
  });

  renderDefaultState();

  return {
    refreshCoursesUI(courses) {
      dropdown.setCourses(courses);
      if (dropdown.getSelected() === null) {
        currentCourseId = null;
        currentModules = [];
        existingFilesByHandle = new Map();
        searchInput.value = "";
        searchInput.hidden = true;
        renderDefaultState();
        counterLine.hidden = true;
      }
    },
    async selectCourse(courseId, { requestPermission = false } = {}) {
      dropdown.setSelected(courseId);
      await loadCourseFiles(courseId, { requestPermission });
    },
    async refreshFilterBadges() {
      await scanExistingFiles(currentCourseId);
      rerender();
    },
    setStatus,
    clearStatus,
    setLoading
  };
}

const SVG_NS = "http://www.w3.org/2000/svg";

function createIcon(type) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const paths = {
    download: [
      "M8 2.5v7.5",
      "M4.75 7.25 8 10.5l3.25-3.25",
      "M2.5 12.75h11"
    ],
    update: [
      "M13 8a5 5 0 1 1-1.35-3.42",
      "M13 2.5v2.75h-2.75"
    ],
    spinner: [
      "M8 2a6 6 0 1 0 6 6"
    ],
    emptyFolder: [
      "M2 4.25A1.25 1.25 0 0 1 3.25 3h3l1.5 1.75h5A1.25 1.25 0 0 1 14 6v5.75A1.25 1.25 0 0 1 12.75 13H3.25A1.25 1.25 0 0 1 2 11.75Z"
    ]
  };

  for (const d of paths[type] ?? []) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }

  return svg;
}

function createActionButton(type, label, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-sm";
  btn.append(createIcon(type), label);
  btn.addEventListener("click", () => onClick(btn));
  return btn;
}

/**
 * Renders flat, non-accordion module sections with clickable file titles (opening Canvas
 * preview URL), optional filter name badge, and Update (when found on disk) or Download.
 */
function renderModules(
  container,
  courseId,
  modules,
  filters,
  handlesById,
  existingFilesByHandle,
  onDownload
) {
  container.textContent = "";

  for (const mod of modules) {
    const section = document.createElement("section");
    section.className = "module-section";

    const heading = document.createElement("h4");
    heading.className = "module-heading";
    heading.textContent = mod.name;
    section.append(heading);

    const list = document.createElement("ul");
    list.className = "module-files";

    for (const file of mod.files) {
      const matched = matchFilter(courseId, file.title, filters, handlesById);
      const baseDirName = matched
        ? handlesById.get(matched.handleId)?.name || matched.folderName || "Folder"
        : null;
      const filterLabel = matched ? matched.name : null;

      const dirFiles = matched ? existingFilesByHandle.get(matched.handleId) : null;
      const diskFilename = file.display_name || file.title;
      const existsOnDisk = Boolean(dirFiles && dirFiles.has(diskFilename));

      const row = document.createElement("li");
      row.className = "file-row";

      const info = document.createElement("div");
      info.className = "file-info";

      let name;
      if (file.html_url) {
        name = document.createElement("a");
        name.className = "file-name file-link";
        name.href = file.html_url;
        name.target = "_blank";
        name.rel = "noopener noreferrer";
        name.textContent = file.title;
        name.title = file.html_url;
      } else {
        name = document.createElement("span");
        name.className = "file-name";
        name.textContent = file.title;
        name.title = file.title;
      }
      info.append(name);

      if (filterLabel) {
        const dest = document.createElement("span");
        dest.className = "file-dest";
        dest.textContent = filterLabel;
        dest.title = baseDirName ? `Folder: ${baseDirName}` : filterLabel;
        info.append(dest);
      }

      const actions = document.createElement("div");
      actions.className = "file-actions";

      if (file.url) {
        if (matched && existsOnDisk) {
          const redownloadBtn = createActionButton("update", "Re-download", (btn) => {
            onDownload(file, matched, btn, { confirmOverwrite: true });
          });
          actions.append(redownloadBtn);
        } else {
          const downloadBtn = createActionButton("download", "Download", (btn) => {
            onDownload(file, matched, btn, { confirmOverwrite: false });
          });
          actions.append(downloadBtn);
        }
      }

      row.append(info, actions);
      list.append(row);
    }

    section.append(list);
    container.append(section);
  }
}
