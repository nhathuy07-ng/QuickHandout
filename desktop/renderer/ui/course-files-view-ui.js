import {
  downloadFileWithRule,
  downloadUnorganizedFile,
  openExternalCanvasUrl,
  openSavedOrganizedFile,
  redownloadFileWithRule
} from "../actions/download-actions.js";
import { buildIconButton } from "./dom-helpers.js";
import { createFileRowElement, createModuleSectionElement } from "./file-row-ui.js";

export function createCourseFileSectionElement(moduleName, rowEntries) {
  const rowEls = rowEntries.map(({ file, matchedRule, existsOnDisk }) => {
    const actionButtons = [];

    if (matchedRule && existsOnDisk) {
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "btn btn-sm";
      openBtn.textContent = "Open";
      openBtn.addEventListener("click", () => {
        openSavedOrganizedFile(matchedRule.folderPath, file.title);
      });
      actionButtons.push(openBtn);
    }

    if (file.url) {
      if (matchedRule && existsOnDisk) {
        actionButtons.push(
          buildIconButton("update", "Re-download", (btnEl) => {
            redownloadFileWithRule(file, matchedRule, btnEl);
          })
        );
      } else if (matchedRule) {
        actionButtons.push(
          buildIconButton("download", "Download", (btnEl) => {
            downloadFileWithRule(file, matchedRule, btnEl);
          })
        );
      } else {
        actionButtons.push(
          buildIconButton("download", "Download", (btnEl) => {
            downloadUnorganizedFile(file, btnEl);
          })
        );
      }
    }

    return createFileRowElement(file, actionButtons, {
      destinationRule: matchedRule,
      onOpenExternalUrl: openExternalCanvasUrl
    });
  });

  return createModuleSectionElement(moduleName, rowEls);
}
