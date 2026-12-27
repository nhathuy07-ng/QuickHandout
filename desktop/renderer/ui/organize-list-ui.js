import { startImportFromFile } from "../actions/import-actions.js";
import {
  deleteSaveRule,
  exportRulesConfig,
  openCreateRuleScreen,
  openEditRuleScreen,
  updateRuleListSearchQuery
} from "../actions/rule-actions.js";

function buildRuleListItem(item) {
  const { rule, titleText, conditionText, folderText, folderTitle, isComplete } = item;

  const li = document.createElement("li");
  li.className = "filter-item";

  const infoEl = document.createElement("div");
  infoEl.className = "filter-item-info";

  const courseLabelEl = document.createElement("div");
  courseLabelEl.className = "filter-item-course";
  courseLabelEl.textContent = titleText;

  const ruleLabelEl = document.createElement("div");
  ruleLabelEl.className = "filter-item-rule";
  ruleLabelEl.textContent = conditionText;

  const folderLabelEl = document.createElement("div");
  folderLabelEl.className = isComplete
    ? "filter-item-folder"
    : "filter-item-folder is-incomplete";
  folderLabelEl.textContent = folderText;
  folderLabelEl.title = folderTitle;

  infoEl.append(courseLabelEl, ruleLabelEl, folderLabelEl);

  const actionsEl = document.createElement("div");
  actionsEl.className = "file-actions";

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "btn btn-sm";
  editBtn.textContent = "Edit";
  editBtn.addEventListener("click", () => {
    openEditRuleScreen(rule);
  });

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "btn btn-sm";
  deleteBtn.textContent = "Delete";
  deleteBtn.addEventListener("click", () => {
    deleteSaveRule(rule.id);
  });

  actionsEl.append(editBtn, deleteBtn);
  li.append(infoEl, actionsEl);
  return li;
}

export function renderOrganizeRuleItems(listUi, viewData) {
  listUi.existingListEl.textContent = "";
  listUi.counterLineEl.textContent = viewData.counterText;

  if (viewData.items.length === 0) {
    const emptyEl = document.createElement("li");
    emptyEl.className = "preview-empty";
    emptyEl.textContent = viewData.emptyText;
    listUi.existingListEl.append(emptyEl);
    return;
  }

  for (const item of viewData.items) {
    listUi.existingListEl.append(buildRuleListItem(item));
  }
}

export function buildOrganizeListUi(containerEl) {
  containerEl.textContent = "";

  const headerRowEl = document.createElement("div");
  headerRowEl.className = "organize-header";

  const headingEl = document.createElement("h4");
  headingEl.className = "section-heading organize-header-title";
  headingEl.textContent = "Save rules";

  const addBtnEl = document.createElement("button");
  addBtnEl.type = "button";
  addBtnEl.className = "btn btn-sm btn-primary";
  addBtnEl.textContent = "Add rule";
  addBtnEl.addEventListener("click", () => {
    openCreateRuleScreen();
  });

  headerRowEl.append(headingEl, addBtnEl);

  const searchInputEl = document.createElement("input");
  searchInputEl.type = "search";
  searchInputEl.className = "input list-search";
  searchInputEl.placeholder = "Search rules by name, course, type, or value…";
  searchInputEl.setAttribute("aria-label", "Search rules by name, course, type, or value");
  searchInputEl.addEventListener("input", () => {
    updateRuleListSearchQuery(searchInputEl.value);
  });

  const existingListEl = document.createElement("ul");
  existingListEl.className = "filters-list";

  const counterLineEl = document.createElement("div");
  counterLineEl.className = "list-counter";

  const footerEl = document.createElement("div");
  footerEl.className = "panel-footer";

  const exportBtnEl = document.createElement("button");
  exportBtnEl.type = "button";
  exportBtnEl.className = "btn btn-sm";
  exportBtnEl.textContent = "Export config";
  exportBtnEl.addEventListener("click", () => {
    exportRulesConfig();
  });

  const importBtnEl = document.createElement("button");
  importBtnEl.type = "button";
  importBtnEl.className = "btn btn-sm";
  importBtnEl.textContent = "Import config";

  const importInputEl = document.createElement("input");
  importInputEl.type = "file";
  importInputEl.accept = "application/json,.json";
  importInputEl.hidden = true;

  importBtnEl.addEventListener("click", () => {
    importInputEl.click();
  });

  importInputEl.addEventListener("change", () => {
    const file = importInputEl.files?.[0] ?? null;
    importInputEl.value = "";
    if (file) {
      startImportFromFile(file);
    }
  });

  footerEl.append(exportBtnEl, importBtnEl, importInputEl);
  containerEl.append(headerRowEl, searchInputEl, existingListEl, counterLineEl, footerEl);

  return {
    containerEl,
    searchInputEl,
    existingListEl,
    counterLineEl
  };
}
