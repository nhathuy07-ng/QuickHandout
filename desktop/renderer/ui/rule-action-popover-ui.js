import { buildSvgIcon } from "./dom-helpers.js";

function clearActiveAnchor(handle) {
  if (!handle.activeTriggerEl) return;
  handle.activeTriggerEl.classList.remove("is-popover-anchor");
  handle.activeTriggerEl.setAttribute("aria-expanded", "false");
  handle.activeTriggerEl = null;
}

export function closeRuleActionPopover(handle) {
  if (!handle) return;
  if (handle.popoverEl.matches(":popover-open")) {
    handle.popoverEl.hidePopover();
  }
  clearActiveAnchor(handle);
}

export function createRulePopoverOptionElement({
  label,
  title = "",
  iconName = null,
  showIconSlot = false,
  disabled = false,
  onSelect
}) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "rule-popover-option";
  btn.title = title;
  btn.disabled = Boolean(disabled);

  if (showIconSlot || iconName) {
    const iconSlotEl = document.createElement("span");
    iconSlotEl.className = "rule-popover-icon-slot";
    iconSlotEl.setAttribute("aria-hidden", "true");
    if (iconName) {
      iconSlotEl.append(buildSvgIcon(iconName));
    }
    btn.append(iconSlotEl);
  }

  const labelEl = document.createElement("span");
  labelEl.className = "rule-popover-option-label";
  labelEl.textContent = label;
  btn.append(labelEl);

  btn.addEventListener("click", () => {
    if (!btn.disabled && onSelect) {
      onSelect();
    }
  });

  return btn;
}

export function openRuleActionPopover(handle, triggerBtnEl, optionEls) {
  if (handle.dismissedTriggerOnPointerDown === triggerBtnEl) {
    handle.dismissedTriggerOnPointerDown = null;
    return;
  }
  handle.dismissedTriggerOnPointerDown = null;

  if (
    handle.popoverEl.matches(":popover-open") &&
    handle.activeTriggerEl === triggerBtnEl
  ) {
    closeRuleActionPopover(handle);
    return;
  }

  if (handle.popoverEl.matches(":popover-open")) {
    handle.popoverEl.hidePopover();
  }
  clearActiveAnchor(handle);

  handle.listEl.textContent = "";
  handle.listEl.append(...optionEls);

  handle.activeTriggerEl = triggerBtnEl;
  triggerBtnEl.classList.add("is-popover-anchor");
  triggerBtnEl.setAttribute("aria-expanded", "true");
  handle.popoverEl.showPopover();
}

export function buildRuleActionPopoverUi(parentEl) {
  const popoverEl = document.createElement("div");
  popoverEl.className = "rule-action-popover";
  popoverEl.setAttribute("popover", "auto");

  const listEl = document.createElement("div");
  listEl.className = "rule-popover-list";
  popoverEl.append(listEl);
  parentEl.append(popoverEl);

  const handle = {
    popoverEl,
    listEl,
    activeTriggerEl: null,
    dismissedTriggerOnPointerDown: null
  };

  document.addEventListener(
    "pointerdown",
    (e) => {
      if (
        handle.popoverEl.matches(":popover-open") &&
        handle.activeTriggerEl &&
        handle.activeTriggerEl.contains(e.target)
      ) {
        handle.dismissedTriggerOnPointerDown = handle.activeTriggerEl;
      } else {
        handle.dismissedTriggerOnPointerDown = null;
      }
    },
    true
  );

  popoverEl.addEventListener("toggle", (e) => {
    if (e.newState === "closed") {
      clearActiveAnchor(handle);
    }
  });

  popoverEl.addEventListener("keydown", (e) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const enabledItems = [...listEl.querySelectorAll(".rule-popover-option")].filter(
      (btn) => !btn.disabled
    );
    if (enabledItems.length === 0) return;

    const currentIdx = enabledItems.indexOf(document.activeElement);
    let nextIdx = 0;
    if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = enabledItems.length - 1;
    } else if (currentIdx < 0) {
      nextIdx = e.key === "ArrowUp" ? enabledItems.length - 1 : 0;
    } else {
      const delta = e.key === "ArrowUp" ? -1 : 1;
      nextIdx = (currentIdx + delta + enabledItems.length) % enabledItems.length;
    }

    e.preventDefault();
    enabledItems[nextIdx].focus();
  });

  return handle;
}
