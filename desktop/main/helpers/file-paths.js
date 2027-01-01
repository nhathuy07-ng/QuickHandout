const crypto = require("node:crypto");
const path = require("node:path");
const { normalizeCanvasUrl } = require("./url-utils");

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

function shortSha256(input, length = 8) {
  return crypto.createHash("sha256").update(String(input)).digest("hex").slice(0, length);
}

function getInstanceDirKey(instanceUrl) {
  const origin = normalizeCanvasUrl(instanceUrl);
  const parsed = new URL(origin);
  const safeHost = parsed.host
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, "_")
    .replace(/^_+|_+$/g, "") || "instance";
  return `${safeHost}_${shortSha256(origin, 8)}`;
}

function normalizeUserId(userId) {
  const numeric = typeof userId === "string" && /^\d+$/.test(userId) ? Number(userId) : userId;
  if (!Number.isInteger(numeric) || numeric <= 0) {
    throw new Error("Invalid Canvas user ID.");
  }
  return numeric;
}

function resolveProfileDir(userDataPath, { instanceUrl, userId } = {}) {
  if (typeof userDataPath !== "string" || !userDataPath) {
    throw new Error("Invalid userData directory.");
  }
  const instanceKey = getInstanceDirKey(instanceUrl);
  const normalizedUserId = normalizeUserId(userId);
  const profilesRoot = path.resolve(userDataPath, "profiles");
  const targetDir = path.resolve(profilesRoot, instanceKey, String(normalizedUserId));
  const prefix = profilesRoot.endsWith(path.sep) ? profilesRoot : `${profilesRoot}${path.sep}`;
  if (!targetDir.startsWith(prefix)) {
    throw new Error("Resolved profile path escapes the profiles directory.");
  }
  return targetDir;
}

function getProfilePartition({ instanceUrl, userId } = {}) {
  const origin = normalizeCanvasUrl(instanceUrl);
  const normalizedUserId = normalizeUserId(userId);
  return `persist:canvas_${shortSha256(`${origin}|${normalizedUserId}`, 16)}`;
}

module.exports = {
  getFileExtension,
  getFilenameFromDisposition,
  ensureFileExtension,
  sanitizeFilename,
  resolveDownloadFilename,
  resolvePathInsideDir,
  resolveSafeTarget,
  resolvePinnedUserDataPath,
  getInstanceDirKey,
  normalizeUserId,
  resolveProfileDir,
  getProfilePartition
};
