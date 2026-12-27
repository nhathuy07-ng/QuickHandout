const fsp = require("node:fs/promises");
const path = require("node:path");

async function writeJsonAtomic(targetPath, value, { spaces = 0 } = {}) {
  const tmpPath = `${targetPath}.tmp`;
  await fsp.mkdir(path.dirname(targetPath), { recursive: true });
  await fsp.writeFile(tmpPath, JSON.stringify(value, null, spaces), "utf8");
  await fsp.rename(tmpPath, targetPath);
}

module.exports = {
  writeJsonAtomic
};
