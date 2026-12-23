import { isRuleComplete, testFilterMatch } from "../core/filter-matcher.js";
import { createCourseDropdown } from "../ui/course-dropdown.js";
import { createStatusBar } from "../ui/status-bar.js";
import { renderCourseFileView } from "./course-file-view.js";
import { renderRuleFileView } from "./rule-file-view.js";

/**
 * Thin coordinator for the Download tab: owns toolbar, dropdown, Refresh,
 * search bar, and status bar, delegating list rendering to course-file-view.js
 * or rule-file-view.js depending on the active selection.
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

  const signOutBtn = document.createElement("button");
  signOutBtn.type = "button";
  signOutBtn.className = "btn";
  signOutBtn.textContent = "Sign out";
  signOutBtn.addEventListener("click", () => ctx.onSignOut());

  toolbar.append(dropdownSlot, refreshBtn, signOutBtn);

  const batchBar = document.createElement("div");
  batchBar.className = "batch-bar";
  batchBar.hidden = true;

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
  let selection = null; // { kind: "course", id } | { kind: "rule", id, courseId } | null
  let currentModules = [];
  let filesByDir = new Map();
  let isBatchRunning = false;

  const dropdown = createCourseDropdown(dropdownSlot, {
    placeholder: "Select a course or save rule",
    searchPlaceholder: "Search courses or save rules…",
    emptyMessage: "No courses or rules loaded.",
    onSelect(next) {
      loadSelection(next);
    }
  });

  function setLoading(loading) {
    refreshBtn.disabled = loading || isBatchRunning;
    dropdown.setDisabled(loading || isBatchRunning);
    refreshBtn.textContent = loading ? "Loading…" : "Refresh";
  }

  function joinPath(dirPath, filename) {
    const sep = dirPath.includes("\\") && !dirPath.includes("/") ? "\\" : "/";
    return dirPath.endsWith(sep) ? `${dirPath}${filename}` : `${dirPath}${sep}${filename}`;
  }

  async function scanDirectories(courseId, activeRule) {
    const next = new Map();
    const dirs = new Set();

    if (activeRule) {
      if (isRuleComplete(activeRule)) dirs.add(activeRule.folderPath);
    } else {
      for (const rule of ctx.getRules()) {
        if (rule.courseId === courseId && isRuleComplete(rule)) {
          dirs.add(rule.folderPath);
        }
      }
    }

    await Promise.all(
      [...dirs].map(async (dirPath) => {
        const files = await window.qh.fs.listFiles(dirPath);
        next.set(dirPath, new Set(files));
      })
    );
    filesByDir = next;
  }

  function filterModules(activeRule) {
    const q = searchInput.value.trim().toLowerCase();
    const out = [];

    for (const mod of currentModules) {
      let files = activeRule
        ? mod.files.filter((file) => testFilterMatch(activeRule, file.title))
        : mod.files;

      if (q && !mod.name.toLowerCase().includes(q)) {
        files = files.filter((file) => file.title.toLowerCase().includes(q));
      }

      if (files.length > 0) {
        out.push({ ...mod, files });
      }
    }

    return out;
  }

  function renderEmptyState(label) {
    listArea.textContent = "";
    const box = document.createElement("div");
    box.className = "empty-state empty-state-lg";
    box.textContent = label;
    listArea.append(box);
  }

  async function handleOpenFile(dirPath, filename) {
    const err = await window.qh.fs.openFile(joinPath(dirPath, filename));
    if (err) {
      statusBar.set(`Could not open file: ${err}`, "error");
    }
  }

  async function handleDownloadFile(file, rule, { confirmOverwrite = false } = {}) {
    if (rule && confirmOverwrite) {
      const ok = window.confirm(`Overwrite "${file.title}" in "${rule.folderName || rule.folderPath}"?`);
      if (!ok) {
        statusBar.set(`Skipped: ${file.title}`, "neutral");
        return;
      }
    }

    statusBar.set(`${confirmOverwrite ? "Re-downloading" : "Downloading"} ${file.title}…`, "neutral", {
      autoClearMs: 0,
      dismissible: false
    });

    try {
      if (rule && isRuleComplete(rule)) {
        const res = await window.qh.fs.downloadToDir({
          fileApiUrl: file.url,
          title: file.title,
          dirPath: rule.folderPath
        });
        const fileEm = document.createElement("em");
        fileEm.textContent = res.filename;
        const folderEm = document.createElement("em");
        folderEm.textContent = rule.name;
        statusBar.set(["Saved ", fileEm, " to ", folderEm], "success");
        await scanDirectories(
          selection?.kind === "rule" ? selection.courseId : selection?.id,
          selection?.kind === "rule" ? rule : null
        );
        rerender();
      } else {
        const res = await window.qh.fs.downloadDefault({
          fileApiUrl: file.url,
          title: file.title
        });
        statusBar.set(`Downloaded: ${res.filename}`, "success");
      }
    } catch (err) {
      statusBar.set(err instanceof Error ? err.message : String(err), "error");
    }
  }

  async function handleBatchDownload(rule, targets, { confirmOverwrite }) {
    if (targets.length === 0) return;

    if (confirmOverwrite) {
      const ok = window.confirm(
        `Re-download and overwrite ${targets.length} file${targets.length === 1 ? "" : "s"} in "${rule.folderName || rule.folderPath}"?`
      );
      if (!ok) return;
    }

    isBatchRunning = true;
    setLoading(false);
    rerender();

    let succeeded = 0;
    let failed = 0;

    try {
      for (let i = 0; i < targets.length; i++) {
        const file = targets[i];
        statusBar.set(`Downloading ${i + 1}/${targets.length}: ${file.title}…`, "neutral", {
          autoClearMs: 0,
          dismissible: false
        });
        try {
          await window.qh.fs.downloadToDir({
            fileApiUrl: file.url,
            title: file.title,
            dirPath: rule.folderPath
          });
          succeeded++;
        } catch {
          failed++;
        }
      }

      await scanDirectories(rule.courseId, rule);
      if (failed === 0) {
        const folderEm = document.createElement("em");
        folderEm.textContent = rule.name;
        statusBar.set(
          [`Saved ${succeeded} file${succeeded === 1 ? "" : "s"} to `, folderEm],
          "success"
        );
      } else {
        statusBar.set(`Downloaded ${succeeded}/${targets.length} files (${failed} failed).`, "error");
      }
    } finally {
      isBatchRunning = false;
      setLoading(false);
      rerender();
    }
  }

  function rerender() {
    if (!selection) {
      batchBar.hidden = true;
      searchInput.hidden = true;
      counterLine.hidden = true;
      renderEmptyState("Choose a course or save rule from the dropdown above.");
      return;
    }

    const activeRule =
      selection.kind === "rule"
        ? ctx.getRules().find((r) => r.id === selection.id) ?? null
        : null;

    const visibleModules = filterModules(activeRule);
    const totalFiles = visibleModules.reduce((sum, mod) => sum + mod.files.length, 0);
    const modCount = visibleModules.length;

    const callbacks = {
      onOpenFile: handleOpenFile,
      onDownloadFile: handleDownloadFile,
      onBatchDownload: handleBatchDownload
    };

    if (totalFiles === 0) {
      const hasQuery = searchInput.value.trim().length > 0;
      const label = hasQuery
        ? "No matching files."
        : activeRule
          ? "No files match this save rule."
          : "No files in this course.";
      if (!activeRule) batchBar.hidden = true;
      renderEmptyState(label);
    } else if (activeRule) {
      renderRuleFileView(
        listArea,
        batchBar,
        { rule: activeRule, modules: visibleModules, filesByDir, isBatchRunning },
        callbacks
      );
    } else {
      batchBar.hidden = true;
      renderCourseFileView(
        listArea,
        { courseId: selection.id, modules: visibleModules, rules: ctx.getRules(), filesByDir },
        callbacks
      );
    }

    counterLine.textContent = `${totalFiles} file${totalFiles === 1 ? "" : "s"} (${modCount} module${modCount === 1 ? "" : "s"})`;
    counterLine.hidden = false;
  }

  async function loadSelection(next) {
    const loadId = ++activeLoadId;
    selection = next;
    currentModules = [];
    filesByDir = new Map();
    searchInput.value = "";
    searchInput.hidden = false;
    batchBar.hidden = true;
    counterLine.hidden = true;
    listArea.textContent = "";
    statusBar.set("Loading files…", "neutral", { autoClearMs: 0, dismissible: false });

    const courseId = next.kind === "rule" ? next.courseId : next.id;
    const activeRule =
      next.kind === "rule" ? ctx.getRules().find((r) => r.id === next.id) ?? null : null;

    try {
      const [modules] = await Promise.all([
        window.qh.canvas.getCourseFileModules(courseId),
        scanDirectories(courseId, activeRule)
      ]);
      if (loadId !== activeLoadId) return;

      currentModules = modules;
      rerender();
      statusBar.clear();
    } catch (err) {
      if (loadId !== activeLoadId) return;
      statusBar.set(err instanceof Error ? err.message : String(err), "error");
    }
  }

  searchInput.addEventListener("input", rerender);
  refreshBtn.addEventListener("click", async () => {
    await ctx.refreshCourses();
    if (selection) {
      await loadSelection(selection);
    }
  });

  rerender();

  return {
    refreshItems(courses, rules) {
      dropdown.setItems(courses, rules);
      if (!dropdown.getSelected()) {
        selection = null;
        currentModules = [];
        filesByDir = new Map();
        rerender();
      }
    },
    async refreshRules() {
      dropdown.setItems(ctx.getCourses(), ctx.getRules());
      if (selection?.kind === "rule" && !ctx.getRules().some((r) => r.id === selection.id)) {
        selection = null;
        dropdown.setSelected(null);
      }
      if (selection) {
        const courseId = selection.kind === "rule" ? selection.courseId : selection.id;
        const activeRule =
          selection.kind === "rule"
            ? ctx.getRules().find((r) => r.id === selection.id) ?? null
            : null;
        await scanDirectories(courseId, activeRule);
      }
      rerender();
    },
    focusFind(initialKey = "") {
      if (!selection) {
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
    setStatus: statusBar.set,
    clearStatus: statusBar.clear,
    setLoading
  };
}

