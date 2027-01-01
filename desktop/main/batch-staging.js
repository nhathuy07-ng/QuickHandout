const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { resolvePathInsideDir } = require("./helpers/file-paths");

const QUICKHANDOUT_TEMP_DIRNAME = "quickhandout";

const activeBatches = new Map();
const idleWaiters = new Set();

let activeDialogPromise = null;
let isClosingAfterBatch = false;

function getElectron() {
  return require("electron");
}

function getQuickHandoutTempRoot(baseTempDir) {
  let root = baseTempDir;
  if (!root) {
    try {
      const { app } = getElectron();
      root = app.getPath("temp");
    } catch {
      root = os.tmpdir();
    }
  }
  return path.join(root, QUICKHANDOUT_TEMP_DIRNAME);
}

function notifyIdleWaitersIfEmpty() {
  if (activeBatches.size > 0) return;
  for (const resolve of idleWaiters) {
    resolve();
  }
  idleWaiters.clear();
}

function hasActiveBatch() {
  return activeBatches.size > 0;
}

function waitForBatchIdle() {
  if (activeBatches.size === 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    idleWaiters.add(resolve);
  });
}

async function cleanupStaleStagingDirs(baseTempDir) {
  const tempRoot = getQuickHandoutTempRoot(baseTempDir);
  try {
    const entries = await fsp.readdir(tempRoot, { withFileTypes: true });
    await Promise.all(
      entries
        .filter((entry) => entry.isDirectory() && entry.name.startsWith("batch-"))
        .map((entry) =>
          fsp.rm(path.join(tempRoot, entry.name), { recursive: true, force: true }).catch(() => {})
        )
    );
  } catch {
    // Temp root does not exist yet or cannot be read; safe to ignore on startup.
  }
}

async function moveFileToDestination(srcPath, destPath) {
  try {
    await fsp.rename(srcPath, destPath);
  } catch (err) {
    if (err && err.code === "EXDEV") {
      await fsp.copyFile(srcPath, destPath);
      await fsp.unlink(srcPath);
      return;
    }
    throw err;
  }
}

async function createBatchStaging(batchKey, { baseTempDir } = {}) {
  const key = String(batchKey || "").trim();
  if (!key) {
    throw new Error("Invalid batch key.");
  }

  const tempRoot = getQuickHandoutTempRoot(baseTempDir);
  await fsp.mkdir(tempRoot, { recursive: true });
  const safeKey = key.replace(/[^a-zA-Z0-9_-]+/g, "_");
  const stagingDir = await fsp.mkdtemp(path.join(tempRoot, `batch-${safeKey}-`));
  activeBatches.set(key, { stagingDir });
  return { batchKey: key, stagingDir };
}

async function commitBatchStaging(batchKey, destDir) {
  const key = String(batchKey || "").trim();
  const entry = activeBatches.get(key);
  if (!entry) {
    return { movedCount: 0 };
  }

  const { stagingDir } = entry;
  let movedCount = 0;

  try {
    const stat = await fsp.stat(destDir).catch(() => null);
    if (!stat || !stat.isDirectory()) {
      throw new Error(`Destination folder does not exist: ${destDir}`);
    }

    const entries = await fsp.readdir(stagingDir, { withFileTypes: true }).catch(() => []);
    for (const fileEntry of entries) {
      if (!fileEntry.isFile()) continue;
      if (fileEntry.name.endsWith(".tmp")) continue;
      const srcPath = path.join(stagingDir, fileEntry.name);
      const destPath = resolvePathInsideDir(destDir, fileEntry.name);
      await moveFileToDestination(srcPath, destPath);
      movedCount++;
    }
  } finally {
    await fsp.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
    activeBatches.delete(key);
    notifyIdleWaitersIfEmpty();
  }

  return { movedCount };
}

async function discardBatchStaging(batchKey) {
  const key = String(batchKey || "").trim();
  const entry = activeBatches.get(key);
  if (!entry) {
    return { discarded: false };
  }

  try {
    await fsp.rm(entry.stagingDir, { recursive: true, force: true }).catch(() => {});
  } finally {
    activeBatches.delete(key);
    notifyIdleWaitersIfEmpty();
  }

  return { discarded: true };
}

async function promptCancelBatch(parentWindow) {
  if (activeDialogPromise) {
    return activeDialogPromise;
  }

  const { dialog } = getElectron();
  const promise = dialog
    .showMessageBox(parentWindow || undefined, {
      type: "question",
      title: "Cancel batch download?",
      message: "A batch download is currently in progress.",
      detail:
        "Downloading continues while this dialog is open. Choose whether to discard changes, keep downloaded files, or keep downloading.",
      buttons: [
        "Keep downloading",
        "Accept (keep downloaded files)",
        "Accept (cancel changes)"
      ],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    })
    .then(({ response }) => {
      if (response === 1) return "keep";
      if (response === 2) return "discard";
      return "continue";
    })
    .finally(() => {
      if (activeDialogPromise === promise) {
        activeDialogPromise = null;
      }
    });

  activeDialogPromise = promise;
  return promise;
}

function handleWindowCloseDuringBatch(event, mainWindow) {
  if (isClosingAfterBatch || !hasActiveBatch()) {
    return;
  }

  event.preventDefault();
  if (activeDialogPromise) {
    return;
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("batch:exitPromptOpened");
  }

  const { dialog } = getElectron();
  const promise = dialog
    .showMessageBox(mainWindow || undefined, {
      type: "warning",
      title: "Batch download in progress",
      message: "A batch download is currently in progress.",
      detail:
        "Downloading continues while this dialog is open. Closing the app will stop the download.",
      buttons: [
        "Continue downloading",
        "Cancel download (keep downloaded files)",
        "Cancel download (cancel changes)"
      ],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    })
    .then(async ({ response }) => {
      const decision = response === 1 ? "keep" : response === 2 ? "discard" : "continue";
      if (activeDialogPromise === promise) {
        activeDialogPromise = null;
      }

      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("batch:exitPromptResult", decision);
      }

      if (decision === "keep" || decision === "discard") {
        await waitForBatchIdle();
        if (mainWindow && !mainWindow.isDestroyed()) {
          isClosingAfterBatch = true;
          mainWindow.close();
        }
      }
      return decision;
    })
    .finally(() => {
      if (activeDialogPromise === promise) {
        activeDialogPromise = null;
      }
    });

  activeDialogPromise = promise;
}

function resetCloseGuard() {
  isClosingAfterBatch = false;
}

module.exports = {
  getQuickHandoutTempRoot,
  hasActiveBatch,
  waitForBatchIdle,
  cleanupStaleStagingDirs,
  createBatchStaging,
  commitBatchStaging,
  discardBatchStaging,
  promptCancelBatch,
  handleWindowCloseDuringBatch,
  resetCloseGuard
};
