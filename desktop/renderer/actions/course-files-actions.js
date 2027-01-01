import {
  collectCourseRuleDirectories,
  filterCoursesByQuery,
  filterModulesBySearchQuery,
  filterModulesForRule,
  formatCourseName
} from "../core/courses-model.js";
import {
  isRuleComplete,
  listRulesMatchingCourseFile
} from "../core/filter-matcher.js";
import {
  formatFileListCounter,
  formatRulePopoverOptionLabel,
  getErrorMessage,
  pluralize
} from "../core/formatters.js";
import { listSaveRulesForDropdown } from "../core/rules-model.js";
import { appState } from "../state/app-state.js";
import { createCourseFileSectionElement } from "../ui/course-files-view-ui.js";
import { buildEmphasisElement, setButtonLoading } from "../ui/dom-helpers.js";
import {
  addSectionsToCourseFilesList,
  renderCourseFilesLoadingState,
  renderCourseFilesNoSelectionState,
  updateCourseFilesControlsDisabled
} from "../ui/course-files-tab-ui.js";
import {
  closeRuleActionPopover,
  createRulePopoverOptionElement,
  openRuleActionPopover
} from "../ui/rule-action-popover-ui.js";
import {
  createRuleMatchedFileSectionElement,
  renderRuleBatchBar
} from "../ui/rule-matched-files-ui.js";
import {
  addSectionsToDropdown,
  createDropdownSection,
  setDropdownSelection
} from "../ui/searchable-dropdown-ui.js";
import { spawnError, spawnSuccess, spawnWarn } from "../ui/toast-ui.js";
import {
  abortActiveBatchImmediately,
  executeStagedBatchDownload,
  promptCancelActiveBatch
} from "./batch-download-actions.js";
import {
  renderActiveDownloadsView,
  syncDownloadsDropdownSelection
} from "./downloads-actions.js";
import { refreshImportReviewCourseNames } from "./import-actions.js";
import { runLocalFileAction } from "./local-file-actions.js";
import { refreshMissingFoldersPopupCourseNames } from "./missing-folders-actions.js";
import {
  renderOrganizeRulesList,
  syncEditorCourseDropdown
} from "./rule-actions.js";

let nextBatchId = 0;
let isFocusRescanning = false;

function computeRuleMissingFiles(rule) {
  if (!rule) return [];
  const ruleModules = filterModulesForRule(appState.courseFiles.modules, rule);
  const visibleModules = filterModulesBySearchQuery(
    ruleModules,
    appState.courseFiles.searchQuery
  );
  const dirFiles = isRuleComplete(rule)
    ? appState.courseFiles.filesByDir.get(rule.folderPath)
    : null;
  const missing = [];
  for (const mod of visibleModules) {
    for (const file of mod.files) {
      if (!dirFiles || !dirFiles.has(file.title)) {
        missing.push(file);
      }
    }
  }
  return missing;
}

function updateRuleMissingFiles(rule) {
  appState.courseFiles.missingFiles = computeRuleMissingFiles(rule);
}

function syncCourseFilesControlsDisabled() {
  updateCourseFilesControlsDisabled(appState.ui.courseFilesTab, {
    isLoadingCourses: appState.courseFiles.isLoadingCourses,
    isBatchRunning: Boolean(appState.courseFiles.batch)
  });
}

function updateActiveRuleBatchBar(rule, batch) {
  const courseFilesUi = appState.ui.courseFilesTab;
  if (!courseFilesUi) return;
  if (appState.courseFiles.currentRule?.id !== rule.id) return;
  renderRuleBatchBar(
    courseFilesUi.batchBarEl,
    rule,
    { isComplete: true, allFiles: [], missingFiles: [] },
    batch
  );
}

export function openExternalCanvasUrl(url) {
  window.qh.external.openUrl(url);
}

async function rescanAndRenderCourseFiles() {
  await rescanActiveDownloadDirectories();
  renderActiveCourseFilesView();
}

