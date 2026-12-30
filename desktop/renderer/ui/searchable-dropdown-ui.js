function isSameDropdownValue(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  return a.kind === b.kind && a.id === b.id;
}

function dispatchDropdownQuery(handle, query) {
  handle.rootEl.dispatchEvent(new CustomEvent("dropdown:query", { detail: { query } }));
}

function updateDropdownTriggerLabel(handle) {
  const label = handle.selectedLabel;
  handle.triggerLabelEl.textContent = label || handle.placeholder;
  handle.triggerLabelEl.classList.toggle("is-placeholder", !label);
}

function syncActiveOptionHighlight(handle, { autoScroll = false } = {}) {
  const optionEls = handle.listEl.querySelectorAll(".dropdown-option");
  optionEls.forEach((el, idx) => {
    const isActive = idx === handle.activeIndex;
    el.classList.toggle("is-active", isActive);
    if (autoScroll && isActive) {
      el.scrollIntoView({ block: "nearest" });
    }
  });
}

function commitDropdownOption(handle, option) {
  handle.selectedValue = option.value;
  handle.selectedLabel = option.label;
  updateDropdownTriggerLabel(handle);
  closeDropdown(handle, { restoreFocus: true });
  handle.rootEl.dispatchEvent(
    new CustomEvent("dropdown:select", { detail: { value: option.value } })
  );
}

function buildDropdownOptionItem(handle, option, flatIndex) {
  const li = document.createElement("li");
  li.className = "dropdown-option";
  li.setAttribute("role", "option");
  li.setAttribute(
    "aria-selected",
    String(isSameDropdownValue(option.value, handle.selectedValue))
  );
  if (flatIndex === handle.activeIndex) {
    li.classList.add("is-active");
  }

  const nameSpan = document.createElement("span");
  nameSpan.className = "dropdown-option-name";
  nameSpan.textContent = option.label;
  li.append(nameSpan);

  if (option.sublabel) {
    const subSpan = document.createElement("span");
    subSpan.className = "dropdown-option-code";
    subSpan.textContent = option.sublabel;
    li.append(subSpan);
  }

  li.addEventListener("click", () => commitDropdownOption(handle, option));
  return li;
}

export function renderDropdownGroups(handle, groups, { hasSourceItems = true } = {}) {
  handle.listEl.textContent = "";
  handle.flatOptions = [];

  const nonEmptyGroups = (Array.isArray(groups) ? groups : []).filter(
    (g) => Array.isArray(g.options) && g.options.length > 0
  );

  if (nonEmptyGroups.length === 0) {
    const empty = document.createElement("li");
    empty.className = "dropdown-empty";
    empty.textContent = hasSourceItems ? "No matches found" : handle.emptyMessage;
    handle.listEl.append(empty);
    handle.activeIndex = -1;
    return;
  }

  for (const group of nonEmptyGroups) {
    if (group.heading) {
      const heading = document.createElement("li");
      heading.className = "dropdown-group-heading";
      heading.setAttribute("role", "presentation");
      heading.textContent = group.heading;
      handle.listEl.append(heading);
    }

    for (const option of group.options) {
      const flatIndex = handle.flatOptions.length;
      handle.flatOptions.push(option);
      handle.listEl.append(buildDropdownOptionItem(handle, option, flatIndex));
    }
  }

  const selectedIdx = handle.flatOptions.findIndex((opt) =>
    isSameDropdownValue(opt.value, handle.selectedValue)
  );
  handle.activeIndex = selectedIdx >= 0 ? selectedIdx : handle.flatOptions.length > 0 ? 0 : -1;
  syncActiveOptionHighlight(handle, { autoScroll: true });
}

export function setDropdownSelection(handle, value, label) {
  handle.selectedValue = value ?? null;
  handle.selectedLabel = label ?? null;
  updateDropdownTriggerLabel(handle);
}

export function openDropdown(handle, initialQuery = "") {
  if (handle.triggerEl.disabled) return;
  if (!handle.isOpen) {
    handle.isOpen = true;
    handle.popoverEl.hidden = false;
    handle.triggerEl.setAttribute("aria-expanded", "true");
  }
  handle.searchInputEl.value = initialQuery;
  dispatchDropdownQuery(handle, initialQuery);
  handle.searchInputEl.focus();
}

