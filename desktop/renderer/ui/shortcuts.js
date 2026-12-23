function isEditableElement(el) {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT";
}

export function initShortcuts({ getActiveTab, handlers }) {
  document.addEventListener("keydown", (e) => {
    const handler = handlers[getActiveTab()];
    if (!handler) return;

    const isFind = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "f";
    if (isFind) {
      if (handler.onFind && handler.onFind() !== false) {
        e.preventDefault();
      }
      return;
    }

    if (isEditableElement(document.activeElement)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length !== 1) return;

    if (handler.onType && handler.onType(e.key) !== false) {
      e.preventDefault();
    }
  });
}

