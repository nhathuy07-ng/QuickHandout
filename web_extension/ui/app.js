import { fetchActiveCourses } from "../core/canvas-api.js";
import { initDownloadTab } from "../tabs/download-tab.js";

const tabButtons = document.querySelectorAll('.tab-bar button[role="tab"]');
const panels = {
  download: document.getElementById("panel-download"),
  organize: document.getElementById("panel-organize"),
  bookmarks: document.getElementById("panel-bookmarks")
};

let courses = [];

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
  refreshCourses
});

async function refreshCourses() {
  downloadTab.setLoading(true);
  downloadTab.setStatus("Loading courses…");

  try {
    courses = await fetchActiveCourses();
    downloadTab.refreshCoursesUI(courses);
    downloadTab.setStatus(
      courses.length === 0
        ? "No active courses found."
        : `${courses.length} active course${courses.length === 1 ? "" : "s"} loaded.`
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    downloadTab.setStatus(message, true);
  } finally {
    downloadTab.setLoading(false);
  }
}

refreshCourses();
