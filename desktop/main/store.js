const fs = require("node:fs/promises");
const path = require("node:path");
const { app } = require("electron");

const FILES = {
  rules: "rules.json",
  bookmarks: "bookmarks.json",
  courseNames: "course-names.json"
};

function filePath(key) {
  return path.join(app.getPath("userData"), FILES[key]);
}

async function readJson(key, fallback) {
  try {
    const raw = await fs.readFile(filePath(key), "utf8");
    return JSON.parse(raw);
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return fallback;
    }
    throw err;
  }
}

async function writeJson(key, data) {
  const target = filePath(key);
  const tmp = `${target}.tmp`;
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, target);
}

module.exports = {
  getRules: () => readJson("rules", []),
  saveRules: (rules) => writeJson("rules", Array.isArray(rules) ? rules : []),
  getBookmarks: () => readJson("bookmarks", []),
  saveBookmarks: (bookmarks) => writeJson("bookmarks", Array.isArray(bookmarks) ? bookmarks : []),
  getCourseNames: () => readJson("courseNames", {}),
  saveCourseNames: (names) =>
    writeJson("courseNames", names && typeof names === "object" && !Array.isArray(names) ? names : {})
};

