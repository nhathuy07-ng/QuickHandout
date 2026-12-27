import {
  applyImportedRules,
  cancelImportReview,
  keepImportedRuleWithoutFolder,
  pickFolderForImportedRule,
  skipImportedRule
} from "../actions/import-actions.js";
import { buildFolderReviewRow } from "./folder-review-row-ui.js";

const IMPORT_REMOVED_LABEL = "Pending: Skip rule";

export function setImportRulesButtonsDisabled(importUi, disabled) {
  const isDisabled = Boolean(disabled);
  importUi.proceedBtnEl.disabled = isDisabled;
  importUi.skipBtnEl.disabled = isDisabled;
}

export function renderImportRulesReview(importUi, reviewItems, { resetMode = false } = {}) {
  if (resetMode) {
    importUi.keepRadioEl.checked = true;
    importUi.eraseRadioEl.checked = false;
  }

  importUi.headingEl.textContent = `Import rules (${reviewItems.length})`;
  importUi.listEl.textContent = "";

  for (const item of reviewItems) {
    const rowEl = buildFolderReviewRow({
      titleText: item.titleText,
      conditionText: item.conditionText,
      entry: item.entry,
      removedLabel: IMPORT_REMOVED_LABEL,
      onPickFolder: (statusEl) => {
        pickFolderForImportedRule(item.rule.id, statusEl, IMPORT_REMOVED_LABEL);
      },
      onKeepWithoutFolder: (statusEl) => {
        keepImportedRuleWithoutFolder(item.rule.id, statusEl, IMPORT_REMOVED_LABEL);
      },
      onRemove: (statusEl) => {
        skipImportedRule(item.rule.id, statusEl, IMPORT_REMOVED_LABEL);
      }
    });
    importUi.listEl.append(rowEl);
  }
}

export function buildImportRulesUi(containerEl) {
  containerEl.textContent = "";

  const headingEl = document.createElement("h4");
  headingEl.className = "section-heading import-heading";
  headingEl.textContent = "Import rules";

  const noteEl = document.createElement("div");
  noteEl.className = "import-note";
  noteEl.textContent =
    "Local folder paths are omitted from exports for cross-platform compatibility. Choose a folder for each rule below, or leave it unset to configure later.";

  const modeBoxEl = document.createElement("fieldset");
  modeBoxEl.className = "import-mode-box";

  const keepLabelEl = document.createElement("label");
  keepLabelEl.className = "import-mode-option";
  const keepRadioEl = document.createElement("input");
  keepRadioEl.type = "radio";
  keepRadioEl.name = "import-mode";
  keepRadioEl.value = "keep";
  keepRadioEl.checked = true;
  keepLabelEl.append(keepRadioEl, " Keep existing rules");

  const eraseLabelEl = document.createElement("label");
  eraseLabelEl.className = "import-mode-option";
  const eraseRadioEl = document.createElement("input");
  eraseRadioEl.type = "radio";
  eraseRadioEl.name = "import-mode";
  eraseRadioEl.value = "erase";
  eraseLabelEl.append(eraseRadioEl, " Erase existing rules");

  modeBoxEl.append(keepLabelEl, eraseLabelEl);

  const listEl = document.createElement("ul");
  listEl.className = "filters-list";

  const footerEl = document.createElement("div");
  footerEl.className = "editor-actions";

  const skipBtnEl = document.createElement("button");
  skipBtnEl.type = "button";
  skipBtnEl.className = "btn";
  skipBtnEl.textContent = "Skip";
  skipBtnEl.addEventListener("click", () => {
    cancelImportReview();
  });

  const proceedBtnEl = document.createElement("button");
  proceedBtnEl.type = "button";
  proceedBtnEl.className = "btn btn-primary";
  proceedBtnEl.textContent = "Proceed";
  proceedBtnEl.addEventListener("click", () => {
    applyImportedRules({ eraseExisting: eraseRadioEl.checked });
  });

  footerEl.append(skipBtnEl, proceedBtnEl);
  containerEl.append(headingEl, noteEl, modeBoxEl, listEl, footerEl);

  return {
    containerEl,
    headingEl,
    keepRadioEl,
    eraseRadioEl,
    listEl,
    skipBtnEl,
    proceedBtnEl
  };
}
