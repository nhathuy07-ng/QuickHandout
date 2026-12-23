import { deleteRecord } from "../core/db.js";
import { FILTER_TYPE_LABELS, isFilterComplete, validateFilter } from "../core/filter-matcher.js";

function formatCourseName(courseId, courses) {
  const course = courses.find((c) => c.id === courseId);
  return course ? course.name : `Unknown course #${courseId}`;
}

/**
 * Mounts the Existing Filters list screen (Add filter button, Edit/Delete actions,
 * and config Export/Import). Importing parses the JSON in memory and hands it off
 * to the dedicated Import filters screen without writing to IndexedDB.
 *
 * @param {HTMLElement} container
 * @param {object} ctx
 * @param {() => object[]} ctx.getCourses
 * @param {() => object[]} ctx.getFilters
 * @param {() => Map<string, object>} ctx.getHandlesById
 * @param {() => Promise<void>} ctx.onFiltersChanged
 * @param {() => void} ctx.onAddFilter
 * @param {(filter: object) => void} ctx.onEditFilter
 * @param {(importedFilters: object[]) => void} ctx.onImportFilters
 * @returns {{ refresh: () => void }}
 */
export function createOrganizeListView(container, ctx) {
  container.textContent = "";

  const headerRow = document.createElement("div");
  headerRow.className = "organize-header";

  const heading = document.createElement("h4");
  heading.className = "section-heading organize-header-title";
  heading.textContent = "Save rules";

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "btn btn-sm btn-primary";
  addBtn.textContent = "Add rule";
  addBtn.addEventListener("click", () => ctx.onAddFilter());

  headerRow.append(heading, addBtn);

  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.className = "input list-search";
  searchInput.placeholder = "Search rules by name, course, type, or value…";
  searchInput.setAttribute("aria-label", "Search rules by name, course, type, or value");

  const existingList = document.createElement("ul");
  existingList.className = "filters-list";

  const counterLine = document.createElement("div");
  counterLine.className = "list-counter";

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
  container.append(headerRow, searchInput, existingList, counterLine, footer);

  function renderFilters() {
    existingList.textContent = "";
    const allFilters = ctx.getFilters();
    const courses = ctx.getCourses();
    const handlesById = ctx.getHandlesById();
    const q = searchInput.value.trim().toLowerCase();

    const filters = q
      ? allFilters.filter((filter) => {
        const courseName = formatCourseName(filter.courseId, courses).toLowerCase();
        const typeLabel = (FILTER_TYPE_LABELS[filter.filterType] ?? filter.filterType).toLowerCase();
        return (
          filter.name.toLowerCase().includes(q) ||
          courseName.includes(q) ||
          typeLabel.includes(q) ||
          filter.filterValue.toLowerCase().includes(q)
        );
      })
      : allFilters;

    if (filters.length === 0) {
      const empty = document.createElement("li");
      empty.className = "preview-empty";
      empty.textContent = allFilters.length === 0 ? "No save rules yet." : "No matching rules.";
      existingList.append(empty);
      counterLine.textContent = q
        ? `0 of ${allFilters.length} rule${allFilters.length === 1 ? "" : "s"}`
        : "0 rules";
      return;
    }

    counterLine.textContent = q
      ? `${filters.length} of ${allFilters.length} rule${allFilters.length === 1 ? "" : "s"}`
      : `${allFilters.length} rule${allFilters.length === 1 ? "" : "s"}`;

    for (const filter of filters) {
      const li = document.createElement("li");
      li.className = "filter-item";

      const info = document.createElement("div");
      info.className = "filter-item-info";

      const courseLabel = document.createElement("div");
      courseLabel.className = "filter-item-course";
      courseLabel.textContent = `${filter.name} — ${formatCourseName(filter.courseId, courses)}`;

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

  async function exportFilters() {
    const exported = ctx.getFilters().map((f) => ({
      id: f.id,
      name: f.name,
      courseId: f.courseId,
      filterType: f.filterType,
      filterValue: f.filterValue
    }));

    const blob = new Blob([JSON.stringify({ version: 2, filters: exported }, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    try {
      await chrome.downloads.download({
        url,
        filename: "canvas-save-rules.json",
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

    const pending = [];
    for (const item of list) {
      if (typeof item?.courseId !== "number") continue;
      if (typeof item?.name !== "string" || item.name.trim().length === 0) continue;
      const validation = validateFilter(item.filterType, item.filterValue);
      if (!validation.valid) continue;

      pending.push({
        id: crypto.randomUUID(),
        name: item.name.trim(),
        courseId: item.courseId,
        filterType: item.filterType,
        filterValue: item.filterValue,
        handleId: null,
        folderName: null
      });
    }

    if (pending.length > 0) {
      ctx.onImportFilters(pending);
    }
  }

  searchInput.addEventListener("input", renderFilters);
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
    focusSearch(initialKey = "") {
      searchInput.focus();
      if (initialKey) {
        searchInput.value += initialKey;
        renderFilters();
      }
      return true;
    }
  };
}
