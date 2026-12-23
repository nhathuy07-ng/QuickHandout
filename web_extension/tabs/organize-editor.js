import { fetchCourseFileModules } from "../core/canvas-api.js";
import { putRecord } from "../core/db.js";
import {
  deduplicateFilterName,
  FILTER_TYPE_LABELS,
  testFilterMatch,
  validateFilter
} from "../core/filter-matcher.js";
import { pickDirectory } from "../core/fs.js";
import { createCourseDropdown } from "../ui/course-dropdown.js";

/**
 * Mounts the Filter Adder / Editor screen (reused for both adding and editing filters).
 *
 * @param {HTMLElement} container
 * @param {object} ctx
 * @param {() => object[]} ctx.getCourses
 * @param {() => object[]} ctx.getFilters
 * @param {() => Map<string, object>} ctx.getHandlesById
 * @param {() => Promise<void>} ctx.onSaved
 * @param {() => void} ctx.onCancel
 * @returns {{
 *   refreshCourses: () => void,
 *   openForCreate: () => void,
 *   openForEdit: (filter: object) => void
 * }}
 */
export function createOrganizeEditorView(container, ctx) {
  container.textContent = "";

  const form = document.createElement("form");
  form.className = "filter-form";
  form.noValidate = true;

  const formTitle = document.createElement("h4");
  formTitle.className = "section-heading";
  formTitle.textContent = "New rule";

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "input";
  nameInput.placeholder = "Rule name";
  nameInput.required = true;

  const courseSlot = document.createElement("div");

  const ruleRow = document.createElement("div");
  ruleRow.className = "form-row";

  const typeSelect = document.createElement("select");
  typeSelect.className = "input";
  for (const [value, label] of Object.entries(FILTER_TYPE_LABELS)) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = label;
    typeSelect.append(opt);
  }

  const valueInput = document.createElement("input");
  valueInput.type = "text";
  valueInput.className = "input input-grow";
  valueInput.placeholder = "Match value…";

  ruleRow.append(typeSelect, valueInput);

  const errorLine = document.createElement("div");
  errorLine.className = "form-error";
  errorLine.hidden = true;

  const folderRow = document.createElement("div");
  folderRow.className = "form-row";

  const pickFolderBtn = document.createElement("button");
  pickFolderBtn.type = "button";
  pickFolderBtn.className = "btn";
  pickFolderBtn.textContent = "Save to folder";

  const pickedFolderLabel = document.createElement("span");
  pickedFolderLabel.className = "muted-label";
  pickedFolderLabel.textContent = "No folder selected";

  folderRow.append(pickFolderBtn, pickedFolderLabel);

  const previewSection = document.createElement("div");
  previewSection.className = "preview-section";

  const previewHeading = document.createElement("h4");
  previewHeading.className = "section-heading";
  previewHeading.textContent = "Matching preview";

  const previewList = document.createElement("ul");
  previewList.className = "preview-list";

  previewSection.append(previewHeading, previewList);

  // 50 / 50 action buttons row
  const actionsRow = document.createElement("div");
  actionsRow.className = "editor-actions";

  const discardBtn = document.createElement("button");
  discardBtn.type = "button";
  discardBtn.className = "btn";
  discardBtn.textContent = "Discard change";

  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "btn btn-primary";
  submitBtn.textContent = "Add filter";

  actionsRow.append(discardBtn, submitBtn);

  form.append(formTitle, nameInput, courseSlot, ruleRow, errorLine, folderRow, previewSection, actionsRow);
  container.append(form);

  let editingFilter = null;
  let pickedDir = null;
  let existingHandleId = null;
  let existingFolderName = null;
  let previewFiles = [];
  let previewLoadId = 0;

  const courseDropdown = createCourseDropdown(courseSlot, {
    placeholder: "Select a course",
    searchPlaceholder: "Search courses by name, code, or ID…",
    emptyMessage: "No courses loaded",
    onSelect(selection) {
      if (selection?.kind === "course") {
        loadPreviewFiles(selection.id);
      }
    }
  });

  function showFormError(message) {
    if (!message) {
      errorLine.hidden = true;
      errorLine.textContent = "";
      return;
    }
    errorLine.hidden = false;
    errorLine.textContent = message;
  }

  async function loadPreviewFiles(courseId) {
    const loadId = ++previewLoadId;
    previewFiles = [];
    previewList.textContent = "";

    const loading = document.createElement("li");
    loading.className = "preview-empty";
    loading.textContent = "Loading files…";
    previewList.append(loading);

    try {
      const modules = await fetchCourseFileModules(courseId);
      if (loadId !== previewLoadId) return;

      previewFiles = modules.flatMap((m) => m.files);
      renderPreview();
    } catch (err) {
      if (loadId !== previewLoadId) return;
      previewList.textContent = "";
      const errItem = document.createElement("li");
      errItem.className = "preview-empty is-error";
      errItem.textContent = err instanceof Error ? err.message : String(err);
      previewList.append(errItem);
    }
  }

  function renderPreview() {
    previewList.textContent = "";

    if (courseDropdown.getSelected() === null) {
      const empty = document.createElement("li");
      empty.className = "preview-empty";
      empty.textContent = "Select a course to preview matching files.";
      previewList.append(empty);
      previewHeading.textContent = "Matching preview";
      return;
    }

    if (previewFiles.length === 0) {
      const empty = document.createElement("li");
      empty.className = "preview-empty";
      empty.textContent = "No files in this course.";
      previewList.append(empty);
      previewHeading.textContent = "Matching preview";
      return;
    }

    const filterType = typeSelect.value;
    const filterValue = valueInput.value;
    const validation = validateFilter(filterType, filterValue);
    const candidate = { filterType, filterValue };

    if (filterValue.length > 0 && !validation.valid) {
      showFormError(validation.error);
    } else {
      showFormError(null);
    }

    let matchCount = 0;
    for (const file of previewFiles) {
      const matched = validation.valid && testFilterMatch(candidate, file.title);
      if (matched) matchCount++;

      const li = document.createElement("li");
      li.className = matched ? "preview-item is-match" : "preview-item";
      li.textContent = file.title;
      li.title = file.title;
      previewList.append(li);
    }

    previewHeading.textContent =
      validation.valid ? `Matching preview (${matchCount}/${previewFiles.length})` : "Matching preview";
  }

  function resetState() {
    editingFilter = null;
    pickedDir = null;
    existingHandleId = null;
    existingFolderName = null;
    previewFiles = [];
    previewLoadId++;
    showFormError(null);
  }

  function openForCreate() {
    resetState();
    formTitle.textContent = "New rule";
    submitBtn.textContent = "Add rule";
    nameInput.value = "";
    typeSelect.value = "startsWith";
    valueInput.value = "";
    pickedFolderLabel.textContent = "No folder selected";
    courseDropdown.setItems(ctx.getCourses());
    courseDropdown.setSelected(null);
    renderPreview();
  }

  function openForEdit(filter) {
    resetState();
    editingFilter = filter;
    formTitle.textContent = "Edit rule";
    submitBtn.textContent = "Save rule";
    nameInput.value = filter.name;
    typeSelect.value = filter.filterType in FILTER_TYPE_LABELS ? filter.filterType : "startsWith";
    valueInput.value = filter.filterValue ?? "";

    existingHandleId = filter.handleId ?? null;
    const existingRecord = existingHandleId ? ctx.getHandlesById().get(existingHandleId) : null;
    existingFolderName = existingRecord?.name || filter.folderName || null;
    pickedFolderLabel.textContent = existingRecord?.handle
      ? existingFolderName || "Selected folder"
      : "No folder selected";

    courseDropdown.setItems(ctx.getCourses());
    courseDropdown.setSelected({ kind: "course", id: filter.courseId });
    loadPreviewFiles(filter.courseId);
  }

  typeSelect.addEventListener("change", renderPreview);
  valueInput.addEventListener("input", renderPreview);

  pickFolderBtn.addEventListener("click", async () => {
    try {
      pickedDir = await pickDirectory();
      pickedFolderLabel.textContent = pickedDir.name;
      showFormError(null);
    } catch (err) {
      if (err?.name !== "AbortError") {
        showFormError(err instanceof Error ? err.message : String(err));
      }
    }
  });

  discardBtn.addEventListener("click", () => {
    resetState();
    ctx.onCancel();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const filterName = nameInput.value.trim();
    if (!filterName) {
      showFormError("Rule name is required.");
      return;
    }

    const courseId = courseDropdown.getSelected()?.id ?? null;
    if (courseId === null) {
      showFormError("Select a course first.");
      return;
    }

    const filterType = typeSelect.value;
    const filterValue = valueInput.value;
    const validation = validateFilter(filterType, filterValue);
    if (!validation.valid) {
      showFormError(validation.error);
      return;
    }

    let handleId = existingHandleId;
    let folderName = existingFolderName;

    if (pickedDir) {
      await putRecord("dirHandles", pickedDir);
      handleId = pickedDir.id;
      folderName = pickedDir.name;
    } else if (!editingFilter) {
      showFormError("Choose a destination folder.");
      return;
    }

    showFormError(null);

    const usedNames = new Set(
      ctx
        .getFilters()
        .filter((f) => !editingFilter || f.id !== editingFilter.id)
        .map((f) => f.name.toLowerCase())
    );
    const uniqueName = deduplicateFilterName(filterName, usedNames);

    await putRecord("filters", {
      id: editingFilter ? editingFilter.id : crypto.randomUUID(),
      name: uniqueName,
      courseId,
      filterType,
      filterValue,
      handleId,
      folderName
    });

    resetState();
    await ctx.onSaved();
  });

  return {
    refreshCourses() {
      courseDropdown.setItems(ctx.getCourses());
    },
    openForCreate,
    openForEdit
  };
}

