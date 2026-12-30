const TOAST_AUTO_HIDE_MS = 5000;

let toastState = null;
let currentActionCallback = null;

function stopAutoHideTimer() {
  if (toastState && toastState.timerId !== null) {
    clearTimeout(toastState.timerId);
    toastState.timerId = null;
  }
}

async function hideToast() {
  if (!toastState || toastState.toastEl.hidden) return;
  stopAutoHideTimer();
  currentActionCallback = null;

  const closeId = ++toastState.closeId;
  const { toastEl } = toastState;
  toastEl.setAttribute("data-closing", "");

  const animations = typeof toastEl.getAnimations === "function" ? toastEl.getAnimations() : [];
  if (animations.length > 0) {
    await Promise.race([
      Promise.allSettled(animations.map((anim) => anim.finished)),
      new Promise((resolve) => setTimeout(resolve, 300))
    ]);
  }

  if (toastState.closeId === closeId && toastEl.hasAttribute("data-closing")) {
    toastEl.removeAttribute("data-closing");
    toastEl.hidden = true;
  }
}

function scheduleAutoHide() {
  if (
    !toastState ||
    toastState.toastEl.hidden ||
    toastState.toastEl.hasAttribute("data-closing")
  ) {
    return;
  }
  stopAutoHideTimer();
  if (toastState.isHovered || toastState.toastEl.contains(document.activeElement)) {
    return;
  }
  toastState.timerId = setTimeout(() => {
    hideToast();
  }, TOAST_AUTO_HIDE_MS);
}

function ensureToastDom() {
  if (toastState) return toastState;
  const hostEl = document.getElementById("toast-host");
  if (!hostEl) return null;

  const toastEl = document.createElement("div");
  toastEl.className = "toast";
  toastEl.setAttribute("role", "status");
  toastEl.setAttribute("aria-live", "polite");
  toastEl.hidden = true;

  const messageEl = document.createElement("div");
  messageEl.className = "toast-message";

  const controlsEl = document.createElement("div");
  controlsEl.className = "toast-controls";

  const actionBtnEl = document.createElement("button");
  actionBtnEl.type = "button";
  actionBtnEl.className = "toast-action-btn";
  actionBtnEl.hidden = true;

  const closeBtnEl = document.createElement("button");
  closeBtnEl.type = "button";
  closeBtnEl.className = "toast-close-btn";
  closeBtnEl.textContent = "×";
  closeBtnEl.title = "Dismiss";
  closeBtnEl.setAttribute("aria-label", "Dismiss notification");

  controlsEl.append(actionBtnEl, closeBtnEl);
  toastEl.append(messageEl, controlsEl);
  hostEl.append(toastEl);

  toastState = {
    hostEl,
    toastEl,
    messageEl,
    actionBtnEl,
    closeBtnEl,
    timerId: null,
    isHovered: false,
    closeId: 0
  };

  actionBtnEl.addEventListener("click", () => {
    const callback = currentActionCallback;
    hideToast();
    if (typeof callback === "function") {
      callback();
    }
  });

  closeBtnEl.addEventListener("click", () => {
    hideToast();
  });

  toastEl.addEventListener("pointerenter", () => {
    toastState.isHovered = true;
    stopAutoHideTimer();
  });

  toastEl.addEventListener("pointerleave", () => {
    toastState.isHovered = false;
    scheduleAutoHide();
  });

  toastEl.addEventListener("focusin", () => {
    stopAutoHideTimer();
  });

  toastEl.addEventListener("focusout", (e) => {
    if (!toastEl.contains(e.relatedTarget)) {
      scheduleAutoHide();
    }
  });

  return toastState;
}

function spawnToast(tone, content, { action = null } = {}) {
  const state = ensureToastDom();
  if (!state) return;

  const isEmpty =
    content == null ||
    (typeof content === "string" && content.length === 0) ||
    (Array.isArray(content) && content.length === 0);
  if (isEmpty) return;

  stopAutoHideTimer();
  state.closeId++;
  state.toastEl.removeAttribute("data-closing");

  state.messageEl.textContent = "";
  if (typeof content === "string") {
    state.messageEl.textContent = content;
  } else if (Array.isArray(content)) {
    state.messageEl.append(...content);
  }

  state.toastEl.classList.toggle("is-success", tone === "success");
  state.toastEl.classList.toggle("is-warn", tone === "warn");
  state.toastEl.classList.toggle("is-error", tone === "error");

  if (action && typeof action.label === "string" && action.label.length > 0) {
    currentActionCallback = typeof action.onClick === "function" ? action.onClick : null;
    state.actionBtnEl.textContent = action.label;
    state.actionBtnEl.hidden = false;
  } else {
    currentActionCallback = null;
    state.actionBtnEl.textContent = "";
    state.actionBtnEl.hidden = true;
  }

  state.toastEl.hidden = false;
  scheduleAutoHide();
}

export function spawnSuccess(content, { action = null } = {}) {
  spawnToast("success", content, { action });
}

export function spawnWarn(content, { action = null } = {}) {
  spawnToast("warn", content, { action });
}

export function spawnError(content, { action = null } = {}) {
  spawnToast("error", content, { action });
}
