import {
  handleFindShortcut,
  handleQuickTypeKey
} from "../actions/shortcut-actions.js";
import { isEditableElement } from "./dom-helpers.js";

export function bindGlobalShortcutsUi() {
  document.addEventListener("keydown", (e) => {
    const isFind = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "f";
    if (isFind) {
      if (handleFindShortcut()) {
        e.preventDefault();
      }
      return;
    }

    if (isEditableElement(document.activeElement)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length !== 1) return;

    if (handleQuickTypeKey(e.key)) {
      e.preventDefault();
    }
  });
}
