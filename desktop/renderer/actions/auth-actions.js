import { getErrorMessage } from "../core/formatters.js";
import { appState } from "../state/app-state.js";
import {
  renderActiveTabSelection,
  renderInsecureBanner,
  renderSignedInShell,
  renderSignedOutScreen,
  setSignInFormBusy,
  showSignInFormError
} from "../ui/auth-shell-ui.js";
import {
  refreshCoursesAndSelection,
  renderActiveDownloadView,
  syncDownloadDropdownSelection,
  syncDownloadTabAfterRuleChange
} from "./download-actions.js";
import {
  checkMissingRuleFoldersOnStartup,
  dismissMissingFoldersPopup
} from "./missing-folders-actions.js";
import { renderOrganizeRulesList } from "./rule-actions.js";

export function dismissInsecureStorageBanner() {
  renderInsecureBanner(appState.ui.shell, false);
}

export function switchActiveTab(tabName) {
  appState.activeTab = tabName;
  renderActiveTabSelection(appState.ui.shell, tabName);
}

async function reloadRulesFromStore() {
  appState.rules = await window.qh.store.getRules();
  renderOrganizeRulesList();
  await syncDownloadTabAfterRuleChange();
}

async function bootstrapSignedInSession() {
  await reloadRulesFromStore();
  await checkMissingRuleFoldersOnStartup();
  await refreshCoursesAndSelection();
}

async function applyAuthStatus(status) {
  appState.auth = { ...status };
  renderInsecureBanner(appState.ui.shell, status.insecureStorage);

  if (status.signedIn) {
    renderSignedInShell(appState.ui.shell);
    await bootstrapSignedInSession();
    return;
  }

  dismissMissingFoldersPopup();
  renderSignedOutScreen(appState.ui.shell, status.baseUrl);
}

export async function submitSignIn(rawCanvasUrl) {
  const shellUi = appState.ui.shell;
  showSignInFormError(shellUi, null);
  setSignInFormBusy(shellUi, true);

  try {
    const result = await window.qh.auth.signIn(rawCanvasUrl);
    if (!result.ok) {
      showSignInFormError(shellUi, result.error || "Sign-in failed.");
      return;
    }
    const status = await window.qh.auth.getStatus();
    await applyAuthStatus(status);
  } catch (err) {
    showSignInFormError(shellUi, getErrorMessage(err));
  } finally {
    setSignInFormBusy(shellUi, false);
  }
}

export async function signOutUser() {
  await window.qh.auth.signOut();
  appState.courses = [];
  appState.download.selection = null;
  appState.download.currentRule = undefined;
  appState.download.modules = [];
  appState.download.filesByDir = new Map();
  appState.download.searchQuery = "";
  syncDownloadDropdownSelection();
  renderActiveDownloadView();

  const status = await window.qh.auth.getStatus();
  await applyAuthStatus(status);
}

export async function initializeAuthSession() {
  renderActiveDownloadView();
  renderOrganizeRulesList();
  const status = await window.qh.auth.getStatus();
  await applyAuthStatus(status);
}
