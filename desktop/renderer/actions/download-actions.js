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
import { filterRulesByQuery, formatRuleCondition } from "../core/rules-model.js";
import { appState } from "../state/app-state.js";
import { createCourseFileSectionElement } from "../ui/course-files-view-ui.js";
import { buildEmphasisElement, setButtonLoading } from "../ui/dom-helpers.js";
import {
  addSectionsToFileList,
  renderDownloadLoadingFilesState,
  renderDownloadNoSelectionState,
  updateDownloadControlsDisabled
} from "../ui/download-tab-ui.js";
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
import { spawnError, spawnSuccess } from "../ui/toast-ui.js";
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
  const exists = await window.qh.fs.fileExistsInDir(dirPath, filename);
  if (!exists) {
    spawnError(`File not found on disk: ${filename}`);
    await rescanActiveDownloadDirectories();
    renderActiveDownloadView();
    return;
  }

  const err = await window.qh.fs.openFileInDir(dirPath, filename);
  if (err) {
    spawnError(`Could not open file: ${err}`);
  }
}

export function filterDownloadDropdownOptions(rawQuery = "") {
  const { dropdown } = appState.ui.downloadTab;
  const matchingCourses = filterCoursesByQuery(appState.courses, rawQuery);
  const matchingRules = filterRulesByQuery(appState.rules, appState.courses, rawQuery);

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
    createDropdownSection(
      dropdown,
      "Save rules",
      matchingRules.map((rule) => ({
        value: { kind: "rule", id: rule.id, courseId: rule.courseId },
        label: rule.name,
        sublabel: `${formatCourseName(rule.courseId, appState.courses)} · ${formatRuleCondition(rule)}`
      }))
    )
  ];

  const hasSourceItems = appState.courses.length > 0 || appState.rules.length > 0;
  addSectionsToDropdown(dropdown, sections, { hasSourceItems });
}

export function syncDownloadDropdownSelection() {
  const { dropdown } = appState.ui.downloadTab;
  const { selection } = appState.download;

  if (selection?.kind === "course") {
    appState.download.currentRule = undefined;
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
      appState.download.currentRule = undefined;
      setDropdownSelection(dropdown, null, null);
    } else {
      appState.download.currentRule = rule;
      setDropdownSelection(dropdown, selection, rule.name);
    }
  } else {
    appState.download.currentRule = undefined;
    setDropdownSelection(dropdown, null, null);
  }

  if (dropdown.isOpen) {
    filterDownloadDropdownOptions(dropdown.searchInputEl.value);
  }
}

async function scanCourseRuleDirectories(courseId) {
  const dirs = collectCourseRuleDirectories(courseId, appState.rules);
  const targetMap = appState.download.filesByDir;

  await Promise.all(
    dirs.map(async (dirPath) => {
      const files = await window.qh.fs.listFiles(dirPath);
      targetMap.set(dirPath, new Set(files));
    })
  );
}

async function scanUnorganizedDownloadDirectory() {
  const targetMap = appState.download.filesByDir;
  const { dirPath, files } = await window.qh.fs.scanDefaultDownloads();
  appState.download.defaultDownloadsDir = dirPath;
  targetMap.set(dirPath, new Set(files));
}

async function scanSingleRuleDirectory(rule) {
  const nextMap = new Map();
  if (isRuleComplete(rule)) {
    const files = await window.qh.fs.listFiles(rule.folderPath);
    nextMap.set(rule.folderPath, new Set(files));
  }
  appState.download.filesByDir = nextMap;
}

async function rescanActiveDownloadDirectories() {
  const { selection, currentRule } = appState.download;
  if (!selection) return;

  if (currentRule === undefined) {
    appState.download.filesByDir = new Map();
    await Promise.all([
      scanCourseRuleDirectories(selection.id),
      scanUnorganizedDownloadDirectory()
    ]);
  
  } else {
    await scanSingleRuleDirectory(currentRule);
  }

}

