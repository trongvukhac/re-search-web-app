import { copyFile, readFile, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import release from "../app-version.cjs";
import build from "./app-build.cjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = join(root, ".vercel", "output");
const assets = join(output, "static");
const backend = new URL("https://research.id.vn");

const appFiles = [
  "index.html", "app.js", "styles.css", "namecard-grid.js", "book-reader.js",
  "handbook_ui.js", "handbook.css", "sw.js", "manifest.json",
  "favicon.ico", "favicon.jpg", "favicon.png", "logoresearch.02.png",
  "google75bc02f873ff80c6.html", "robots.txt", "sitemap.xml",
];
const staticExtensions = new Set([
  ".mesh", ".html", ".css", ".js", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg",
  ".ico", ".mp3", ".m4a", ".wav", ".ogg", ".webm", ".woff2", ".ttf", ".txt", ".xml", ".pdf",
]);

async function copyAsset(relative) {
  const dest = join(assets, relative);
  await mkdir(dirname(dest), { recursive: true });
  await copyFile(join(root, relative), dest);
}

async function copyAssets(relative) {
  const entries = await readdir(join(root, relative), { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const child = join(relative, entry.name);
    if (entry.isDirectory()) {
      await copyAssets(child);
    } else if (entry.isFile() && staticExtensions.has(extname(entry.name).toLowerCase())) {
      await copyAsset(child);
    }
  }
}

const appHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "X-App-Build": build.computeAppBuildId(true),
  "X-App-Version": release.APP_VERSION,
};

await rm(output, { recursive: true, force: true });
await Promise.all(appFiles.map(copyAsset));
await Promise.all(["public", "frames", "covers"].map(copyAssets));
const webBuild = build.computeAppBuildId(true);
const htmlPath = join(assets, "index.html");
const html = (await readFile(htmlPath, "utf8"))
  .replace(/((?:src|href)="(?!https?:)[^"]+\.(?:css|js))\?v=[^"]+"/g, "$1?v=" + webBuild + '"')
  .replace("<head>", '<head><meta name="rs-build" content="' + webBuild + '">');
await writeFile(htmlPath, html);
await writeFile(join(assets, "web-build.json"), JSON.stringify({build:webBuild}));
await writeFile(join(assets, "sw.js"), (await readFile(join(root, "sw.js"), "utf8")).replace("5.3.3-web", webBuild));
await writeFile(join(output, "config.json"), JSON.stringify({
  version: 3,
  routes: [
    { src: "^(/api(?:/.*)?|/__admin)$", dest: `${backend.origin}$1` },
    { src: "^/.*$", headers: appHeaders, continue: true },
    {
      src: "^/(?:web-build\\.json|sw\\.js)$",
      headers: { "Cache-Control": "no-store", "Service-Worker-Allowed": "/" },
      continue: true,
    },
    {
      src: "^/(?:index\\.html|submit|re(?:/[^.]*)?)?$",
      headers: { "Cache-Control": "no-store" },
      continue: true,
    },
    { handle: "filesystem" },
    { src: "^/(?:submit|re(?:/[^.]*)?)?$", dest: "/index.html" },
  ],
}, null, 2) + "\n");
