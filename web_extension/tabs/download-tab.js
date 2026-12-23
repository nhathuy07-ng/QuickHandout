import { fetchCourseFileModules } from "../core/canvas-api.js";
import { downloadCourseFile } from "../core/downloader.js";
import { isFilterComplete, matchFilter, testFilterMatch } from "../core/filter-matcher.js";
import { ensureDirPermission, listFilesInDir, queryDirPermission } from "../core/fs.js";
import { createCourseDropdown } from "../ui/course-dropdown.js";
import { createStatusBar } from "../ui/status-bar.js";

/**
 * Initializes the Download tab: mounts the combined searchable course/rule dropdown,
 * Refresh button, batch download bar (for active save rules), search bar, and file list.
 *
 * @param {HTMLElement} container - #panel-download
 * @param {object} ctx
 * @param {() => object[]} ctx.getCourses
 * @param {() => Promise<void>} ctx.refreshCourses
 * @param {() => object[]} ctx.getFilters
 * @param {() => Map<string, object>} ctx.getHandlesById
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

  const batchBar = document.createElement("div");
  batchBar.className = "batch-bar";
  batchBar.hidden = true;

  const downloadMissingBtn = document.createElement("button");
  downloadMissingBtn.type = "button";
  downloadMissingBtn.className = "btn btn-sm btn-primary";
  downloadMissingBtn.textContent = "Download missing only";

  const redownloadAllBtn = document.createElement("button");
  redownloadAllBtn.type = "button";
  redownloadAllBtn.className = "btn btn-sm";
  redownloadAllBtn.textContent = "Re-download all";

  batchBar.append(downloadMissingBtn, redownloadAllBtn);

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
  container.append(batchBar, searchInput, listArea, counterLine);

  let activeLoadId = 0;
  let currentCourseId = null;
  let currentRuleId = null;
  let currentModules = [];
  let existingFilesByHandle = new Map();
  let isBatchRunning = false;
  let canvasAvailable = true;

  const dropdown = createCourseDropdown(dropdownSlot, {
    placeholder: "Select a course or save rule",
    searchPlaceholder: "Search courses or save rules…",
    emptyMessage: "Open a Canvas tab to search.",
    onSelect(selection) {
      if (selection.kind === "course") {
        loadSelection(selection.id, null, { requestPermission: true });
      } else {
        loadSelection(selection.courseId, selection.id, { requestPermission: true });
      }
    }
  });

  function getActiveRule() {
    if (currentRuleId === null) return null;
    return ctx.getFilters().find((f) => f.id === currentRuleId) ?? null;
  }

  function setStatus(content, tone = "neutral", options) {
    statusBar.set(content, tone, options);
  }

  function clearStatus() {
    statusBar.clear();
  }

  function setLoading(loading) {
    refreshBtn.disabled = loading || isBatchRunning;
    dropdown.setDisabled(loading || isBatchRunning);
    refreshBtn.textContent = loading ? "Loading…" : "Refresh";
  }

  function setBatchButtonsDisabled(disabled) {
    downloadMissingBtn.disabled = disabled;
    redownloadAllBtn.disabled = disabled;
  }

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
      if (currentRuleId !== null && filter.id !== currentRuleId) continue;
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

  function getVisibleModules() {
    const activeRule = getActiveRule();
    const q = searchInput.value.trim().toLowerCase();
    const out = [];

    for (const mod of currentModules) {
      let files = mod.files;

      if (activeRule) {
        files = files.filter((file) => testFilterMatch(activeRule, file.title));
      }

      if (q && !mod.name.toLowerCase().includes(q)) {
        files = files.filter((file) => file.title.toLowerCase().includes(q));
      }

      if (files.length > 0) {
        out.push({ ...mod, files });
      }
    }

    return out;
  }

  function updateBatchBar() {
    const rule = getActiveRule();
    if (!rule) {
      batchBar.hidden = true;
      return;
    }

    batchBar.hidden = false;
    const handlesById = ctx.getHandlesById();
    const complete = isFilterComplete(rule, handlesById);
    const matchingFiles = currentModules.flatMap((m) =>
      m.files.filter((file) => testFilterMatch(rule, file.title))
    );
    const dirFiles = complete ? existingFilesByHandle.get(rule.handleId) : null;
    const missingCount = matchingFiles.filter(
      (file) => !(dirFiles && dirFiles.has(file.title))
    ).length;

    const disabled = !complete || isBatchRunning || matchingFiles.length === 0;
    redownloadAllBtn.disabled = disabled;
    downloadMissingBtn.disabled = disabled || missingCount === 0;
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

  async function runBatchDownload({ missingOnly }) {
    const rule = getActiveRule();
    if (!rule) return;

    const handlesById = ctx.getHandlesById();
    const handleRecord = rule.handleId ? handlesById.get(rule.handleId) : null;
    if (!handleRecord?.handle) {
      setStatus(`Rule "${rule.name}" has no folder assigned.`, "error");
      return;
    }

    const granted = await ensureDirPermission(handleRecord.handle);
    if (!granted) {
      setStatus(`Permission denied for "${handleRecord.name}".`, "error");
      return;
    }

    const dirFiles = (await listFilesInDir(handleRecord.handle)) ?? new Set();
    existingFilesByHandle.set(rule.handleId, dirFiles);

    const matchingFiles = currentModules.flatMap((m) =>
      m.files.filter((file) => testFilterMatch(rule, file.title) && file.url)
    );
    const targets = missingOnly
      ? matchingFiles.filter((file) => !dirFiles.has(file.title))
      : matchingFiles;

    if (targets.length === 0) {
      setStatus("No missing files to download.", "neutral");
      updateBatchBar();
      return;
    }

    if (!missingOnly) {
      const confirmed = window.confirm(
        `Re-download and overwrite ${targets.length} file${targets.length === 1 ? "" : "s"} in "${handleRecord.name}"?`
      );
      if (!confirmed) return;
    }

    isBatchRunning = true;
    setLoading(false);
    setBatchButtonsDisabled(true);

    let succeeded = 0;
    let failed = 0;

    try {
      for (let i = 0; i < targets.length; i++) {
        const file = targets[i];
        setStatus(`Downloading ${i + 1}/${targets.length}: ${file.title}…`, "neutral", {
          autoClearMs: 0,
          dismissible: false
        });
        try {
          await downloadCourseFile(file, rule, {
            handlesById,
            confirmOverwrite: false
          });
          succeeded++;
        } catch {
          failed++;
        }
      }

      await scanExistingFiles(currentCourseId);
      rerender();

      if (failed === 0) {
        const folderEm = document.createElement("em");
        folderEm.textContent = rule.name;
        setStatus(
          [`Saved ${succeeded} file${succeeded === 1 ? "" : "s"} to `, folderEm],
          "success"
        );
      } else {
        setStatus(
          `Downloaded ${succeeded}/${targets.length} files (${failed} failed).`,
          "error"
        );
      }
    } finally {
      isBatchRunning = false;
      setLoading(false);
      updateBatchBar();
    }
  }

  function renderDefaultState() {
    listArea.textContent = "";
    const box = document.createElement("div");
    box.className = "empty-state empty-state-lg";
    box.textContent = "Choose a course or save rule from the dropdown above.";
    listArea.append(box);
  }

  function renderEmptyState(label, showReload = false) {
    listArea.textContent = "";
    const box = document.createElement("div");
    box.className = "empty-state empty-state-lg";
    const text = document.createElement("span");
    text.textContent = label;
    box.append(text);

    if (showReload) {
      const reloadBtn = document.createElement("button");
      reloadBtn.type = "button";
      reloadBtn.className = "btn btn-sm";
      reloadBtn.textContent = "Reload extension";
      reloadBtn.addEventListener("click", () => {
        window.location.reload();
      });
      box.append(reloadBtn);
    }

    listArea.append(box);
  }

  function showNoCanvasTab() {
    canvasAvailable = false;
    currentCourseId = null;
    currentRuleId = null;
    currentModules = [];
    existingFilesByHandle = new Map();
    dropdown.setItems([], []);
    searchInput.value = "";
    searchInput.hidden = true;
    batchBar.hidden = true;
    counterLine.hidden = true;
    renderEmptyState("For this extension to work, a Canvas tab must be running.", true);
  }

  function rerender() {
    if (currentCourseId === null) {
      batchBar.hidden = true;
      renderDefaultState();
      counterLine.hidden = true;
      return;
    }

    updateBatchBar();

    const visibleModules = getVisibleModules();
    const totalFiles = visibleModules.reduce((sum, mod) => sum + mod.files.length, 0);
    const modCount = visibleModules.length;

    if (totalFiles === 0) {
      const hasQuery = searchInput.value.trim().length > 0;
      const label = hasQuery
        ? "No matching files."
        : currentRuleId !== null
          ? "No files match this save rule."
          : "No files in this course.";
      renderEmptyState(label);
    } else {
      renderModules(
        listArea,
        currentCourseId,
        currentRuleId,
        visibleModules,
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
  downloadMissingBtn.addEventListener("click", () => runBatchDownload({ missingOnly: true }));
  redownloadAllBtn.addEventListener("click", () => runBatchDownload({ missingOnly: false }));

  async function loadSelection(courseId, ruleId = null, { requestPermission = false } = {}) {
    const loadId = ++activeLoadId;
    currentCourseId = courseId;
    currentRuleId = ruleId;
    currentModules = [];
    existingFilesByHandle = new Map();
    searchInput.value = "";
    searchInput.hidden = false;
    listArea.textContent = "";
    counterLine.hidden = true;
    updateBatchBar();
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
    if (currentCourseId !== null) {
      await loadSelection(currentCourseId, currentRuleId, { requestPermission: true });
    }
  });

  renderDefaultState();

  return {
    refreshCoursesUI(courses, rules = ctx.getFilters()) {
      canvasAvailable = true;
      dropdown.setItems(courses, rules);
      if (dropdown.getSelected() === null) {
        currentCourseId = null;
        currentRuleId = null;
        currentModules = [];
        existingFilesByHandle = new Map();
        searchInput.value = "";
        searchInput.hidden = true;
        batchBar.hidden = true;
        renderDefaultState();
        counterLine.hidden = true;
      }
    },
    async selectCourse(courseId, { requestPermission = false } = {}) {
      dropdown.setSelected({ kind: "course", id: courseId });
      await loadSelection(courseId, null, { requestPermission });
    },
    async refreshFilterBadges() {
      if (!canvasAvailable) return;
      dropdown.setItems(ctx.getCourses(), ctx.getFilters());
      if (currentRuleId !== null && !getActiveRule()) {
        currentRuleId = null;
      }
      await scanExistingFiles(currentCourseId);
      rerender();
    },
    focusFind(initialKey = "") {
      if (currentCourseId === null) {
        dropdown.open({ initialQuery: initialKey });
        return true;
      }
      if (searchInput.hidden) return false;
      searchInput.focus();
      if (initialKey) {
        searchInput.value += initialKey;
        rerender();
      }
      return true;
    },
    setStatus,
    clearStatus,
    setLoading,
    showNoCanvasTab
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

function renderModules(
  container,
  courseId,
  ruleId,
  modules,
  filters,
  handlesById,
  existingFilesByHandle,
  onDownload
) {
  container.textContent = "";

  const explicitRule = ruleId !== null ? filters.find((f) => f.id === ruleId) ?? null : null;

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
      const matched = explicitRule
        ? isFilterComplete(explicitRule, handlesById)
          ? explicitRule
          : null
        : matchFilter(courseId, file.title, filters, handlesById);
      const baseDirName = matched
        ? handlesById.get(matched.handleId)?.name || matched.folderName || "Folder"
        : null;
      const filterLabel = matched ? matched.name : null;

      const dirFiles = matched ? existingFilesByHandle.get(matched.handleId) : null;
      const existsOnDisk = Boolean(dirFiles && dirFiles.has(file.title));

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
