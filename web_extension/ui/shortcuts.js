function isEditableElement(el) {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/**
 * Attaches global quick-lookup keyboard shortcuts across all tabs:
 * - Ctrl+F / Cmd+F invokes the active tab's `onFind()`.
 * - Any printable non-modifier key (when focus is not inside an editable field)
 *   invokes the active tab's `onType(key)`.
 *
 * @param {object} options
 * @param {() => string} options.getActiveTab
 * @param {Record<string, { onFind?: () => boolean | void, onType?: (key: string) => boolean | void }>} options.handlers
 */
export function initShortcuts({ getActiveTab, handlers }) {
  document.addEventListener("keydown", (e) => {
    const activeTab = getActiveTab();
    const handler = handlers[activeTab];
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

