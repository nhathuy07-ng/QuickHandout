import { deleteRecord, putRecord } from "../core/db.js";
import { deduplicateFilterName, FILTER_TYPE_LABELS } from "../core/filter-matcher.js";
import { pickDirectory } from "../core/fs.js";

function formatCourseName(courseId, courses) {
  const course = courses.find((c) => c.id === courseId);
  return course ? course.name : `Unknown course #${courseId}`;
}

/**
 * Mounts the dedicated "Import filters" screen (also used to resolve missing
 * directory destinations on startup).
 *
 * In import mode, NO changes are written to IndexedDB until the user clicks
 * "Proceed". Clicking "Skip" discards all pending state.
 *
 * @param {HTMLElement} container
 * @param {object} ctx
 * @param {() => object[]} ctx.getCourses
 * @param {() => object[]} ctx.getFilters
 * @param {() => Promise<void>} ctx.onDone
 * @returns {{
 *   openForImport: (importedFilters: object[]) => void,
 *   openForMissingReview: (missingFilters: object[]) => void
 * }}
 */
export function createOrganizeImportView(container, ctx) {
  container.textContent = "";

  const heading = document.createElement("h4");
  heading.className = "section-heading import-heading";
  heading.textContent = "Import filters";

  const note = document.createElement("div");
  note.className = "import-note";
  note.textContent =
    "Because of browser security restrictions, local folder paths cannot be exported or restored automatically. Choose a folder for each filter below, or leave it unset to configure later.";

  const modeBox = document.createElement("fieldset");
  modeBox.className = "import-mode-box";

  const keepLabel = document.createElement("label");
  keepLabel.className = "import-mode-option";
  const keepRadio = document.createElement("input");
  keepRadio.type = "radio";
  keepRadio.name = "import-mode";
  keepRadio.value = "keep";
  keepRadio.checked = true;
  keepLabel.append(keepRadio, " Keep existing filters");

  const eraseLabel = document.createElement("label");
  eraseLabel.className = "import-mode-option";
  const eraseRadio = document.createElement("input");
  eraseRadio.type = "radio";
  eraseRadio.name = "import-mode";
  eraseRadio.value = "erase";
  eraseLabel.append(eraseRadio, " Erase existing filters");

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
  let pendingFilters = [];
  let staged = new Map();

  function render() {
    list.textContent = "";
    const courses = ctx.getCourses();
    modeBox.hidden = mode !== "import";
    heading.textContent =
      mode === "import"
        ? `Import filters (${pendingFilters.length})`
        : `Import filters (${pendingFilters.length} missing folder)`;

    for (const filter of pendingFilters) {
      const entry = staged.get(filter.id) ?? { action: "keep-null", dir: null };

      const li = document.createElement("li");
      li.className = "review-item";

      const meta = document.createElement("div");
      meta.className = "filter-item-info";

      const nameEl = document.createElement("div");
      nameEl.className = "filter-item-course";
      nameEl.textContent = `${filter.name} — ${formatCourseName(filter.courseId, courses)}`;

      const ruleEl = document.createElement("div");
      ruleEl.className = "filter-item-rule";
      const typeText = FILTER_TYPE_LABELS[filter.filterType] ?? filter.filterType;
      ruleEl.textContent = `${typeText}: "${filter.filterValue}"`;

      const stateEl = document.createElement("div");
      stateEl.className = "filter-item-folder is-incomplete";
      updateStateLabel(stateEl, entry);

      meta.append(nameEl, ruleEl, stateEl);

      const controls = document.createElement("div");
      controls.className = "review-controls";

      const chooseBtn = document.createElement("button");
      chooseBtn.type = "button";
      chooseBtn.className = "btn btn-sm";
      chooseBtn.textContent = "Choose folder";
      chooseBtn.addEventListener("click", async () => {
        try {
          const dir = await pickDirectory();
          const next = { action: "pick", dir };
          staged.set(filter.id, next);
          updateStateLabel(stateEl, next);
        } catch (err) {
          if (err?.name !== "AbortError") {
            stateEl.textContent = err instanceof Error ? err.message : String(err);
            stateEl.classList.add("is-incomplete");
          }
        }
      });

      const keepBtn = document.createElement("button");
      keepBtn.type = "button";
      keepBtn.className = "btn btn-sm";
      keepBtn.textContent = "Take no action";
      keepBtn.addEventListener("click", () => {
        const next = { action: "keep-null", dir: null };
        staged.set(filter.id, next);
        updateStateLabel(stateEl, next);
      });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn btn-sm";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => {
        const next = { action: "remove", dir: null };
        staged.set(filter.id, next);
        updateStateLabel(stateEl, next);
      });

      controls.append(chooseBtn, keepBtn, removeBtn);
      li.append(meta, controls);
      list.append(li);
    }
  }

  function updateStateLabel(el, entry) {
    if (entry.action === "pick" && entry.dir) {
      el.textContent = `Pending: ${entry.dir.name}`;
      el.classList.remove("is-incomplete");
    } else if (entry.action === "remove") {
      el.textContent = mode === "import" ? "Pending: Skip filter" : "Pending: Remove filter";
      el.classList.add("is-incomplete");
    } else {
      el.textContent = "Pending: Keep without folder";
      el.classList.add("is-incomplete");
    }
  }

  function initPending(nextMode, items) {
    mode = nextMode;
    pendingFilters = items;
    staged = new Map();
    keepRadio.checked = true;
    eraseRadio.checked = false;

    for (const filter of pendingFilters) {
      staged.set(filter.id, { action: "keep-null", dir: null });
    }
    render();
  }

  proceedBtn.addEventListener("click", async () => {
    proceedBtn.disabled = true;
    skipBtn.disabled = true;

    try {
      const existingFilters = ctx.getFilters();

      if (mode === "import") {
        const eraseExisting = eraseRadio.checked;
        if (eraseExisting) {
          for (const existing of existingFilters) {
            await deleteRecord("filters", existing.id);
          }
        }

        const usedNames = new Set(
          eraseExisting
            ? []
            : existingFilters.map((f) => f.name.toLowerCase())
        );

        for (const filter of pendingFilters) {
          const change = staged.get(filter.id) ?? { action: "keep-null", dir: null };
          if (change.action === "remove") continue;

          const uniqueName = deduplicateFilterName(filter.name, usedNames);

          if (change.action === "pick" && change.dir) {
            await putRecord("dirHandles", change.dir);
            await putRecord("filters", {
              id: crypto.randomUUID(),
              name: uniqueName,
              courseId: filter.courseId,
              filterType: filter.filterType,
              filterValue: filter.filterValue,
              handleId: change.dir.id,
              folderName: change.dir.name
            });
          } else {
            await putRecord("filters", {
              id: crypto.randomUUID(),
              name: uniqueName,
              courseId: filter.courseId,
              filterType: filter.filterType,
              filterValue: filter.filterValue,
              handleId: null,
              folderName: null
            });
          }
        }
      } else {
        for (const filter of pendingFilters) {
          const change = staged.get(filter.id) ?? { action: "keep-null", dir: null };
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
      }

      pendingFilters = [];
      staged = new Map();
      await ctx.onDone();
    } finally {
      proceedBtn.disabled = false;
      skipBtn.disabled = false;
    }
  });

  skipBtn.addEventListener("click", async () => {
    pendingFilters = [];
    staged = new Map();
    await ctx.onDone();
  });

  return {
    openForImport(items) {
      initPending("import", items);
    },
    openForMissingReview(items) {
      initPending("missing", items);
    }
  };
}

