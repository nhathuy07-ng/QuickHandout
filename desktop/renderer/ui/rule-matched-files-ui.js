import {
  cancelActiveRuleBatchDownload,
  downloadFileWithRule,
  downloadMissingFilesWithRule,
  downloadUnorganizedFile,
  openExternalCanvasUrl,
  openSavedOrganizedFile,
  redownloadAllFilesWithRule,
  redownloadFileWithRule,
  showSavedOrganizedFileInFolder
} from "../actions/course-files-actions.js";
import { buildIconButton } from "./dom-helpers.js";
import { createFileRowElement, createModuleSectionElement } from "./file-row-ui.js";

export function renderRuleBatchBar(
  batchBarEl,
  rule,
  { isComplete, allFiles, missingFiles },
  batchState
) {
  batchBarEl.textContent = "";
  batchBarEl.hidden = false;
  batchBarEl.className = "batch-bar";

  if (batchState) {
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn";
    cancelBtn.textContent = batchState.cancelRequested ? "Cancelling…" : "Cancel";
    cancelBtn.disabled = Boolean(batchState.cancelRequested);
    cancelBtn.addEventListener("click", () => {
      cancelActiveRuleBatchDownload();
    });

    const statusEl = document.createElement("span");
    statusEl.className = "batch-status";
    statusEl.setAttribute("role", "status");
    statusEl.setAttribute("aria-live", "polite");
    statusEl.textContent = batchState.cancelRequested
      ? `Cancelling… (${batchState.completed}/${batchState.total})`
      : `Downloading ${batchState.completed}/${batchState.total}…`;

    batchBarEl.append(cancelBtn, statusEl);
    return;
  }

  const downloadMissingBtn = document.createElement("button");
  downloadMissingBtn.type = "button";
  downloadMissingBtn.className = "btn btn-primary";
  downloadMissingBtn.textContent = "Download missing only";
  downloadMissingBtn.disabled = !isComplete || missingFiles.length === 0;
  downloadMissingBtn.addEventListener("click", () => {
    downloadMissingFilesWithRule(rule, missingFiles);
  });

  const redownloadAllBtn = document.createElement("button");
  redownloadAllBtn.type = "button";
  redownloadAllBtn.className = "btn";
  redownloadAllBtn.textContent = "Re-download all";
  redownloadAllBtn.disabled = !isComplete || allFiles.length === 0;
  redownloadAllBtn.addEventListener("click", () => {
    redownloadAllFilesWithRule(rule, allFiles);
  });

  batchBarEl.append(downloadMissingBtn, redownloadAllBtn);
}

export function createRuleMatchedFileSectionElement(moduleName, rule, isComplete, rowEntries) {
  const rowEls = rowEntries.map(({ file, existsOnDisk }) => {
    const actionButtons = [];

    if (isComplete && existsOnDisk) {
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "btn";
      openBtn.textContent = "Open";
      openBtn.addEventListener("click", () => {
        openSavedOrganizedFile(rule.folderPath, file.title);
      });
      actionButtons.push(openBtn);

      actionButtons.push(
        buildIconButton(
          "folder-open",
          "",
          () => {
            showSavedOrganizedFileInFolder(rule.folderPath, file.title);
          },
          {
            title: "Open containing folder",
            ariaLabel: "Open containing folder"
          }
        )
      );
    }

    if (file.url) {
      if (isComplete && existsOnDisk) {
        actionButtons.push(
          buildIconButton("download", "", (btnEl) => {
            redownloadFileWithRule(file, rule, btnEl);
          })
        );
      } else if (isComplete) {
        actionButtons.push(
          buildIconButton("download", "", (btnEl) => {
            downloadFileWithRule(file, rule, btnEl);
          })
        );
      } else {
        actionButtons.push(
          buildIconButton("download", "", (btnEl) => {
            downloadUnorganizedFile(file, btnEl);
          })
        );
      }
    }

    return createFileRowElement(file, actionButtons, {
      onOpenExternalUrl: openExternalCanvasUrl
    });
  });

  return createModuleSectionElement(moduleName, rowEls);
}
