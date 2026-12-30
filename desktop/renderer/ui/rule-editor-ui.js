import {
  discardRuleEditorChanges,
  filterEditorCourseDropdownOptions,
  pickRuleEditorFolder,
  selectRuleEditorCourse,
  submitCreateRule,
  submitEditRule,
  updateRuleEditorFilterPreview
} from "../actions/rule-actions.js";
import { FILTER_TYPE_LABELS } from "../core/filter-matcher.js";
import { buildSvgIcon } from "./dom-helpers.js";
import { buildSearchableDropdown, setDropdownSelection } from "./searchable-dropdown-ui.js";

export function showRuleEditorError(editorUi, message) {
  editorUi.errorLineEl.hidden = !message;
  editorUi.errorLineEl.textContent = message || "";
}

export function updateRuleEditorFolderDisplay(editorUi, folderPath) {
  editorUi.pickedFolderLabelEl.textContent = folderPath || "No folder selected";
  editorUi.pickedFolderLabelEl.title = folderPath || "";
}

export function renderRuleEditorPreviewMessage(
  editorUi,
  message,
  { isError = false, loading = false } = {}
) {
  editorUi.previewListEl.textContent = "";
  editorUi.previewHeadingEl.textContent = "Matching preview";

  const li = document.createElement("li");
  li.className = isError ? "preview-empty is-error" : "preview-empty";
  if (loading) {
    li.classList.add("is-loading");
    const spinnerEl = buildSvgIcon("spinner");
    spinnerEl.classList.add("empty-state-spinner");
    li.append(spinnerEl);
  }
  if (message) {
    const textEl = document.createElement("span");
    textEl.textContent = message;
    li.append(textEl);
  }
  editorUi.previewListEl.append(li);
}

export function createRulePreviewItemElement(title, isMatch) {
  const li = document.createElement("li");
  li.className = isMatch ? "preview-item is-match" : "preview-item";
  li.textContent = title;
  li.title = title;
  return li;
}

export function addItemsToRulePreviewList(editorUi, itemEls, { headingText, formError }) {
  editorUi.previewListEl.textContent = "";
  editorUi.previewHeadingEl.textContent = headingText;
  showRuleEditorError(editorUi, formError);
  editorUi.previewListEl.append(...itemEls);
}

export function populateEditorForCreate(editorUi) {
  editorUi.editingRuleId = null;
  editorUi.formTitleEl.textContent = "New rule";
  editorUi.submitBtnEl.textContent = "Add rule";
  editorUi.nameInputEl.value = "";
  editorUi.typeSelectEl.value = "allFiles";
  editorUi.valueInputEl.value = "";
  updateRuleEditorFolderDisplay(editorUi, null);
  showRuleEditorError(editorUi, null);
  setDropdownSelection(editorUi.courseDropdown, null, null);
}

export function populateEditorForEdit(editorUi, rule, selectedCourseLabel) {
  editorUi.editingRuleId = rule.id;
  editorUi.formTitleEl.textContent = "Edit rule";
  editorUi.submitBtnEl.textContent = "Save rule";
  editorUi.nameInputEl.value = rule.name;
  editorUi.typeSelectEl.value =
    rule.filterType in FILTER_TYPE_LABELS ? rule.filterType : "startsWith";
  editorUi.valueInputEl.value = rule.filterValue ?? "";
  updateRuleEditorFolderDisplay(editorUi, rule.folderPath);
  showRuleEditorError(editorUi, null);
  setDropdownSelection(
    editorUi.courseDropdown,
    { kind: "course", id: rule.courseId },
    selectedCourseLabel
  );
}

function readRuleEditorFormFields(editorUi) {
  return {
    name: editorUi.nameInputEl.value,
    filterType: editorUi.typeSelectEl.value,
    filterValue: editorUi.valueInputEl.value
  };
}

