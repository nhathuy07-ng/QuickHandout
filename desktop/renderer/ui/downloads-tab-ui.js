import {
  filterDownloadsDropdownOptions,
  refreshDownloadsView,
  selectDownloadsSource,
  updateDownloadsSearchQuery
} from "../actions/downloads-actions.js";
import { buildEmptyStateBox } from "./dom-helpers.js";
import { buildSearchableDropdown, setDropdownDisabled } from "./searchable-dropdown-ui.js";

export function updateDownloadsControlsDisabled(downloadsUi, isScanning) {
  const disabled = Boolean(isScanning);
  downloadsUi.refreshBtnEl.disabled = disabled;
  downloadsUi.refreshBtnEl.textContent = disabled ? "Scanning…" : "Refresh";
  setDropdownDisabled(downloadsUi.dropdown, disabled);
}

export function renderDownloadsLoadingState(downloadsUi, message = "Scanning local files…") {
  downloadsUi.counterLineEl.hidden = true;
  downloadsUi.listAreaEl.textContent = "";
  downloadsUi.listAreaEl.append(buildEmptyStateBox(message, { loading: true }));
}

export function addCourseGroupsToDownloadsList(
  downloadsUi,
  groupEls,
  { emptyMessage = "No downloaded files found.", counterText = "" } = {}
) {
  downloadsUi.listAreaEl.textContent = "";
  if (groupEls.length === 0) {
    downloadsUi.listAreaEl.append(buildEmptyStateBox(emptyMessage));
  } else {
    downloadsUi.listAreaEl.append(...groupEls);
  }
  downloadsUi.counterLineEl.textContent = counterText;
  downloadsUi.counterLineEl.hidden = false;
}

export function buildDownloadsTabUi(containerEl) {
  containerEl.textContent = "";

  const toolbarEl = document.createElement("div");
  toolbarEl.className = "toolbar";

  const dropdownSlotEl = document.createElement("div");
  dropdownSlotEl.className = "toolbar-grow";

  const refreshBtnEl = document.createElement("button");
  refreshBtnEl.type = "button";
  refreshBtnEl.className = "btn";
  refreshBtnEl.textContent = "Refresh";
  refreshBtnEl.addEventListener("click", () => {
    refreshDownloadsView();
  });

  toolbarEl.append(dropdownSlotEl, refreshBtnEl);

  const searchInputEl = document.createElement("input");
  searchInputEl.type = "search";
  searchInputEl.className = "input list-search";
  searchInputEl.placeholder = "Search downloaded files by course, folder, or name…";
  searchInputEl.setAttribute(
    "aria-label",
    "Search downloaded files by course, folder, or name"
  );
  searchInputEl.addEventListener("input", () => {
    updateDownloadsSearchQuery(searchInputEl.value);
  });

  const listAreaEl = document.createElement("div");
  listAreaEl.className = "file-list";

  const counterLineEl = document.createElement("div");
  counterLineEl.className = "list-counter";
  counterLineEl.hidden = true;

  containerEl.append(toolbarEl, searchInputEl, listAreaEl, counterLineEl);

  const dropdown = buildSearchableDropdown(dropdownSlotEl, {
    placeholder: "All downloads",
    searchPlaceholder: "Search downloads or save rules…",
    emptyMessage: "No download sources."
  });

  dropdown.rootEl.addEventListener("dropdown:query", (e) => {
    filterDownloadsDropdownOptions(e.detail.query);
  });
  dropdown.rootEl.addEventListener("dropdown:select", (e) => {
    selectDownloadsSource(e.detail.value);
  });

  return {
    containerEl,
    refreshBtnEl,
    dropdown,
    searchInputEl,
    listAreaEl,
    counterLineEl
  };
}
