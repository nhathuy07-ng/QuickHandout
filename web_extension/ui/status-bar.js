const DEFAULT_CLEAR_MS = {
  neutral: 4000,
  success: 4000,
  error: 8000
};

/**
 * Creates a collapsible status bar that hides (taking no space) when empty,
 * auto-clears after a timeout, and includes a close ("×") button to dismiss early.
 *
 * @param {HTMLElement} parent
 * @returns {{
 *   el: HTMLElement,
 *   set: (content: string | Node[], tone?: "neutral" | "success" | "error", options?: { autoClearMs?: number, dismissible?: boolean }) => void,
 *   clear: () => void
 * }}
 */
export function createStatusBar(parent) {
  const bar = document.createElement("div");
  bar.className = "status-line";
  bar.setAttribute("role", "status");
  bar.setAttribute("aria-live", "polite");
  bar.hidden = true;

  const text = document.createElement("span");
  text.className = "status-text";

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "status-close";
  closeBtn.textContent = "×";
  closeBtn.title = "Close";
  closeBtn.setAttribute("aria-label", "Close status");

  bar.append(text, closeBtn);
  parent.append(bar);

  let timerId = null;

  function clearTimer() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  function clear() {
    clearTimer();
    text.textContent = "";
    bar.classList.remove("is-error", "is-success");
    bar.hidden = true;
  }

  function set(content, tone = "neutral", options = {}) {
    clearTimer();

    const isEmpty =
      content == null ||
      (typeof content === "string" && content.length === 0) ||
      (Array.isArray(content) && content.length === 0);

    if (isEmpty) {
      clear();
      return;
    }

    text.textContent = "";
    if (typeof content === "string") {
      text.textContent = content;
    } else if (Array.isArray(content)) {
      text.append(...content);
    }

    bar.classList.toggle("is-error", tone === "error");
    bar.classList.toggle("is-success", tone === "success");
    const dismissible = options.dismissible !== false;
    closeBtn.hidden = !dismissible;
    bar.hidden = false;

    const delay =
      typeof options.autoClearMs === "number"
        ? options.autoClearMs
        : dismissible
      ? DEFAULT_CLEAR_MS[tone] ?? 4000
      : 0;

    if (delay > 0) {
      timerId = setTimeout(clear, delay);
    }
  }

  closeBtn.addEventListener("click", clear);

  return { el: bar, set, clear };
}

