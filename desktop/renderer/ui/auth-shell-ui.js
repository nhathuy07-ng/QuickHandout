import {
  handleNetworkConnectivityChange,
  selectSavedProfile,
  signOutUser,
  submitSignIn,
  switchAccountUser,
  switchActiveTab
} from "../actions/auth-actions.js";
import { buildSvgIcon } from "./dom-helpers.js";

function closeUserMenuPopover(shellUi) {
  if (shellUi.userMenuPopoverEl?.matches(":popover-open")) {
    shellUi.userMenuPopoverEl.hidePopover();
  }
}

export function renderSignedOutScreen(
  shellUi,
  { defaultInstanceUrl = null, profiles = [] } = {}
) {
  closeUserMenuPopover(shellUi);
  shellUi.appShellEl.hidden = true;
  shellUi.authScreenEl.hidden = false;

  const listEl = shellUi.profileChooserListEl;
  listEl.textContent = "";

  if (profiles.length > 0) {
    shellUi.profileChooserEl.hidden = false;
    shellUi.authFormTitleEl.textContent = "Sign in to another account";

    for (const profile of profiles) {
      const itemBtn = document.createElement("button");
      itemBtn.type = "button";
      itemBtn.className = "profile-item";

      const infoEl = document.createElement("div");
      infoEl.className = "profile-item-info";

      const nameEl = document.createElement("div");
      nameEl.className = "profile-item-name";
      nameEl.textContent = profile.userName || `User #${profile.userId}`;

      const urlEl = document.createElement("div");
      urlEl.className = "profile-item-url";
      urlEl.textContent = profile.instanceUrl;

      infoEl.append(nameEl, urlEl);
      itemBtn.append(infoEl);

      if (!profile.loggedIn) {
        const badgeEl = document.createElement("span");
        badgeEl.className = "profile-status-badge";
        badgeEl.textContent = "Logged out";
        itemBtn.append(badgeEl);
      }

      itemBtn.addEventListener("click", () => {
        selectSavedProfile(profile);
      });

      listEl.append(itemBtn);
    }
  } else {
    shellUi.profileChooserEl.hidden = true;
    shellUi.authFormTitleEl.textContent = "Sign in to Canvas";
  }

  if (defaultInstanceUrl && !shellUi.canvasUrlInputEl.value) {
    shellUi.canvasUrlInputEl.value = defaultInstanceUrl;
  }
}

export function renderSignedInShell(shellUi, { userName = "", instanceUrl = "" } = {}) {
  closeUserMenuPopover(shellUi);
  shellUi.userMenuNameEl.textContent = userName || "Signed in";
  shellUi.userMenuInstanceEl.textContent = instanceUrl || "";
  shellUi.userMenuBtnEl.title = userName
    ? `${userName}${instanceUrl ? ` (${instanceUrl})` : ""}`
    : "Account";
  shellUi.authScreenEl.hidden = true;
  shellUi.appShellEl.hidden = false;
}

export function setSignInFormBusy(shellUi, isBusy) {
  const busy = Boolean(isBusy);
  shellUi.signInBtnEl.disabled = busy;
  shellUi.signInBtnEl.textContent = busy ? "Signing in…" : "Sign in";
  for (const btn of shellUi.profileChooserListEl.querySelectorAll("button")) {
    btn.disabled = busy;
  }
}

export function showSignInFormError(shellUi, message) {
  shellUi.authErrorEl.hidden = !message;
  shellUi.authErrorEl.textContent = message || "";
}

export function renderActiveTabSelection(shellUi, activeTabName) {
  for (const btn of shellUi.tabButtonEls) {
    btn.setAttribute("aria-selected", String(btn.dataset.tab === activeTabName));
  }
  for (const [name, panelEl] of Object.entries(shellUi.panels)) {
    panelEl.hidden = name !== activeTabName;
  }
}

export function bindAuthShellUi() {
  const shellUi = {
    authScreenEl: document.getElementById("auth-screen"),
    profileChooserEl: document.getElementById("profile-chooser"),
    profileChooserListEl: document.getElementById("profile-chooser-list"),
    authFormEl: document.getElementById("auth-form"),
    authFormTitleEl: document.getElementById("auth-form-title"),
    canvasUrlInputEl: document.getElementById("canvas-url-input"),
    signInBtnEl: document.getElementById("sign-in-btn"),
    authErrorEl: document.getElementById("auth-error"),
    appShellEl: document.getElementById("app-shell"),
    userMenuBtnEl: document.getElementById("user-menu-btn"),
    userMenuPopoverEl: document.getElementById("user-menu-popover"),
    userMenuNameEl: document.getElementById("user-menu-name"),
    userMenuInstanceEl: document.getElementById("user-menu-instance"),
    userMenuSwitchBtnEl: document.getElementById("user-menu-switch-btn"),
    userMenuSignOutBtnEl: document.getElementById("user-menu-signout-btn"),
    tabButtonEls: [...document.querySelectorAll('.tab-bar button[role="tab"]')],
    panels: {
      "course-files": document.getElementById("panel-course-files"),
      downloads: document.getElementById("panel-downloads"),
      organize: document.getElementById("panel-organize")
    }
  };

  shellUi.userMenuBtnEl.textContent = "";
  shellUi.userMenuBtnEl.append(buildSvgIcon("user"));

  shellUi.userMenuPopoverEl.addEventListener("toggle", (e) => {
    shellUi.userMenuBtnEl.setAttribute("aria-expanded", String(e.newState === "open"));
  });

  shellUi.userMenuSwitchBtnEl.addEventListener("click", () => {
    closeUserMenuPopover(shellUi);
    switchAccountUser();
  });

  shellUi.userMenuSignOutBtnEl.addEventListener("click", () => {
    closeUserMenuPopover(shellUi);
    signOutUser();
  });

  shellUi.authFormEl.addEventListener("submit", (e) => {
    e.preventDefault();
    submitSignIn(shellUi.canvasUrlInputEl.value);
  });

  for (const btn of shellUi.tabButtonEls) {
    const tabName = btn.dataset.tab;
    btn.addEventListener("click", () => {
      switchActiveTab(tabName);
    });
  }

  window.addEventListener("offline", () => {
    handleNetworkConnectivityChange();
  });

  window.addEventListener("online", () => {
    handleNetworkConnectivityChange();
  });

  return shellUi;
}
