import {
  applyMissingFolderFixes,
  dismissMissingFoldersPopup,
  keepMissingRuleWithoutFolder,
  markMissingRuleForRemoval,
  pickReplacementFolderForRule
} from "../actions/missing-folders-actions.js";
import { buildFolderReviewRow } from "./folder-review-row-ui.js";

const MISSING_REMOVED_LABEL = "Pending: Remove rule";

export function setMissingPopupButtonsDisabled(popupUi, disabled) {
  const isDisabled = Boolean(disabled);
  popupUi.proceedBtnEl.disabled = isDisabled;
  popupUi.skipBtnEl.disabled = isDisabled;
}

export function renderMissingFoldersPopupItems(popupUi, reviewItems) {
  popupUi.headingEl.textContent = `Missing rule folders (${reviewItems.length})`;
  popupUi.listEl.textContent = "";

  for (const item of reviewItems) {
    const rowEl = buildFolderReviewRow({
      titleText: item.titleText,
      conditionText: item.conditionText,
      entry: item.entry,
      removedLabel: MISSING_REMOVED_LABEL,
      onPickFolder: (statusEl) => {
        pickReplacementFolderForRule(item.rule.id, statusEl, MISSING_REMOVED_LABEL);
      },
      onKeepWithoutFolder: (statusEl) => {
        keepMissingRuleWithoutFolder(item.rule.id, statusEl, MISSING_REMOVED_LABEL);
      },
      onRemove: (statusEl) => {
        markMissingRuleForRemoval(item.rule.id, statusEl, MISSING_REMOVED_LABEL);
      }
    });
    popupUi.listEl.append(rowEl);
  }
}

export function openMissingFoldersDialog(popupUi) {
  if (!popupUi.dialogEl.open) {
    popupUi.dialogEl.showModal();
  }
}

export function closeMissingFoldersDialog(popupUi) {
  if (popupUi.dialogEl.open) {
    popupUi.dialogEl.close();
  }
}

export function buildMissingFoldersPopupUi(dialogEl) {
  dialogEl.textContent = "";

  const headingEl = document.createElement("h4");
  headingEl.className = "section-heading import-heading";
  headingEl.textContent = "Missing rule folders";

  const noteEl = document.createElement("div");
  noteEl.className = "import-note";
  noteEl.textContent =
    "One or more save rules do not have an existing destination folder on this device. Choose a replacement folder, leave unset, or remove the rule.";

  const listEl = document.createElement("ul");
  listEl.className = "filters-list";

  const footerEl = document.createElement("div");
  footerEl.className = "editor-actions";

  const skipBtnEl = document.createElement("button");
  skipBtnEl.type = "button";
  skipBtnEl.className = "btn";
  skipBtnEl.textContent = "Skip";
  skipBtnEl.addEventListener("click", () => {
    dismissMissingFoldersPopup();
  });

  const proceedBtnEl = document.createElement("button");
  proceedBtnEl.type = "button";
  proceedBtnEl.className = "btn btn-primary";
  proceedBtnEl.textContent = "Proceed";
  proceedBtnEl.addEventListener("click", () => {
    applyMissingFolderFixes();
  });

  dialogEl.addEventListener("cancel", (e) => {
    e.preventDefault();
    dismissMissingFoldersPopup();
  });

  footerEl.append(skipBtnEl, proceedBtnEl);
  dialogEl.append(headingEl, noteEl, listEl, footerEl);

  return {
    dialogEl,
    headingEl,
    listEl,
    skipBtnEl,
    proceedBtnEl
  };
}
