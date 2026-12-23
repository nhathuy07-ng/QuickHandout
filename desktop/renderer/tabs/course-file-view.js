import { matchRule } from "../core/filter-matcher.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function createActionButton(iconType, label, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-sm";

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const paths = {
    download: ["M8 2.5v7.5", "M4.75 7.25 8 10.5l3.25-3.25", "M2.5 12.75h11"],
    update: ["M13 8a5 5 0 1 1-1.35-3.42", "M13 2.5v2.75h-2.75"],
    spinner: ["M8 2a6 6 0 1 0 6 6"]
  };
  for (const d of paths[iconType] ?? []) {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }

  btn.append(svg, label);
  btn.addEventListener("click", () => onClick(btn, svg, paths.spinner));
  return btn;
}

function swapToSpinner(btn, svg) {
  const prev = [...svg.childNodes];
  svg.textContent = "";
  const arc = document.createElementNS(SVG_NS, "path");
  arc.setAttribute("d", "M8 2a6 6 0 1 0 6 6");
  svg.append(arc);
  btn.disabled = true;
  btn.classList.add("is-loading");
  return () => {
    btn.disabled = false;
    btn.classList.remove("is-loading");
    svg.textContent = "";
    svg.append(...prev);
  };
}

/**
 * Renders a course's full module tree with matched rule badges, Open (when on disk),
 * and Download / Re-download actions.
 */
export function renderCourseFileView(container, state, callbacks) {
  container.textContent = "";

  const { courseId, modules, rules, filesByDir } = state;

  for (const mod of modules) {
    const section = document.createElement("section");
    section.className = "module-section";

    const heading = document.createElement("h4");
    heading.className = "module-heading";
    heading.textContent = mod.name;
    section.append(heading);

    const list = document.createElement("ul");
    list.className = "module-files";

    for (const file of mod.files) {
      const matched = matchRule(courseId, file.title, rules);
      const dirFiles = matched ? filesByDir.get(matched.folderPath) : null;
      const existsOnDisk = Boolean(dirFiles && dirFiles.has(file.title));

      const row = document.createElement("li");
      row.className = "file-row";

      const info = document.createElement("div");
      info.className = "file-info";

      const nameEl = document.createElement(file.html_url ? "a" : "span");
      nameEl.className = file.html_url ? "file-name file-link" : "file-name";
      nameEl.textContent = file.title;
      nameEl.title = file.html_url || file.title;
      if (file.html_url) {
        nameEl.href = file.html_url;
        nameEl.addEventListener("click", (e) => {
          e.preventDefault();
          window.qh.external.openUrl(file.html_url);
        });
      }
      info.append(nameEl);

      if (matched) {
        const dest = document.createElement("span");
        dest.className = "file-dest";
        dest.textContent = matched.name;
        dest.title = `Folder: ${matched.folderPath}`;
        info.append(dest);
      }

      const actions = document.createElement("div");
      actions.className = "file-actions";

      if (matched && existsOnDisk) {
        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "btn btn-sm";
        openBtn.textContent = "Open";
        openBtn.addEventListener("click", () => callbacks.onOpenFile(matched.folderPath, file.title));
        actions.append(openBtn);
      }

      if (file.url) {
        const isRedownload = Boolean(matched && existsOnDisk);
        const btn = createActionButton(
          isRedownload ? "update" : "download",
          isRedownload ? "Re-download" : "Download",
          async (el, svg) => {
            const restore = swapToSpinner(el, svg);
            try {
              await callbacks.onDownloadFile(file, matched, { confirmOverwrite: isRedownload });
            } finally {
              restore();
            }
          }
        );
        actions.append(btn);
      }

      row.append(info, actions);
      list.append(row);
    }

    section.append(list);
    container.append(section);
  }
}

export { createActionButton, swapToSpinner };

