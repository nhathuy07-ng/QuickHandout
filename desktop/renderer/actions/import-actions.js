import {
  mergeImportedRules,
  parseImportedRulesJson,
  prepareReviewRuleItems
} from "../core/rules-model.js";
import { appState } from "../state/app-state.js";
import { updateFolderReviewRowStatus } from "../ui/folder-review-row-ui.js";
import {
  renderImportRulesReview,
  setImportRulesButtonsDisabled
} from "../ui/import-rules-ui.js";
import { persistAndSyncRules, showOrganizeScreen } from "./rule-actions.js";

function resetImportReviewState() {
  appState.organize.importReview.pendingRules = [];
  appState.organize.importReview.stagedByRuleId = new Map();
  appState.organize.importReview.eraseExisting = false;
}

export async function startImportFromFile(file) {
  let pendingRules;
  try {
    const text = await file.text();
    pendingRules = parseImportedRulesJson(text);
  } catch {
    return;
  }

  if (pendingRules.length === 0) return;

  const stagedByRuleId = new Map(
    pendingRules.map((rule) => [rule.id, { action: "keep-null", dir: null }])
  );
  appState.organize.importReview.pendingRules = pendingRules;
  appState.organize.importReview.stagedByRuleId = stagedByRuleId;
  appState.organize.importReview.eraseExisting = false;

  const reviewItems = prepareReviewRuleItems(
    pendingRules,
    appState.courses,
    stagedByRuleId
  );
  renderImportRulesReview(appState.ui.importRules, reviewItems, { resetMode: true });
  showOrganizeScreen("import");
}

export function refreshImportReviewCourseNames() {
  if (appState.organize.screen !== "import") return;
  const { pendingRules, stagedByRuleId } = appState.organize.importReview;
  const reviewItems = prepareReviewRuleItems(
    pendingRules,
    appState.courses,
    stagedByRuleId
  );
  renderImportRulesReview(appState.ui.importRules, reviewItems, { resetMode: false });
}

export async function pickFolderForImportedRule(ruleId, statusEl, removedLabel) {
  const dir = await window.qh.fs.pickDirectory();
  if (!dir) return;
  const nextEntry = { action: "pick", dir };
  appState.organize.importReview.stagedByRuleId.set(ruleId, nextEntry);
  updateFolderReviewRowStatus(statusEl, nextEntry, removedLabel);
}

export function keepImportedRuleWithoutFolder(ruleId, statusEl, removedLabel) {
  const nextEntry = { action: "keep-null", dir: null };
  appState.organize.importReview.stagedByRuleId.set(ruleId, nextEntry);
  updateFolderReviewRowStatus(statusEl, nextEntry, removedLabel);
}

export function skipImportedRule(ruleId, statusEl, removedLabel) {
  const nextEntry = { action: "remove", dir: null };
  appState.organize.importReview.stagedByRuleId.set(ruleId, nextEntry);
  updateFolderReviewRowStatus(statusEl, nextEntry, removedLabel);
}

export async function applyImportedRules({ eraseExisting = false } = {}) {
  const importUi = appState.ui.importRules;
  setImportRulesButtonsDisabled(importUi, true);

  try {
    const { pendingRules, stagedByRuleId } = appState.organize.importReview;
    const nextRules = mergeImportedRules(
      appState.rules,
      pendingRules,
      stagedByRuleId,
      { eraseExisting }
    );
    await persistAndSyncRules(nextRules);
    resetImportReviewState();
    showOrganizeScreen("list");
  } finally {
    setImportRulesButtonsDisabled(importUi, false);
  }
}

export function cancelImportReview() {
  resetImportReviewState();
  showOrganizeScreen("list");
}
