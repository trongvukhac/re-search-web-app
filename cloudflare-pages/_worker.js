const API_ORIGIN = "https://re-search.fly.dev";

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);

    if (incoming.pathname === "/api" || incoming.pathname.startsWith("/api/")) {
      const upstream = new URL(`${incoming.pathname}${incoming.search}`, API_ORIGIN);
      const headers = new Headers(request.headers);
      headers.set("Origin", API_ORIGIN);
      headers.set("Referer", `${API_ORIGIN}/`);
      headers.delete("host");

      const init = {
        method: request.method,
        headers,
        redirect: "manual",
      };

      if (request.method !== "GET" && request.method !== "HEAD") {
        init.body = request.body;
      }

      return fetch(new Request(upstream, init));
    }

    return env.ASSETS.fetch(request);
  },
};
