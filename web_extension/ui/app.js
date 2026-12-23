import { fetchActiveCourses } from "../core/canvas-api.js";
import { getAll } from "../core/db.js";
import { isFilterComplete } from "../core/filter-matcher.js";
import { probeDirExists } from "../core/fs.js";
import { initBookmarksTab } from "../tabs/bookmarks-tab.js";
import { initDownloadTab } from "../tabs/download-tab.js";
import { initOrganizeTab } from "../tabs/organize-tab.js";

const tabButtons = document.querySelectorAll('.tab-bar button[role="tab"]');
const panels = {
  download: document.getElementById("panel-download"),
  organize: document.getElementById("panel-organize"),
  bookmarks: document.getElementById("panel-bookmarks")
};

let courses = [];
let filters = [];
let handlesById = new Map();

function switchTab(tabName) {
  for (const btn of tabButtons) {
    btn.setAttribute("aria-selected", String(btn.dataset.tab === tabName));
  }
  for (const [name, panel] of Object.entries(panels)) {
    panel.hidden = name !== tabName;
  }
}

for (const btn of tabButtons) {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
}

const downloadTab = initDownloadTab(panels.download, {
  getCourses: () => courses,
  refreshCourses,
  getFilters: () => filters,
  getHandlesById: () => handlesById
});

const organizeTab = initOrganizeTab(panels.organize, {
  getCourses: () => courses,
  getFilters: () => filters,
  getHandlesById: () => handlesById,
  onFiltersChanged: loadFiltersAndHandles
});

const bookmarksTab = initBookmarksTab(panels.bookmarks, {
  getCourses: () => courses
});

async function loadFiltersAndHandles({ probeMissing = false } = {}) {
  const [loadedFilters, loadedHandles] = await Promise.all([
    getAll("filters"),
    getAll("dirHandles")
  ]);

  filters = loadedFilters;
  handlesById = new Map(loadedHandles.map((rec) => [rec.id, rec]));

  organizeTab.refresh();
  downloadTab.refreshFilterBadges();

  if (probeMissing) {
    const missing = [];
    for (const filter of filters) {
      if (!isFilterComplete(filter, handlesById)) {
        missing.push(filter);
        continue;
      }
      const handle = handlesById.get(filter.handleId)?.handle ?? null;
      const exists = await probeDirExists(handle);
      if (!exists) {
        missing.push(filter);
      }
    }
    if (missing.length > 0) {
      organizeTab.showMissingDirReview(missing);
    }
  }
}

async function refreshCourses() {
  downloadTab.setLoading(true);
  downloadTab.setStatus("Loading courses…");

  try {
    courses = await fetchActiveCourses();
    downloadTab.refreshCoursesUI(courses);
    organizeTab.refresh();
    bookmarksTab.refresh();
    downloadTab.setStatus(
      courses.length === 0
        ? "No active courses found."
        : `${courses.length} active course${courses.length === 1 ? "" : "s"} loaded.`,
      courses.length === 0 ? "neutral" : "success"
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    downloadTab.setStatus(message, "error");
  } finally {
    downloadTab.setLoading(false);
  }
}

function getInitialCourseId() {
  const raw = new URLSearchParams(window.location.search).get("courseId");
  if (!raw || !/^\d+$/.test(raw)) return null;
  return Number(raw);
}

await loadFiltersAndHandles({ probeMissing: true });
await refreshCourses();

const initialCourseId = getInitialCourseId();
if (initialCourseId !== null && courses.some((c) => c.id === initialCourseId)) {
  await downloadTab.selectCourse(initialCourseId, { requestPermission: false });
}
