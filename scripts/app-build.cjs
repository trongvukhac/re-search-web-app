const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const root = join(__dirname, "..");

function computeAppBuildId(trial = false) {
  const files = ["index.html", "app.js", "styles.css", "namecard-grid.js","public/assets/titles/ui.js","public/assets/titles/art.js"];
  if (trial) {
    files.push("sw.js", "handbook_ui.js", "handbook.css", "book-reader.js", "public/assets/points/journey.js", "public/assets/points/journey.css");
  }
  const hash = createHash("md5");
  for (const file of files) {
    hash.update(readFileSync(join(root, file)));
  }
  return hash.digest("hex").slice(0, 10);
}

if (require.main === module) {
  process.stdout.write(computeAppBuildId());
}

module.exports = { computeAppBuildId };
