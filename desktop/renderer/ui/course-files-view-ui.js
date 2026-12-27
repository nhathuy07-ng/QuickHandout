import {
  downloadFileWithRule,
  downloadUnorganizedFile,
  openExternalCanvasUrl,
  openSavedOrganizedFile,
  redownloadFileWithRule
} from "../actions/download-actions.js";
import { buildIconButton } from "./dom-helpers.js";
import { buildFileInfoCell, buildFileRow, buildModuleSection } from "./file-row-ui.js";

function buildCourseFileRowActions(file, matchedRule, existsOnDisk) {
  const actionsEl = document.createElement("div");
  actionsEl.className = "file-actions";

  if (matchedRule && existsOnDisk) {
    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "btn btn-sm";
    openBtn.textContent = "Open";
    openBtn.addEventListener("click", () => {
      openSavedOrganizedFile(matchedRule.folderPath, file.title);
    });
    actionsEl.append(openBtn);
  }

  if (file.url) {
    if (matchedRule && existsOnDisk) {
      const redownloadBtn = buildIconButton("update", "Re-download", (btnEl) => {
        redownloadFileWithRule(file, matchedRule, btnEl);
      });
      actionsEl.append(redownloadBtn);
    } else if (matchedRule) {
      const downloadBtn = buildIconButton("download", "Download", (btnEl) => {
        downloadFileWithRule(file, matchedRule, btnEl);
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

export function renderCourseFilesView(listAreaEl, batchBarEl, preparedModules) {
  batchBarEl.hidden = true;
  listAreaEl.textContent = "";

  for (const mod of preparedModules) {
    const { sectionEl, listEl } = buildModuleSection(mod.name);

    for (const { file, matchedRule, existsOnDisk } of mod.rows) {
      const infoEl = buildFileInfoCell(file, {
        destinationRule: matchedRule,
        onOpenExternalUrl: openExternalCanvasUrl
      });
      const actionsEl = buildCourseFileRowActions(file, matchedRule, existsOnDisk);
      listEl.append(buildFileRow(infoEl, actionsEl));
    }

    listAreaEl.append(sectionEl);
  }
}
