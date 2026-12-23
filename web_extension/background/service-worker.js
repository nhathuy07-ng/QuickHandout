const WINDOW_URL = chrome.runtime.getURL("ui/index.html");
const WINDOW_WIDTH = 520;
const WINDOW_HEIGHT = 720;

chrome.action.onClicked.addListener(async () => {
  const existing = await findExistingWindow();
  if (existing) {
    await chrome.windows.update(existing.id, { focused: true });
    return;
  }

  await chrome.windows.create({
    url: WINDOW_URL,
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

