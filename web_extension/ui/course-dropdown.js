import { FILTER_TYPE_LABELS } from "../core/filter-matcher.js";

/**
 * Creates and mounts a custom searchable dropdown button supporting both
 * courses and save rules (passed as separate parameters to `setItems`).
 *
 * Selection shape:
 *   { kind: "course", id: number }
 *   | { kind: "rule", id: string, courseId: number }
 *   | null
 *
 * @param {HTMLElement} container
 * @param {object} options
 * @param {string} [options.placeholder]
 * @param {string} [options.searchPlaceholder]
 * @param {string} [options.emptyMessage]
 * @param {(selection: { kind: "course", id: number } | { kind: "rule", id: string, courseId: number }) => void} options.onSelect
 */
export function createCourseDropdown(container, options) {
  const placeholder = options?.placeholder ?? "Select a course or save rule";
  const searchPlaceholder = options?.searchPlaceholder ?? "Search courses or save rules…";
  const emptyMessage = options?.emptyMessage ?? "No items loaded";
  const onSelect = options?.onSelect ?? (() => {});

  let courses = [];
  let rules = [];
  let flatEntries = [];
  let selection = null;
  let activeIndex = -1;
  let isOpen = false;

  const root = document.createElement("div");
  root.className = "course-dropdown";

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "dropdown-trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");

  const triggerLabel = document.createElement("span");
  triggerLabel.className = "dropdown-trigger-label";
  triggerLabel.textContent = placeholder;

  const triggerCaret = document.createElement("span");
  triggerCaret.className = "dropdown-caret";
  triggerCaret.setAttribute("aria-hidden", "true");
  triggerCaret.textContent = "▾";

  trigger.append(triggerLabel, triggerCaret);

  const popover = document.createElement("div");
  popover.className = "dropdown-popover";
  popover.hidden = true;

  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.className = "dropdown-search";
  searchInput.placeholder = searchPlaceholder;
  searchInput.setAttribute("aria-label", searchPlaceholder);

  const list = document.createElement("ul");
  list.className = "dropdown-list";
  list.setAttribute("role", "listbox");

  popover.append(searchInput, list);
  root.append(trigger, popover);
  container.append(root);

  function getCourseName(courseId) {
    const course = courses.find((c) => c.id === courseId);
    return course ? course.name : `Unknown course #${courseId}`;
  }

  function isSameSelection(a, b) {
    if (!a || !b) return false;
    return a.kind === b.kind && a.id === b.id;
  }

  function updateTriggerLabel() {
    if (!selection) {
      triggerLabel.textContent = placeholder;
      triggerLabel.classList.add("is-placeholder");
      return;
    }

    if (selection.kind === "course") {
      const course = courses.find((c) => c.id === selection.id);
      if (course) {
        triggerLabel.textContent = course.name;
        triggerLabel.classList.remove("is-placeholder");
        return;
      }
    } else if (selection.kind === "rule") {
      const rule = rules.find((r) => r.id === selection.id);
      if (rule) {
        triggerLabel.textContent = rule.name;
        triggerLabel.classList.remove("is-placeholder");
        return;
      }
    }

    triggerLabel.textContent = placeholder;
    triggerLabel.classList.add("is-placeholder");
  }

  function renderOption(entry, idx) {
    const li = document.createElement("li");
    li.className = "dropdown-option";
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", String(isSameSelection(entry.selection, selection)));
    if (idx === activeIndex) {
      li.classList.add("is-active");
    }

    const nameSpan = document.createElement("span");
    nameSpan.className = "dropdown-option-name";
    nameSpan.textContent = entry.label;
    li.append(nameSpan);

    if (entry.sublabel) {
      const codeSpan = document.createElement("span");
      codeSpan.className = "dropdown-option-code";
      codeSpan.textContent = entry.sublabel;
      li.append(codeSpan);
    }

    li.addEventListener("mouseenter", () => {
      activeIndex = idx;
      updateActiveClass();
    });

    li.addEventListener("click", () => {
      commitSelection(entry.selection);
    });

    return li;
  }

  function renderList(matchingCourses, matchingRules) {
    list.textContent = "";
    flatEntries = [];

    if (matchingCourses.length === 0 && matchingRules.length === 0) {
      const empty = document.createElement("li");
      empty.className = "dropdown-empty";
      empty.textContent = courses.length === 0 && rules.length === 0 ? emptyMessage : "No matches found";
      list.append(empty);
      return;
    }

    if (matchingCourses.length > 0) {
      const heading = document.createElement("li");
      heading.className = "dropdown-group-heading";
      heading.setAttribute("role", "presentation");
      heading.textContent = "Courses";
      list.append(heading);

      for (const course of matchingCourses) {
        const entry = {
          selection: { kind: "course", id: course.id },
          label: course.name,
          sublabel: course.course_code || ""
        };
        const idx = flatEntries.length;
        flatEntries.push(entry);
        list.append(renderOption(entry, idx));
      }
    }

    if (matchingRules.length > 0) {
      const heading = document.createElement("li");
      heading.className = "dropdown-group-heading";
      heading.setAttribute("role", "presentation");
      heading.textContent = "Save rules";
      list.append(heading);

      for (const rule of matchingRules) {
        const typeLabel = FILTER_TYPE_LABELS[rule.filterType] ?? rule.filterType;
        const entry = {
          selection: { kind: "rule", id: rule.id, courseId: rule.courseId },
          label: rule.name,
          sublabel: `${getCourseName(rule.courseId)} · ${typeLabel}: "${rule.filterValue}"`
        };
        const idx = flatEntries.length;
        flatEntries.push(entry);
        list.append(renderOption(entry, idx));
      }
    }
  }

  function updateActiveClass() {
    const items = list.querySelectorAll(".dropdown-option");
    items.forEach((el, idx) => {
      el.classList.toggle("is-active", idx === activeIndex);
      if (idx === activeIndex) {
        el.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function applyFilter(query) {
    const q = query.trim().toLowerCase();

    const matchingCourses = q
      ? courses.filter((c) => {
          const name = c.name.toLowerCase();
          const code = (c.course_code ?? "").toLowerCase();
          const idStr = String(c.id);
          return name.includes(q) || code.includes(q) || idStr.includes(q);
        })
      : [...courses];

    const matchingRules = q
      ? rules.filter((r) => {
          const ruleName = r.name.toLowerCase();
          const courseName = getCourseName(r.courseId).toLowerCase();
          const typeLabel = (FILTER_TYPE_LABELS[r.filterType] ?? r.filterType).toLowerCase();
          const val = (r.filterValue ?? "").toLowerCase();
          return (
            ruleName.includes(q) ||
            courseName.includes(q) ||
            typeLabel.includes(q) ||
            val.includes(q)
          );
        })
      : [...rules];

    renderList(matchingCourses, matchingRules);

    const selectedIdx = flatEntries.findIndex((e) => isSameSelection(e.selection, selection));
    activeIndex = selectedIdx >= 0 ? selectedIdx : flatEntries.length > 0 ? 0 : -1;
    updateActiveClass();
  }

  function open({ initialQuery = "" } = {}) {
    if (trigger.disabled) return;
    if (!isOpen) {
      isOpen = true;
      popover.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
    }
    searchInput.value = initialQuery;
    applyFilter(initialQuery);
    searchInput.focus();
  }

  function close({ restoreFocus = false } = {}) {
    if (!isOpen) return;
    isOpen = false;
    popover.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) {
      trigger.focus();
    }
  }

  function commitSelection(next) {
    selection = next;
    updateTriggerLabel();
    close({ restoreFocus: true });
    onSelect(next);
  }

  trigger.addEventListener("click", () => {
    if (isOpen) {
      close();
    } else {
      open();
    }
  });

  trigger.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      open();
    }
  });

  searchInput.addEventListener("input", () => {
    applyFilter(searchInput.value);
  });

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close({ restoreFocus: true });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (flatEntries.length > 0) {
        activeIndex = (activeIndex + 1) % flatEntries.length;
        updateActiveClass();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (flatEntries.length > 0) {
        activeIndex = (activeIndex - 1 + flatEntries.length) % flatEntries.length;
        updateActiveClass();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < flatEntries.length) {
        commitSelection(flatEntries[activeIndex].selection);
      }
    }
  });

  document.addEventListener("click", (e) => {
    if (isOpen && !root.contains(e.target)) {
      close();
    }
  });

  updateTriggerLabel();

  return {
    setItems(nextCourses, nextRules = []) {
      courses = Array.isArray(nextCourses) ? [...nextCourses] : [];
      rules = Array.isArray(nextRules) ? [...nextRules] : [];

      if (selection) {
        const stillExists =
          selection.kind === "course"
            ? courses.some((c) => c.id === selection.id)
            : rules.some((r) => r.id === selection.id);
        if (!stillExists) {
          selection = null;
        }
      }

      updateTriggerLabel();
      if (isOpen) {
        applyFilter(searchInput.value);
      }
    },
    setSelected(nextSelection) {
      selection = nextSelection;
      updateTriggerLabel();
    },
    getSelected() {
      return selection;
    },
    isOpen() {
      return isOpen;
    },
    open,
    close,
    setDisabled(disabled) {
      trigger.disabled = Boolean(disabled);
      if (disabled) {
        close();
      }
    }
  };
}
