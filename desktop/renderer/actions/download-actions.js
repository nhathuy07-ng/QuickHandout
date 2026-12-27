import {
  collectCourseRuleDirectories,
  filterModulesBySearchQuery,
  filterModulesForRule,
  prepareCourseModuleRows,
  prepareRuleMatchedViewData
} from "../core/courses-model.js";
import { isRuleComplete } from "../core/filter-matcher.js";
import {
  formatFileListCounter,
  getErrorMessage,
  pluralize
} from "../core/formatters.js";
import { buildDownloadDropdownGroups } from "../core/rules-model.js";
import { appState } from "../state/app-state.js";
import { renderCourseFilesView } from "../ui/course-files-view-ui.js";
import { setButtonLoading } from "../ui/dom-helpers.js";
import {
  renderDownloadEmptyFilesState,
  renderDownloadLoadingFilesState,
  renderDownloadNoSelectionState,
  updateDownloadControlsDisabled,
  updateDownloadCounter
} from "../ui/download-tab-ui.js";
import {
  renderRuleBatchBar,
  renderRuleMatchedFilesView
} from "../ui/rule-matched-files-ui.js";
import {
  renderDropdownGroups,
  setDropdownSelection
} from "../ui/searchable-dropdown-ui.js";
import {
  clearStatusBar,
  showSavedBatchStatus,
  showSavedFileStatus,
  showStatusLoading,
  showStatusText
} from "../ui/status-bar-ui.js";
import { refreshImportReviewCourseNames } from "./import-actions.js";
import { refreshMissingFoldersPopupCourseNames } from "./missing-folders-actions.js";
import {
  renderOrganizeRulesList,
  syncEditorCourseDropdown
} from "./rule-actions.js";

export function openExternalCanvasUrl(url) {
  window.qh.external.openUrl(url);
}

export async function openSavedOrganizedFile(dirPath, filename) {
  const err = await window.qh.fs.openFileInDir(dirPath, filename);
  if (err) {
    showStatusText(
      appState.ui.downloadTab.statusBar,
      `Could not open file: ${err}`,
      "error"
    );
  }
}

export function filterDownloadDropdownOptions(rawQuery = "") {
  const { dropdown } = appState.ui.downloadTab;
  const groups = buildDownloadDropdownGroups(appState.courses, appState.rules, rawQuery);
  const hasSourceItems = appState.courses.length > 0 || appState.rules.length > 0;
  renderDropdownGroups(dropdown, groups, { hasSourceItems });
}

export function syncDownloadDropdownSelection() {
  const { dropdown } = appState.ui.downloadTab;
  const { selection } = appState.download;

  if (selection?.kind === "course") {
    const course = appState.courses.find((c) => c.id === selection.id) ?? null;
    if (!course) {
      appState.download.selection = null;
      setDropdownSelection(dropdown, null, null);
    } else {
      setDropdownSelection(dropdown, selection, course.name);
    }
  } else if (selection?.kind === "rule") {
    const rule = appState.rules.find((r) => r.id === selection.id) ?? null;
    if (!rule) {
      appState.download.selection = null;
      setDropdownSelection(dropdown, null, null);
    } else {
      setDropdownSelection(dropdown, selection, rule.name);
    }
  } else {
    setDropdownSelection(dropdown, null, null);
  }

  if (dropdown.isOpen) {
    filterDownloadDropdownOptions(dropdown.searchInputEl.value);
  }
}

export async function scanCourseRuleDirectories(courseId) {
  const dirs = collectCourseRuleDirectories(courseId, appState.rules);
  const nextMap = new Map();

  await Promise.all(
    dirs.map(async (dirPath) => {
      const files = await window.qh.fs.listFiles(dirPath);
      nextMap.set(dirPath, new Set(files));
    })
  );

  appState.download.filesByDir = nextMap;
}

export async function scanSingleRuleDirectory(rule) {
  const nextMap = new Map();
  if (isRuleComplete(rule)) {
    const files = await window.qh.fs.listFiles(rule.folderPath);
    nextMap.set(rule.folderPath, new Set(files));
  }
  appState.download.filesByDir = nextMap;
}

async function rescanActiveDownloadDirectories() {
  const { selection } = appState.download;
  if (!selection) return;

  if (selection.kind === "course") {
    await scanCourseRuleDirectories(selection.id);
    return;
  }

  const activeRule = appState.rules.find((r) => r.id === selection.id) ?? null;
  await scanSingleRuleDirectory(activeRule);
}

function renderSelectedCourseFiles(courseId) {
  const downloadUi = appState.ui.downloadTab;
  const visibleModules = filterModulesBySearchQuery(
    appState.download.modules,
    appState.download.searchQuery
  );
  const prepared = prepareCourseModuleRows(
    courseId,
    visibleModules,
    appState.rules,
    appState.download.filesByDir
  );

  if (prepared.totalFiles === 0) {
    const hasQuery = appState.download.searchQuery.trim().length > 0;
    const label = hasQuery ? "No matching files." : "No files in this course.";
    renderDownloadEmptyFilesState(downloadUi, label, { hideBatchBar: true });
  } else {
    renderCourseFilesView(downloadUi.listAreaEl, downloadUi.batchBarEl, prepared.modules);
  }

  updateDownloadCounter(
    downloadUi,
    formatFileListCounter(prepared.totalFiles, prepared.modules.length)
  );
}

