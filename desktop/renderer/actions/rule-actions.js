import {
  buildCourseDropdownGroups,
  formatCourseName
} from "../core/courses-model.js";
import { getErrorMessage } from "../core/formatters.js";
import {
  computeRulePreviewData,
  createRuleInList,
  prepareRuleListViewData,
  removeRuleFromList,
  serializeRulesForExport,
  updateRuleInList,
  validateEditedRuleDraft,
  validateNewRuleDraft
} from "../core/rules-model.js";
import { appState } from "../state/app-state.js";
import { downloadJsonBlob } from "../ui/dom-helpers.js";
import { renderOrganizeRuleItems } from "../ui/organize-list-ui.js";
import { renderOrganizeActiveScreen } from "../ui/organize-tab-ui.js";
import {
  populateEditorForCreate,
  populateEditorForEdit,
  renderRuleEditorPreviewMessage,
  renderRuleEditorPreviewRows,
  showRuleEditorError,
  updateRuleEditorFolderDisplay
} from "../ui/rule-editor-ui.js";
import {
  renderDropdownGroups,
  setDropdownSelection
} from "../ui/searchable-dropdown-ui.js";
import { syncDownloadTabAfterRuleChange } from "./download-actions.js";

export function showOrganizeScreen(screenName) {
  appState.organize.screen = screenName;
  renderOrganizeActiveScreen(appState.ui.organizeTab, screenName);
}

export function renderOrganizeRulesList() {
  const viewData = prepareRuleListViewData(
    appState.rules,
    appState.courses,
    appState.organize.listSearchQuery
  );
  renderOrganizeRuleItems(appState.ui.organizeList, viewData);
}

export function updateRuleListSearchQuery(nextQuery) {
  appState.organize.listSearchQuery = nextQuery;
  renderOrganizeRulesList();
}

export async function persistAndSyncRules(nextRules) {
  await window.qh.store.saveRules(nextRules);
  appState.rules = nextRules;
  renderOrganizeRulesList();
  await syncDownloadTabAfterRuleChange();
}

export async function deleteSaveRule(ruleId) {
  const nextRules = removeRuleFromList(ruleId, appState.rules);
  await persistAndSyncRules(nextRules);
}

export function exportRulesConfig() {
  const exported = serializeRulesForExport(appState.rules);
  downloadJsonBlob("canvas-save-rules.json", exported);
}

export function filterEditorCourseDropdownOptions(rawQuery = "") {
  const { courseDropdown } = appState.ui.ruleEditor;
  const groups = buildCourseDropdownGroups(appState.courses, rawQuery);
  renderDropdownGroups(courseDropdown, groups, {
    hasSourceItems: appState.courses.length > 0
  });
}

export function syncEditorCourseDropdown() {
  const { courseDropdown } = appState.ui.ruleEditor;
  const selectedCourseId = appState.organize.editor.selectedCourseId;

  if (selectedCourseId !== null) {
    const label = appState.courses.find((c) => c.id === selectedCourseId)?.name ?? null;
    setDropdownSelection(
      courseDropdown,
      { kind: "course", id: selectedCourseId },
      label
    );
  }

  if (courseDropdown.isOpen) {
    filterEditorCourseDropdownOptions(courseDropdown.searchInputEl.value);
  }
}

function resetEditorDraftState() {
  appState.organize.editor.editingRuleId = null;
  appState.organize.editor.selectedCourseId = null;
  appState.organize.editor.folderPath = null;
  appState.organize.editor.folderName = null;
  appState.organize.editor.previewFiles = [];
  appState.organize.editor.previewLoadId++;
}

function renderCurrentEditorPreview(filterType, filterValue) {
  const editorUi = appState.ui.ruleEditor;
  const { selectedCourseId, previewFiles } = appState.organize.editor;

  if (selectedCourseId === null) {
    renderRuleEditorPreviewMessage(
      editorUi,
      "Select a course to preview matching files."
    );
    return;
  }

  if (previewFiles.length === 0) {
    renderRuleEditorPreviewMessage(editorUi, "No files in this course.");
    return;
  }

  const previewData = computeRulePreviewData(previewFiles, filterType, filterValue);
  renderRuleEditorPreviewRows(editorUi, previewData);
}

