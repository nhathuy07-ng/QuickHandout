import { deleteRecord, putRecord } from "../core/db.js";
import { FILTER_TYPE_LABELS, isFilterComplete, validateFilter } from "../core/filter-matcher.js";
import { pickDirectory } from "../core/fs.js";

function formatCourseName(courseId, courses) {
  const course = courses.find((c) => c.id === courseId);
  return course ? course.name : `Unknown course #${courseId}`;
}

/**
 * Mounts the Existing Filters list screen (including missing-destination review,
 * Add filter button, Edit/Delete actions, and config Export/Import).
 *
 * @param {HTMLElement} container
 * @param {object} ctx
 * @param {() => object[]} ctx.getCourses
 * @param {() => object[]} ctx.getFilters
 * @param {() => Map<string, object>} ctx.getHandlesById
 * @param {() => Promise<void>} ctx.onFiltersChanged
 * @param {() => void} ctx.onAddFilter
 * @param {(filter: object) => void} ctx.onEditFilter
 * @returns {{ refresh: () => void, showMissingDirReview: (missingFilters: object[]) => void }}
 */
export function createOrganizeListView(container, ctx) {
  container.textContent = "";

  const reviewArea = document.createElement("div");
  reviewArea.className = "review-area";
  reviewArea.hidden = true;

  const headerRow = document.createElement("div");
  headerRow.className = "organize-header";

  const heading = document.createElement("h4");
  heading.className = "section-heading organize-header-title";
  heading.textContent = "Existing filters";

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "btn btn-sm btn-primary";
  addBtn.textContent = "Add filter";
  addBtn.addEventListener("click", () => ctx.onAddFilter());

  headerRow.append(heading, addBtn);

  const existingList = document.createElement("ul");
  existingList.className = "filters-list";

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
  container.append(reviewArea, headerRow, existingList, footer);

  function renderFilters() {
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
      courseLabel.textContent = filter.name
        ? `${filter.name} — ${formatCourseName(filter.courseId, courses)}`
        : formatCourseName(filter.courseId, courses);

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

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-sm";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => ctx.onEditFilter(filter));

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn btn-sm";
      deleteBtn.textContent = "Delete";
      deleteBtn.addEventListener("click", async () => {
        await deleteRecord("filters", filter.id);
        await ctx.onFiltersChanged();
      });

      actions.append(editBtn, deleteBtn);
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
      },
      onSkip() {
        reviewArea.hidden = true;
        reviewArea.textContent = "";
      }
    });
  }

  async function exportFilters() {
    const exported = ctx.getFilters().map((f) => ({
      id: f.id,
      name: typeof f.name === "string" ? f.name : "",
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
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  }

  async function importFilters(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed?.filters) ? parsed.filters : Array.isArray(parsed) ? parsed : null;
    if (!list) return;

    const imported = [];
    for (const item of list) {
      if (typeof item?.courseId !== "number") continue;
      const validation = validateFilter(item.filterType, item.filterValue);
      if (!validation.valid) continue;

      const record = {
        id: typeof item.id === "string" && item.id ? item.id : crypto.randomUUID(),
        name: typeof item.name === "string" ? item.name.trim() : "",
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
    if (imported.length > 0) {
      showMissingDirReview(imported);
    }
  }

  exportBtn.addEventListener("click", exportFilters);
  importBtn.addEventListener("click", () => importInput.click());
  importInput.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    importInput.value = "";
    if (file) {
      await importFilters(file);
    }
  });

  renderFilters();

  return {
    refresh: renderFilters,
    showMissingDirReview
  };
}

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
    courseEl.textContent = filter.name
      ? `${filter.name} — ${formatCourseName(filter.courseId, courses)}`
      : formatCourseName(filter.courseId, courses);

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

