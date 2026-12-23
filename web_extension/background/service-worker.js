const WINDOW_URL = chrome.runtime.getURL("ui/index.html");
const WINDOW_WIDTH = 520;
const WINDOW_HEIGHT = 720;

function parseCourseIdFromCanvasTab(tab) {
  if (!tab?.url) return null;
  try {
    const parsed = new URL(tab.url);
    if (!parsed.hostname.endsWith(".instructure.com")) return null;
    const match = parsed.pathname.match(/\/courses\/(\d+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

chrome.action.onClicked.addListener(async (tab) => {
  const existing = await findExistingWindow();
  if (existing) {
    await chrome.windows.update(existing.id, { focused: true });
    return;
  }

  const courseId = parseCourseIdFromCanvasTab(tab);
  const url = courseId ? `${WINDOW_URL}?courseId=${encodeURIComponent(courseId)}` : WINDOW_URL;

  await chrome.windows.create({
    url,
    type: "popup",
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT
  });
});

async function findExistingWindow() {
  const windows = await chrome.windows.getAll({ populate: true });
  return windows.find((win) =>
    win.tabs?.some((tab) => tab.url?.startsWith(WINDOW_URL))
  ) ?? null;
}

