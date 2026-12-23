const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { app, dialog, shell } = require("electron");
const auth = require("./auth");
const canvasApi = require("./canvas-api");

function getFileExtension(name) {
  if (typeof name !== "string") return "";
  const base = name.split(/[/\\]/).pop() ?? "";
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === base.length - 1) return "";
  const ext = base.slice(dotIdx).toLowerCase();
  return /^\.[a-z0-9]{1,12}$/.test(ext) ? ext : "";
}

function getFilenameFromDisposition(header) {
  if (typeof header !== "string") return "";
  const utf8Match = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8Match) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return "";
    }
  }
  const plainMatch = header.match(/filename\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
  return (plainMatch?.[1] ?? plainMatch?.[2] ?? "").trim();
}

function ensureFileExtension(filename, sourceName) {
  const sourceExt = getFileExtension(sourceName);
  if (!sourceExt) return filename;
  if (filename.toLowerCase().endsWith(sourceExt)) return filename;
  return `${filename}${sourceExt}`;
}

function sanitizeFilename(name) {
  const cleaned = String(name || "download")
    .replace(/[/\\:*?"<>|\0]+/g, "_")
    .trim();
  return cleaned && cleaned !== "." && cleaned !== ".." ? cleaned : "download";
}

function resolveSafeTarget(dirPath, filename) {
  const resolvedDir = path.resolve(dirPath);
  const resolvedFile = path.resolve(resolvedDir, sanitizeFilename(filename));
  const prefix = resolvedDir.endsWith(path.sep) ? resolvedDir : `${resolvedDir}${path.sep}`;
  if (!resolvedFile.startsWith(prefix)) {
    throw new Error("Resolved file path escapes the destination directory.");
  }
  return resolvedFile;
}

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

async function listFiles(dirPath) {
  if (!(await dirExists(dirPath))) return [];
  const entries = await fsp.readdir(dirPath, { withFileTypes: true });
  return entries.filter((e) => e.isFile()).map((e) => e.name);
}

async function streamDownload(meta, baseName, dirPath) {
  const baseUrl = auth.getBaseUrl();
  const isSameOrigin = Boolean(
    baseUrl && new URL(meta.url, baseUrl).origin === baseUrl
  );
  const headers = isSameOrigin
    ? auth.getAuthHeaders({ Accept: "*/*" })
    : { Accept: "*/*" };

  const res = await fetch(meta.url, {
    method: "GET",
    headers,
    redirect: "follow"
  });
  if (!res.ok) {
    throw new Error(`Failed to download file bytes (HTTP ${res.status}).`);
  }

  let filename = ensureFileExtension(baseName, meta.display_name);
  if (!getFileExtension(meta.display_name)) {
    const dispName = getFilenameFromDisposition(res.headers.get("Content-Disposition"));
    filename = ensureFileExtension(baseName, dispName);
  }

  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  const metaType = (meta.content_type || "").toLowerCase();
  if (contentType.includes("text/html") && !metaType.includes("text/html")) {
    throw new Error(
      "Canvas returned an HTML page instead of the file. Your session may have expired. Try signing in again."
    );
  }

  filename = sanitizeFilename(filename);
  const targetPath = resolveSafeTarget(dirPath, filename);
  const tmpPath = `${targetPath}.tmp`;

  try {
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmpPath));
    await fsp.rename(tmpPath, targetPath);
  } catch (err) {
    await fsp.rm(tmpPath, { force: true }).catch(() => { });
    throw err;
  }

  return { filename, filePath: targetPath };
}

async function downloadToDir({ fileApiUrl, title, dirPath }) {
  if (!(await dirExists(dirPath))) {
    throw new Error(`Destination folder does not exist: ${dirPath}`);
  }
  const meta = await canvasApi.getFileMetadata(fileApiUrl);
  return streamDownload(meta, title || "download", dirPath);
}

async function downloadDefault({ fileApiUrl, title }) {
  const meta = await canvasApi.getFileMetadata(fileApiUrl);
  return streamDownload(meta, title || "download", app.getPath("downloads"));
}

async function openFile(filePath) {
  if (typeof filePath !== "string" || !filePath) return "Invalid file path.";
  return shell.openPath(filePath);
}

function showInFolder(filePath) {
  if (typeof filePath === "string" && filePath) {
    shell.showItemInFolder(filePath);
  }
}

module.exports = {
  pickDirectory,
  dirExists,
  listFiles,
  downloadToDir,
  downloadDefault,
  openFile,
  showInFolder
};

