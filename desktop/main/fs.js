const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { app, dialog, net, shell } = require("electron");
const auth = require("./auth");
const canvasApi = require("./canvas-api");
const store = require("./store");
const {
  resolveDownloadFilename,
  resolvePathInsideDir,
  resolveSafeTarget
} = require("./helpers/file-paths");

const activeDownloadControllers = new Map();

async function pickDirectory(parentWindow) {
  const result = await dialog.showOpenDialog(parentWindow || undefined, {
    properties: ["openDirectory", "createDirectory"]
  });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  const dirPath = result.filePaths[0];
  return { path: dirPath, name: path.basename(dirPath) || dirPath };
}

async function dirExists(dirPath) {
  if (typeof dirPath !== "string" || !dirPath) return false;
  try {
    const stat = await fsp.stat(dirPath);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

async function fileExistsInDir(dirPath, filename) {
  try {
    const targetPath = resolvePathInsideDir(dirPath, filename);
    const stat = await fsp.stat(targetPath);
    return stat.isFile();
  } catch {
    return false;
  }
}

async function listFiles(dirPath) {
  if (!(await dirExists(dirPath))) return [];
  const entries = await fsp.readdir(dirPath, { withFileTypes: true });
  return entries.filter((e) => e.isFile()).map((e) => e.name);
}

async function scanDefaultDownloads() {
  const dirPath = app.getPath("downloads");
  const files = await listFiles(dirPath);
  return { dirPath, files };
}

async function streamDownload(meta, baseName, dirPath, { signal } = {}) {
  if (!net.isOnline()) {
    throw new Error("You are offline. Cannot download files.");
  }

  const instanceUrl = auth.getInstanceUrl();
  const isSameOrigin = Boolean(instanceUrl && new URL(meta.url, instanceUrl).origin === instanceUrl);
  const headers = isSameOrigin
    ? auth.getAuthHeaders({ Accept: "*/*" })
    : { Accept: "*/*" };

  const res = await fetch(meta.url, {
    method: "GET",
    headers,
    redirect: "follow",
    signal
  });
  if (!res.ok) {
    throw new Error(`Failed to download file bytes (HTTP ${res.status}).`);
  }

  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  const metaType = (meta.content_type || "").toLowerCase();
  if (contentType.includes("text/html") && !metaType.includes("text/html")) {
    throw new Error(
      "Canvas returned an HTML page instead of the file. Your session may have expired. Try signing in again."
    );
  }

  const filename = resolveDownloadFilename(
    baseName,
    meta.display_name,
    res.headers.get("Content-Disposition")
  );
  const targetPath = resolveSafeTarget(dirPath, filename);
  const tmpPath = `${targetPath}.tmp`;

  try {
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmpPath), { signal });
    if (signal?.aborted) {
      const abortErr = new Error("Download cancelled.");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    await fsp.rename(tmpPath, targetPath);
  } catch (err) {
    await fsp.rm(tmpPath, { force: true }).catch(() => { });
    throw err;
  }

  return { filename, filePath: targetPath };
}

async function downloadToDir({ fileApiUrl, title, dirPath, requestId }) {
  if (!(await dirExists(dirPath))) {
    throw new Error(`Destination folder does not exist: ${dirPath}`);
  }

  const hasRequestId = typeof requestId === "string" && requestId.length > 0;
  const controller = hasRequestId ? new AbortController() : null;
  if (controller) {
    activeDownloadControllers.set(requestId, controller);
  }

  try {
    const signal = controller?.signal;
    const meta = await canvasApi.getFileMetadata(fileApiUrl, { signal });
    return await streamDownload(meta, title || "download", dirPath, { signal });
  } catch (err) {
    if (controller?.signal.aborted) {
      return { cancelled: true };
    }
    throw err;
  } finally {
    if (controller && activeDownloadControllers.get(requestId) === controller) {
      activeDownloadControllers.delete(requestId);
    }
  }
}

function cancelDownload(requestId) {
  if (typeof requestId !== "string" || !requestId) return false;
  const controller = activeDownloadControllers.get(requestId);
  if (!controller) return false;
  controller.abort();
  return true;
}

async function downloadDefault({ fileApiUrl, title, courseId, courseName, moduleName }) {
  const meta = await canvasApi.getFileMetadata(fileApiUrl);
  const result = await streamDownload(meta, title || "download", app.getPath("downloads"));
  await store.recordUnorganizedDownload({
    filename: result.filename,
    title: title || result.filename,
    courseId,
    courseName,
    moduleName
  });
  return result;
}

async function openFileInDir(dirPath, filename) {
  try {
    const targetPath = resolvePathInsideDir(dirPath, filename);
    return await shell.openPath(targetPath);
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

function showFileInDir(dirPath, filename) {
  try {
    const targetPath = resolvePathInsideDir(dirPath, filename);
    shell.showItemInFolder(targetPath);
    return "";
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

module.exports = {
  pickDirectory,
  dirExists,
  fileExistsInDir,
  listFiles,
  scanDefaultDownloads,
  downloadToDir,
  cancelDownload,
  downloadDefault,
  openFileInDir,
  showFileInDir
};
