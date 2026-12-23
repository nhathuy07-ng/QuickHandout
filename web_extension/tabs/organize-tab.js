import { fetchCourseFileModules } from "../core/canvas-api.js";
import { deleteRecord, putRecord } from "../core/db.js";
import { FILTER_TYPE_LABELS, isFilterComplete, testFilterMatch, validateFilter } from "../core/filter-matcher.js";
import { pickDirectory } from "../core/fs.js";
import { createCourseDropdown } from "../ui/course-dropdown.js";

/**
 * Resolves a display name for a courseId using the loaded courses list.
 * Unmappable IDs render as `Unknown course #<id>`.
 */
function formatCourseName(courseId, courses) {
  const course = courses.find((c) => c.id === courseId);
  return course ? course.name : `Unknown course #${courseId}`;
}

/**
 * Initializes the Organize tab: missing-destination review panel,
 * new-filter form with live preview of matching files,
 * fixed-height existing filters list, and config export/import buttons.
 *
 * @param {HTMLElement} container - #panel-organize
 * @param {object} ctx
 * @param {() => object[]} ctx.getCourses
 * @param {() => object[]} ctx.getFilters
 * @param {() => Map<string, object>} ctx.getHandlesById
 * @param {() => Promise<void>} ctx.onFiltersChanged
 * @returns {{ refresh: () => void, showMissingDirReview: (missingFilters: object[]) => void }}
 */
