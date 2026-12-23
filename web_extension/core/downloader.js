import { fetchFileMetadata } from "./canvas-api.js";
import { ensureDirPermission, fileExistsInDir, writeBlobToDir } from "./fs.js";

/**
 * Downloads a course file.
 * - Fetches metadata (`url`, `display_name`, `content_type`) from `fileItem.url`.
 * - If `matchedFilter` is complete (has valid `handleId` with non-null `handle` in
 *   `options.handlesById`), fetches file bytes and writes via File System Access API.
 * - Otherwise triggers Chrome's default download flow via `chrome.downloads.download()`.
 *
 * @param {{ url: string, title: string }} fileItem
 * @param {object | null} matchedFilter
 * @param {object} [options]
 * @param {Map<string, { id: string, name: string, handle: FileSystemDirectoryHandle | null }>} [options.handlesById]
 * @param {boolean} [options.confirmOverwrite]
 * @param {(filename: string, folderName: string) => Promise<boolean>} [options.onConfirmOverwrite]
 * @returns {Promise<{ mode: "browser" | "fs", filename: string, downloadId?: number, skipped?: boolean }>}
 */
export async function downloadCourseFile(fileItem, matchedFilter = null, options = {}) {
  if (!fileItem?.url) {
    throw new Error("File item is missing its Canvas API URL.");
  }

  const meta = await fetchFileMetadata(fileItem.url);
  const filename = meta.display_name || fileItem.title || "download";

  const handleRecord =
    matchedFilter?.handleId && options.handlesById
      ? options.handlesById.get(matchedFilter.handleId)
      : null;

  if (!handleRecord || !handleRecord.handle) {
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

  const dirHandle = handleRecord.handle;
  const folderName = handleRecord.name || matchedFilter.folderName || dirHandle.name;

  const granted = await ensureDirPermission(dirHandle);
  if (!granted) {
    throw new Error(`Permission denied for folder "${folderName}".`);
  }

  if (options.confirmOverwrite && typeof options.onConfirmOverwrite === "function") {
    const exists = await fileExistsInDir(dirHandle, filename);
    if (exists) {
      const ok = await options.onConfirmOverwrite(filename, folderName);
      if (!ok) {
        return { mode: "fs", filename, skipped: true };
      }
    }
  }

  const res = await fetch(meta.url, { method: "GET" });
  if (!res.ok) {
    throw new Error(`Failed to download file bytes (HTTP ${res.status}).`);
  }

  const blob = await res.blob();
  await writeBlobToDir(dirHandle, filename, blob);

  return {
    mode: "fs",
    filename
  };
}
