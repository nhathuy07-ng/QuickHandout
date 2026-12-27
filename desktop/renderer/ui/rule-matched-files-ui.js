import {
  downloadFileWithRule,
  downloadMissingFilesWithRule,
  downloadUnorganizedFile,
  openExternalCanvasUrl,
  openSavedOrganizedFile,
  redownloadAllFilesWithRule,
  redownloadFileWithRule
} from "../actions/download-actions.js";
import { buildIconButton } from "./dom-helpers.js";
import { buildFileInfoCell, buildFileRow, buildModuleSection } from "./file-row-ui.js";

function buildRuleMatchedRowActions(file, rule, isComplete, existsOnDisk) {
  const actionsEl = document.createElement("div");
  actionsEl.className = "file-actions";

  if (isComplete && existsOnDisk) {
    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "btn btn-sm";
    openBtn.textContent = "Open";
    openBtn.addEventListener("click", () => {
      openSavedOrganizedFile(rule.folderPath, file.title);
    });
    actionsEl.append(openBtn);
  }

  if (file.url) {
    if (isComplete && existsOnDisk) {
      const redownloadBtn = buildIconButton("update", "Re-download", (btnEl) => {
        redownloadFileWithRule(file, rule, btnEl);
      });
      actionsEl.append(redownloadBtn);
    } else if (isComplete) {
      const downloadBtn = buildIconButton("download", "Download", (btnEl) => {
        downloadFileWithRule(file, rule, btnEl);
      });
      actionsEl.append(downloadBtn);
    } else {
      const defaultDownloadBtn = buildIconButton("download", "Download", (btnEl) => {
        downloadUnorganizedFile(file, btnEl);
      });
      actionsEl.append(defaultDownloadBtn);
    }
  }

  return actionsEl;
}

export function renderRuleBatchBar(batchBarEl, rule, viewData, isBatchRunning) {
  batchBarEl.textContent = "";
  batchBarEl.hidden = false;

  const downloadMissingBtn = document.createElement("button");
  downloadMissingBtn.type = "button";
  downloadMissingBtn.className = "btn btn-sm btn-primary";
  downloadMissingBtn.textContent = "Download missing only";
  downloadMissingBtn.disabled =
    !viewData.isComplete || isBatchRunning || viewData.missingFiles.length === 0;
  downloadMissingBtn.addEventListener("click", () => {
    downloadMissingFilesWithRule(rule, viewData.missingFiles);
  });

  const redownloadAllBtn = document.createElement("button");
  redownloadAllBtn.type = "button";
  redownloadAllBtn.className = "btn btn-sm";
  redownloadAllBtn.textContent = "Re-download all";
  redownloadAllBtn.disabled =
    !viewData.isComplete || isBatchRunning || viewData.allFiles.length === 0;
  redownloadAllBtn.addEventListener("click", () => {
    redownloadAllFilesWithRule(rule, viewData.allFiles);
  });

  batchBarEl.append(downloadMissingBtn, redownloadAllBtn);
}

export function renderRuleMatchedFilesView(listAreaEl, batchBarEl, rule, viewData, isBatchRunning) {
  renderRuleBatchBar(batchBarEl, rule, viewData, isBatchRunning);
  listAreaEl.textContent = "";

  for (const mod of viewData.modules) {
    const { sectionEl, listEl } = buildModuleSection(mod.name);

    for (const { file, existsOnDisk } of mod.rows) {
      const infoEl = buildFileInfoCell(file, {
        onOpenExternalUrl: openExternalCanvasUrl
      });
      const actionsEl = buildRuleMatchedRowActions(
        file,
        rule,
        viewData.isComplete,
        existsOnDisk
      );
      listEl.append(buildFileRow(infoEl, actionsEl));
    }

    listAreaEl.append(sectionEl);
  }
}
