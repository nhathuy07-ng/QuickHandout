import { openDownloadedLocalFile } from "../actions/downloads-actions.js";
import { createFileRowElement, createModuleSectionElement } from "./file-row-ui.js";

export function createTwoLevelCourseGroupElement(courseHeading, subgroups) {
  const courseSectionEl = document.createElement("section");
  courseSectionEl.className = "course-group-section";

  const headingEl = document.createElement("h3");
  headingEl.className = "course-group-heading";
  headingEl.textContent = courseHeading;
  courseSectionEl.append(headingEl);

  for (const { heading, files } of subgroups) {
    const rowEls = files.map((file) => {
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "btn";
      openBtn.textContent = "Open";
      openBtn.addEventListener("click", () => {
        openDownloadedLocalFile(file.dirPath, file.filename);
      });
      return createFileRowElement({ title: file.filename }, [openBtn]);
    });

    courseSectionEl.append(createModuleSectionElement(heading, rowEls));
  }

  return courseSectionEl;
}
