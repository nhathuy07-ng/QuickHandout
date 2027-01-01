import {
  handleCourseFileDownloadClick,
  handleCourseFileOpenClick,
  handleCourseFileShowInFolderClick,
  openExternalCanvasUrl
} from "../actions/course-files-actions.js";
import { buildIconButton } from "./dom-helpers.js";
import { createFileRowElement, createModuleSectionElement } from "./file-row-ui.js";

export function createCourseFileSectionElement(moduleName, rowEntries) {
  const rowEls = rowEntries.map(
    ({
      file,
      ruleEntries,
      hasAnyOnDisk,
      allExistOnDisk,
      destinationText,
      destinationTitle
    }) => {
      const actionButtons = [];

      if (hasAnyOnDisk) {
        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "btn";
        openBtn.textContent = "Open";
        if (ruleEntries.length >= 2) {
          openBtn.setAttribute("aria-expanded", "false");
        }
        openBtn.addEventListener("click", () => {
          handleCourseFileOpenClick(file, ruleEntries, openBtn);
        });
        actionButtons.push(openBtn);

        const showFolderBtn = buildIconButton(
          "folder-open",
          "",
          (btnEl) => {
            handleCourseFileShowInFolderClick(file, ruleEntries, btnEl);
          },
          {
            title: "Open containing folder",
            ariaLabel: "Open containing folder"
          }
        );
        if (ruleEntries.length >= 2) {
          showFolderBtn.setAttribute("aria-expanded", "false");
        }
        actionButtons.push(showFolderBtn);
      }

      if (file.url) {
        const isRedownload = ruleEntries.length > 0 && allExistOnDisk;
        const downloadBtn = buildIconButton(
          isRedownload ? "download" : "download",
          isRedownload ? "" : "",
          (btnEl) => {
            handleCourseFileDownloadClick(file, ruleEntries, btnEl);
          }
        );
        if (ruleEntries.length >= 2) {
          downloadBtn.setAttribute("aria-expanded", "false");
        }
        actionButtons.push(downloadBtn);
      }

      return createFileRowElement(file, actionButtons, {
        destinationText,
        destinationTitle,
        onOpenExternalUrl: openExternalCanvasUrl
      });
    }
  );

  return createModuleSectionElement(moduleName, rowEls);
}
