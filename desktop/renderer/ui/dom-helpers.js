const SVG_NS = "http://www.w3.org/2000/svg";

const ICON_PATHS = {
  download: ["M8 2.5v7.5", "M4.75 7.25 8 10.5l3.25-3.25", "M2.5 12.75h11"],
  "folder-open": [
    "M2 12.25V4.25A1.25 1.25 0 0 1 3.25 3h3l1.5 1.5h4.75a1.25 1.25 0 0 1 1.25 1.25V7",
    "M2 12.25 3.65 7.5A1 1 0 0 1 4.6 6.8h9.15a.9.9 0 0 1 .85 1.18l-1.35 4.1a1.25 1.25 0 0 1-1.2.87H2.9A.9.9 0 0 1 2 12.25Z"
  ],
  update: ["M13 8a5 5 0 1 1-1.35-3.42", "M13 2.5v2.75h-2.75"],
  spinner: ["M8 2a6 6 0 1 0 6 6"],
  user: ["M8 8a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5Z", "M2.75 13.5a5.25 5.25 0 0 1 10.5 0"]
};

function renderSvgIconPaths(svgEl, iconName) {
  if (!svgEl) return;
  svgEl.textContent = "";
  for (const d of ICON_PATHS[iconName] ?? []) {
    const pathEl = document.createElementNS(SVG_NS, "path");
    pathEl.setAttribute("d", d);
    svgEl.append(pathEl);
  }
}

export function buildSvgIcon(iconName) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  renderSvgIconPaths(svg, iconName);
  return svg;
}

export function buildIconButton(iconName, label, onClick, { title = "", ariaLabel = "" } = {}) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn";
  btn.dataset.icon = iconName;
  if (title) {
    btn.title = title;
  }
  if (ariaLabel) {
    btn.setAttribute("aria-label", ariaLabel);
  }

  btn.append(buildSvgIcon(iconName), label);
  btn.addEventListener("click", () => onClick(btn));
  return btn;
}

export function setButtonLoading(btn, isLoading) {
  if (!btn) return;
  const busy = Boolean(isLoading);
  btn.disabled = busy;
  btn.classList.toggle("is-loading", busy);
  const svg = btn.querySelector("svg");
  const iconName = busy ? "spinner" : btn.dataset.icon;
  renderSvgIconPaths(svg, iconName);
}

export function buildEmptyStateBox(message = "", { large = true, loading = false } = {}) {
  const box = document.createElement("div");
  box.className = large ? "empty-state empty-state-lg" : "empty-state";
  if (loading) {
    box.classList.add("is-loading");
    box.setAttribute("role", "status");
    box.setAttribute("aria-busy", "true");
    const spinnerEl = buildSvgIcon("spinner");
    spinnerEl.classList.add("empty-state-spinner");
    box.append(spinnerEl);
  }
  if (message) {
    const textEl = document.createElement("span");
    textEl.textContent = message;
    box.append(textEl);
  }
  return box;
}

export function buildEmphasisElement(text) {
  const em = document.createElement("em");
  em.textContent = text;
  return em;
}

export function downloadJsonBlob(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function isEditableElement(el) {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT";
}
