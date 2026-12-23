import { fetchFileMetadata } from "./canvas-api.js";

/**
 * Downloads a course file.
 * - Fetches metadata (`url`, `display_name`, `content_type`) from `fileItem.url`.
 * - Milestone 3.1: when `matchedFilter` is null, triggers Chrome's default download
 *   flow via `chrome.downloads.download()`.
 * - (FS-organized download & overwrite confirmation will be added in Milestone 3.2.)
 *
 * @param {{ url: string, title: string }} fileItem
 * @param {object | null} matchedFilter
 * @param {object} [_options]
 * @returns {Promise<{ mode: "browser" | "fs", filename: string, downloadId?: number, skipped?: boolean }>}
 */
export async function downloadCourseFile(fileItem, matchedFilter = null, _options = {}) {
  if (!fileItem?.url) {
    throw new Error("File item is missing its Canvas API URL.");
  }

  const meta = await fetchFileMetadata(fileItem.url);
  const filename = meta.display_name || fileItem.title || "download";

  if (matchedFilter !== null) {
    throw new Error("Organized downloads are not implemented yet (Milestone 3.2).");
  }

  const downloadId = await chrome.downloads.download({
    url: meta.url,
    filename
  });

  return {
    mode: "browser",
    filename,
    downloadId
  };
}

/**
 * Reveals an ordinary browser download in the OS file manager.
 * (No-op for FS-organized files; Native Messaging host deferred to Iteration 2.)
 *
 * @param {number} downloadId
 * @returns {void}
 */
export function showBrowserDownload(downloadId) {
  if (typeof downloadId === "number") {
    chrome.downloads.show(downloadId);
  }
}

