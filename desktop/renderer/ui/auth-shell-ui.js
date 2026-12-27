import {
  dismissInsecureStorageBanner,
  submitSignIn,
  switchActiveTab
} from "../actions/auth-actions.js";

export function renderInsecureBanner(shellUi, visible) {
  shellUi.insecureBannerEl.hidden = !visible;
}

export function renderSignedOutScreen(shellUi, defaultBaseUrl) {
  shellUi.appShellEl.hidden = true;
  shellUi.authScreenEl.hidden = false;
  if (defaultBaseUrl && !shellUi.canvasUrlInputEl.value) {
    shellUi.canvasUrlInputEl.value = defaultBaseUrl;
  }
}

export function renderSignedInShell(shellUi) {
  shellUi.authScreenEl.hidden = true;
  shellUi.appShellEl.hidden = false;
}

export function setSignInFormBusy(shellUi, isBusy) {
  shellUi.signInBtnEl.disabled = Boolean(isBusy);
  shellUi.signInBtnEl.textContent = isBusy ? "Signing in…" : "Sign in";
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
    insecureBannerEl: document.getElementById("insecure-banner"),
    insecureBannerCloseEl: document.getElementById("insecure-banner-close"),
    authScreenEl: document.getElementById("auth-screen"),
    authFormEl: document.getElementById("auth-form"),
    canvasUrlInputEl: document.getElementById("canvas-url-input"),
    signInBtnEl: document.getElementById("sign-in-btn"),
    authErrorEl: document.getElementById("auth-error"),
    appShellEl: document.getElementById("app-shell"),
    tabButtonEls: [...document.querySelectorAll('.tab-bar button[role="tab"]')],
    panels: {
      download: document.getElementById("panel-download"),
      organize: document.getElementById("panel-organize")
    }
  };

  shellUi.insecureBannerCloseEl.addEventListener("click", () => {
    dismissInsecureStorageBanner();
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

  return shellUi;
}
