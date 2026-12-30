const assert = require("node:assert/strict");
const fsp = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const { pathToFileURL } = require("node:url");

const desktopRoot = path.join(__dirname, "..");
const mainRoot = path.join(desktopRoot, "main");
const rendererRoot = path.join(desktopRoot, "renderer");

async function walkJsFiles(dir) {
  const results = [];
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkJsFiles(fullPath)));
    } else if (entry.name.endsWith(".js")) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function extractBalancedObjectBlock(lines, startLineIndex) {
  let depth = 0;
  let started = false;
  const blockLines = [];
  for (let i = startLineIndex; i < lines.length; i++) {
    const line = lines[i];
    for (const ch of line) {
      if (ch === "{") {
        depth++;
        started = true;
      } else if (ch === "}") {
        depth--;
      }
    }
    blockLines.push(line);
    if (started && depth <= 0) {
      break;
    }
  }
  return blockLines;
}

test("all renderer core, state, ui, and action ES modules link cleanly with zero top-level DOM side effects", async () => {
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

test("every renderer JS file is transitively imported from app.js", async () => {
  const allRendererFiles = await walkJsFiles(rendererRoot);
  const entryFile = path.join(rendererRoot, "app.js");

  const visited = new Set();
  const queue = [entryFile];
  const importRegex = /(?:from|import)\s+["'](\.[^"']+)["']/g;

  while (queue.length > 0) {
    const current = queue.shift();
    if (visited.has(current)) continue;
    visited.add(current);

    const src = await fsp.readFile(current, "utf8");
    for (const match of src.matchAll(importRegex)) {
      const resolved = path.normalize(path.join(path.dirname(current), match[1]));
      if (allRendererFiles.includes(resolved) && !visited.has(resolved)) {
        queue.push(resolved);
      }
    }
  }

  const unreachable = allRendererFiles
    .filter((file) => !visited.has(file))
    .map((file) => path.relative(desktopRoot, file));

  assert.deepEqual(unreachable, [], `Unreachable renderer files: ${unreachable.join(", ")}`);
});

test("IPC channels match 1:1 between main.js and preload.js and all exposed methods are used", async () => {
  const mainSrc = await fsp.readFile(path.join(mainRoot, "main.js"), "utf8");
  const preloadSrc = await fsp.readFile(path.join(mainRoot, "preload.js"), "utf8");

  const mainChannels = new Set(
    [...mainSrc.matchAll(/ipcMain\.handle\(\s*["']([^"']+)["']/g)].map((m) => m[1])
  );

  const preloadChannels = new Set();
  const exposedCalls = [];
  let currentNamespace = null;

  for (const line of preloadSrc.split("\n")) {
    const nsMatch = line.match(/^\s{2}([A-Za-z0-9_$]+):\s*\{\s*$/);
    if (nsMatch) {
      currentNamespace = nsMatch[1];
      continue;
    }
    if (/^\s{2}\},?\s*$/.test(line)) {
      currentNamespace = null;
      continue;
    }
    const methodMatch = line.match(
      /^\s{4}([A-Za-z0-9_$]+):\s*\([^)]*\)\s*=>\s*ipcRenderer\.invoke\(\s*["']([^"']+)["']/
    );
    if (methodMatch && currentNamespace) {
      preloadChannels.add(methodMatch[2]);
      exposedCalls.push(`window.qh.${currentNamespace}.${methodMatch[1]}`);
    }
  }

  const onlyInMain = [...mainChannels].filter((ch) => !preloadChannels.has(ch)).sort();
  const onlyInPreload = [...preloadChannels].filter((ch) => !mainChannels.has(ch)).sort();
  assert.deepEqual(onlyInMain, [], `IPC channels only in main.js: ${onlyInMain.join(", ")}`);
  assert.deepEqual(
    onlyInPreload,
    [],
    `IPC channels only in preload.js: ${onlyInPreload.join(", ")}`
  );

  const allRendererFiles = await walkJsFiles(rendererRoot);
  const rendererCombined = (
    await Promise.all(allRendererFiles.map((file) => fsp.readFile(file, "utf8")))
  ).join("\n");

  const unusedExposed = exposedCalls.filter((call) => !rendererCombined.includes(call));
  assert.deepEqual(
    unusedExposed,
    [],
    `Exposed preload API methods unused in renderer: ${unusedExposed.join(", ")}`
  );
});

test("no desktop module returns a function directly and no UI builder returns function properties on a handle", async () => {
  const allFiles = [...(await walkJsFiles(mainRoot)), ...(await walkJsFiles(rendererRoot))];
  const directReturnFnRegex =
    /^\s*return\s+(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z0-9_$]+\s*=>)/;

  const directViolations = [];
  for (const file of allFiles) {
    const src = await fsp.readFile(file, "utf8");
    const lines = src.split("\n");
    lines.forEach((line, idx) => {
      if (directReturnFnRegex.test(line)) {
        directViolations.push(`${path.relative(desktopRoot, file)}:${idx + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(
    directViolations,
    [],
    `Functions directly returned:\n${directViolations.join("\n")}`
  );

  const uiFiles = await walkJsFiles(path.join(rendererRoot, "ui"));
  const handleFnViolations = [];
  const fnPropRegex =
    /(?:=>|\bfunction\b|^\s*(?:async\s+)?(?!if\b|for\b|while\b|switch\b|catch\b)[A-Za-z0-9_$]+\s*\([^)]*\)\s*\{)/;

  for (const file of uiFiles) {
    const src = await fsp.readFile(file, "utf8");
    const lines = src.split("\n");
    const returnedVars = new Set(
      [...src.matchAll(/^\s*return\s+([A-Za-z0-9_$]+)\s*;\s*$/gm)].map((m) => m[1])
    );

    lines.forEach((line, idx) => {
      const isReturnObj = /^\s*return\s*\{/.test(line);
      const varMatch = line.match(/^\s*const\s+([A-Za-z0-9_$]+)\s*=\s*\{/);
      const isReturnedHandle = Boolean(varMatch && returnedVars.has(varMatch[1]));

      if (!isReturnObj && !isReturnedHandle) return;

      const block = extractBalancedObjectBlock(lines, idx);
      block.forEach((blockLine, offset) => {
        const trimmed = blockLine.trim();
        if (trimmed.startsWith("//") || trimmed.startsWith("*")) return;
        if (fnPropRegex.test(blockLine)) {
          handleFnViolations.push(
            `${path.relative(desktopRoot, file)}:${idx + offset + 1}: ${trimmed}`
          );
        }
      });
    });
  }

  assert.deepEqual(
    handleFnViolations,
    [],
    `UI builder returned object contains function properties:\n${handleFnViolations.join("\n")}`
  );
});

test("UI modules do not import domain models, app state, or IPC/data fetching", async () => {
  const uiFiles = await walkJsFiles(path.join(rendererRoot, "ui"));
  const forbiddenImports = [
    "../core/courses-model.js",
    "../core/rules-model.js",
    "../core/formatters.js",
    "../state/app-state.js"
  ];
  const violations = [];

  for (const file of uiFiles) {
    const rel = path.relative(desktopRoot, file);
    const src = await fsp.readFile(file, "utf8");

    if (src.includes("window.qh")) {
      violations.push(`${rel}: references window.qh directly`);
    }

    for (const forbidden of forbiddenImports) {
      if (src.includes(forbidden)) {
        violations.push(`${rel}: imports forbidden module ${forbidden}`);
      }
    }

    const filterMatcherImport = src.match(
      /import\s*\{([^}]+)\}\s*from\s*["']\.\.\/core\/filter-matcher\.js["']/
    );
    if (filterMatcherImport) {
      const names = filterMatcherImport[1]
        .split(",")
        .map((n) => n.trim())
        .filter(Boolean);
      const disallowed = names.filter((n) => n !== "FILTER_TYPE_LABELS");
      if (disallowed.length > 0) {
        violations.push(
          `${rel}: imports domain functions from filter-matcher.js (${disallowed.join(", ")})`
        );
      }
    }
  }

  assert.deepEqual(violations, [], `UI purity violations:\n${violations.join("\n")}`);
});