export async function openSavedOrganizedFile(dirPath, filename) {
  await runLocalFileAction({
    dirPath,
    filename,
    mode: "open",
    onMissing: rescanAndRenderCourseFiles
  });
}

export async function showSavedOrganizedFileInFolder(dirPath, filename) {
  await runLocalFileAction({
    dirPath,
    filename,
    mode: "showInFolder",
    onMissing: rescanAndRenderCourseFiles
  });
}

export function filterCourseFilesDropdownOptions(rawQuery = "") {
  const { dropdown } = appState.ui.courseFilesTab;
  const matchingCourses = filterCoursesByQuery(appState.courses, rawQuery);
  const ruleSpecs = listSaveRulesForDropdown(
    appState.rules,
    appState.courses,
    rawQuery,
    appState.courseNamesById
  );

  const sections = [
    createDropdownSection(
      dropdown,
      "Courses",
      matchingCourses.map((course) => ({
        value: { kind: "course", id: course.id },
        label: course.name,
        sublabel: course.course_code || ""
      }))
    ),
    createDropdownSection(dropdown, "Save rules", ruleSpecs)
  ];

  const hasSourceItems = appState.courses.length > 0 || appState.rules.length > 0;
  addSectionsToDropdown(dropdown, sections, { hasSourceItems });
}

export function syncCourseFilesDropdownSelection() {
  const { dropdown } = appState.ui.courseFilesTab;
  const { selection } = appState.courseFiles;

  if (selection?.kind === "course") {
    appState.courseFiles.currentRule = undefined;
    const course = appState.courses.find((c) => c.id === selection.id) ?? null;
    if (!course) {
      appState.courseFiles.selection = null;
      setDropdownSelection(dropdown, null, null);
    } else {
      setDropdownSelection(dropdown, selection, course.name);
    }
  } else if (selection?.kind === "rule") {
    const rule = appState.rules.find((r) => r.id === selection.id) ?? null;
    if (!rule) {
      appState.courseFiles.selection = null;
      appState.courseFiles.currentRule = undefined;
      setDropdownSelection(dropdown, null, null);
    } else {
      appState.courseFiles.currentRule = rule;
      setDropdownSelection(dropdown, selection, rule.name);
    }
  } else {
    appState.courseFiles.currentRule = undefined;
    setDropdownSelection(dropdown, null, null);
  }

  if (dropdown.isOpen) {
    filterCourseFilesDropdownOptions(dropdown.searchInputEl.value);
  }
}

async function scanCourseRuleDirectories(courseId) {
  const dirs = collectCourseRuleDirectories(courseId, appState.rules);
  const targetMap = appState.courseFiles.filesByDir;

  await Promise.all(
    dirs.map(async (dirPath) => {
      const files = await window.qh.fs.listFiles(dirPath);
      targetMap.set(dirPath, new Set(files));
    })
  );
}

async function scanUnorganizedDownloadDirectory() {
  const targetMap = appState.courseFiles.filesByDir;
  const { dirPath, files } = await window.qh.fs.scanDefaultDownloads();
  appState.courseFiles.defaultDownloadsDir = dirPath;
  targetMap.set(dirPath, new Set(files));
}

async function scanSingleRuleDirectory(rule) {
  const nextMap = new Map();
  if (isRuleComplete(rule)) {
    const files = await window.qh.fs.listFiles(rule.folderPath);
    nextMap.set(rule.folderPath, new Set(files));
  }
  appState.courseFiles.filesByDir = nextMap;
  updateRuleMissingFiles(rule);
}

async function rescanActiveDownloadDirectories() {
  const { selection, currentRule } = appState.courseFiles;
  if (!selection) {
    appState.courseFiles.missingFiles = [];
    return;
  }

  if (currentRule === undefined) {
    appState.courseFiles.filesByDir = new Map();
    appState.courseFiles.missingFiles = [];
    await Promise.all([
      scanCourseRuleDirectories(selection.id),
      scanUnorganizedDownloadDirectory()
    ]);
  } else {
    await scanSingleRuleDirectory(currentRule);
  }
}

