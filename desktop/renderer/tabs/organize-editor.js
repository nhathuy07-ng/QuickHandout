import {
  deduplicateRuleName,
  FILTER_TYPE_LABELS,
  testFilterMatch,
  validateFilter
} from "../core/filter-matcher.js";
import { createCourseDropdown } from "../ui/course-dropdown.js";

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

  const actionsRow = document.createElement("div");
  actionsRow.className = "editor-actions";

  const discardBtn = document.createElement("button");
  discardBtn.type = "button";
  discardBtn.className = "btn";
  discardBtn.textContent = "Discard change";

  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "btn btn-primary";
  submitBtn.textContent = "Add rule";

  actionsRow.append(discardBtn, submitBtn);
  form.append(formTitle, nameInput, courseSlot, ruleRow, errorLine, folderRow, previewSection, actionsRow);
  container.append(form);

  let editingRule = null;
  let folderPath = null;
  let folderName = null;
  let previewFiles = [];
  let previewLoadId = 0;

  const courseDropdown = createCourseDropdown(courseSlot, {
    placeholder: "Select a course",
    searchPlaceholder: "Search courses by name, code, or ID…",
    emptyMessage: "No courses loaded",
    onSelect(selection) {
      if (selection?.kind === "course") loadPreviewFiles(selection.id);
    }
  });

  function showFormError(message) {
    errorLine.hidden = !message;
    errorLine.textContent = message || "";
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
      const modules = await window.qh.canvas.getCourseFileModules(courseId);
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

    if (!courseDropdown.getSelected()) {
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

    showFormError(filterValue.length > 0 && !validation.valid ? validation.error : null);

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

    previewHeading.textContent = validation.valid
      ? `Matching preview (${matchCount}/${previewFiles.length})`
      : "Matching preview";
  }

  function resetState() {
    editingRule = null;
    folderPath = null;
    folderName = null;
    previewFiles = [];
    previewLoadId++;
    showFormError(null);
  }

  typeSelect.addEventListener("change", renderPreview);
  valueInput.addEventListener("input", renderPreview);

  pickFolderBtn.addEventListener("click", async () => {
    const picked = await window.qh.fs.pickDirectory();
    if (!picked) return;
    folderPath = picked.path;
    folderName = picked.name;
    pickedFolderLabel.textContent = folderPath;
    pickedFolderLabel.title = folderPath;
    showFormError(null);
  });

  discardBtn.addEventListener("click", () => {
    resetState();
    ctx.onCancel();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const ruleName = nameInput.value.trim();
    if (!ruleName) {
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

    if (!editingRule && !folderPath) {
      showFormError("Choose a destination folder.");
      return;
    }

    showFormError(null);

    const existing = ctx.getRules();
    const usedNames = new Set(
      existing.filter((r) => !editingRule || r.id !== editingRule.id).map((r) => r.name.toLowerCase())
    );
    const uniqueName = deduplicateRuleName(ruleName, usedNames);

    const record = {
      id: editingRule ? editingRule.id : crypto.randomUUID(),
      name: uniqueName,
      courseId,
      filterType,
      filterValue,
      folderPath,
      folderName
    };

    const next = editingRule
      ? existing.map((r) => (r.id === editingRule.id ? record : r))
      : [...existing, record];

    await window.qh.store.saveRules(next);
    resetState();
    await ctx.onSaved();
  });

  return {
    refreshCourses() {
      courseDropdown.setItems(ctx.getCourses());
    },
    openForCreate() {
      resetState();
      formTitle.textContent = "New rule";
      submitBtn.textContent = "Add rule";
      nameInput.value = "";
      typeSelect.value = "startsWith";
      valueInput.value = "";
      pickedFolderLabel.textContent = "No folder selected";
      pickedFolderLabel.title = "";
      courseDropdown.setItems(ctx.getCourses());
      courseDropdown.setSelected(null);
      renderPreview();
    },
    openForEdit(rule) {
      resetState();
      editingRule = rule;
      formTitle.textContent = "Edit rule";
      submitBtn.textContent = "Save rule";
      nameInput.value = rule.name;
      typeSelect.value = rule.filterType in FILTER_TYPE_LABELS ? rule.filterType : "startsWith";
      valueInput.value = rule.filterValue ?? "";
      folderPath = rule.folderPath ?? null;
      folderName = rule.folderName ?? null;
      pickedFolderLabel.textContent = folderPath || "No folder selected";
      pickedFolderLabel.title = folderPath || "";
      courseDropdown.setItems(ctx.getCourses());
      courseDropdown.setSelected({ kind: "course", id: rule.courseId });
      loadPreviewFiles(rule.courseId);
    }
  };
}

