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
  cancelActiveRuleBatchDownload,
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
import { renderOrganizeRulesList, showOrganizeScreen } from "./rule-actions.js";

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
    renderSignedInShell(appState.ui.shell, status);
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
  const profiles = await window.qh.auth.listProfiles().catch(() => []);
  renderSignedOutScreen(appState.ui.shell, {
    defaultInstanceUrl: status.instanceUrl,
    profiles
  });
}

function resetInMemoryProfileState() {
  cancelActiveRuleBatchDownload({ immediate: true });

  appState.courses = [];
  appState.courseNamesById = {};
  appState.rules = [];

  appState.courseFiles.selection = null;
  appState.courseFiles.currentRule = undefined;
  appState.courseFiles.modules = [];
  appState.courseFiles.filesByDir = new Map();
  appState.courseFiles.missingFiles = [];
  appState.courseFiles.defaultDownloadsDir = null;
  appState.courseFiles.searchQuery = "";
  appState.courseFiles.activeLoadId += 1;
  syncCourseFilesDropdownSelection();
  renderActiveCourseFilesView();

  appState.downloads.selection = { kind: "all", id: "all" };
  appState.downloads.courseGroups = [];
  appState.downloads.searchQuery = "";
  appState.downloads.activeScanId += 1;
  syncDownloadsDropdownSelection();
  renderActiveDownloadsView();

  appState.organize.listSearchQuery = "";
  appState.organize.editor.selectedCourseId = null;
  appState.organize.editor.folderPath = null;
  appState.organize.editor.folderName = null;
  appState.organize.editor.previewFiles = [];
  appState.organize.editor.previewLoadId += 1;
  appState.organize.importReview.pendingRules = [];
  appState.organize.importReview.stagedByRuleId = new Map();
  showOrganizeScreen("list");
  renderOrganizeRulesList();
}

export async function submitSignIn(rawCanvasUrl, options = {}) {
  const shellUi = appState.ui.shell;
  showSignInFormError(shellUi, null);
  setSignInFormBusy(shellUi, true);

  try {
    const result = await window.qh.auth.signIn(rawCanvasUrl, options);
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

export async function selectSavedProfile(profile) {
  if (!profile) return;

  if (!profile.loggedIn) {
    await submitSignIn(profile.instanceUrl, { expectedUserId: profile.userId });
    return;
  }

  const shellUi = appState.ui.shell;
  showSignInFormError(shellUi, null);
  setSignInFormBusy(shellUi, true);

  let needsReauth = false;
  let reauthTarget = null;

  try {
    const result = await window.qh.auth.selectProfile({
      instanceUrl: profile.instanceUrl,
      userId: profile.userId
    });
    if (result?.needsReauth) {
      needsReauth = true;
      reauthTarget = {
        instanceUrl: result.instanceUrl || profile.instanceUrl,
        userId: result.userId ?? profile.userId
      };
    } else if (!result?.ok) {
      showSignInFormError(shellUi, result?.error || "Unable to open profile.");
      return;
    } else {
      appState.isOnline = result.offlineFallback ? false : await window.qh.net.isOnline();
      const status = await window.qh.auth.getStatus();
      await applyAuthStatus(status);
      return;
    }
  } catch (err) {
    showSignInFormError(shellUi, getErrorMessage(err));
    return;
  } finally {
    setSignInFormBusy(shellUi, false);
  }

  if (needsReauth && reauthTarget) {
    await submitSignIn(reauthTarget.instanceUrl, { expectedUserId: reauthTarget.userId });
  }
}

export async function switchAccountUser() {
  await window.qh.auth.switchAccount();
  resetInMemoryProfileState();
  const status = await window.qh.auth.getStatus();
  await applyAuthStatus(status);
}

export async function signOutUser() {
  await window.qh.auth.signOut();
  resetInMemoryProfileState();
  const status = await window.qh.auth.getStatus();
  await applyAuthStatus(status);
}

export async function initializeAuthSession() {
  renderActiveCourseFilesView();
  renderOrganizeRulesList();
  const status = await window.qh.auth.getStatus();
  appState.isOnline = status.offlineFallback ? false : await window.qh.net.isOnline();
  await applyAuthStatus(status);
}
