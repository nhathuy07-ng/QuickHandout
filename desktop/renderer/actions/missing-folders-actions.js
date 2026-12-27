import {
  applyMissingFolderFixesToRules,
  prepareReviewRuleItems
} from "../core/rules-model.js";
import { appState } from "../state/app-state.js";
import { updateFolderReviewRowStatus } from "../ui/folder-review-row-ui.js";
import {
  closeMissingFoldersDialog,
  openMissingFoldersDialog,
  renderMissingFoldersPopupItems,
  setMissingPopupButtonsDisabled
} from "../ui/missing-folders-popup-ui.js";
import { persistAndSyncRules } from "./rule-actions.js";

export async function checkMissingRuleFoldersOnStartup() {
  const missingRules = [];
  for (const rule of appState.rules) {
    if (!rule.folderPath || !(await window.qh.fs.dirExists(rule.folderPath))) {
      missingRules.push(rule);
    }
  }

  if (missingRules.length === 0) return;

  const stagedByRuleId = new Map(
    missingRules.map((rule) => [rule.id, { action: "keep-null", dir: null }])
  );
  appState.missingPopup.isOpen = true;
  appState.missingPopup.missingRules = missingRules;
  appState.missingPopup.stagedByRuleId = stagedByRuleId;

  const reviewItems = prepareReviewRuleItems(
    missingRules,
    appState.courses,
    stagedByRuleId
  );
  renderMissingFoldersPopupItems(appState.ui.missingPopup, reviewItems);
  openMissingFoldersDialog(appState.ui.missingPopup);
}

export function refreshMissingFoldersPopupCourseNames() {
  if (!appState.missingPopup.isOpen) return;
  const { missingRules, stagedByRuleId } = appState.missingPopup;
  const reviewItems = prepareReviewRuleItems(
    missingRules,
    appState.courses,
    stagedByRuleId
  );
  renderMissingFoldersPopupItems(appState.ui.missingPopup, reviewItems);
}

export async function pickReplacementFolderForRule(ruleId, statusEl, removedLabel) {
  const dir = await window.qh.fs.pickDirectory();
  if (!dir) return;
  const nextEntry = { action: "pick", dir };
  appState.missingPopup.stagedByRuleId.set(ruleId, nextEntry);
  updateFolderReviewRowStatus(statusEl, nextEntry, removedLabel);
}

export function keepMissingRuleWithoutFolder(ruleId, statusEl, removedLabel) {
  const nextEntry = { action: "keep-null", dir: null };
  appState.missingPopup.stagedByRuleId.set(ruleId, nextEntry);
  updateFolderReviewRowStatus(statusEl, nextEntry, removedLabel);
}

export function markMissingRuleForRemoval(ruleId, statusEl, removedLabel) {
  const nextEntry = { action: "remove", dir: null };
  appState.missingPopup.stagedByRuleId.set(ruleId, nextEntry);
  updateFolderReviewRowStatus(statusEl, nextEntry, removedLabel);
}

export function dismissMissingFoldersPopup() {
  appState.missingPopup.isOpen = false;
  appState.missingPopup.missingRules = [];
  appState.missingPopup.stagedByRuleId = new Map();
  closeMissingFoldersDialog(appState.ui.missingPopup);
}

export async function applyMissingFolderFixes() {
  const popupUi = appState.ui.missingPopup;
  setMissingPopupButtonsDisabled(popupUi, true);

  try {
    const { missingRules, stagedByRuleId } = appState.missingPopup;
    const nextRules = applyMissingFolderFixesToRules(
      appState.rules,
      missingRules,
      stagedByRuleId
    );
    await persistAndSyncRules(nextRules);
    dismissMissingFoldersPopup();
  } finally {
    setMissingPopupButtonsDisabled(popupUi, false);
  }
}
