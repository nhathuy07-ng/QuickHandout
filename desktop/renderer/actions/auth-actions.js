import { getErrorMessage } from "../core/formatters.js";
import { appState } from "../state/app-state.js";
import {
  renderActiveTabSelection,
  renderSignedInShell,
  renderSignedOutScreen,
  setSignInFormBusy,
  showSignInFormError
} from "../ui/auth-shell-ui.js";
import { spawnSuccess, spawnWarn } from "../ui/toast-ui.js";
import {
  loadCachedCourseNames,
  refreshCoursesAndSelection,
  renderActiveCourseFilesView,
  syncCourseFilesDropdownSelection,
  syncCourseFilesTabAfterRuleChange
} from "./course-files-actions.js";
import {
  refreshDownloadsView,
  renderActiveDownloadsView,
  syncDownloadsDropdownSelection
} from "./downloads-actions.js";
import {
  checkMissingRuleFoldersOnStartup,
  dismissMissingFoldersPopup
} from "./missing-folders-actions.js";
import { renderOrganizeRulesList } from "./rule-actions.js";

export function switchActiveTab(tabName) {
  appState.activeTab = tabName;
  renderActiveTabSelection(appState.ui.shell, tabName);
  if (tabName === "downloads") {
    refreshDownloadsView();
  }
}

export async function handleNetworkConnectivityChange() {
  const online = await window.qh.net.isOnline();
  const wasOnline = appState.isOnline;
  appState.isOnline = online;

  if (!appState.auth.signedIn || online === wasOnline) return;

  if (!online) {
    switchActiveTab("downloads");
    spawnWarn("Connection lost.", {
      action: {
        label: "Downloads",
        onClick: () => {
          switchActiveTab("downloads");
        }
      }
    });
  } else {
    spawnSuccess("Connection restored.", {
      action: {
        label: "Course files",
        onClick: () => {
          switchActiveTab("course-files");
        }
      }
    });
    if (appState.courses.length === 0) {
      await refreshCoursesAndSelection();
    }
  }
}

async function reloadRulesFromStore() {
  appState.rules = await window.qh.store.getRules();
  renderOrganizeRulesList();
  syncDownloadsDropdownSelection();
  await syncCourseFilesTabAfterRuleChange();
}

async function bootstrapSignedInSession() {
  await loadCachedCourseNames();
  await reloadRulesFromStore();
  await checkMissingRuleFoldersOnStartup();
  if (!appState.isOnline) {
    switchActiveTab("downloads");
    return;
  }
  await refreshCoursesAndSelection();
  syncDownloadsDropdownSelection();
}

async function applyAuthStatus(status) {
  appState.auth = { ...status };

  if (status.signedIn) {
    renderSignedInShell(appState.ui.shell);
    if (status.insecureStorage) {
      spawnWarn(
        "OS keychain encryption is unavailable. Your Canvas session is stored unencrypted on disk."
      );
    }
    if (!appState.isOnline) {
      spawnWarn("Connection lost.", {
        action: {
          label: "Downloads",
          onClick: () => {
            switchActiveTab("downloads");
          }
        }
      });
    }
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
    appState.isOnline = await window.qh.net.isOnline();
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
  appState.courseFiles.selection = null;
  appState.courseFiles.currentRule = undefined;
  appState.courseFiles.modules = [];
  appState.courseFiles.filesByDir = new Map();
  appState.courseFiles.defaultDownloadsDir = null;
  appState.courseFiles.searchQuery = "";
  syncCourseFilesDropdownSelection();
  renderActiveCourseFilesView();

  appState.downloads.selection = { kind: "all", id: "all" };
  appState.downloads.courseGroups = [];
  appState.downloads.searchQuery = "";
  syncDownloadsDropdownSelection();
  renderActiveDownloadsView();

  const status = await window.qh.auth.getStatus();
  await applyAuthStatus(status);
}

export async function initializeAuthSession() {
  renderActiveCourseFilesView();
  renderOrganizeRulesList();
  appState.isOnline = await window.qh.net.isOnline();
  const status = await window.qh.auth.getStatus();
  await applyAuthStatus(status);
}