export function initOrganizeTab(container, ctx) {
  container.textContent = "";

  const reviewArea = document.createElement("div");
  reviewArea.className = "review-area";
  reviewArea.hidden = true;

  const statusLine = document.createElement("div");
  statusLine.className = "status-line";
  statusLine.setAttribute("role", "status");
  statusLine.setAttribute("aria-live", "polite");

  // --- New filter form ---
  const form = document.createElement("form");
  form.className = "filter-form";
  form.noValidate = true;

  const formTitle = document.createElement("h4");
  formTitle.className = "section-heading";
  formTitle.textContent = "New filter";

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
  pickFolderBtn.textContent = "Choose folder";

  const pickedFolderLabel = document.createElement("span");
  pickedFolderLabel.className = "muted-label";
  pickedFolderLabel.textContent = "No folder selected";

  const addFilterBtn = document.createElement("button");
  addFilterBtn.type = "submit";
  addFilterBtn.className = "btn btn-primary";
  addFilterBtn.textContent = "Add filter";

  folderRow.append(pickFolderBtn, pickedFolderLabel, addFilterBtn);

  form.append(formTitle, courseSlot, ruleRow, errorLine, folderRow);

  // --- Live preview ---
  const previewSection = document.createElement("div");
  previewSection.className = "preview-section";

  const previewHeading = document.createElement("h4");
  previewHeading.className = "section-heading";
  previewHeading.textContent = "Matching preview";

  const previewList = document.createElement("ul");
  previewList.className = "preview-list";

  previewSection.append(previewHeading, previewList);

  // --- Existing filters (fixed-height scrollable container) ---
  const existingSection = document.createElement("div");
  existingSection.className = "existing-filters-section";

  const existingHeading = document.createElement("h4");
  existingHeading.className = "section-heading";
  existingHeading.textContent = "Existing filters";

  const existingList = document.createElement("ul");
  existingList.className = "filters-list";

  existingSection.append(existingHeading, existingList);

  // --- Footer export / import ---
  const footer = document.createElement("div");
  footer.className = "panel-footer";

  const exportBtn = document.createElement("button");
  exportBtn.type = "button";
  exportBtn.className = "btn btn-sm";
  exportBtn.textContent = "Export config";

  const importBtn = document.createElement("button");
  importBtn.type = "button";
  importBtn.className = "btn btn-sm";
  importBtn.textContent = "Import config";

  const importInput = document.createElement("input");
  importInput.type = "file";
  importInput.accept = "application/json,.json";
  importInput.hidden = true;

  footer.append(exportBtn, importBtn, importInput);

  container.append(reviewArea, statusLine, form, previewSection, existingSection, footer);

  let pickedDir = null;
  let previewFiles = [];
  let previewLoadId = 0;

  const courseDropdown = createCourseDropdown(courseSlot, {
    placeholder: "Select a course",
    onSelect(courseId) {
      loadPreviewFiles(courseId);
    }
  });

  function setStatus(message, isError = false) {
    statusLine.textContent = message;
    statusLine.classList.toggle("is-error", isError);
  }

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
      return;
    }

    if (previewFiles.length === 0) {
      const empty = document.createElement("li");
      empty.className = "preview-empty";
      empty.textContent = "No files in this course.";
      previewList.append(empty);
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

  function renderExistingFilters() {
    existingList.textContent = "";
    const filters = ctx.getFilters();
    const courses = ctx.getCourses();
    const handlesById = ctx.getHandlesById();

    if (filters.length === 0) {
      const empty = document.createElement("li");
      empty.className = "preview-empty";
      empty.textContent = "No filters saved.";
      existingList.append(empty);
      return;
    }

    for (const filter of filters) {
      const li = document.createElement("li");
      li.className = "filter-item";

      const info = document.createElement("div");
      info.className = "filter-item-info";

      const courseLabel = document.createElement("div");
      courseLabel.className = "filter-item-course";
      courseLabel.textContent = formatCourseName(filter.courseId, courses);

      const ruleLabel = document.createElement("div");
      ruleLabel.className = "filter-item-rule";
      const typeText = FILTER_TYPE_LABELS[filter.filterType] ?? filter.filterType;
      ruleLabel.textContent = `${typeText}: "${filter.filterValue}"`;

      const complete = isFilterComplete(filter, handlesById);
      const folderLabel = document.createElement("div");
      folderLabel.className = complete ? "filter-item-folder" : "filter-item-folder is-incomplete";
      folderLabel.textContent = complete
        ? `Folder: ${handlesById.get(filter.handleId)?.name || filter.folderName || "Selected"}`
        : "Incomplete (no folder)";

      info.append(courseLabel, ruleLabel, folderLabel);

      const actions = document.createElement("div");
      actions.className = "file-actions";

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn btn-sm";
      deleteBtn.textContent = "Delete";
      deleteBtn.addEventListener("click", async () => {
        try {
          await deleteRecord("filters", filter.id);
          await ctx.onFiltersChanged();
          setStatus("Filter deleted.");
        } catch (err) {
          setStatus(err instanceof Error ? err.message : String(err), true);
        }
      });

      actions.append(deleteBtn);
      li.append(info, actions);
      existingList.append(li);
    }
  }

  function showMissingDirReview(missingFilters) {
    if (!missingFilters || missingFilters.length === 0) {
      reviewArea.hidden = true;
      reviewArea.textContent = "";
      return;
    }

    reviewArea.hidden = false;
    renderMissingDirReview(reviewArea, missingFilters, ctx.getCourses(), {
      async onProceed(stagedChanges) {
        try {
          for (const [filterId, change] of stagedChanges.entries()) {
            const filter = missingFilters.find((f) => f.id === filterId);
            if (!filter) continue;

            if (change.action === "remove") {
              await deleteRecord("filters", filter.id);
            } else if (change.action === "pick" && change.dir) {
              await putRecord("dirHandles", change.dir);
              await putRecord("filters", {
                ...filter,
                handleId: change.dir.id,
                folderName: change.dir.name
              });
            } else if (change.action === "keep-null") {
              if (filter.handleId) {
                await putRecord("dirHandles", {
                  id: filter.handleId,
                  name: filter.folderName ?? "",
                  handle: null
                });
              }
              await putRecord("filters", {
                ...filter,
                handleId: null,
                folderName: null
              });
            }
          }

          reviewArea.hidden = true;
          reviewArea.textContent = "";
          await ctx.onFiltersChanged();
          setStatus("Applied missing-folder changes.");
        } catch (err) {
          setStatus(err instanceof Error ? err.message : String(err), true);
        }
      },
      onSkip() {
        reviewArea.hidden = true;
        reviewArea.textContent = "";
        setStatus("Skipped missing-folder review.");
      }
    });
  }

  async function exportFilters() {
    const exported = ctx.getFilters().map((f) => ({
      id: f.id,
      courseId: f.courseId,
      filterType: f.filterType,
      filterValue: f.filterValue
    }));

    const blob = new Blob([JSON.stringify({ version: 1, filters: exported }, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    try {
      await chrome.downloads.download({
        url,
        filename: "canvas-filters.json",
        saveAs: true
      });
      setStatus(`Exported ${exported.length} filter${exported.length === 1 ? "" : "s"}.`);
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  }

  async function importFilters(file) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed?.filters) ? parsed.filters : Array.isArray(parsed) ? parsed : null;
      if (!list) {
        throw new Error("Invalid filter export format.");
      }

      const imported = [];
      for (const item of list) {
        if (typeof item?.courseId !== "number") continue;
        const validation = validateFilter(item.filterType, item.filterValue);
        if (!validation.valid) continue;

        const record = {
          id: typeof item.id === "string" && item.id ? item.id : crypto.randomUUID(),
          courseId: item.courseId,
          filterType: item.filterType,
          filterValue: item.filterValue,
          handleId: null,
          folderName: null
        };
        await putRecord("filters", record);
        imported.push(record);
      }

      await ctx.onFiltersChanged();
      setStatus(`Imported ${imported.length} filter${imported.length === 1 ? "" : "s"}.`);

      if (imported.length > 0) {
        showMissingDirReview(imported);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err), true);
    }
  }

  // Event listeners
  typeSelect.addEventListener("change", renderPreview);
  valueInput.addEventListener("input", renderPreview);

  pickFolderBtn.addEventListener("click", async () => {
    try {
      pickedDir = await pickDirectory();
      pickedFolderLabel.textContent = pickedDir.name;
      pickedFolderLabel.classList.remove("is-placeholder");
      showFormError(null);
    } catch (err) {
      if (err?.name !== "AbortError") {
        setStatus(err instanceof Error ? err.message : String(err), true);
      }
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const courseId = courseDropdown.getSelected();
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

    if (!pickedDir) {
      showFormError("Choose a destination folder.");
      return;
    }

    showFormError(null);

    try {
      await putRecord("dirHandles", pickedDir);
      await putRecord("filters", {
        id: crypto.randomUUID(),
        courseId,
        filterType,
        filterValue,
        handleId: pickedDir.id,
        folderName: pickedDir.name
      });

      valueInput.value = "";
      pickedDir = null;
      pickedFolderLabel.textContent = "No folder selected";
      renderPreview();
      await ctx.onFiltersChanged();
      setStatus("Filter added.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err), true);
    }
  });

  exportBtn.addEventListener("click", exportFilters);
  importBtn.addEventListener("click", () => importInput.click());
  importInput.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    importInput.value = "";
    if (file) {
      await importFilters(file);
    }
  });

  renderPreview();
  renderExistingFilters();

  return {
    refresh() {
      courseDropdown.setCourses(ctx.getCourses());
      renderExistingFilters();
    },
    showMissingDirReview
  };
}

