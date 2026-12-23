import { fetchActiveCourses, getCanvasTab, hasCanvasTab } from "../core/canvas-api.js";
import { deleteRecord, getAll, putRecord } from "../core/db.js";
import { createStatusBar } from "../ui/status-bar.js";

/**
 * Parses Canvas course ID from a URL matching /\/courses\/(\d+)/.
 *
 * @param {string} url
 * @returns {{ courseId: number | null, isCourseSpecific: boolean }}
 */
export function parseCourseIdFromUrl(url) {
  if (typeof url !== "string") {
    return { courseId: null, isCourseSpecific: false };
  }

  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/\/courses\/(\d+)/);
    if (match) {
      return { courseId: Number(match[1]), isCourseSpecific: true };
    }
  } catch {
    // Non-URL or relative string; treat as non-course-specific.
  }

  return { courseId: null, isCourseSpecific: false };
}

function formatGroupLabel(groupKey, courses, cachedCourseNames) {
  if (groupKey === "general") return "General";
  const courseId = Number(groupKey);
  const course = courses.find((c) => c.id === courseId);
  if (course) return course.name;
  const cached = cachedCourseNames.get(courseId);
  return cached ?? `Unknown course #${courseId}`;
}

/**
 * Initializes the Bookmarks tab: one-click save from current Canvas tab URL
 * or clipboard URL, grouped list by courseId (with General for non-course bookmarks),
 * delete button, and full export/import.
 *
 * @param {HTMLElement} container - #panel-bookmarks
 * @param {object} ctx
 * @param {() => object[]} ctx.getCourses
 * @returns {{ refresh: () => void }}
 */
