import { initializeAuthSession } from "./actions/auth-actions.js";
import { registerBatchExitPromptHandlers } from "./actions/batch-download-actions.js";
import { rescanCourseFilesOnWindowFocus } from "./actions/course-files-actions.js";
import { appState } from "./state/app-state.js";
import { bindAuthShellUi } from "./ui/auth-shell-ui.js";
import { buildCourseFilesTabUi } from "./ui/course-files-tab-ui.js";
import { buildDownloadsTabUi } from "./ui/downloads-tab-ui.js";
import { buildImportRulesUi } from "./ui/import-rules-ui.js";
import { buildMissingFoldersPopupUi } from "./ui/missing-folders-popup-ui.js";
import { buildOrganizeListUi } from "./ui/organize-list-ui.js";
import { buildOrganizeTabUi } from "./ui/organize-tab-ui.js";
import { buildRuleEditorUi } from "./ui/rule-editor-ui.js";
import { bindGlobalShortcutsUi } from "./ui/shortcuts-ui.js";

appState.ui.shell = bindAuthShellUi();
appState.ui.courseFilesTab = buildCourseFilesTabUi(appState.ui.shell.panels["course-files"]);
appState.ui.downloadsTab = buildDownloadsTabUi(appState.ui.shell.panels.downloads);
appState.ui.organizeTab = buildOrganizeTabUi(appState.ui.shell.panels.organize);
appState.ui.organizeList = buildOrganizeListUi(appState.ui.organizeTab.listScreenEl);
appState.ui.ruleEditor = buildRuleEditorUi(appState.ui.organizeTab.editorScreenEl);
appState.ui.importRules = buildImportRulesUi(appState.ui.organizeTab.importScreenEl);
appState.ui.missingPopup = buildMissingFoldersPopupUi(
  document.getElementById("missing-folders-popup")
);

bindGlobalShortcutsUi();
registerBatchExitPromptHandlers();
window.addEventListener("focus", () => {
  rescanCourseFilesOnWindowFocus();
});
await initializeAuthSession();
