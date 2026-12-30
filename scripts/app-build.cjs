const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const root = join(__dirname, "..");

function computeAppBuildId(trial = false) {
  const files = ["index.html", "app.js", "styles.css", "namecard-grid.js","public/assets/rose-member.js","public/assets/titles/ui.js","public/assets/titles/art.js"];
  if (trial) {
    files.push("sw.js", "handbook_ui.js", "handbook.css", "public/assets/bookshelf/cozy-art.js", "book-reader.js", "public/assets/points/journey.js", "public/assets/points/journey.css", "public/assets/points/onboarding-tour.js", "public/assets/games/arcade-core.js","public/assets/games/arcade.js","public/assets/games/brain-core.js", "public/assets/games/brain-games.js", "public/assets/games/brain-games.css", "games-app/index.html", "games-app/app.js", "games-app/engine.js", "games-app/styles.css");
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
