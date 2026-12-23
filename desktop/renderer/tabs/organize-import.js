import { deduplicateRuleName, FILTER_TYPE_LABELS } from "../core/filter-matcher.js";

function formatCourseName(courseId, courses) {
  return courses.find((c) => c.id === courseId)?.name ?? `Unknown course #${courseId}`;
}

export function createOrganizeImportView(container, ctx) {
  container.textContent = "";

  const heading = document.createElement("h4");
  heading.className = "section-heading import-heading";
  heading.textContent = "Import rules";

  const note = document.createElement("div");
  note.className = "import-note";
  note.textContent =
    "Local folder paths are omitted from exports for cross-platform compatibility. Choose a folder for each rule below, or leave it unset to configure later.";

  const modeBox = document.createElement("fieldset");
  modeBox.className = "import-mode-box";

  const keepLabel = document.createElement("label");
  keepLabel.className = "import-mode-option";
  const keepRadio = document.createElement("input");
  keepRadio.type = "radio";
  keepRadio.name = "import-mode";
  keepRadio.value = "keep";
  keepRadio.checked = true;
  keepLabel.append(keepRadio, " Keep existing rules");

  const eraseLabel = document.createElement("label");
  eraseLabel.className = "import-mode-option";
  const eraseRadio = document.createElement("input");
  eraseRadio.type = "radio";
  eraseRadio.name = "import-mode";
  eraseRadio.value = "erase";
  eraseLabel.append(eraseRadio, " Erase existing rules");

  modeBox.append(keepLabel, eraseLabel);

  const list = document.createElement("ul");
  list.className = "filters-list";

  const footer = document.createElement("div");
  footer.className = "editor-actions";

  const skipBtn = document.createElement("button");
  skipBtn.type = "button";
  skipBtn.className = "btn";
  skipBtn.textContent = "Skip";

  const proceedBtn = document.createElement("button");
  proceedBtn.type = "button";
  proceedBtn.className = "btn btn-primary";
  proceedBtn.textContent = "Proceed";

  footer.append(skipBtn, proceedBtn);
  container.append(heading, note, modeBox, list, footer);

  let mode = "import"; // "import" | "missing"
  let pendingRules = [];
  let staged = new Map();

  function updateStateLabel(el, entry) {
    if (entry.action === "pick" && entry.dir) {
      el.textContent = `Pending: ${entry.dir.path}`;
      el.classList.remove("is-incomplete");
    } else if (entry.action === "remove") {
      el.textContent = mode === "import" ? "Pending: Skip rule" : "Pending: Remove rule";
      el.classList.add("is-incomplete");
    } else {
      el.textContent = "Pending: Keep without folder";
      el.classList.add("is-incomplete");
    }
  }

  function render() {
    list.textContent = "";
    const courses = ctx.getCourses();
    modeBox.hidden = mode !== "import";
    heading.textContent =
      mode === "import"
        ? `Import rules (${pendingRules.length})`
        : `Import rules (${pendingRules.length} missing folder)`;

    for (const rule of pendingRules) {
      const entry = staged.get(rule.id) ?? { action: "keep-null", dir: null };

      const li = document.createElement("li");
      li.className = "review-item";

      const meta = document.createElement("div");
      meta.className = "filter-item-info";

      const nameEl = document.createElement("div");
      nameEl.className = "filter-item-course";
      nameEl.textContent = `${rule.name} — ${formatCourseName(rule.courseId, courses)}`;

      const ruleEl = document.createElement("div");
      ruleEl.className = "filter-item-rule";
      const typeText = FILTER_TYPE_LABELS[rule.filterType] ?? rule.filterType;
      ruleEl.textContent = `${typeText}: "${rule.filterValue}"`;

      const stateEl = document.createElement("div");
      stateEl.className = "filter-item-folder is-incomplete";
      updateStateLabel(stateEl, entry);

      meta.append(nameEl, ruleEl, stateEl);

      const controls = document.createElement("div");
      controls.className = "review-controls";

      const chooseBtn = document.createElement("button");
      chooseBtn.type = "button";
      chooseBtn.className = "btn btn-sm";
      chooseBtn.textContent = "Save to folder";
      chooseBtn.addEventListener("click", async () => {
        const dir = await window.qh.fs.pickDirectory();
        if (!dir) return;
        const next = { action: "pick", dir };
        staged.set(rule.id, next);
        updateStateLabel(stateEl, next);
      });

      const keepBtn = document.createElement("button");
      keepBtn.type = "button";
      keepBtn.className = "btn btn-sm";
      keepBtn.textContent = "Take no action";
      keepBtn.addEventListener("click", () => {
        const next = { action: "keep-null", dir: null };
        staged.set(rule.id, next);
        updateStateLabel(stateEl, next);
      });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn btn-sm";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => {
        const next = { action: "remove", dir: null };
        staged.set(rule.id, next);
        updateStateLabel(stateEl, next);
      });

      controls.append(chooseBtn, keepBtn, removeBtn);
      li.append(meta, controls);
      list.append(li);
    }
  }

  function initPending(nextMode, items) {
    mode = nextMode;
    pendingRules = items;
    staged = new Map(items.map((r) => [r.id, { action: "keep-null", dir: null }]));
    keepRadio.checked = true;
    eraseRadio.checked = false;
    render();
  }

  proceedBtn.addEventListener("click", async () => {
    proceedBtn.disabled = true;
    skipBtn.disabled = true;

    try {
      const existing = ctx.getRules();
      let nextRules;

      if (mode === "import") {
        const base = eraseRadio.checked ? [] : [...existing];
        const usedNames = new Set(base.map((r) => r.name.toLowerCase()));
        nextRules = [...base];

        for (const rule of pendingRules) {
          const change = staged.get(rule.id) ?? { action: "keep-null", dir: null };
          if (change.action === "remove") continue;

          nextRules.push({
            id: crypto.randomUUID(),
            name: deduplicateRuleName(rule.name, usedNames),
            courseId: rule.courseId,
            filterType: rule.filterType,
            filterValue: rule.filterValue,
            folderPath: change.action === "pick" && change.dir ? change.dir.path : null,
            folderName: change.action === "pick" && change.dir ? change.dir.name : null
          });
        }
      } else {
        const byId = new Map(pendingRules.map((r) => [r.id, staged.get(r.id)]));
        nextRules = [];

        for (const rule of existing) {
          if (!byId.has(rule.id)) {
            nextRules.push(rule);
            continue;
          }
          const change = byId.get(rule.id) ?? { action: "keep-null", dir: null };
          if (change.action === "remove") continue;
          if (change.action === "pick" && change.dir) {
            nextRules.push({ ...rule, folderPath: change.dir.path, folderName: change.dir.name });
          } else {
            nextRules.push({ ...rule, folderPath: null, folderName: null });
          }
        }
      }

      await window.qh.store.saveRules(nextRules);
      pendingRules = [];
      staged = new Map();
      await ctx.onDone();
    } finally {
      proceedBtn.disabled = false;
      skipBtn.disabled = false;
    }
  });

  skipBtn.addEventListener("click", async () => {
    pendingRules = [];
    staged = new Map();
    await ctx.onDone();
  });

  return {
    openForImport: (items) => initPending("import", items),
    openForMissingReview: (items) => initPending("missing", items)
  };
}