export function initBookmarksTab(container, ctx) {
  container.textContent = "";

  const actionRow = document.createElement("div");
  actionRow.className = "toolbar";

  const saveTabBtn = document.createElement("button");
  saveTabBtn.type = "button";
  saveTabBtn.className = "btn btn-primary toolbar-grow";
  saveTabBtn.textContent = "Save current tab";

  const saveClipboardBtn = document.createElement("button");
  saveClipboardBtn.type = "button";
  saveClipboardBtn.className = "btn toolbar-grow";
  saveClipboardBtn.textContent = "Save clipboard URL";

  actionRow.append(saveTabBtn, saveClipboardBtn);

  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.className = "input list-search";
  searchInput.placeholder = "Search bookmarks by title, URL, or course…";
  searchInput.setAttribute("aria-label", "Search bookmarks by title, URL, or course");

  const listArea = document.createElement("div");
  listArea.className = "file-list";

  const counterLine = document.createElement("div");
  counterLine.className = "list-counter";

  const footer = document.createElement("div");
  footer.className = "panel-footer";

  const exportBtn = document.createElement("button");
  exportBtn.type = "button";
  exportBtn.className = "btn btn-sm";
  exportBtn.textContent = "Export bookmarks";

  const importBtn = document.createElement("button");
  importBtn.type = "button";
  importBtn.className = "btn btn-sm";
  importBtn.textContent = "Import bookmarks";

  const importInput = document.createElement("input");
  importInput.type = "file";
  importInput.accept = "application/json,.json";
  importInput.hidden = true;

  footer.append(exportBtn, importBtn, importInput);
  container.append(actionRow);
  const statusBar = createStatusBar(container);
  container.append(searchInput, listArea, counterLine, footer);

  let bookmarks = [];
  let cachedCourseNames = new Map();

  function setStatus(message, tone = "neutral", options) {
    statusBar.set(message, tone, options);
  }

  async function loadCachedCourseNames() {
    const rows = await getAll("courseNames");
    cachedCourseNames = new Map(rows.map((r) => [r.id, r.name]));
  }

  async function syncCourseNames() {
    if (await hasCanvasTab()) {
      try {
        const fresh = await fetchActiveCourses();
        for (const course of fresh) {
          await putRecord("courseNames", { id: course.id, name: course.name });
          cachedCourseNames.set(course.id, course.name);
        }
      } catch {
        // Fall back to cached names on API error.
      }
    } else {
      await loadCachedCourseNames();
    }
    renderBookmarks();
  }

  async function loadBookmarks() {
    const [loadedBookmarks] = await Promise.all([
      getAll("bookmarks"),
      loadCachedCourseNames()
    ]);
    bookmarks = loadedBookmarks;
    bookmarks.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    renderBookmarks();
  }

  function renderBookmarks() {
    listArea.textContent = "";

    if (bookmarks.length === 0) {
      const empty = document.createElement("div");
      empty.className = "preview-empty";
      empty.textContent = "No bookmarks saved.";
      listArea.append(empty);
      counterLine.textContent = "0 bookmarks";
      return;
    }

    const courses = ctx.getCourses();
    const q = searchInput.value.trim().toLowerCase();
    const visible = q
      ? bookmarks.filter((bm) => {
        const groupKey =
          bm.isCourseSpecific && typeof bm.courseId === "number"
            ? String(bm.courseId)
            : "general";
        const groupLabel = formatGroupLabel(groupKey, courses, cachedCourseNames).toLowerCase();
        return (
          (bm.title ?? "").toLowerCase().includes(q) ||
          (bm.url ?? "").toLowerCase().includes(q) ||
          groupLabel.includes(q)
        );
      })
      : bookmarks;

    if (visible.length === 0) {
      const empty = document.createElement("div");
      empty.className = "preview-empty";
      empty.textContent = "No matching bookmarks.";
      listArea.append(empty);
      counterLine.textContent = `0 of ${bookmarks.length} bookmark${bookmarks.length === 1 ? "" : "s"}`;
      return;
    }

    const groups = new Map();

    for (const bookmark of visible) {
      const key =
        bookmark.isCourseSpecific && typeof bookmark.courseId === "number"
          ? String(bookmark.courseId)
          : "general";
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key).push(bookmark);
    }

    const groupCount = groups.size;
    counterLine.textContent = `${visible.length} bookmark${visible.length === 1 ? "" : "s"} (${groupCount} group${groupCount === 1 ? "" : "s"})`;

    const sortedKeys = [...groups.keys()].sort((a, b) => {
      if (a === "general") return 1;
      if (b === "general") return -1;
      return formatGroupLabel(a, courses, cachedCourseNames).localeCompare(
        formatGroupLabel(b, courses, cachedCourseNames)
      );
    });

    for (const key of sortedKeys) {
      const section = document.createElement("section");
      section.className = "module-section";

      const heading = document.createElement("h4");
      heading.className = "module-heading";
      heading.textContent = formatGroupLabel(key, courses, cachedCourseNames);
      section.append(heading);

      const list = document.createElement("ul");
      list.className = "module-files";

      for (const bm of groups.get(key)) {
        const row = document.createElement("li");
        row.className = "file-row";

        const link = document.createElement("a");
        link.className = "file-name file-link";
        link.href = bm.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = bm.title || bm.url;
        link.title = bm.url;

        const actions = document.createElement("div");
        actions.className = "file-actions";

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "btn btn-sm";
        deleteBtn.textContent = "Delete";
        deleteBtn.addEventListener("click", async () => {
          try {
            await deleteRecord("bookmarks", bm.id);
            await loadBookmarks();
            setStatus("Bookmark deleted.", "neutral");
          } catch (err) {
            setStatus(err instanceof Error ? err.message : String(err), "error");
          }
        });

        actions.append(deleteBtn);
        row.append(link, actions);
        list.append(row);
      }

      section.append(list);
      listArea.append(section);
    }
  }

  async function saveCurrentTab() {
    try {
      const tab = await getCanvasTab();
      if (!tab?.url) {
        throw new Error("Active Canvas tab has no URL.");
      }

      const { courseId, isCourseSpecific } = parseCourseIdFromUrl(tab.url);
      const record = {
        id: crypto.randomUUID(),
        courseId,
        isCourseSpecific,
        url: tab.url,
        title: typeof tab.title === "string" && tab.title.trim() ? tab.title.trim() : tab.url,
        createdAt: Date.now()
      };

      await putRecord("bookmarks", record);
      await loadBookmarks();
      const label = isCourseSpecific
        ? formatGroupLabel(String(courseId), ctx.getCourses(), cachedCourseNames)
        : "General";
      setStatus(`Saved bookmark to ${label}.`, "success");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err), "error");
    }
  }

  async function saveClipboardUrl() {
    try {
      const raw = (await navigator.clipboard.readText()).trim();
      if (!raw) {
        throw new Error("Clipboard is empty.");
      }

      let parsed;
      try {
        parsed = new URL(raw);
      } catch {
        throw new Error("Clipboard text is not a valid URL.");
      }

      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Clipboard URL must use http or https.");
      }

      let { courseId, isCourseSpecific } = parseCourseIdFromUrl(parsed.toString());

      if (!isCourseSpecific) {
        try {
          const tab = await getCanvasTab();
          const fromTab = parseCourseIdFromUrl(tab?.url ?? "");
          if (fromTab.isCourseSpecific) {
            courseId = fromTab.courseId;
            isCourseSpecific = true;
          }
        } catch {
          // No Canvas tab open; fall back to General.
        }
      }

      const record = {
        id: crypto.randomUUID(),
        courseId,
        isCourseSpecific,
        url: parsed.toString(),
        title: parsed.toString(),
        createdAt: Date.now()
      };

      await putRecord("bookmarks", record);
      await loadBookmarks();
      const label = isCourseSpecific
        ? formatGroupLabel(String(courseId), ctx.getCourses(), cachedCourseNames)
        : "General";
      setStatus(`Saved clipboard URL to ${label}.`, "success");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err), "error");
    }
  }

  async function exportBookmarks() {
    const exported = bookmarks.map((bm) => ({
      id: bm.id,
      courseId: bm.courseId ?? null,
      isCourseSpecific: Boolean(bm.isCourseSpecific),
      url: bm.url,
      title: bm.title ?? bm.url,
      createdAt: bm.createdAt ?? Date.now()
    }));

    const blob = new Blob([JSON.stringify({ version: 1, bookmarks: exported }, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    try {
      await chrome.downloads.download({
        url,
        filename: "canvas-bookmarks.json",
        saveAs: true
      });
      setStatus(`Exported ${exported.length} bookmark${exported.length === 1 ? "" : "s"}.`, "success");
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  }

  async function importBookmarks(file) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed?.bookmarks)
        ? parsed.bookmarks
        : Array.isArray(parsed)
          ? parsed
          : null;
      if (!list) {
        throw new Error("Invalid bookmark export format.");
      }

      let count = 0;
      for (const item of list) {
        if (typeof item?.url !== "string" || !item.url) continue;

        const isCourseSpecific = Boolean(item.isCourseSpecific) && typeof item.courseId === "number";
        await putRecord("bookmarks", {
          id: typeof item.id === "string" && item.id ? item.id : crypto.randomUUID(),
          courseId: isCourseSpecific ? item.courseId : null,
          isCourseSpecific,
          url: item.url,
          title: typeof item.title === "string" && item.title ? item.title : item.url,
          createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now()
        });
        count++;
      }

      await loadBookmarks();
      setStatus(`Imported ${count} bookmark${count === 1 ? "" : "s"}.`, "success");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err), "error");
    }
  }

  searchInput.addEventListener("input", renderBookmarks);
  saveTabBtn.addEventListener("click", saveCurrentTab);
  saveClipboardBtn.addEventListener("click", saveClipboardUrl);
  exportBtn.addEventListener("click", exportBookmarks);
  importBtn.addEventListener("click", () => importInput.click());
  importInput.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    importInput.value = "";
    if (file) {
      await importBookmarks(file);
    }
  });

  loadBookmarks();

  return {
    refresh: renderBookmarks,
    onActivate: syncCourseNames,
    focusFind(initialKey = "") {
      searchInput.focus();
      if (initialKey) {
        searchInput.value += initialKey;
        renderBookmarks();
      }
      return true;
    }
  };
}

