const AUDIO_KEYS = new Set([
  ...Array.from({ length: 4 }, (_, i) => `env_${i + 1}.mp3`),
  ...Array.from({ length: 9 }, (_, i) => `mix_${i + 1}.mp3`),
  ...Array.from({ length: 4 }, (_, i) => `music_${i + 1}.mp3`),
  ...Array.from({ length: 3 }, (_, i) => `arena_music_${i + 1}.mp3`),
  "christmas.mp3",
  "sunday-award.mp3"
]);

function audioHeaders(size, contentRange) {
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Type": "audio/mpeg",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Expose-Headers": "Accept-Ranges, Content-Length, Content-Range"
  });
  if (Number.isFinite(size)) headers.set("Content-Length", String(size));
  if (contentRange) headers.set("Content-Range", contentRange);
  return headers;
}

function parseRange(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return false;

  let start;
  let end;
  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!suffixLength) return false;
    start = Math.max(0, size - suffixLength);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  }
  if (start >= size || end < start) return false;
  return { start, end };
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
          "Access-Control-Allow-Headers": "Range"
        }
      });
    }
    if (!["GET", "HEAD"].includes(request.method)) {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD, OPTIONS" } });
    }

    const key = new URL(request.url).pathname.slice(1);
    if (!AUDIO_KEYS.has(key)) return new Response("Not found", { status: 404 });

    const object = await env.AUDIO_BUCKET.head(key);
    if (!object) return new Response("Not found", { status: 404 });
    const range = parseRange(request.headers.get("Range"), object.size);
    if (range === false) {
      return new Response(null, {
        status: 416,
        headers: audioHeaders(object.size, `bytes */${object.size}`)
      });
    }

    if (!range) {
      const headers = audioHeaders(object.size);
      if (request.method === "HEAD") return new Response(null, { status: 200, headers });
      const body = await env.AUDIO_BUCKET.get(key);
      return new Response(body.body, { status: 200, headers });
    }

    const length = range.end - range.start + 1;
    const contentRange = `bytes ${range.start}-${range.end}/${object.size}`;
    const headers = audioHeaders(length, contentRange);
    if (request.method === "HEAD") return new Response(null, { status: 206, headers });
    const body = await env.AUDIO_BUCKET.get(key, { range: { offset: range.start, length } });
    if (!body) return new Response("Not found", { status: 404 });
    return new Response(body.body, { status: 206, headers });
  }
};
