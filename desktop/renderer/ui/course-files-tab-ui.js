import { signOutUser } from "../actions/auth-actions.js";
import {
  filterCourseFilesDropdownOptions,
  refreshCoursesAndSelection,
  selectCourseForCourseFiles,
  selectRuleForCourseFiles,
  updateCourseFilesSearchQuery
} from "../actions/course-files-actions.js";
import { buildEmptyStateBox } from "./dom-helpers.js";
import {
  buildRuleActionPopoverUi,
  closeRuleActionPopover
} from "./rule-action-popover-ui.js";
import { buildSearchableDropdown, setDropdownDisabled } from "./searchable-dropdown-ui.js";

export function updateCourseFilesControlsDisabled(
  courseFilesUi,
  { isLoadingCourses, isBatchRunning }
) {
  const disabled = Boolean(isLoadingCourses || isBatchRunning);
  courseFilesUi.refreshBtnEl.disabled = disabled;
  courseFilesUi.refreshBtnEl.textContent = isLoadingCourses ? "Loading…" : "Refresh";
  setDropdownDisabled(courseFilesUi.dropdown, disabled);
}

export function renderCourseFilesNoSelectionState(courseFilesUi) {
  closeRuleActionPopover(courseFilesUi.rulePopover);
  courseFilesUi.batchBarEl.hidden = true;
  courseFilesUi.searchInputEl.hidden = true;
  courseFilesUi.counterLineEl.hidden = true;
  courseFilesUi.listAreaEl.textContent = "";
  courseFilesUi.listAreaEl.append(
    buildEmptyStateBox("Choose a course or save rule from the dropdown above.")
  );
}

export function renderCourseFilesLoadingState(
  courseFilesUi,
  message = "Loading files…",
  { showSearch = true } = {}
) {
  closeRuleActionPopover(courseFilesUi.rulePopover);
  if (showSearch) {
    courseFilesUi.searchInputEl.value = "";
  }
  courseFilesUi.searchInputEl.hidden = !showSearch;
  courseFilesUi.batchBarEl.hidden = true;
  courseFilesUi.counterLineEl.hidden = true;
  courseFilesUi.listAreaEl.textContent = "";
  courseFilesUi.listAreaEl.append(buildEmptyStateBox(message, { loading: true }));
}

export function addSectionsToCourseFilesList(
  courseFilesUi,
  sectionEls,
  { emptyMessage = "", counterText, hideBatchBar = true } = {}
) {
  closeRuleActionPopover(courseFilesUi.rulePopover);
  if (hideBatchBar) {
    courseFilesUi.batchBarEl.hidden = true;
  }
  courseFilesUi.listAreaEl.textContent = "";
  if (sectionEls.length === 0) {
    courseFilesUi.listAreaEl.append(buildEmptyStateBox(emptyMessage));
  } else {
    courseFilesUi.listAreaEl.append(...sectionEls);
  }
  courseFilesUi.counterLineEl.textContent = counterText;
  courseFilesUi.counterLineEl.hidden = false;
}

export function buildCourseFilesTabUi(containerEl) {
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
    updateCourseFilesSearchQuery(searchInputEl.value);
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
    filterCourseFilesDropdownOptions(e.detail.query);
  });
  dropdown.rootEl.addEventListener("dropdown:select", (e) => {
    const selected = e.detail.value;
    if (selected?.kind === "rule") {
      selectRuleForCourseFiles(selected.id);
    } else if (selected?.kind === "course") {
      selectCourseForCourseFiles(selected.id);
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
