const COVER_PATH = /^\/api\/namecard-cover\/(\d+)\/([a-f0-9]{64})\.(gif|mp4|webp|png|jpg)(\/thumb)?$/;
const TREE_PHOTO_PATH = /^\/api\/christmas-tree\/photos\/([a-zA-Z0-9_-]+\.(?:webp|png|jpe?g))$/;
const TYPES = {
  gif: "image/gif", mp4: "video/mp4", webp: "image/webp",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
};

function mediaInfo(path) {
  const cover = COVER_PATH.exec(path);
  if (cover) {
    const [, userId, hash, extension, thumb] = cover;
    const file = `namecard-cover/${userId}/${hash}.${extension}`;
    return { key: thumb ? `${file}.thumb.webp` : file, contentType: TYPES[thumb ? "webp" : extension] };
  }
  const tree = TREE_PHOTO_PATH.exec(path);
  if (!tree) return null;
  return { key: `tree-photos/${tree[1]}`, contentType: TYPES[tree[1].split(".").at(-1)] };
}

function makeUploadStorage(origin, token) {
  if (!origin && !token) return null;
  const base = new URL(origin);
  if (base.protocol !== "https:" || !token || base.href !== `${base.origin}/`) {
    throw new Error("RESEARCH_UPLOAD_ORIGIN and RESEARCH_UPLOAD_TOKEN must identify the HTTPS upload Worker.");
  }
  async function exchange(method, path, body) {
    if (!mediaInfo(path)) throw new Error("Invalid upload path");
    const response = await fetch(`${base.origin}/_upload-storage${path}`, {
      method, body, headers: { Authorization: `Bearer ${token}` },
      redirect: "error", signal: AbortSignal.timeout(15_000),
    });
    if (method === "GET" && response.status === 404) return null;
    if (!response.ok) throw new Error(`R2 upload service returned HTTP ${response.status}`);
    if (method === "GET") return Buffer.from(await response.arrayBuffer());
  }
  return {
    read: path => exchange("GET", path),
    write: (path, bytes) => exchange("PUT", path, bytes),
    remove: path => exchange("DELETE", path),
  };
}

module.exports = { COVER_PATH, TREE_PHOTO_PATH, mediaInfo, makeUploadStorage };
