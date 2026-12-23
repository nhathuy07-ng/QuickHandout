import { FILTER_TYPE_LABELS } from "../core/filter-matcher.js";

/**
 * Combined searchable dropdown button for courses and save rules.
 * Selection shape:
 *   { kind: "course", id: number }
 *   | { kind: "rule", id: string, courseId: number }
 *   | null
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
    return courses.find((c) => c.id === courseId)?.name ?? `Unknown course #${courseId}`;
  }

  function isSameSelection(a, b) {
    return Boolean(a && b && a.kind === b.kind && a.id === b.id);
  }

  function updateTriggerLabel() {
    let label = null;
    if (selection?.kind === "course") {
      label = courses.find((c) => c.id === selection.id)?.name ?? null;
    } else if (selection?.kind === "rule") {
      label = rules.find((r) => r.id === selection.id)?.name ?? null;
    }

    triggerLabel.textContent = label ?? placeholder;
    triggerLabel.classList.toggle("is-placeholder", !label);
  }

  function renderOption(entry, idx) {
    const li = document.createElement("li");
    li.className = "dropdown-option";
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", String(isSameSelection(entry.selection, selection)));
    if (idx === activeIndex) li.classList.add("is-active");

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
    li.addEventListener("click", () => commitSelection(entry.selection));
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
        list.append(renderOption(entry, flatEntries.length));
        flatEntries.push(entry);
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
        list.append(renderOption(entry, flatEntries.length));
        flatEntries.push(entry);
      }
    }
  }

  function updateActiveClass() {
    list.querySelectorAll(".dropdown-option").forEach((el, idx) => {
      el.classList.toggle("is-active", idx === activeIndex);
      if (idx === activeIndex) el.scrollIntoView({ block: "nearest" });
    });
  }

  function applyFilter(query) {
    const q = query.trim().toLowerCase();

    const matchingCourses = q
      ? courses.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.course_code ?? "").toLowerCase().includes(q) ||
            String(c.id).includes(q)
        )
      : [...courses];

    const matchingRules = q
      ? rules.filter((r) => {
          const typeLabel = (FILTER_TYPE_LABELS[r.filterType] ?? r.filterType).toLowerCase();
          return (
            r.name.toLowerCase().includes(q) ||
            getCourseName(r.courseId).toLowerCase().includes(q) ||
            typeLabel.includes(q) ||
            (r.filterValue ?? "").toLowerCase().includes(q)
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
    if (restoreFocus) trigger.focus();
  }

  function commitSelection(next) {
    selection = next;
    updateTriggerLabel();
    close({ restoreFocus: true });
    onSelect(next);
  }

  trigger.addEventListener("click", () => (isOpen ? close() : open()));
  trigger.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      open();
    }
  });
  searchInput.addEventListener("input", () => applyFilter(searchInput.value));
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close({ restoreFocus: true });
    } else if (e.key === "ArrowDown" && flatEntries.length > 0) {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % flatEntries.length;
      updateActiveClass();
    } else if (e.key === "ArrowUp" && flatEntries.length > 0) {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + flatEntries.length) % flatEntries.length;
      updateActiveClass();
    } else if (e.key === "Enter" && activeIndex >= 0 && activeIndex < flatEntries.length) {
      e.preventDefault();
      commitSelection(flatEntries[activeIndex].selection);
    }
  });
  document.addEventListener("click", (e) => {
    if (isOpen && !root.contains(e.target)) close();
  });

  updateTriggerLabel();

  return {
    setItems(nextCourses, nextRules = []) {
      courses = Array.isArray(nextCourses) ? [...nextCourses] : [];
      rules = Array.isArray(nextRules) ? [...nextRules] : [];
      if (selection) {
        const exists =
          selection.kind === "course"
            ? courses.some((c) => c.id === selection.id)
            : rules.some((r) => r.id === selection.id);
        if (!exists) selection = null;
      }
      updateTriggerLabel();
      if (isOpen) applyFilter(searchInput.value);
    },
    setSelected(nextSelection) {
      selection = nextSelection;
      updateTriggerLabel();
    },
    getSelected: () => selection,
    isOpen: () => isOpen,
    open,
    close,
    setDisabled(disabled) {
      trigger.disabled = Boolean(disabled);
      if (disabled) close();
    }
  };
}

