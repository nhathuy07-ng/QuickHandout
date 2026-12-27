import { updateDownloadSearchQuery } from "./download-actions.js";
import { updateRuleListSearchQuery } from "./rule-actions.js";
import { appState } from "../state/app-state.js";
import { openDropdown } from "../ui/searchable-dropdown-ui.js";

function canHandleGlobalShortcut() {
  return Boolean(appState.auth.signedIn && !appState.missingPopup.isOpen);
}

export function handleFindShortcut() {
  if (!canHandleGlobalShortcut()) return false;

  if (appState.activeTab === "download") {
    const downloadUi = appState.ui.downloadTab;
    if (!appState.download.selection) {
      openDropdown(downloadUi.dropdown, "");
      return true;
    }
    if (downloadUi.searchInputEl.hidden) return false;
    downloadUi.searchInputEl.focus();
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

  if (appState.activeTab === "download") {
    const downloadUi = appState.ui.downloadTab;
    if (!appState.download.selection) {
      openDropdown(downloadUi.dropdown, char);
      return true;
    }
    if (downloadUi.searchInputEl.hidden) return false;
    downloadUi.searchInputEl.focus();
    downloadUi.searchInputEl.value += char;
    updateDownloadSearchQuery(downloadUi.searchInputEl.value);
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