/**
 * Renders a batch review list for filters whose destination directory is missing or null.
 * Pending changes are committed ONLY when the user clicks "Proceed".
 * Clicking "Skip" discards all pending changes in this stage.
 */
function renderMissingDirReview(container, missingFilters, courses, callbacks) {
  container.textContent = "";

  const staged = new Map();
  for (const filter of missingFilters) {
    staged.set(filter.id, { action: "keep-null", dir: null });
  }

  const heading = document.createElement("h4");
  heading.className = "section-heading";
  heading.textContent = `Missing folder destinations (${missingFilters.length})`;

  const list = document.createElement("ul");
  list.className = "review-list";

  for (const filter of missingFilters) {
    const li = document.createElement("li");
    li.className = "review-item";

    const meta = document.createElement("div");
    meta.className = "filter-item-info";

    const courseEl = document.createElement("div");
    courseEl.className = "filter-item-course";
    courseEl.textContent = formatCourseName(filter.courseId, courses);

    const ruleEl = document.createElement("div");
    ruleEl.className = "filter-item-rule";
    const typeText = FILTER_TYPE_LABELS[filter.filterType] ?? filter.filterType;
    ruleEl.textContent = `${typeText}: "${filter.filterValue}"`;

    const stateEl = document.createElement("div");
    stateEl.className = "filter-item-folder is-incomplete";
    stateEl.textContent = "Pending: Keep without folder";

    meta.append(courseEl, ruleEl, stateEl);

    const controls = document.createElement("div");
    controls.className = "review-controls";

    const chooseBtn = document.createElement("button");
    chooseBtn.type = "button";
    chooseBtn.className = "btn btn-sm";
    chooseBtn.textContent = "Choose folder";
    chooseBtn.addEventListener("click", async () => {
      try {
        const dir = await pickDirectory();
        staged.set(filter.id, { action: "pick", dir });
        stateEl.textContent = `Pending: ${dir.name}`;
        stateEl.classList.remove("is-incomplete");
      } catch (err) {
        if (err?.name !== "AbortError") {
          stateEl.textContent = err instanceof Error ? err.message : String(err);
        }
      }
    });

    const keepBtn = document.createElement("button");
    keepBtn.type = "button";
    keepBtn.className = "btn btn-sm";
    keepBtn.textContent = "Take no action";
    keepBtn.addEventListener("click", () => {
      staged.set(filter.id, { action: "keep-null", dir: null });
      stateEl.textContent = "Pending: Keep without folder";
      stateEl.classList.add("is-incomplete");
    });

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn btn-sm";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", () => {
      staged.set(filter.id, { action: "remove", dir: null });
      stateEl.textContent = "Pending: Remove filter";
      stateEl.classList.add("is-incomplete");
    });

    controls.append(chooseBtn, keepBtn, removeBtn);
    li.append(meta, controls);
    list.append(li);
  }

  const footer = document.createElement("div");
  footer.className = "review-footer";

  const proceedBtn = document.createElement("button");
  proceedBtn.type = "button";
  proceedBtn.className = "btn btn-sm btn-primary";
  proceedBtn.textContent = "Proceed";
  proceedBtn.addEventListener("click", () => callbacks.onProceed(staged));

  const skipBtn = document.createElement("button");
  skipBtn.type = "button";
  skipBtn.className = "btn btn-sm";
  skipBtn.textContent = "Skip";
  skipBtn.addEventListener("click", () => callbacks.onSkip());

  footer.append(proceedBtn, skipBtn);
  container.append(heading, list, footer);
}

