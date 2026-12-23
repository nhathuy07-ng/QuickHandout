import { fetchCourseFileModules } from "../core/canvas-api.js";
import { downloadCourseFile } from "../core/downloader.js";
import { matchFilter } from "../core/filter-matcher.js";
import { createCourseDropdown } from "../ui/course-dropdown.js";

/**
 * Initializes the Download tab: mounts the custom searchable course dropdown,
 * Refresh button, transient status line, and flat module/file list.
 *
 * @param {HTMLElement} container - #panel-download
 * @param {object} ctx
 * @param {() => object[]} ctx.getCourses
 * @param {() => Promise<void>} ctx.refreshCourses
 * @param {() => object[]} ctx.getFilters
 * @param {() => Map<string, object>} ctx.getHandlesById
 * @returns {{
 *   refreshCoursesUI: (courses: object[]) => void,
 *   refreshFilterBadges: () => void,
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
  let currentCourseId = null;
  let currentModules = [];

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

  async function handleDownload(file, matchedFilter, button, { confirmOverwrite = false } = {}) {
    button.disabled = true;
    const originalLabel = button.textContent;
    button.textContent = "…";
    setStatus(`${confirmOverwrite ? "Updating" : "Downloading"} ${file.title}…`);

    try {
      const result = await downloadCourseFile(file, matchedFilter, {
        handlesById: ctx.getHandlesById(),
        confirmOverwrite,
        onConfirmOverwrite: async (filename, folderName) =>
          window.confirm(`Overwrite "${filename}" in "${folderName}"?`)
      });

      if (result.skipped) {
        setStatus(`Skipped: ${result.filename}`);
      } else if (result.mode === "fs") {
        const folderName =
          ctx.getHandlesById().get(matchedFilter?.handleId)?.name || matchedFilter?.folderName || "folder";
        setStatus(`Saved: ${result.filename} → ${folderName}`);
      } else {
        setStatus(`Downloaded: ${result.filename}`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setStatus(message, true);
    } finally {
      button.disabled = false;
      button.textContent = originalLabel;
    }
  }

  function rerender() {
    if (currentCourseId === null) {
      listArea.textContent = "";
      return;
    }

    renderModules(
      listArea,
      currentCourseId,
      currentModules,
      ctx.getFilters(),
      ctx.getHandlesById(),
      handleDownload
    );
  }

  async function loadCourseFiles(courseId) {
    const loadId = ++activeLoadId;
    currentCourseId = courseId;
    currentModules = [];
    listArea.textContent = "";
    setStatus("Loading files…");

    try {
      const modules = await fetchCourseFileModules(courseId);
      if (loadId !== activeLoadId) return;

      currentModules = modules;
      rerender();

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
        currentCourseId = null;
        currentModules = [];
        listArea.textContent = "";
      }
    },
    refreshFilterBadges() {
      rerender();
    },
    setStatus,
    setLoading
  };
}

/**
 * Renders flat, non-accordion module sections with file names, optional destination folder
 * label (for organized files), Preview, Download, and Update (organized only) buttons.
 */
function renderModules(container, courseId, modules, filters, handlesById, onDownload) {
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
      const matched = matchFilter(courseId, file.title, filters, handlesById);
      const folderName = matched
        ? handlesById.get(matched.handleId)?.name || matched.folderName || "Folder"
        : null;

      const row = document.createElement("li");
      row.className = "file-row";

      const info = document.createElement("div");
      info.className = "file-info";

      const name = document.createElement("span");
      name.className = "file-name";
      name.textContent = file.title;
      name.title = file.title;
      info.append(name);

      if (folderName) {
        const dest = document.createElement("span");
        dest.className = "file-dest";
        dest.textContent = folderName;
        dest.title = `Organized to ${folderName}`;
        info.append(dest);
      }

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
          onDownload(file, matched, downloadBtn, { confirmOverwrite: false });
        });
        actions.append(downloadBtn);

        if (matched) {
          const updateBtn = document.createElement("button");
          updateBtn.type = "button";
          updateBtn.className = "btn btn-sm";
          updateBtn.textContent = "Update";
          updateBtn.addEventListener("click", () => {
            onDownload(file, matched, updateBtn, { confirmOverwrite: true });
          });
          actions.append(updateBtn);
        }
      }

      row.append(info, actions);
      list.append(row);
    }

    section.append(list);
    container.append(section);
  }
}
