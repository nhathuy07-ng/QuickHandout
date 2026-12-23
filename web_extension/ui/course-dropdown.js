/**
 * Creates and mounts a custom searchable dropdown button.
 * Clicking the button opens a popover with a search input and scrollable list.
 * Supports keyboard navigation (ArrowUp/Down, Enter, Escape) and outside-click close.
 *
 * @param {HTMLElement} container
 * @param {object} options
 * @param {string} [options.placeholder]
 * @param {(courseId: number) => void} options.onSelect
 * @returns {{
 *   setCourses: (courses: Array<{ id: number, name: string, course_code?: string }>) => void,
 *   setSelected: (courseId: number | null) => void,
 *   getSelected: () => number | null,
 *   setDisabled: (disabled: boolean) => void
 * }}
 */
export function createCourseDropdown(container, options) {
  const placeholder = options?.placeholder ?? "Select a course";
  const onSelect = options?.onSelect ?? (() => {});

  let courses = [];
  let filtered = [];
  let selectedId = null;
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
  searchInput.placeholder = "Search courses by name, code, or ID…";
  searchInput.setAttribute("aria-label", "Search courses by name, code, or ID");

  const list = document.createElement("ul");
  list.className = "dropdown-list";
  list.setAttribute("role", "listbox");

  popover.append(searchInput, list);
  root.append(trigger, popover);
  container.append(root);

  function updateTriggerLabel() {
    const course = courses.find((c) => c.id === selectedId);
    if (course) {
      triggerLabel.textContent = course.name;
      triggerLabel.classList.remove("is-placeholder");
    } else {
      triggerLabel.textContent = placeholder;
      triggerLabel.classList.add("is-placeholder");
    }
  }

  function renderList() {
    list.textContent = "";

    if (filtered.length === 0) {
      const empty = document.createElement("li");
      empty.className = "dropdown-empty";
      empty.textContent = courses.length === 0 ? "No courses loaded" : "No matching courses";
      list.append(empty);
      return;
    }

    filtered.forEach((course, idx) => {
      const li = document.createElement("li");
      li.className = "dropdown-option";
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(course.id === selectedId));
      li.dataset.courseId = String(course.id);
      if (idx === activeIndex) {
        li.classList.add("is-active");
      }

      const nameSpan = document.createElement("span");
      nameSpan.className = "dropdown-option-name";
      nameSpan.textContent = course.name;
      li.append(nameSpan);

      if (course.course_code) {
        const codeSpan = document.createElement("span");
        codeSpan.className = "dropdown-option-code";
        codeSpan.textContent = course.course_code;
        li.append(codeSpan);
      }

      li.addEventListener("mouseenter", () => {
        activeIndex = idx;
        updateActiveClass();
      });

      li.addEventListener("click", () => {
        selectCourse(course.id);
      });

      list.append(li);
    });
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
    if (!q) {
      filtered = [...courses];
    } else {
      filtered = courses.filter((c) => {
        const name = c.name.toLowerCase();
        const code = (c.course_code ?? "").toLowerCase();
        const idStr = String(c.id);
        return name.includes(q) || code.includes(q) || idStr.includes(q);
      });
    }

    const selectedIdx = filtered.findIndex((c) => c.id === selectedId);
    activeIndex = selectedIdx >= 0 ? selectedIdx : filtered.length > 0 ? 0 : -1;
    renderList();
  }

  function open() {
    if (isOpen || trigger.disabled) return;
    isOpen = true;
    popover.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    searchInput.value = "";
    applyFilter("");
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

  function selectCourse(courseId) {
    selectedId = courseId;
    updateTriggerLabel();
    close({ restoreFocus: true });
    onSelect(courseId);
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
      if (filtered.length > 0) {
        activeIndex = (activeIndex + 1) % filtered.length;
        updateActiveClass();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length > 0) {
        activeIndex = (activeIndex - 1 + filtered.length) % filtered.length;
        updateActiveClass();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < filtered.length) {
        selectCourse(filtered[activeIndex].id);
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
    setCourses(nextCourses) {
      courses = Array.isArray(nextCourses) ? [...nextCourses] : [];
      if (selectedId !== null && !courses.some((c) => c.id === selectedId)) {
        selectedId = null;
      }
      updateTriggerLabel();
      if (isOpen) {
        applyFilter(searchInput.value);
      }
    },
    setSelected(courseId) {
      selectedId = courseId;
      updateTriggerLabel();
    },
    getSelected() {
      return selectedId;
    },
    setDisabled(disabled) {
      trigger.disabled = Boolean(disabled);
      if (disabled) {
        close();
      }
    }
  };
}

