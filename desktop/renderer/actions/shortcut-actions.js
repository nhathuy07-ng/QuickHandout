import { updateCourseFilesSearchQuery } from "./course-files-actions.js";
import { updateDownloadsSearchQuery } from "./downloads-actions.js";
import { updateRuleListSearchQuery } from "./rule-actions.js";
import { appState } from "../state/app-state.js";
import { openDropdown } from "../ui/searchable-dropdown-ui.js";

function canHandleGlobalShortcut() {
  return Boolean(appState.auth.signedIn && !appState.missingPopup.isOpen);
}

export function handleFindShortcut() {
  if (!canHandleGlobalShortcut()) return false;

  if (appState.activeTab === "course-files") {
    const courseFilesUi = appState.ui.courseFilesTab;
    if (!appState.courseFiles.selection) {
      openDropdown(courseFilesUi.dropdown, "");
      return true;
    }
    if (courseFilesUi.searchInputEl.hidden) return false;
    courseFilesUi.searchInputEl.focus();
    return true;
  }

  if (appState.activeTab === "downloads") {
    appState.ui.downloadsTab.searchInputEl.focus();
    return true;
  }

  if (appState.activeTab === "organize") {
    if (appState.organize.screen !== "list") return false;
    appState.ui.organizeList.searchInputEl.focus();
    return true;
  }

  return false;
}

export function handleQuickTypeKey(char) {
  if (!canHandleGlobalShortcut()) return false;

  if (appState.activeTab === "course-files") {
    const courseFilesUi = appState.ui.courseFilesTab;
    if (!appState.courseFiles.selection) {
      openDropdown(courseFilesUi.dropdown, char);
      return true;
    }
    if (courseFilesUi.searchInputEl.hidden) return false;
    courseFilesUi.searchInputEl.focus();
    courseFilesUi.searchInputEl.value += char;
    updateCourseFilesSearchQuery(courseFilesUi.searchInputEl.value);
    return true;
  }

  if (appState.activeTab === "downloads") {
    const { searchInputEl } = appState.ui.downloadsTab;
    searchInputEl.focus();
    searchInputEl.value += char;
    updateDownloadsSearchQuery(searchInputEl.value);
    return true;
  }

  if (appState.activeTab === "organize") {
    if (appState.organize.screen !== "list") return false;
    const { searchInputEl } = appState.ui.organizeList;
    searchInputEl.focus();
    searchInputEl.value += char;
    updateRuleListSearchQuery(searchInputEl.value);
    return true;
  }

  return false;
}