export async function rescanCourseFilesOnWindowFocus() {
  if (
    isFocusRescanning ||
    !appState.auth.signedIn ||
    !appState.courseFiles.selection ||
    appState.courseFiles.isLoadingCourses ||
    appState.courseFiles.batch
  ) {
    return;
  }

  isFocusRescanning = true;
  try {
    await rescanAndRenderCourseFiles();
  } finally {
    isFocusRescanning = false;
  }
}

function renderSelectedCourseFiles(courseId) {
  const courseFilesUi = appState.ui.courseFilesTab;
  const visibleModules = filterModulesBySearchQuery(
    appState.courseFiles.modules,
    appState.courseFiles.searchQuery
  );

  let totalFiles = 0;
  const sectionEls = visibleModules.map((mod) => {
    const rowEntries = mod.files.map((file) => {
      const matchingRules = listRulesMatchingCourseFile(courseId, file.title, appState.rules);
      const ruleEntries = matchingRules.map((rule) => {
        const dirFiles = appState.courseFiles.filesByDir.get(rule.folderPath);
        const existsOnDisk = Boolean(dirFiles && dirFiles.has(file.title));
        return {
          rule,
          existsOnDisk,
          popoverLabel: formatRulePopoverOptionLabel(rule),
          folderPath: rule.folderPath
        };
      });

      const defaultDirFiles = appState.courseFiles.defaultDownloadsDir
        ? appState.courseFiles.filesByDir.get(appState.courseFiles.defaultDownloadsDir)
        : null;
      const hasAnyOnDisk =
        ruleEntries.length > 0
          ? ruleEntries.some((entry) => entry.existsOnDisk)
          : Boolean(defaultDirFiles && defaultDirFiles.has(file.title));
      const allExistOnDisk =
        ruleEntries.length > 0 && ruleEntries.every((entry) => entry.existsOnDisk);
      const destinationText = matchingRules.map((rule) => rule.name).join(", ");
      const destinationTitle =
        matchingRules.length === 1
          ? `Folder: ${matchingRules[0].folderPath}`
          : matchingRules.map((rule) => `${rule.name}: ${rule.folderPath}`).join("\n");

      return {
        file,
        ruleEntries,
        hasAnyOnDisk,
        allExistOnDisk,
        destinationText,
        destinationTitle
      };
    });
    totalFiles += rowEntries.length;
    return createCourseFileSectionElement(mod.name, rowEntries);
  });

  const hasQuery = appState.courseFiles.searchQuery.trim().length > 0;
  const emptyMessage = hasQuery ? "No matching files." : "No files in this course.";
  addSectionsToCourseFilesList(courseFilesUi, sectionEls, {
    emptyMessage,
    counterText: formatFileListCounter(totalFiles, visibleModules.length),
    hideBatchBar: true
  });
}

function renderSelectedRuleMatchedFiles(rule) {
  const courseFilesUi = appState.ui.courseFilesTab;
  const ruleModules = filterModulesForRule(appState.courseFiles.modules, rule);
  const visibleModules = filterModulesBySearchQuery(
    ruleModules,
    appState.courseFiles.searchQuery
  );

  const isComplete = isRuleComplete(rule);
  const dirFiles = isComplete ? appState.courseFiles.filesByDir.get(rule.folderPath) : null;
  const allFiles = [];
  const missingFiles = [];

  const sectionEls = visibleModules.map((mod) => {
    const rowEntries = mod.files.map((file) => {
      const existsOnDisk = Boolean(dirFiles && dirFiles.has(file.title));
      allFiles.push(file);
      if (!existsOnDisk) {
        missingFiles.push(file);
      }
      return { file, existsOnDisk };
    });
    return createRuleMatchedFileSectionElement(mod.name, rule, isComplete, rowEntries);
  });

  appState.courseFiles.missingFiles = missingFiles;

  if (ruleModules.length > 0) {
    renderRuleBatchBar(
      courseFilesUi.batchBarEl,
      rule,
      { isComplete, allFiles, missingFiles },
      appState.courseFiles.batch
    );
  }

  const hasQuery = appState.courseFiles.searchQuery.trim().length > 0;
  const emptyMessage = hasQuery ? "No matching files." : "No files match this save rule.";
  addSectionsToCourseFilesList(courseFilesUi, sectionEls, {
    emptyMessage,
    counterText: formatFileListCounter(allFiles.length, visibleModules.length),
    hideBatchBar: ruleModules.length === 0
  });
}