async function loadEditorPreviewFilesForCourse(courseId) {
  const editorUi = appState.ui.ruleEditor;
  const loadId = ++appState.organize.editor.previewLoadId;
  appState.organize.editor.previewFiles = [];
  renderRuleEditorPreviewMessage(editorUi, "Loading files…");

  try {
    const modules = await window.qh.canvas.getCourseFileModules(courseId);
    if (loadId !== appState.organize.editor.previewLoadId) return;
    appState.organize.editor.previewFiles = modules.flatMap((m) => m.files);
    renderCurrentEditorPreview(
      editorUi.typeSelectEl.value,
      editorUi.valueInputEl.value
    );
  } catch (err) {
    if (loadId !== appState.organize.editor.previewLoadId) return;
    renderRuleEditorPreviewMessage(editorUi, getErrorMessage(err), {
      isError: true
    });
  }
}

export async function selectRuleEditorCourse(courseId) {
  appState.organize.editor.selectedCourseId = courseId;
  await loadEditorPreviewFilesForCourse(courseId);
}

export function updateRuleEditorFilterPreview(filterType, filterValue) {
  renderCurrentEditorPreview(filterType, filterValue);
}

export async function pickRuleEditorFolder() {
  const picked = await window.qh.fs.pickDirectory();
  if (!picked) return;

  appState.organize.editor.folderPath = picked.path;
  appState.organize.editor.folderName = picked.name;
  updateRuleEditorFolderDisplay(appState.ui.ruleEditor, picked.path);
  showRuleEditorError(appState.ui.ruleEditor, null);
}

export function openCreateRuleScreen() {
  resetEditorDraftState();
  appState.organize.editor.mode = "create";
  populateEditorForCreate(appState.ui.ruleEditor);
  renderRuleEditorPreviewMessage(
    appState.ui.ruleEditor,
    "Select a course to preview matching files."
  );
  showOrganizeScreen("editor");
}

export function openEditRuleScreen(rule) {
  resetEditorDraftState();
  appState.organize.editor.mode = "edit";
  appState.organize.editor.editingRuleId = rule.id;
  appState.organize.editor.selectedCourseId = rule.courseId;
  appState.organize.editor.folderPath = rule.folderPath ?? null;
  appState.organize.editor.folderName = rule.folderName ?? null;

  const courseExists = appState.courses.some((c) => c.id === rule.courseId);
  const selectedLabel = courseExists
    ? formatCourseName(rule.courseId, appState.courses)
    : null;

  populateEditorForEdit(appState.ui.ruleEditor, rule, selectedLabel);
  showOrganizeScreen("editor");
  loadEditorPreviewFilesForCourse(rule.courseId);
}

export function discardRuleEditorChanges() {
  resetEditorDraftState();
  showOrganizeScreen("list");
}

export async function submitCreateRule(formFields) {
  const editorUi = appState.ui.ruleEditor;
  const draft = {
    name: formFields.name,
    courseId: appState.organize.editor.selectedCourseId,
    filterType: formFields.filterType,
    filterValue: formFields.filterValue,
    folderPath: appState.organize.editor.folderPath,
    folderName: appState.organize.editor.folderName
  };

  const validation = validateNewRuleDraft(draft);
  if (!validation.valid) {
    showRuleEditorError(editorUi, validation.error);
    return;
  }

  showRuleEditorError(editorUi, null);
  const { nextRules } = createRuleInList(draft, appState.rules);
  await persistAndSyncRules(nextRules);
  resetEditorDraftState();
  showOrganizeScreen("list");
}

export async function submitEditRule(ruleId, formFields) {
  const editorUi = appState.ui.ruleEditor;
  const draft = {
    name: formFields.name,
    courseId: appState.organize.editor.selectedCourseId,
    filterType: formFields.filterType,
    filterValue: formFields.filterValue,
    folderPath: appState.organize.editor.folderPath,
    folderName: appState.organize.editor.folderName
  };

  const validation = validateEditedRuleDraft(draft);
  if (!validation.valid) {
    showRuleEditorError(editorUi, validation.error);
    return;
  }

  showRuleEditorError(editorUi, null);
  const { nextRules } = updateRuleInList(ruleId, draft, appState.rules);
  await persistAndSyncRules(nextRules);
  resetEditorDraftState();
  showOrganizeScreen("list");
}