function renderSelectedRuleMatchedFiles(rule) {
  const downloadUi = appState.ui.downloadTab;
  const ruleModules = filterModulesForRule(appState.download.modules, rule);
  const visibleModules = filterModulesBySearchQuery(
    ruleModules,
    appState.download.searchQuery
  );
  const viewData = prepareRuleMatchedViewData(
    rule,
    visibleModules,
    appState.download.filesByDir
  );

  if (viewData.totalFiles === 0) {
    const hasQuery = appState.download.searchQuery.trim().length > 0;
    const label = hasQuery ? "No matching files." : "No files match this save rule.";
    if (ruleModules.length > 0) {
      renderRuleBatchBar(
        downloadUi.batchBarEl,
        rule,
        viewData,
        appState.download.isBatchRunning
      );
      renderDownloadEmptyFilesState(downloadUi, label, { hideBatchBar: false });
    } else {
      renderDownloadEmptyFilesState(downloadUi, label, { hideBatchBar: true });
    }
  } else {
    renderRuleMatchedFilesView(
      downloadUi.listAreaEl,
      downloadUi.batchBarEl,
      rule,
      viewData,
      appState.download.isBatchRunning
    );
  }

  updateDownloadCounter(
    downloadUi,
    formatFileListCounter(viewData.totalFiles, viewData.modules.length)
  );
}

export function renderActiveDownloadView() {
  const downloadUi = appState.ui.downloadTab;
  const { selection } = appState.download;

  if (!selection) {
    renderDownloadNoSelectionState(downloadUi);
    return;
  }

  if (selection.kind === "course") {
    renderSelectedCourseFiles(selection.id);
    return;
  }

  const rule = appState.rules.find((r) => r.id === selection.id) ?? null;
  if (!rule) {
    appState.download.selection = null;
    renderDownloadNoSelectionState(downloadUi);
    return;
  }

  renderSelectedRuleMatchedFiles(rule);
}

export async function selectCourseForDownload(courseId) {
  const downloadUi = appState.ui.downloadTab;
  const loadId = ++appState.download.activeLoadId;

  appState.download.selection = { kind: "course", id: courseId };
  appState.download.modules = [];
  appState.download.filesByDir = new Map();
  appState.download.searchQuery = "";

  syncDownloadDropdownSelection();
  renderDownloadLoadingFilesState(downloadUi);
  showStatusLoading(downloadUi.statusBar, "Loading files…");

  try {
    const [modules] = await Promise.all([
      window.qh.canvas.getCourseFileModules(courseId),
      scanCourseRuleDirectories(courseId)
    ]);
    if (loadId !== appState.download.activeLoadId) return;

    appState.download.modules = modules;
    renderSelectedCourseFiles(courseId);
    clearStatusBar(downloadUi.statusBar);
  } catch (err) {
    if (loadId !== appState.download.activeLoadId) return;
    showStatusText(downloadUi.statusBar, getErrorMessage(err), "error");
  }
}

export async function selectRuleForDownload(ruleId) {
  const rule = appState.rules.find((r) => r.id === ruleId) ?? null;
  if (!rule) return;

  const downloadUi = appState.ui.downloadTab;
  const loadId = ++appState.download.activeLoadId;

  appState.download.selection = { kind: "rule", id: rule.id, courseId: rule.courseId };
  appState.download.modules = [];
  appState.download.filesByDir = new Map();
  appState.download.searchQuery = "";

  syncDownloadDropdownSelection();
  renderDownloadLoadingFilesState(downloadUi);
  showStatusLoading(downloadUi.statusBar, "Loading files…");

  try {
    const [modules] = await Promise.all([
      window.qh.canvas.getCourseFileModules(rule.courseId),
      scanSingleRuleDirectory(rule)
    ]);
    if (loadId !== appState.download.activeLoadId) return;

    appState.download.modules = modules;
    renderSelectedRuleMatchedFiles(rule);
    clearStatusBar(downloadUi.statusBar);
  } catch (err) {
    if (loadId !== appState.download.activeLoadId) return;
    showStatusText(downloadUi.statusBar, getErrorMessage(err), "error");
  }
}

export function updateDownloadSearchQuery(nextQuery) {
  appState.download.searchQuery = nextQuery;
  renderActiveDownloadView();
}

export async function downloadUnorganizedFile(file, btnEl) {
  const { statusBar } = appState.ui.downloadTab;
  setButtonLoading(btnEl, true);
  showStatusLoading(statusBar, `Downloading ${file.title}…`);

  try {
    const res = await window.qh.fs.downloadDefault({
      fileApiUrl: file.url,
      title: file.title
    });
    showStatusText(statusBar, `Downloaded: ${res.filename}`, "success");
  } catch (err) {
    showStatusText(statusBar, getErrorMessage(err), "error");
  } finally {
    setButtonLoading(btnEl, false);
  }
}

