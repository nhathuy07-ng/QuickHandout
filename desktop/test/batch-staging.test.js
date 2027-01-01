const assert = require("node:assert/strict");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const {
  cleanupStaleStagingDirs,
  commitBatchStaging,
  createBatchStaging,
  discardBatchStaging,
  hasActiveBatch,
  waitForBatchIdle
} = require("../main/batch-staging");

test("batch staging creates under <temp>/quickhandout, moves completed files on commit, and cleans up", async () => {
  const sandboxDir = await fsp.mkdtemp(path.join(os.tmpdir(), "qh-staging-test-"));
  const destDir = path.join(sandboxDir, "dest");
  await fsp.mkdir(destDir, { recursive: true });

  try {
    const { batchKey, stagingDir } = await createBatchStaging("commit-1", {
      baseTempDir: sandboxDir
    });
    assert.equal(hasActiveBatch(), true);
    assert.ok(stagingDir.startsWith(path.join(sandboxDir, "quickhandout", "batch-")));

    await fsp.writeFile(path.join(stagingDir, "Lecture 1.pdf"), "pdf-1");
    await fsp.writeFile(path.join(stagingDir, "Lecture 2.pdf"), "pdf-2");
    await fsp.writeFile(path.join(stagingDir, "partial.pdf.tmp"), "incomplete");

    const idlePromise = waitForBatchIdle();
    const { movedCount } = await commitBatchStaging(batchKey, destDir);
    await idlePromise;

    assert.equal(movedCount, 2);
    assert.equal(hasActiveBatch(), false);
    assert.equal(await fsp.readFile(path.join(destDir, "Lecture 1.pdf"), "utf8"), "pdf-1");
    assert.equal(await fsp.readFile(path.join(destDir, "Lecture 2.pdf"), "utf8"), "pdf-2");
    await assert.rejects(() => fsp.stat(path.join(destDir, "partial.pdf.tmp")));
    await assert.rejects(() => fsp.stat(stagingDir));
  } finally {
    await fsp.rm(sandboxDir, { recursive: true, force: true });
  }
});

test("batch staging discard removes staged files without modifying destination", async () => {
  const sandboxDir = await fsp.mkdtemp(path.join(os.tmpdir(), "qh-staging-discard-"));
  const destDir = path.join(sandboxDir, "dest");
  await fsp.mkdir(destDir, { recursive: true });

  try {
    const { batchKey, stagingDir } = await createBatchStaging("discard-1", {
      baseTempDir: sandboxDir
    });
    await fsp.writeFile(path.join(stagingDir, "Notes.pdf"), "staged");

    const { discarded } = await discardBatchStaging(batchKey);
    assert.equal(discarded, true);
    assert.equal(hasActiveBatch(), false);
    await assert.rejects(() => fsp.stat(stagingDir));
    assert.deepEqual(await fsp.readdir(destDir), []);
  } finally {
    await fsp.rm(sandboxDir, { recursive: true, force: true });
  }
});

test("cleanupStaleStagingDirs removes leftover batch-* folders under <temp>/quickhandout", async () => {
  const sandboxDir = await fsp.mkdtemp(path.join(os.tmpdir(), "qh-staging-cleanup-"));
  const qhTempRoot = path.join(sandboxDir, "quickhandout");
  const staleDir = path.join(qhTempRoot, "batch-old-123");
  await fsp.mkdir(staleDir, { recursive: true });
  await fsp.writeFile(path.join(staleDir, "leftover.pdf"), "old");

  try {
    await cleanupStaleStagingDirs(sandboxDir);
    await assert.rejects(() => fsp.stat(staleDir));
  } finally {
    await fsp.rm(sandboxDir, { recursive: true, force: true });
  }
});
