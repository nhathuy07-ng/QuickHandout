import { createCourseDropdown } from "../ui/course-dropdown.js";

/**
 * Initializes the Download tab: mounts the custom searchable course dropdown,
 * Refresh button, and transient status line.
 * (File module listing is implemented in Milestone 2.)
 *
 * @param {HTMLElement} container - #panel-download
 * @param {object} ctx - { getCourses: () => object[], refreshCourses: () => Promise<void> }
 * @returns {{
 *   refreshCoursesUI: (courses: object[]) => void,
 *   setStatus: (message: string, isError?: boolean) => void,
 *   setLoading: (loading: boolean) => void
 * }}
 */
export function initDownloadTab(container, ctx) {
  container.textContent = "";

  const toolbar = document.createElement("div");
  toolbar.className = "toolbar";

  const dropdownSlot = document.createElement("div");
  dropdownSlot.className = "toolbar-grow";

  const refreshBtn = document.createElement("button");
  refreshBtn.type = "button";
  refreshBtn.className = "btn";
  refreshBtn.textContent = "Refresh";

  toolbar.append(dropdownSlot, refreshBtn);

  const statusLine = document.createElement("div");
  statusLine.className = "status-line";
  statusLine.setAttribute("role", "status");
  statusLine.setAttribute("aria-live", "polite");

  const listArea = document.createElement("div");
  listArea.className = "file-list";

  container.append(toolbar, statusLine, listArea);

  const dropdown = createCourseDropdown(dropdownSlot, {
    placeholder: "Select a course",
    onSelect(courseId) {
      const course = ctx.getCourses().find((c) => c.id === courseId);
      if (course) {
        setStatus(`Selected: ${course.name} (#${course.id})`);
      }
    }
  });

  function setStatus(message, isError = false) {
    statusLine.textContent = message;
    statusLine.classList.toggle("is-error", isError);
  }

  function setLoading(loading) {
    refreshBtn.disabled = loading;
    dropdown.setDisabled(loading);
    refreshBtn.textContent = loading ? "Loading…" : "Refresh";
  }

  refreshBtn.addEventListener("click", async () => {
    await ctx.refreshCourses();
  });

  return {
    refreshCoursesUI(courses) {
      dropdown.setCourses(courses);
    },
    setStatus,
    setLoading
  };
}