export function renderActiveCourseFilesView() {
  const courseFilesUi = appState.ui.courseFilesTab;
  const { selection } = appState.courseFiles;

  if (!selection) {
    appState.courseFiles.currentRule = undefined;
    appState.courseFiles.missingFiles = [];
    renderCourseFilesNoSelectionState(courseFilesUi);
    return;
  }

  if (appState.courseFiles.currentRule === undefined && selection.kind === "course") {
    appState.courseFiles.missingFiles = [];
    renderSelectedCourseFiles(selection.id);
    return;
  }

  const rule = appState.rules.find((r) => r.id === selection.id) ?? null;
  if (!rule) {
    appState.courseFiles.selection = null;
    appState.courseFiles.currentRule = undefined;
    appState.courseFiles.missingFiles = [];
    renderCourseFilesNoSelectionState(courseFilesUi);
    return;
  }

  appState.courseFiles.currentRule = rule;
  renderSelectedRuleMatchedFiles(rule);
}

export async function selectCourseForCourseFiles(courseId) {
  const courseFilesUi = appState.ui.courseFilesTab;
  const loadId = ++appState.courseFiles.activeLoadId;

  appState.courseFiles.selection = { kind: "course", id: courseId };
  appState.courseFiles.currentRule = undefined;
  appState.courseFiles.modules = [];
  appState.courseFiles.filesByDir = new Map();
  appState.courseFiles.missingFiles = [];
  appState.courseFiles.searchQuery = "";

  syncCourseFilesDropdownSelection();
  renderCourseFilesLoadingState(courseFilesUi, "Loading files…");

  try {
    const [modules] = await Promise.all([
      window.qh.canvas.getCourseFileModules(courseId),
      scanCourseRuleDirectories(courseId),
      scanUnorganizedDownloadDirectory()
    ]);
    if (loadId !== appState.courseFiles.activeLoadId) return;

    appState.courseFiles.modules = modules;
    renderSelectedCourseFiles(courseId);
  } catch (err) {
    if (loadId !== appState.courseFiles.activeLoadId) return;
    renderSelectedCourseFiles(courseId);
    spawnError(getErrorMessage(err));
  }
}

export async function selectRuleForCourseFiles(ruleId) {
  const rule = appState.rules.find((r) => r.id === ruleId) ?? null;
  if (!rule) return;

  const courseFilesUi = appState.ui.courseFilesTab;
  const loadId = ++appState.courseFiles.activeLoadId;

  appState.courseFiles.selection = { kind: "rule", id: rule.id, courseId: rule.courseId };
  appState.courseFiles.currentRule = rule;
  appState.courseFiles.modules = [];
  appState.courseFiles.filesByDir = new Map();
  appState.courseFiles.missingFiles = [];
  appState.courseFiles.searchQuery = "";

  syncCourseFilesDropdownSelection();
  renderCourseFilesLoadingState(courseFilesUi, "Loading files…");

  try {
    const [modules] = await Promise.all([
      window.qh.canvas.getCourseFileModules(rule.courseId),
      scanSingleRuleDirectory(rule)
    ]);
    if (loadId !== appState.courseFiles.activeLoadId) return;

    appState.courseFiles.modules = modules;
    renderSelectedRuleMatchedFiles(rule);
  } catch (err) {
    if (loadId !== appState.courseFiles.activeLoadId) return;
    renderSelectedRuleMatchedFiles(rule);
    spawnError(getErrorMessage(err));
  }
}

export function updateCourseFilesSearchQuery(nextQuery) {
  appState.courseFiles.searchQuery = nextQuery;
  renderActiveCourseFilesView();
}

