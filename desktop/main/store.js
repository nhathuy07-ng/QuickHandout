const fs = require("node:fs/promises");
const path = require("node:path");
const { app } = require("electron");

const RULES_FILE = "rules.json";

function rulesPath() {
  return path.join(app.getPath("userData"), RULES_FILE);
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
  const target = rulesPath();
  const tmp = `${target}.tmp`;
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(tmp, JSON.stringify(Array.isArray(rules) ? rules : [], null, 2), "utf8");
  await fs.rename(tmp, target);
}

module.exports = {
  getRules,
  saveRules
};
