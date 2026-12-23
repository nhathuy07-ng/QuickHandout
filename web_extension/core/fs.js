/**
 * Prompts the user to pick a destination folder via showDirectoryPicker({ mode: "readwrite" }).
 * @returns {Promise<{ id: string, name: string, handle: FileSystemDirectoryHandle }>}
 */
export async function pickDirectory() {
  if (typeof window.showDirectoryPicker !== "function") {
    throw new Error("File System Access API is not supported in this browser.");
  }

  const handle = await window.showDirectoryPicker({ mode: "readwrite" });
  return {
    id: crypto.randomUUID(),
    name: handle.name,
    handle
  };
}

/**
 * Checks whether readwrite permission is currently granted on a handle,
 * without prompting the user.
 * @param {FileSystemDirectoryHandle | null} handle
 * @returns {Promise<"granted" | "prompt" | "denied" | "missing">}
 */
export async function queryDirPermission(handle) {
  if (!handle) return "missing";
  try {
    return await handle.queryPermission({ mode: "readwrite" });
  } catch {
    return "missing";
  }
}

/**
 * Ensures readwrite permission on a handle, prompting only if not already granted.
 * Must be called from a user gesture when state is "prompt".
 * @param {FileSystemDirectoryHandle | null} handle
 * @returns {Promise<boolean>}
 */
export async function ensureDirPermission(handle) {
  if (!handle) return false;
  const current = await queryDirPermission(handle);
  if (current === "granted") return true;
  if (current === "denied" || current === "missing") return false;

  const requested = await handle.requestPermission({ mode: "readwrite" });
  return requested === "granted";
}

/**
 * Probes whether a stored directory handle still exists on disk.
 * Returns false on NotFoundError or null handle (without prompting).
 * When permission is "prompt" (ungranted after restart), returns true so the
 * handle isn't falsely treated as deleted before the user grants access.
 *
 * @param {FileSystemDirectoryHandle | null} handle
 * @returns {Promise<boolean>}
 */
export async function probeDirExists(handle) {
  if (!handle) return false;

  try {
    const state = await handle.queryPermission({ mode: "readwrite" });
    if (state === "denied") return false;
    if (state === "prompt") return true;

    const iter = handle.values();
    await iter.next();
    return true;
  } catch (err) {
    if (err && err.name === "NotFoundError") {
      return false;
    }
    return false;
  }
}

/**
 * Lists all file names currently inside `dirHandle` (non-recursive).
 * Returns null if permission is not currently granted (never prompts) or if the handle fails.
 *
 * @param {FileSystemDirectoryHandle | null} dirHandle
 * @returns {Promise<Set<string> | null>}
 */
export async function listFilesInDir(dirHandle) {
  if (!dirHandle) return null;

  const state = await queryDirPermission(dirHandle);
  if (state !== "granted") return null;

  try {
    const names = new Set();
    for await (const [name, entry] of dirHandle.entries()) {
      if (entry.kind === "file") {
        names.add(name);
      }
    }
    return names;
  } catch {
    return null;
  }
}

/**
 * Checks if a file already exists in the given directory.
 * Returns true if present, false if NotFoundError.
 * @param {FileSystemDirectoryHandle} dirHandle
 * @param {string} filename
 * @returns {Promise<boolean>}
 */
export async function fileExistsInDir(dirHandle, filename) {
  try {
    await dirHandle.getFileHandle(filename, { create: false });
    return true;
  } catch (err) {
    if (err && err.name === "NotFoundError") {
      return false;
    }
    throw err;
  }
}

/**
 * Writes a Blob to `filename` inside `dirHandle` using createWritable().
 * @param {FileSystemDirectoryHandle} dirHandle
 * @param {string} filename
 * @param {Blob} blob
 * @returns {Promise<void>}
 */
export async function writeBlobToDir(dirHandle, filename, blob) {
  const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    await writable.write(blob);
    await writable.close();
  } catch (err) {
    await writable.abort().catch(() => {});
    throw err;
  }
}