function closeDropdown(handle, { restoreFocus = false } = {}) {
  if (!handle.isOpen) return;
  handle.isOpen = false;
  handle.popoverEl.hidden = true;
  handle.triggerEl.setAttribute("aria-expanded", "false");
  if (restoreFocus) {
    handle.triggerEl.focus();
  }
}

export function setDropdownDisabled(handle, disabled) {
  const isDisabled = Boolean(disabled);
  handle.triggerEl.disabled = isDisabled;
  if (isDisabled) {
    closeDropdown(handle);
  }
}

export function buildSearchableDropdown(container, options = {}) {
  const rootEl = document.createElement("div");
  rootEl.className = "course-dropdown";

  const triggerEl = document.createElement("button");
  triggerEl.type = "button";
  triggerEl.className = "dropdown-trigger";
  triggerEl.setAttribute("aria-haspopup", "listbox");
  triggerEl.setAttribute("aria-expanded", "false");

  const triggerLabelEl = document.createElement("span");
  triggerLabelEl.className = "dropdown-trigger-label";

  const triggerCaretEl = document.createElement("span");
  triggerCaretEl.className = "dropdown-caret";
  triggerCaretEl.setAttribute("aria-hidden", "true");
  triggerCaretEl.textContent = "▾";

  triggerEl.append(triggerLabelEl, triggerCaretEl);

  const popoverEl = document.createElement("div");
  popoverEl.className = "dropdown-popover";
  popoverEl.hidden = true;

  const searchPlaceholder = options.searchPlaceholder ?? "Search…";
  const searchInputEl = document.createElement("input");
  searchInputEl.type = "search";
  searchInputEl.className = "dropdown-search";
  searchInputEl.placeholder = searchPlaceholder;
  searchInputEl.setAttribute("aria-label", searchPlaceholder);

  const listEl = document.createElement("ul");
  listEl.className = "dropdown-list";
  listEl.setAttribute("role", "listbox");

  popoverEl.append(searchInputEl, listEl);
  rootEl.append(triggerEl, popoverEl);
  container.append(rootEl);

  const handle = {
    rootEl,
    triggerEl,
    triggerLabelEl,
    popoverEl,
    searchInputEl,
    listEl,
    placeholder: options.placeholder ?? "Select an item",
    emptyMessage: options.emptyMessage ?? "No items loaded",
    flatOptions: [],
    selectedValue: null,
    selectedLabel: null,
    activeIndex: -1,
    isOpen: false
  };

  triggerEl.addEventListener("click", () => {
    if (handle.isOpen) {
      closeDropdown(handle);
    } else {
      openDropdown(handle, "");
    }
  });

  triggerEl.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openDropdown(handle, "");
    }
  });

  searchInputEl.addEventListener("input", () => {
    dispatchDropdownQuery(handle, searchInputEl.value);
  });

  searchInputEl.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeDropdown(handle, { restoreFocus: true });
    } else if (e.key === "ArrowDown" && handle.flatOptions.length > 0) {
      e.preventDefault();
      handle.activeIndex = (handle.activeIndex + 1) % handle.flatOptions.length;
      syncActiveOptionHighlight(handle, { autoScroll: true });
    } else if (e.key === "ArrowUp" && handle.flatOptions.length > 0) {
      e.preventDefault();
      handle.activeIndex =
        (handle.activeIndex - 1 + handle.flatOptions.length) % handle.flatOptions.length;
      syncActiveOptionHighlight(handle, { autoScroll: true });
    } else if (
      e.key === "Enter" &&
      handle.activeIndex >= 0 &&
      handle.activeIndex < handle.flatOptions.length
    ) {
      e.preventDefault();
      commitDropdownOption(handle, handle.flatOptions[handle.activeIndex]);
    }
  });

  document.addEventListener("click", (e) => {
    if (handle.isOpen && !rootEl.contains(e.target)) {
      closeDropdown(handle);
    }
  });

  updateDropdownTriggerLabel(handle);
  return handle;
}