function renderSelectedCourseFiles(courseId) {
  const downloadUi = appState.ui.downloadTab;
  const visibleModules = filterModulesBySearchQuery(
    appState.download.modules,
    appState.download.searchQuery
  );

  let totalFiles = 0;
  const sectionEls = visibleModules.map((mod) => {
    const rowEntries = mod.files.map((file) => {
      const matchingRules = listRulesMatchingCourseFile(courseId, file.title, appState.rules);
      const ruleEntries = matchingRules.map((rule) => {
        const dirFiles = appState.download.filesByDir.get(rule.folderPath);
        const existsOnDisk = Boolean(dirFiles && dirFiles.has(file.title));
        return {
          rule,
          existsOnDisk,
          popoverLabel: formatRulePopoverOptionLabel(rule),
          folderPath: rule.folderPath
        };
      });

      const defaultDirFiles = appState.download.defaultDownloadsDir
        ? appState.download.filesByDir.get(appState.download.defaultDownloadsDir)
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

  const hasQuery = appState.download.searchQuery.trim().length > 0;
  const emptyMessage = hasQuery ? "No matching files." : "No files in this course.";
  addSectionsToFileList(downloadUi, sectionEls, {
    emptyMessage,
    counterText: formatFileListCounter(totalFiles, visibleModules.length),
    hideBatchBar: true
  });
}

function renderSelectedRuleMatchedFiles(rule) {
  const downloadUi = appState.ui.downloadTab;
  const ruleModules = filterModulesForRule(appState.download.modules, rule);
  const visibleModules = filterModulesBySearchQuery(
    ruleModules,
    appState.download.searchQuery
  );

  const isComplete = isRuleComplete(rule);
  const dirFiles = isComplete ? appState.download.filesByDir.get(rule.folderPath) : null;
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

  if (ruleModules.length > 0) {
    renderRuleBatchBar(
      downloadUi.batchBarEl,
      rule,
      { isComplete, allFiles, missingFiles },
      appState.download.isBatchRunning
    );
  }

  const hasQuery = appState.download.searchQuery.trim().length > 0;
  const emptyMessage = hasQuery ? "No matching files." : "No files match this save rule.";
  addSectionsToFileList(downloadUi, sectionEls, {
    emptyMessage,
    counterText: formatFileListCounter(allFiles.length, visibleModules.length),
    hideBatchBar: ruleModules.length === 0
  });
}

export function renderActiveDownloadView() {
  const downloadUi = appState.ui.downloadTab;
  const { selection } = appState.download;

  if (!selection) {
    appState.download.currentRule = undefined;
    renderDownloadNoSelectionState(downloadUi);
    return;
  }

  if (appState.download.currentRule === undefined && selection.kind === "course") {
    renderSelectedCourseFiles(selection.id);
    return;
  }

  const rule = appState.rules.find((r) => r.id === selection.id) ?? null;
  if (!rule) {
    appState.download.selection = null;
    appState.download.currentRule = undefined;
    renderDownloadNoSelectionState(downloadUi);
    return;
  }

  appState.download.currentRule = rule;
  renderSelectedRuleMatchedFiles(rule);
}

export async function selectCourseForDownload(courseId) {
  const downloadUi = appState.ui.downloadTab;
  const loadId = ++appState.download.activeLoadId;

  appState.download.selection = { kind: "course", id: courseId };
  appState.download.currentRule = undefined;
  appState.download.modules = [];
  appState.download.filesByDir = new Map();
  appState.download.searchQuery = "";

  syncDownloadDropdownSelection();
  renderDownloadLoadingFilesState(downloadUi, "Loading files…");

  try {
    const [modules] = await Promise.all([
      window.qh.canvas.getCourseFileModules(courseId),
      scanCourseRuleDirectories(courseId),
      scanUnorganizedDownloadDirectory()
    ]);
    if (loadId !== appState.download.activeLoadId) return;

    appState.download.modules = modules;
    renderSelectedCourseFiles(courseId);
  } catch (err) {
    if (loadId !== appState.download.activeLoadId) return;
    renderSelectedCourseFiles(courseId);
    spawnError(getErrorMessage(err));
  }
}

export async function selectRuleForDownload(ruleId) {
  const rule = appState.rules.find((r) => r.id === ruleId) ?? null;
  if (!rule) return;

  const downloadUi = appState.ui.downloadTab;
  const loadId = ++appState.download.activeLoadId;

  appState.download.selection = { kind: "rule", id: rule.id, courseId: rule.courseId };
  appState.download.currentRule = rule;
  appState.download.modules = [];
  appState.download.filesByDir = new Map();
  appState.download.searchQuery = "";

  syncDownloadDropdownSelection();
  renderDownloadLoadingFilesState(downloadUi, "Loading files…");

  try {
    const [modules] = await Promise.all([
      window.qh.canvas.getCourseFileModules(rule.courseId),
      scanSingleRuleDirectory(rule)
    ]);
    if (loadId !== appState.download.activeLoadId) return;

    appState.download.modules = modules;
    renderSelectedRuleMatchedFiles(rule);
  } catch (err) {
    if (loadId !== appState.download.activeLoadId) return;
    renderSelectedRuleMatchedFiles(rule);
    spawnError(getErrorMessage(err));
  }
}

export function updateDownloadSearchQuery(nextQuery) {
  appState.download.searchQuery = nextQuery;
  renderActiveDownloadView();
}

export async function downloadUnorganizedFile(file, btnEl) {
  setButtonLoading(btnEl, true);

  try {
    const res = await window.qh.fs.downloadDefault({
      fileApiUrl: file.url,
      title: file.title
    });
    spawnSuccess(`Downloaded: ${res.filename}`);
    if (appState.download.currentRule === undefined && appState.download.selection) {
      await scanUnorganizedDownloadDirectory();
      renderActiveDownloadView();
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
    renderActiveDownloadView();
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
    renderActiveDownloadView();
  } catch (err) {
    spawnError(getErrorMessage(err));
  } finally {
    setButtonLoading(btnEl, false);
  }
}

export async function handleCourseFileOpenClick(file, ruleEntries, triggerBtnEl) {
  if (ruleEntries.length === 0) {
    if (appState.download.defaultDownloadsDir) {
      await openSavedOrganizedFile(appState.download.defaultDownloadsDir, file.title);
    }
    return;
  }

  if (ruleEntries.length === 1) {
    const [only] = ruleEntries;
    if (only.existsOnDisk) {
      await openSavedOrganizedFile(only.rule.folderPath, file.title);
    }
    return;
  }

  const { rulePopover } = appState.ui.downloadTab;
  const optionEls = ruleEntries.map((entry) =>
    createRulePopoverOptionElement({
      label: entry.popoverLabel,
      title: entry.folderPath,
      disabled: !entry.existsOnDisk,
      onSelect: () => {
        closeRuleActionPopover(rulePopover);
        openSavedOrganizedFile(entry.rule.folderPath, file.title);
      }
    })
  );
  openRuleActionPopover(rulePopover, triggerBtnEl, optionEls);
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

  const { rulePopover } = appState.ui.downloadTab;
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
      spawnSuccess([
        `Saved ${pluralize(succeeded, "file")} to `,
        buildEmphasisElement(rule.name)
      ]);
    } else {
      spawnError(`Downloaded ${succeeded}/${files.length} files (${failed} failed).`);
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
  if (!appState.download.selection) {
    renderDownloadLoadingFilesState(downloadUi, "Loading courses…", {
      showSearch: false
    });
  }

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
  } catch (err) {
    if (!appState.download.selection) {
      renderActiveDownloadView();
    }
    spawnError(getErrorMessage(err));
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
