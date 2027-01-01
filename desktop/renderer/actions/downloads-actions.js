import {
  buildDownloadsDropdownSpecialSpecs,
  countGroupedDownloadFiles,
  filterGroupedDownloadsByQuery,
  groupDownloadedFilesByCourseAndModule,
  matchOnDiskFilesForRule,
  matchTrackedUnorganizedFilesOnDisk
} from "../core/downloads-model.js";
import { isRuleComplete } from "../core/filter-matcher.js";
import { getErrorMessage, pluralize } from "../core/formatters.js";
import { listSaveRulesForDropdown } from "../core/rules-model.js";
import { appState } from "../state/app-state.js";
import {
  addCourseGroupsToDownloadsList,
  renderDownloadsLoadingState,
  updateDownloadsControlsDisabled
} from "../ui/downloads-tab-ui.js";
import { createTwoLevelCourseGroupElement } from "../ui/grouped-file-list-ui.js";
import {
  addSectionsToDropdown,
  createDropdownSection,
  setDropdownSelection
} from "../ui/searchable-dropdown-ui.js";
import { spawnError } from "../ui/toast-ui.js";
import { runLocalFileAction } from "./local-file-actions.js";

export function filterDownloadsDropdownOptions(rawQuery = "") {
  const { dropdown } = appState.ui.downloadsTab;
  const specialSpecs = buildDownloadsDropdownSpecialSpecs(
    appState.downloads.downloadsDir,
    rawQuery
  );
  const ruleSpecs = listSaveRulesForDropdown(
    appState.rules,
    appState.courses,
    rawQuery,
    appState.courseNamesById
  );

  const sections = [
    createDropdownSection(dropdown, "Locations", specialSpecs),
    createDropdownSection(dropdown, "Save rules", ruleSpecs)
  ];

  addSectionsToDropdown(dropdown, sections, { hasSourceItems: true });
}

export function syncDownloadsDropdownSelection() {
  const { dropdown } = appState.ui.downloadsTab;
  const { selection } = appState.downloads;

  if (selection?.kind === "downloads-folder") {
    setDropdownSelection(dropdown, selection, "Downloads folder");
  } else if (selection?.kind === "rule") {
    const rule = appState.rules.find((r) => r.id === selection.id) ?? null;
    if (!rule) {
      appState.downloads.selection = { kind: "all", id: "all" };
      setDropdownSelection(dropdown, appState.downloads.selection, "All downloads");
    } else {
      setDropdownSelection(dropdown, selection, rule.name);
    }
  } else {
    appState.downloads.selection = { kind: "all", id: "all" };
    setDropdownSelection(dropdown, appState.downloads.selection, "All downloads");
  }

  if (dropdown.isOpen) {
    filterDownloadsDropdownOptions(dropdown.searchInputEl.value);
  }
}

export function renderActiveDownloadsView() {
  const downloadsUi = appState.ui.downloadsTab;
  const visibleGroups = filterGroupedDownloadsByQuery(
    appState.downloads.courseGroups,
    appState.downloads.searchQuery
  );
  const groupEls = visibleGroups.map((group) =>
    createTwoLevelCourseGroupElement(group.courseHeading, group.subgroups)
  );
  const { totalFiles, groupCount } = countGroupedDownloadFiles(visibleGroups);
  const hasQuery = appState.downloads.searchQuery.trim().length > 0;
  const emptyMessage = hasQuery
    ? "No matching downloaded files."
    : "No downloaded files found on disk.";
  const counterText = `${pluralize(totalFiles, "file")} (${pluralize(groupCount, "group")})`;

  addCourseGroupsToDownloadsList(downloadsUi, groupEls, {
    emptyMessage,
    counterText
  });
}

export async function refreshDownloadsView() {
  const downloadsUi = appState.ui.downloadsTab;
  const scanId = ++appState.downloads.activeScanId;
  syncDownloadsDropdownSelection();

  appState.downloads.isScanning = true;
  updateDownloadsControlsDisabled(downloadsUi, true);
  renderDownloadsLoadingState(downloadsUi);

  try {
    const { selection } = appState.downloads;
    const includeDefault =
      selection.kind === "all" || selection.kind === "downloads-folder";
    const rulesToScan =
      selection.kind === "all"
        ? appState.rules.filter(isRuleComplete)
        : selection.kind === "rule"
          ? appState.rules.filter((r) => r.id === selection.id && isRuleComplete(r))
          : [];

    const collectedItems = [];

    const defaultScanPromise = includeDefault
      ? Promise.all([
          window.qh.fs.scanDefaultDownloads(),
          window.qh.store.getUnorganizedDownloads()
        ]).then(([scanResult, trackedEntries]) => {
          appState.downloads.downloadsDir = scanResult.dirPath;
          const matchedEntries = matchTrackedUnorganizedFilesOnDisk(
            trackedEntries,
            scanResult.files
          );
          for (const entry of matchedEntries) {
            collectedItems.push({
              filename: entry.filename,
              dirPath: scanResult.dirPath,
              courseId: entry.courseId,
              courseName: entry.courseName || "Unorganized downloads",
              moduleName: entry.moduleName || "Downloads folder"
            });
          }
        })
      : Promise.resolve();

    const ruleScanPromise = Promise.all(
      rulesToScan.map(async (rule) => {
        const diskFiles = await window.qh.fs.listFiles(rule.folderPath);
        const matched = matchOnDiskFilesForRule(rule, diskFiles);
        for (const filename of matched) {
          collectedItems.push({
            filename,
            dirPath: rule.folderPath,
            courseId: rule.courseId,
            courseName: "",
            moduleName: rule.name
          });
        }
      })
    );

    await Promise.all([defaultScanPromise, ruleScanPromise]);
    if (scanId !== appState.downloads.activeScanId) return;

    appState.downloads.courseGroups = groupDownloadedFilesByCourseAndModule(
      collectedItems,
      appState.courses,
      appState.courseNamesById
    );
    renderActiveDownloadsView();
  } catch (err) {
    if (scanId !== appState.downloads.activeScanId) return;
    renderActiveDownloadsView();
    spawnError(getErrorMessage(err));
  } finally {
    if (scanId === appState.downloads.activeScanId) {
      appState.downloads.isScanning = false;
      updateDownloadsControlsDisabled(downloadsUi, false);
    }
  }
}

export async function selectDownloadsSource(nextSelection) {
  appState.downloads.selection = nextSelection || { kind: "all", id: "all" };
  appState.downloads.searchQuery = "";
  appState.ui.downloadsTab.searchInputEl.value = "";
  syncDownloadsDropdownSelection();
  await refreshDownloadsView();
}

export function updateDownloadsSearchQuery(nextQuery) {
  appState.downloads.searchQuery = nextQuery;
  renderActiveDownloadsView();
}

export async function openDownloadedLocalFile(dirPath, filename) {
  await runLocalFileAction({
    dirPath,
    filename,
    mode: "open",
    onMissing: refreshDownloadsView
  });
}

export async function showDownloadedLocalFileInFolder(dirPath, filename) {
  await runLocalFileAction({
    dirPath,
    filename,
    mode: "showInFolder",
    onMissing: refreshDownloadsView
  });
}