export function buildRuleEditorUi(containerEl) {
  containerEl.textContent = "";

  const formEl = document.createElement("form");
  formEl.className = "filter-form";
  formEl.noValidate = true;

  const formTitleEl = document.createElement("h4");
  formTitleEl.className = "section-heading";
  formTitleEl.textContent = "New rule";

  const nameInputEl = document.createElement("input");
  nameInputEl.type = "text";
  nameInputEl.className = "input";
  nameInputEl.placeholder = "Rule name";
  nameInputEl.required = true;

  const courseSlotEl = document.createElement("div");

  const ruleRowEl = document.createElement("div");
  ruleRowEl.className = "form-row";

  const typeSelectEl = document.createElement("select");
  typeSelectEl.className = "input";
  for (const [value, label] of Object.entries(FILTER_TYPE_LABELS)) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = label;
    typeSelectEl.append(opt);
  }

  const valueInputEl = document.createElement("input");
  valueInputEl.type = "text";
  valueInputEl.className = "input input-grow";
  valueInputEl.placeholder = "Match value…";

  ruleRowEl.append(typeSelectEl, valueInputEl);

  const errorLineEl = document.createElement("div");
  errorLineEl.className = "form-error";
  errorLineEl.hidden = true;

  const folderRowEl = document.createElement("div");
  folderRowEl.className = "form-row";

  const pickFolderBtnEl = document.createElement("button");
  pickFolderBtnEl.type = "button";
  pickFolderBtnEl.className = "btn";
  pickFolderBtnEl.textContent = "Save to folder";

  const pickedFolderLabelEl = document.createElement("span");
  pickedFolderLabelEl.className = "muted-label";
  pickedFolderLabelEl.textContent = "No folder selected";

  folderRowEl.append(pickFolderBtnEl, pickedFolderLabelEl);

  const previewSectionEl = document.createElement("div");
  previewSectionEl.className = "preview-section";

  const previewHeadingEl = document.createElement("h4");
  previewHeadingEl.className = "section-heading";
  previewHeadingEl.textContent = "Matching preview";

  const previewListEl = document.createElement("ul");
  previewListEl.className = "preview-list";

  previewSectionEl.append(previewHeadingEl, previewListEl);

  const actionsRowEl = document.createElement("div");
  actionsRowEl.className = "editor-actions";

  const discardBtnEl = document.createElement("button");
  discardBtnEl.type = "button";
  discardBtnEl.className = "btn";
  discardBtnEl.textContent = "Discard change";

  const submitBtnEl = document.createElement("button");
  submitBtnEl.type = "submit";
  submitBtnEl.className = "btn btn-primary";
  submitBtnEl.textContent = "Add rule";

  actionsRowEl.append(discardBtnEl, submitBtnEl);
  formEl.append(
    formTitleEl,
    nameInputEl,
    courseSlotEl,
    ruleRowEl,
    errorLineEl,
    folderRowEl,
    previewSectionEl,
    actionsRowEl
  );
  containerEl.append(formEl);

  const courseDropdown = buildSearchableDropdown(courseSlotEl, {
    placeholder: "Select a course",
    searchPlaceholder: "Search courses by name, code, or ID…",
    emptyMessage: "No courses loaded"
  });

  courseDropdown.rootEl.addEventListener("dropdown:query", (e) => {
    filterEditorCourseDropdownOptions(e.detail.query);
  });
  courseDropdown.rootEl.addEventListener("dropdown:select", (e) => {
    const selected = e.detail.value;
    if (selected?.kind === "course") {
      selectRuleEditorCourse(selected.id);
    }
  });

  const editorUi = {
    containerEl,
    formEl,
    formTitleEl,
    nameInputEl,
    courseDropdown,
    typeSelectEl,
    valueInputEl,
    errorLineEl,
    pickFolderBtnEl,
    pickedFolderLabelEl,
    previewHeadingEl,
    previewListEl,
    discardBtnEl,
    submitBtnEl,
    editingRuleId: null
  };

  typeSelectEl.addEventListener("change", () => {
    updateRuleEditorFilterPreview(typeSelectEl.value, valueInputEl.value);
  });

  valueInputEl.addEventListener("input", () => {
    updateRuleEditorFilterPreview(typeSelectEl.value, valueInputEl.value);
  });

  pickFolderBtnEl.addEventListener("click", () => {
    pickRuleEditorFolder();
  });

  discardBtnEl.addEventListener("click", () => {
    discardRuleEditorChanges();
  });

  formEl.addEventListener("submit", (e) => {
    e.preventDefault();
    const fields = readRuleEditorFormFields(editorUi);
    if (editorUi.editingRuleId) {
      submitEditRule(editorUi.editingRuleId, fields);
    } else {
      submitCreateRule(fields);
    }
  });

  return editorUi;
}
