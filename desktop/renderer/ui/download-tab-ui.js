import { signOutUser } from "../actions/auth-actions.js";
import {
  filterDownloadDropdownOptions,
  refreshCoursesAndSelection,
  selectCourseForDownload,
  selectRuleForDownload,
  updateDownloadSearchQuery
} from "../actions/download-actions.js";
import { buildEmptyStateBox } from "./dom-helpers.js";
import {
  buildRuleActionPopoverUi,
  closeRuleActionPopover
} from "./rule-action-popover-ui.js";
import { buildSearchableDropdown, setDropdownDisabled } from "./searchable-dropdown-ui.js";

export function updateDownloadControlsDisabled(downloadUi, { isLoadingCourses, isBatchRunning }) {
  const disabled = Boolean(isLoadingCourses || isBatchRunning);
  downloadUi.refreshBtnEl.disabled = disabled;
  downloadUi.refreshBtnEl.textContent = isLoadingCourses ? "Loading…" : "Refresh";
  setDropdownDisabled(downloadUi.dropdown, disabled);
}

export function renderDownloadNoSelectionState(downloadUi) {
  closeRuleActionPopover(downloadUi.rulePopover);
  downloadUi.batchBarEl.hidden = true;
  downloadUi.searchInputEl.hidden = true;
  downloadUi.counterLineEl.hidden = true;
  downloadUi.listAreaEl.textContent = "";
  downloadUi.listAreaEl.append(
    buildEmptyStateBox("Choose a course or save rule from the dropdown above.")
  );
}

export function renderDownloadLoadingFilesState(
  downloadUi,
  message = "Loading files…",
  { showSearch = true } = {}
) {
  closeRuleActionPopover(downloadUi.rulePopover);
  if (showSearch) {
    downloadUi.searchInputEl.value = "";
  }
  downloadUi.searchInputEl.hidden = !showSearch;
  downloadUi.batchBarEl.hidden = true;
  downloadUi.counterLineEl.hidden = true;
  downloadUi.listAreaEl.textContent = "";
  downloadUi.listAreaEl.append(buildEmptyStateBox(message, { loading: true }));
}

export function addSectionsToFileList(
  downloadUi,
  sectionEls,
  { emptyMessage = "", counterText, hideBatchBar = true } = {}
) {
  closeRuleActionPopover(downloadUi.rulePopover);
  if (hideBatchBar) {
    downloadUi.batchBarEl.hidden = true;
  }
  downloadUi.listAreaEl.textContent = "";
  if (sectionEls.length === 0) {
    downloadUi.listAreaEl.append(buildEmptyStateBox(emptyMessage));
  } else {
    downloadUi.listAreaEl.append(...sectionEls);
  }
  downloadUi.counterLineEl.textContent = counterText;
  downloadUi.counterLineEl.hidden = false;
}

export function buildDownloadTabUi(containerEl) {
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
    refreshCoursesAndSelection();
  });

  const signOutBtnEl = document.createElement("button");
  signOutBtnEl.type = "button";
  signOutBtnEl.className = "btn";
  signOutBtnEl.textContent = "Sign out";
  signOutBtnEl.addEventListener("click", () => {
    signOutUser();
  });

  toolbarEl.append(dropdownSlotEl, refreshBtnEl, signOutBtnEl);

  const batchBarEl = document.createElement("div");
  batchBarEl.className = "batch-bar";
  batchBarEl.hidden = true;

  const searchInputEl = document.createElement("input");
  searchInputEl.type = "search";
  searchInputEl.className = "input list-search";
  searchInputEl.placeholder = "Search files by title or module…";
  searchInputEl.setAttribute("aria-label", "Search files by title or module");
  searchInputEl.hidden = true;
  searchInputEl.addEventListener("input", () => {
    updateDownloadSearchQuery(searchInputEl.value);
  });

  const listAreaEl = document.createElement("div");
  listAreaEl.className = "file-list";

  const counterLineEl = document.createElement("div");
  counterLineEl.className = "list-counter";
  counterLineEl.hidden = true;

  containerEl.append(toolbarEl, searchInputEl, batchBarEl, listAreaEl, counterLineEl);
  const rulePopover = buildRuleActionPopoverUi(containerEl);

  listAreaEl.addEventListener(
    "scroll",
    () => {
      closeRuleActionPopover(rulePopover);
    },
    { passive: true }
  );

  const dropdown = buildSearchableDropdown(dropdownSlotEl, {
    placeholder: "Select a course or save rule",
    searchPlaceholder: "Search courses or save rules…",
    emptyMessage: "No courses or rules loaded."
  });

  dropdown.rootEl.addEventListener("dropdown:query", (e) => {
    filterDownloadDropdownOptions(e.detail.query);
  });
  dropdown.rootEl.addEventListener("dropdown:select", (e) => {
    const selected = e.detail.value;
    if (selected?.kind === "rule") {
      selectRuleForDownload(selected.id);
    } else if (selected?.kind === "course") {
      selectCourseForDownload(selected.id);
    }
  });

  return {
    containerEl,
    refreshBtnEl,
    signOutBtnEl,
    batchBarEl,
    searchInputEl,
    listAreaEl,
    counterLineEl,
    dropdown,
    rulePopover
  };
}
