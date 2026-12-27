const AUTO_CLEAR_MS = {
  neutral: 4000,
  success: 4000,
  error: 8000
};

function stopStatusTimer(handle) {
  if (handle.timerId !== null) {
    clearTimeout(handle.timerId);
    handle.timerId = null;
  }
}

function applyStatusToneAndTimer(handle, tone, { dismissible }) {
  handle.barEl.classList.toggle("is-error", tone === "error");
  handle.barEl.classList.toggle("is-success", tone === "success");
  handle.closeBtnEl.hidden = !dismissible;
  handle.barEl.hidden = false;

  if (dismissible) {
    const delay = AUTO_CLEAR_MS[tone] ?? 4000;
    handle.timerId = setTimeout(() => clearStatusBar(handle), delay);
  }
}

export function clearStatusBar(handle) {
  if (!handle) return;
  stopStatusTimer(handle);
  handle.textEl.textContent = "";
  handle.barEl.classList.remove("is-error", "is-success");
  handle.barEl.hidden = true;
}

export function showStatusText(handle, message, tone = "neutral") {
  if (!handle) return;
  stopStatusTimer(handle);
  if (!message) {
    clearStatusBar(handle);
    return;
  }
  handle.textEl.textContent = message;
  applyStatusToneAndTimer(handle, tone, { dismissible: true });
}

export function showStatusRich(handle, nodes, tone = "neutral") {
  if (!handle) return;
  stopStatusTimer(handle);
  if (!Array.isArray(nodes) || nodes.length === 0) {
    clearStatusBar(handle);
    return;
  }
  handle.textEl.textContent = "";
  handle.textEl.append(...nodes);
  applyStatusToneAndTimer(handle, tone, { dismissible: true });
}

export function showStatusLoading(handle, message) {
  if (!handle) return;
  stopStatusTimer(handle);
  handle.textEl.textContent = message;
  applyStatusToneAndTimer(handle, "neutral", { dismissible: false });
}

export function buildStatusBar(parent) {
  const barEl = document.createElement("div");
  barEl.className = "status-line";
  barEl.setAttribute("role", "status");
  barEl.setAttribute("aria-live", "polite");
  barEl.hidden = true;

  const textEl = document.createElement("span");
  textEl.className = "status-text";

  const closeBtnEl = document.createElement("button");
  closeBtnEl.type = "button";
  closeBtnEl.className = "status-close";
  closeBtnEl.textContent = "×";
  closeBtnEl.title = "Close";
  closeBtnEl.setAttribute("aria-label", "Close status");

  barEl.append(textEl, closeBtnEl);
  parent.append(barEl);

  const handle = {
    barEl,
    textEl,
    closeBtnEl,
    timerId: null
  };

  closeBtnEl.addEventListener("click", () => clearStatusBar(handle));
  return handle;
}

export function showSavedFileStatus(handle, filename, ruleName) {
  const fileEm = document.createElement("em");
  fileEm.textContent = filename;
  const ruleEm = document.createElement("em");
  ruleEm.textContent = ruleName;
  showStatusRich(handle, ["Saved ", fileEm, " to ", ruleEm], "success");
}

export function showSavedBatchStatus(handle, filesCountText, ruleName) {
  const ruleEm = document.createElement("em");
  ruleEm.textContent = ruleName;
  showStatusRich(handle, [`Saved ${filesCountText} to `, ruleEm], "success");
}