export async function loadCachedCourseNames() {
  const cached = await window.qh.store.getCourseNameCache();
  appState.courseNamesById =
    cached && typeof cached === "object" && !Array.isArray(cached) ? { ...cached } : {};
}

async function saveCourseNameCacheFromState() {
  const nextCache = { ...appState.courseNamesById };
  for (const course of appState.courses) {
    if (course && typeof course.id === "number" && typeof course.name === "string") {
      nextCache[String(course.id)] = course.name;
    }
  }
  appState.courseNamesById = nextCache;
  await window.qh.store.saveCourseNameCache(nextCache);
}

export async function downloadUnorganizedFile(file, btnEl) {
  setButtonLoading(btnEl, true);

  const selection = appState.courseFiles.selection;
  const courseId =
    selection?.kind === "course"
      ? selection.id
      : selection?.kind === "rule"
        ? selection.courseId
        : null;
  const courseName =
    courseId !== null ? formatCourseName(courseId, appState.courses, appState.courseNamesById) : "";
  const parentModule = appState.courseFiles.modules.find((mod) =>
    mod.files.some((f) => f.id === file.id || (f.url && f.url === file.url))
  );
  const moduleName = parentModule?.name ?? "";

  try {
    const res = await window.qh.fs.downloadDefault({
      fileApiUrl: file.url,
      title: file.title,
      courseId,
      courseName,
      moduleName
    });
    spawnSuccess(`Downloaded: ${res.filename}`);
    if (appState.courseFiles.currentRule === undefined && appState.courseFiles.selection) {
      await scanUnorganizedDownloadDirectory();
      renderActiveCourseFilesView();
    }
  } catch (err) {
    spawnError(getErrorMessage(err));
  } finally {
    setButtonLoading(btnEl, false);
  }
}

export async function downloadFileWithRule(file, rule, btnEl) {
  if (!isRuleComplete(rule)) {
    await downloadUnorganizedFile(file, btnEl);
    return;
  }

  setButtonLoading(btnEl, true);

  try {
    const res = await window.qh.fs.downloadToDir({
      fileApiUrl: file.url,
      title: file.title,
      dirPath: rule.folderPath
    });
    spawnSuccess([
      "Saved ",
      buildEmphasisElement(res.filename),
      " to ",
      buildEmphasisElement(rule.name)
    ]);
    await rescanActiveDownloadDirectories();
    renderActiveCourseFilesView();
  } catch (err) {
    spawnError(getErrorMessage(err));
  } finally {
    setButtonLoading(btnEl, false);
  }
}

export async function redownloadFileWithRule(file, rule, btnEl) {
  const targetLabel = rule.folderName || rule.folderPath;
  const confirmed = window.confirm(`Overwrite "${file.title}" in "${targetLabel}"?`);
  if (!confirmed) {
    return;
  }

  setButtonLoading(btnEl, true);

  try {
    const res = await window.qh.fs.downloadToDir({
      fileApiUrl: file.url,
      title: file.title,
      dirPath: rule.folderPath
    });
    spawnSuccess([
      "Saved ",
      buildEmphasisElement(res.filename),
      " to ",
      buildEmphasisElement(rule.name)
    ]);
    await rescanActiveDownloadDirectories();
    renderActiveCourseFilesView();
  } catch (err) {
    spawnError(getErrorMessage(err));
  } finally {
    setButtonLoading(btnEl, false);
  }
}

async function handleCourseFileLocalActionClick(file, ruleEntries, triggerBtnEl, onTargetFile) {
  if (ruleEntries.length === 0) {
    if (appState.courseFiles.defaultDownloadsDir) {
      await onTargetFile(appState.courseFiles.defaultDownloadsDir, file.title);
    }
    return;
  }

  if (ruleEntries.length === 1) {
    const [only] = ruleEntries;
    if (only.existsOnDisk) {
      await onTargetFile(only.rule.folderPath, file.title);
    }
    return;
  }

  const { rulePopover } = appState.ui.courseFilesTab;
  const optionEls = ruleEntries.map((entry) =>
    createRulePopoverOptionElement({
      label: entry.popoverLabel,
      title: entry.folderPath,
      disabled: !entry.existsOnDisk,
      onSelect: () => {
        closeRuleActionPopover(rulePopover);
        onTargetFile(entry.rule.folderPath, file.title);
      }
    })
  );
  openRuleActionPopover(rulePopover, triggerBtnEl, optionEls);
}

