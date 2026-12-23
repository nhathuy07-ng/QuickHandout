import { isRuleComplete } from "../core/filter-matcher.js";
import { createActionButton, swapToSpinner } from "./course-file-view.js";

/**
 * Renders files matched by a single save rule, with its own Open / Download /
 * Re-download row actions and batch download controls.
 */
export function renderRuleFileView(container, batchBar, state, callbacks) {
  container.textContent = "";
  batchBar.textContent = "";

  const { rule, modules, filesByDir, isBatchRunning } = state;
  const complete = isRuleComplete(rule);
  const dirFiles = complete ? filesByDir.get(rule.folderPath) : null;

  const matchingFiles = modules.flatMap((m) => m.files);
  const missingFiles = matchingFiles.filter((f) => !(dirFiles && dirFiles.has(f.title)));

  // Batch bar
  batchBar.hidden = false;

  const downloadMissingBtn = document.createElement("button");
  downloadMissingBtn.type = "button";
  downloadMissingBtn.className = "btn btn-sm btn-primary";
  downloadMissingBtn.textContent = "Download missing only";
  downloadMissingBtn.disabled = !complete || isBatchRunning || missingFiles.length === 0;
  downloadMissingBtn.addEventListener("click", () =>
    callbacks.onBatchDownload(rule, missingFiles, { confirmOverwrite: false })
  );

  const redownloadAllBtn = document.createElement("button");
  redownloadAllBtn.type = "button";
  redownloadAllBtn.className = "btn btn-sm";
  redownloadAllBtn.textContent = "Re-download all";
  redownloadAllBtn.disabled = !complete || isBatchRunning || matchingFiles.length === 0;
  redownloadAllBtn.addEventListener("click", () =>
    callbacks.onBatchDownload(rule, matchingFiles, { confirmOverwrite: true })
  );

  batchBar.append(downloadMissingBtn, redownloadAllBtn);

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

      const actions = document.createElement("div");
      actions.className = "file-actions";

      if (complete && existsOnDisk) {
        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "btn btn-sm";
        openBtn.textContent = "Open";
        openBtn.addEventListener("click", () => callbacks.onOpenFile(rule.folderPath, file.title));
        actions.append(openBtn);
      }

      if (file.url) {
        const isRedownload = complete && existsOnDisk;
        const btn = createActionButton(
          isRedownload ? "update" : "download",
          isRedownload ? "Re-download" : "Download",
          async (el, svg) => {
            const restore = swapToSpinner(el, svg);
            try {
              await callbacks.onDownloadFile(file, complete ? rule : null, {
                confirmOverwrite: isRedownload
              });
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

