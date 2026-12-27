const assert = require("node:assert/strict");
const fsp = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const { pathToFileURL } = require("node:url");

test("all renderer core, state, ui, and action ES modules link cleanly with zero top-level DOM side effects", async () => {
  const rendererRoot = path.join(__dirname, "..", "renderer");
  const subdirs = ["core", "state", "ui", "actions"];

  for (const dir of subdirs) {
    const fullDir = path.join(rendererRoot, dir);
    const entries = await fsp.readdir(fullDir);
    for (const entry of entries) {
      if (!entry.endsWith(".js")) continue;
      const modUrl = pathToFileURL(path.join(fullDir, entry)).href;
      const loaded = await import(modUrl);
      assert.ok(
        Object.keys(loaded).length > 0,
        `Expected ${dir}/${entry} to export at least one binding`
      );
    }
  }
});
