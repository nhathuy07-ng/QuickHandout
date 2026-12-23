import { FILTER_TYPE_LABELS, isRuleComplete, validateFilter } from "../core/filter-matcher.js";

function formatCourseName(courseId, courses) {
  return courses.find((c) => c.id === courseId)?.name ?? `Unknown course #${courseId}`;
}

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
  addBtn.addEventListener("click", () => ctx.onAddRule());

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

  function renderRules() {
    existingList.textContent = "";
    const allRules = ctx.getRules();
    const courses = ctx.getCourses();
    const q = searchInput.value.trim().toLowerCase();

    const rules = q
      ? allRules.filter((rule) => {
          const courseName = formatCourseName(rule.courseId, courses).toLowerCase();
          const typeLabel = (FILTER_TYPE_LABELS[rule.filterType] ?? rule.filterType).toLowerCase();
          return (
            rule.name.toLowerCase().includes(q) ||
            courseName.includes(q) ||
            typeLabel.includes(q) ||
            rule.filterValue.toLowerCase().includes(q)
          );
        })
      : allRules;

    if (rules.length === 0) {
      const empty = document.createElement("li");
      empty.className = "preview-empty";
      empty.textContent = allRules.length === 0 ? "No save rules yet." : "No matching rules.";
      existingList.append(empty);
      counterLine.textContent = q
        ? `0 of ${allRules.length} rule${allRules.length === 1 ? "" : "s"}`
        : "0 rules";
      return;
    }

    counterLine.textContent = q
      ? `${rules.length} of ${allRules.length} rule${allRules.length === 1 ? "" : "s"}`
      : `${allRules.length} rule${allRules.length === 1 ? "" : "s"}`;

    for (const rule of rules) {
      const li = document.createElement("li");
      li.className = "filter-item";

      const info = document.createElement("div");
      info.className = "filter-item-info";

      const courseLabel = document.createElement("div");
      courseLabel.className = "filter-item-course";
      courseLabel.textContent = `${rule.name} — ${formatCourseName(rule.courseId, courses)}`;

      const ruleLabel = document.createElement("div");
      ruleLabel.className = "filter-item-rule";
      const typeText = FILTER_TYPE_LABELS[rule.filterType] ?? rule.filterType;
      ruleLabel.textContent = `${typeText}: "${rule.filterValue}"`;

      const complete = isRuleComplete(rule);
      const folderLabel = document.createElement("div");
      folderLabel.className = complete ? "filter-item-folder" : "filter-item-folder is-incomplete";
      folderLabel.textContent = complete ? `Folder: ${rule.folderPath}` : "Incomplete (no folder)";
      folderLabel.title = complete ? rule.folderPath : "";

      info.append(courseLabel, ruleLabel, folderLabel);

      const actions = document.createElement("div");
      actions.className = "file-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-sm";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => ctx.onEditRule(rule));

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn btn-sm";
      deleteBtn.textContent = "Delete";
      deleteBtn.addEventListener("click", async () => {
        const next = ctx.getRules().filter((r) => r.id !== rule.id);
        await window.qh.store.saveRules(next);
        await ctx.onRulesChanged();
      });

      actions.append(editBtn, deleteBtn);
      li.append(info, actions);
      existingList.append(li);
    }
  }

  function exportRules() {
    const exported = ctx.getRules().map((r) => ({
      id: r.id,
      name: r.name,
      courseId: r.courseId,
      filterType: r.filterType,
      filterValue: r.filterValue
    }));

    const blob = new Blob([JSON.stringify({ version: 2, filters: exported }, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "canvas-save-rules.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function importRules(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed?.filters) ? parsed.filters : Array.isArray(parsed) ? parsed : null;
    if (!list) return;

    const pending = [];
    for (const item of list) {
      if (typeof item?.courseId !== "number") continue;
      if (typeof item?.name !== "string" || item.name.trim().length === 0) continue;
      if (!validateFilter(item.filterType, item.filterValue).valid) continue;

      pending.push({
        id: crypto.randomUUID(),
        name: item.name.trim(),
        courseId: item.courseId,
        filterType: item.filterType,
        filterValue: item.filterValue,
        folderPath: null,
        folderName: null
      });
    }

    if (pending.length > 0) {
      ctx.onImportRules(pending);
    }
  }

  searchInput.addEventListener("input", renderRules);
  exportBtn.addEventListener("click", exportRules);
  importBtn.addEventListener("click", () => importInput.click());
  importInput.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    importInput.value = "";
    if (file) await importRules(file);
  });

  renderRules();

  return {
    refresh: renderRules,
    focusSearch(initialKey = "") {
      searchInput.focus();
      if (initialKey) {
        searchInput.value += initialKey;
        renderRules();
      }
      return true;
    }
  };
}