export async function handleCourseFileOpenClick(file, ruleEntries, triggerBtnEl) {
  await handleCourseFileLocalActionClick(
    file,
    ruleEntries,
    triggerBtnEl,
    openSavedOrganizedFile
  );
}

export async function handleCourseFileShowInFolderClick(file, ruleEntries, triggerBtnEl) {
  await handleCourseFileLocalActionClick(
    file,
    ruleEntries,
    triggerBtnEl,
    showSavedOrganizedFileInFolder
  );
}

export async function handleCourseFileDownloadClick(file, ruleEntries, triggerBtnEl) {
  if (ruleEntries.length === 0) {
    await downloadUnorganizedFile(file, triggerBtnEl);
    return;
  }

  if (ruleEntries.length === 1) {
    const [only] = ruleEntries;
    if (only.existsOnDisk) {
      await redownloadFileWithRule(file, only.rule, triggerBtnEl);
    } else {
      await downloadFileWithRule(file, only.rule, triggerBtnEl);
    }
    return;
  }

  const { rulePopover } = appState.ui.courseFilesTab;
  const hasAnyOnDisk = ruleEntries.some((entry) => entry.existsOnDisk);
  const optionEls = ruleEntries.map((entry) =>
    createRulePopoverOptionElement({
      label: entry.popoverLabel,
      title: entry.folderPath,
      iconName: entry.existsOnDisk ? "update" : null,
      showIconSlot: hasAnyOnDisk,
      disabled: false,
      onSelect: () => {
        closeRuleActionPopover(rulePopover);
        if (entry.existsOnDisk) {
          redownloadFileWithRule(file, entry.rule, triggerBtnEl);
        } else {
          downloadFileWithRule(file, entry.rule, triggerBtnEl);
        }
      }
    })
  );
  openRuleActionPopover(rulePopover, triggerBtnEl, optionEls);
}

export function cancelActiveRuleBatchDownload({ immediate = false } = {}) {
  const batch = appState.courseFiles.batch;
  if (!batch) return;

  if (immediate) {
    abortActiveBatchImmediately(batch);
    return;
  }

  promptCancelActiveBatch(batch, () => {
    if (appState.courseFiles.currentRule?.id === batch.ruleId) {
      updateActiveRuleBatchBar(appState.courseFiles.currentRule, batch);
    }
  });
}

async function runRuleBatchDownload(rule, files, kind) {
  if (appState.courseFiles.batch) return;

  const batch = {
    id: ++nextBatchId,
    kind,
    ruleId: rule.id,
    completed: 0,
    total: files.length,
    cancelRequested: false,
    decision: null,
    promptPromise: null,
    activeRequestId: null
  };
  appState.courseFiles.batch = batch;
  syncCourseFilesControlsDisabled();
  updateActiveRuleBatchBar(rule, batch);

  try {
    const { succeeded, failed, decision } = await executeStagedBatchDownload({
      rule,
      files,
      batch,
      onProgress: () => updateActiveRuleBatchBar(rule, batch),
      onUiUpdate: () => updateActiveRuleBatchBar(rule, batch)
    });

    if (appState.courseFiles.batch?.id === batch.id) {
      await scanSingleRuleDirectory(rule);
      if (decision === "discard") {
        spawnWarn("Download cancelled. Changes discarded.");
      } else if (decision === "keep") {
        if (succeeded > 0 && failed > 0) {
          spawnWarn(
            `Cancelled. Saved ${pluralize(succeeded, "file")} (${failed} failed) before stopping.`
          );
        } else if (succeeded > 0) {
          spawnWarn(`Cancelled. Saved ${pluralize(succeeded, "file")} before stopping.`);
        } else if (failed > 0) {
          spawnWarn(`Download cancelled (${failed} failed).`);
        } else {
          spawnWarn("Download cancelled.");
        }
      } else if (failed === 0) {
        spawnSuccess([
          `Saved ${pluralize(succeeded, "file")} to `,
          buildEmphasisElement(rule.name)
        ]);
      } else {
        spawnError(`Downloaded ${succeeded}/${files.length} files (${failed} failed).`);
      }
    }
  } catch (err) {
    if (appState.courseFiles.batch?.id === batch.id) {
      spawnError(getErrorMessage(err));
    }
  } finally {
    if (appState.courseFiles.batch?.id === batch.id) {
      appState.courseFiles.batch = null;
      syncCourseFilesControlsDisabled();
      renderActiveCourseFilesView();
    }
  }
}

