const fs = require("node:fs/promises");
const path = require("node:path");
const { app } = require("electron");
const auth = require("./auth");
const { writeJsonAtomic } = require("./helpers/atomic-file");
const { resolveProfileDir } = require("./helpers/file-paths");

const RULES_FILE = "rules.json";
const COURSE_NAMES_FILE = "course-names-cache.json";
const UNORGANIZED_DOWNLOADS_FILE = "unorganized-downloads.json";

function activeProfileDir() {
  const identity = auth.getProfileIdentity();
  if (!identity) {
    throw new Error("No active signed-in profile.");
  }
  return resolveProfileDir(app.getPath("userData"), identity);
}

function rulesPath() {
  return path.join(activeProfileDir(), RULES_FILE);
}

function courseNamesCachePath() {
  return path.join(activeProfileDir(), COURSE_NAMES_FILE);
}

function unorganizedDownloadsPath() {
  return path.join(activeProfileDir(), UNORGANIZED_DOWNLOADS_FILE);
}

async function getRules() {
  try {
    const raw = await fs.readFile(rulesPath(), "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return [];
    }
    throw err;
  }
}

async function saveRules(rules) {
  const safeRules = Array.isArray(rules) ? rules : [];
  await writeJsonAtomic(rulesPath(), safeRules, { spaces: 2 });
}

async function getCourseNameCache() {
  try {
    const raw = await fs.readFile(courseNamesCachePath(), "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return {};
    }
    throw err;
  }
}

async function saveCourseNameCache(courseNamesById) {
  const safeMap =
    courseNamesById && typeof courseNamesById === "object" && !Array.isArray(courseNamesById)
      ? courseNamesById
      : {};
  await writeJsonAtomic(courseNamesCachePath(), safeMap, { spaces: 2 });
}

async function getUnorganizedDownloads() {
  try {
    const raw = await fs.readFile(unorganizedDownloadsPath(), "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return [];
    }
    throw err;
  }
}

async function recordUnorganizedDownload({
  filename,
  title = "",
  courseId = null,
  courseName = "",
  moduleName = ""
}) {
  if (typeof filename !== "string" || !filename) return;
  const existing = await getUnorganizedDownloads();
  const entry = {
    filename,
    title: title || filename,
    courseId: typeof courseId === "number" ? courseId : null,
    courseName: typeof courseName === "string" ? courseName : "",
    moduleName: typeof moduleName === "string" ? moduleName : "",
    downloadedAt: Date.now()
  };

  const next = existing.filter((item) => item && item.filename !== filename);
  next.push(entry);
  await writeJsonAtomic(unorganizedDownloadsPath(), next, { spaces: 2 });
}

module.exports = {
  getRules,
  saveRules,
  getCourseNameCache,
  saveCourseNameCache,
  getUnorganizedDownloads,
  recordUnorganizedDownload
};
