const path = require("node:path");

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

function resolveDownloadFilename(baseName, displayName, contentDisposition) {
  const safeBase = baseName || "download";
  let filename = ensureFileExtension(safeBase, displayName);
  if (!getFileExtension(displayName)) {
    const dispositionName = getFilenameFromDisposition(contentDisposition);
    filename = ensureFileExtension(safeBase, dispositionName);
  }
  return sanitizeFilename(filename);
}

function resolvePathInsideDir(dirPath, filename) {
  if (typeof dirPath !== "string" || !dirPath || typeof filename !== "string" || !filename) {
    throw new Error("Invalid directory or file name.");
  }
  if (filename === "." || filename === ".." || /[/\\]/.test(filename)) {
    throw new Error("File name must not contain path separators.");
  }
  const resolvedDir = path.resolve(dirPath);
  const resolvedFile = path.resolve(resolvedDir, filename);
  const prefix = resolvedDir.endsWith(path.sep) ? resolvedDir : `${resolvedDir}${path.sep}`;
  if (!resolvedFile.startsWith(prefix)) {
    throw new Error("Resolved file path escapes the destination directory.");
  }
  return resolvedFile;
}

function resolveSafeTarget(dirPath, filename) {
  return resolvePathInsideDir(dirPath, sanitizeFilename(filename));
}

function resolvePinnedUserDataPath({ platform, env, homedir, fallbackPath }) {
  switch (platform) {
    case "linux": {
      const configHome = env?.XDG_CONFIG_HOME || path.join(homedir, ".config");
      return path.join(configHome, "quickhandout");
    }
    case "darwin":
      return path.join(homedir, "Library", "Application Support", "QuickHandout");
    case "win32": {
      const appData = env?.APPDATA || path.join(homedir, "AppData", "Roaming");
      return path.join(appData, "QuickHandout");
    }
    default:
      return fallbackPath;
  }
}

module.exports = {
  getFileExtension,
  getFilenameFromDisposition,
  ensureFileExtension,
  sanitizeFilename,
  resolveDownloadFilename,
  resolvePathInsideDir,
  resolveSafeTarget,
  resolvePinnedUserDataPath
};