export async function downloadMissingFilesWithRule(rule) {
  if (!isRuleComplete(rule) || appState.courseFiles.batch) return;
  await rescanAndRenderCourseFiles();
  const missingFiles = appState.courseFiles.missingFiles;
  if (missingFiles.length === 0 || appState.courseFiles.batch) return;
  await runRuleBatchDownload(rule, missingFiles, "missing");
}

export async function redownloadAllFilesWithRule(rule, allFiles) {
  if (!isRuleComplete(rule) || allFiles.length === 0 || appState.courseFiles.batch) return;
  await rescanAndRenderCourseFiles();
  if (appState.courseFiles.batch) return;
  const targetLabel = rule.folderName || rule.folderPath;
  const confirmed = window.confirm(
    `Re-download and overwrite ${pluralize(allFiles.length, "file")} in "${targetLabel}"?`
  );
  if (!confirmed) return;

  await runRuleBatchDownload(rule, allFiles, "all");
}

export async function syncCourseFilesTabAfterRuleChange() {
  syncCourseFilesDropdownSelection();
  if (!appState.courseFiles.selection) {
    appState.courseFiles.modules = [];
    appState.courseFiles.filesByDir = new Map();
    renderActiveCourseFilesView();
    return;
  }

  await rescanActiveDownloadDirectories();
  renderActiveCourseFilesView();
}

export async function refreshCoursesAndSelection() {
  const courseFilesUi = appState.ui.courseFilesTab;
  appState.courseFiles.isLoadingCourses = true;
  syncCourseFilesControlsDisabled();
  if (!appState.courseFiles.selection) {
    renderCourseFilesLoadingState(courseFilesUi, "Loading courses…", {
      showSearch: false
    });
  }

  let loadedCourses = false;
  try {
    appState.courses = await window.qh.canvas.getCourses();
    await saveCourseNameCacheFromState();
    loadedCourses = true;
    syncCourseFilesDropdownSelection();
    if (!appState.courseFiles.selection) {
      appState.courseFiles.modules = [];
      appState.courseFiles.filesByDir = new Map();
      renderActiveCourseFilesView();
    }
    renderOrganizeRulesList();
    syncEditorCourseDropdown();
    syncDownloadsDropdownSelection();
    if (appState.activeTab === "downloads") {
      renderActiveDownloadsView();
    }
    refreshImportReviewCourseNames();
    refreshMissingFoldersPopupCourseNames();
  } catch (err) {
    if (!appState.courseFiles.selection) {
      renderActiveCourseFilesView();
    }
    spawnError(getErrorMessage(err));
  } finally {
    appState.courseFiles.isLoadingCourses = false;
    syncCourseFilesControlsDisabled();
  }

  if (!loadedCourses || !appState.courseFiles.selection) return;

  if (appState.courseFiles.selection.kind === "course") {
    await selectCourseForCourseFiles(appState.courseFiles.selection.id);
  } else if (appState.courseFiles.selection.kind === "rule") {
    await selectRuleForCourseFiles(appState.courseFiles.selection.id);
  }
}
