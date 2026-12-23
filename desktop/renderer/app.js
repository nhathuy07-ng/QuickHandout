import { initDownloadTab } from "./tabs/download-tab.js";
import { initOrganizeTab } from "./tabs/organize-tab.js";
import { initShortcuts } from "./ui/shortcuts.js";

const insecureBanner = document.getElementById("insecure-banner");
const insecureBannerClose = document.getElementById("insecure-banner-close");
const authScreen = document.getElementById("auth-screen");
const authForm = document.getElementById("auth-form");
const canvasUrlInput = document.getElementById("canvas-url-input");
const signInBtn = document.getElementById("sign-in-btn");
const authError = document.getElementById("auth-error");
const appShell = document.getElementById("app-shell");
const tabButtons = document.querySelectorAll('.tab-bar button[role="tab"]');
const panels = {
  download: document.getElementById("panel-download"),
  organize: document.getElementById("panel-organize")
};

let courses = [];
let rules = [];
let activeTab = "download";

insecureBannerClose.addEventListener("click", () => {
  insecureBanner.hidden = true;
});

function switchTab(tabName) {
  activeTab = tabName;
  for (const btn of tabButtons) {
    btn.setAttribute("aria-selected", String(btn.dataset.tab === tabName));
  }
  for (const [name, panel] of Object.entries(panels)) {
    panel.hidden = name !== tabName;
  }
}

for (const btn of tabButtons) {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
}

const downloadTab = initDownloadTab(panels.download, {
  getCourses: () => courses,
  getRules: () => rules,
  refreshCourses,
  onSignOut: async () => {
    await window.qh.auth.signOut();
    courses = [];
    renderAuthState(await window.qh.auth.getStatus());
  }
});

const organizeTab = initOrganizeTab(panels.organize, {
  getCourses: () => courses,
  getRules: () => rules,
  onRulesChanged: loadRules
});

initShortcuts({
  getActiveTab: () => activeTab,
  handlers: {
    download: {
      onFind: () => downloadTab.focusFind(""),
      onType: (key) => downloadTab.focusFind(key)
    },
    organize: {
      onFind: () => organizeTab.focusFind(""),
      onType: (key) => organizeTab.focusFind(key)
    }
  }
});

async function loadRules({ probeMissing = false } = {}) {
  rules = await window.qh.store.getRules();
  organizeTab.refresh();
  await downloadTab.refreshRules();

  if (probeMissing) {
    const missing = [];
    for (const rule of rules) {
      if (!rule.folderPath || !(await window.qh.fs.dirExists(rule.folderPath))) {
        missing.push(rule);
      }
    }
    if (missing.length > 0) {
      organizeTab.showMissingDirReview(missing);
    }
  }
}

async function refreshCourses() {
  downloadTab.setLoading(true);
  downloadTab.setStatus("Loading courses…", "neutral", { autoClearMs: 0, dismissible: false });

  try {
    courses = await window.qh.canvas.getCourses();
    downloadTab.refreshItems(courses, rules);
    organizeTab.refresh();
    downloadTab.clearStatus();
  } catch (err) {
    downloadTab.setStatus(err instanceof Error ? err.message : String(err), "error");
  } finally {
    downloadTab.setLoading(false);
  }
}

async function bootstrapSignedIn() {
  await loadRules({ probeMissing: true });
  await refreshCourses();
}

function renderAuthState(status) {
  insecureBanner.hidden = !status.insecureStorage;

  if (status.signedIn) {
    authScreen.hidden = true;
    appShell.hidden = false;
    bootstrapSignedIn();
    return;
  }

  appShell.hidden = true;
  authScreen.hidden = false;
  if (status.baseUrl && !canvasUrlInput.value) {
    canvasUrlInput.value = status.baseUrl;
  }
}

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.hidden = true;
  signInBtn.disabled = true;
  signInBtn.textContent = "Signing in…";

  try {
    const result = await window.qh.auth.signIn(canvasUrlInput.value);
    if (!result.ok) {
      authError.textContent = result.error || "Sign-in failed.";
      authError.hidden = false;
      return;
    }
    renderAuthState(await window.qh.auth.getStatus());
  } catch (err) {
    authError.textContent = err instanceof Error ? err.message : String(err);
    authError.hidden = false;
  } finally {
    signInBtn.disabled = false;
    signInBtn.textContent = "Sign in";
  }
});

renderAuthState(await window.qh.auth.getStatus());
