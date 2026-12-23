import { fetchCourseFileModules } from "../core/canvas-api.js";
import { downloadCourseFile, showBrowserDownload } from "../core/downloader.js";
import { createCourseDropdown } from "../ui/course-dropdown.js";

/**
 * Stub for Milestone 3.1: always returns null (unorganized download flow).
 * Replaced by real filter matching in Milestone 3.2.
 */
function getMatchedFilter() {
  return null;
}

/**
 * Initializes the Download tab: mounts the custom searchable course dropdown,
 * Refresh button, transient status line, and flat module/file list.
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

  let activeLoadId = 0;

  const dropdown = createCourseDropdown(dropdownSlot, {
    placeholder: "Select a course",
    onSelect(courseId) {
      loadCourseFiles(courseId);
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

  async function handleDownload(file, downloadBtn, actions) {
    downloadBtn.disabled = true;
    const originalLabel = downloadBtn.textContent;
    downloadBtn.textContent = "…";
    setStatus(`Downloading ${file.title}…`);

    try {
      const matchedFilter = getMatchedFilter();
      const result = await downloadCourseFile(file, matchedFilter);
      setStatus(`Downloaded: ${result.filename}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setStatus(message, true);
    } finally {
      downloadBtn.disabled = false;
      downloadBtn.textContent = originalLabel;
    }
  }

  async function loadCourseFiles(courseId) {
    const loadId = ++activeLoadId;
    listArea.textContent = "";
    setStatus("Loading files…");

    try {
      const modules = await fetchCourseFileModules(courseId);
      if (loadId !== activeLoadId) return;

      renderModules(listArea, modules, handleDownload);

      const totalFiles = modules.reduce((sum, mod) => sum + mod.files.length, 0);
      setStatus(
        totalFiles === 0
          ? "No file items found in this course's modules."
          : `${totalFiles} file${totalFiles === 1 ? "" : "s"} in ${modules.length} module${modules.length === 1 ? "" : "s"}.`
      );
    } catch (err) {
      if (loadId !== activeLoadId) return;
      const message = err instanceof Error ? err.message : String(err);
      setStatus(message, true);
    }
  }

  refreshBtn.addEventListener("click", async () => {
    await ctx.refreshCourses();
    const selectedId = dropdown.getSelected();
    if (selectedId !== null) {
      await loadCourseFiles(selectedId);
    }
  });

  return {
    refreshCoursesUI(courses) {
      dropdown.setCourses(courses);
      if (dropdown.getSelected() === null) {
        listArea.textContent = "";
      }
    },
    setStatus,
    setLoading
  };
}

/**
 * Renders flat, non-accordion module sections with file names, Preview, and Download buttons.
 *
 * @param {HTMLElement} container
 * @param {Array<{ id: number, name: string, files: Array<{ id: number, title: string, url: string, html_url: string, content_id: number }> }>} modules
 * @param {(file: object, downloadBtn: HTMLButtonElement, actions: HTMLElement) => Promise<void>} onDownload
 */
function renderModules(container, modules, onDownload) {
  container.textContent = "";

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
      const row = document.createElement("li");
      row.className = "file-row";

      const name = document.createElement("span");
      name.className = "file-name";
      name.textContent = file.title;
      name.title = file.title;

      const actions = document.createElement("div");
      actions.className = "file-actions";

      if (file.html_url) {
        const previewBtn = document.createElement("button");
        previewBtn.type = "button";
        previewBtn.className = "btn btn-sm";
        previewBtn.textContent = "Preview";
        previewBtn.addEventListener("click", () => {
          chrome.tabs.create({ url: file.html_url });
        });
        actions.append(previewBtn);
      }

      if (file.url) {
        const downloadBtn = document.createElement("button");
        downloadBtn.type = "button";
        downloadBtn.className = "btn btn-sm";
        downloadBtn.textContent = "Download";
        downloadBtn.addEventListener("click", () => {
          onDownload(file, downloadBtn, actions);
        });
        actions.append(downloadBtn);
      }

      row.append(name, actions);
      list.append(row);
    }

    section.append(list);
    container.append(section);
  }
}
