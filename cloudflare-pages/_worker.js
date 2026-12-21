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

      const response = await fetch(new Request(upstream, init));
      if (response.status === 101) return response;
      const result = new Response(response.body, response);
      result.headers.set("Cache-Control", "private, no-store");
      return result;
    }

    const response = await env.ASSETS.fetch(request);
    if (["/sw.js", "/web-build.json"].includes(incoming.pathname) || response.headers.get("content-type")?.includes("text/html")) {
      const result = new Response(response.body, response);
      result.headers.set("Cache-Control", "no-store");
      return result;
    }
    return response;
  },
};