export async function downloadFileWithRule(file, rule, btnEl) {
  if (!isRuleComplete(rule)) {
    await downloadUnorganizedFile(file, btnEl);
    return;
  }

  const { statusBar } = appState.ui.downloadTab;
  setButtonLoading(btnEl, true);
  showStatusLoading(statusBar, `Downloading ${file.title}…`);

  try {
    const res = await window.qh.fs.downloadToDir({
      fileApiUrl: file.url,
      title: file.title,
      dirPath: rule.folderPath
    });
    showSavedFileStatus(statusBar, res.filename, rule.name);
    await rescanActiveDownloadDirectories();
    renderActiveDownloadView();
  } catch (err) {
    showStatusText(statusBar, getErrorMessage(err), "error");
  } finally {
    setButtonLoading(btnEl, false);
  }
}

export async function redownloadFileWithRule(file, rule, btnEl) {
  const { statusBar } = appState.ui.downloadTab;
  const targetLabel = rule.folderName || rule.folderPath;
  const confirmed = window.confirm(`Overwrite "${file.title}" in "${targetLabel}"?`);
  if (!confirmed) {
    showStatusText(statusBar, `Skipped: ${file.title}`, "neutral");
    return;
  }

  setButtonLoading(btnEl, true);
  showStatusLoading(statusBar, `Re-downloading ${file.title}…`);

  try {
    const res = await window.qh.fs.downloadToDir({
      fileApiUrl: file.url,
      title: file.title,
      dirPath: rule.folderPath
    });
    showSavedFileStatus(statusBar, res.filename, rule.name);
    await rescanActiveDownloadDirectories();
    renderActiveDownloadView();
  } catch (err) {
    showStatusText(statusBar, getErrorMessage(err), "error");
  } finally {
    setButtonLoading(btnEl, false);
  }
}

async function runRuleBatchDownload(rule, files) {
  const downloadUi = appState.ui.downloadTab;
  appState.download.isBatchRunning = true;
  updateDownloadControlsDisabled(downloadUi, appState.download);
  renderActiveDownloadView();

  let succeeded = 0;
  let failed = 0;

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      showStatusLoading(
        downloadUi.statusBar,
        `Downloading ${i + 1}/${files.length}: ${file.title}…`
      );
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

    await scanSingleRuleDirectory(rule);
    if (failed === 0) {
      showSavedBatchStatus(
        downloadUi.statusBar,
        pluralize(succeeded, "file"),
        rule.name
      );
    } else {
      showStatusText(
        downloadUi.statusBar,
        `Downloaded ${succeeded}/${files.length} files (${failed} failed).`,
        "error"
      );
    }
  } finally {
    appState.download.isBatchRunning = false;
    updateDownloadControlsDisabled(downloadUi, appState.download);
    renderActiveDownloadView();
  }
}

export async function downloadMissingFilesWithRule(rule, missingFiles) {
  if (!isRuleComplete(rule) || missingFiles.length === 0) return;
  await runRuleBatchDownload(rule, missingFiles);
}

export async function redownloadAllFilesWithRule(rule, allFiles) {
  if (!isRuleComplete(rule) || allFiles.length === 0) return;
  const targetLabel = rule.folderName || rule.folderPath;
  const confirmed = window.confirm(
    `Re-download and overwrite ${pluralize(allFiles.length, "file")} in "${targetLabel}"?`
  );
  if (!confirmed) return;

  await runRuleBatchDownload(rule, allFiles);
}

export async function syncDownloadTabAfterRuleChange() {
  syncDownloadDropdownSelection();
  if (!appState.download.selection) {
    appState.download.modules = [];
    appState.download.filesByDir = new Map();
    renderActiveDownloadView();
    return;
  }

  await rescanActiveDownloadDirectories();
  renderActiveDownloadView();
}

export async function refreshCoursesAndSelection() {
  const downloadUi = appState.ui.downloadTab;
  appState.download.isLoadingCourses = true;
  updateDownloadControlsDisabled(downloadUi, appState.download);
  showStatusLoading(downloadUi.statusBar, "Loading courses…");

  let loadedCourses = false;
  try {
    appState.courses = await window.qh.canvas.getCourses();
    loadedCourses = true;
    syncDownloadDropdownSelection();
    if (!appState.download.selection) {
      appState.download.modules = [];
      appState.download.filesByDir = new Map();
      renderActiveDownloadView();
    }
    renderOrganizeRulesList();
    syncEditorCourseDropdown();
    refreshImportReviewCourseNames();
    refreshMissingFoldersPopupCourseNames();
    clearStatusBar(downloadUi.statusBar);
  } catch (err) {
    showStatusText(downloadUi.statusBar, getErrorMessage(err), "error");
  } finally {
    appState.download.isLoadingCourses = false;
    updateDownloadControlsDisabled(downloadUi, appState.download);
  }

  if (!loadedCourses || !appState.download.selection) return;

  if (appState.download.selection.kind === "course") {
    await selectCourseForDownload(appState.download.selection.id);
  } else if (appState.download.selection.kind === "rule") {
    await selectRuleForDownload(appState.download.selection.id);
  }
}
