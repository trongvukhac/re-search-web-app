const API_ORIGIN = "https://re-search.fly.dev";

function proxyToOrigin(request, incoming) {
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

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);

    if (
      incoming.pathname === "/api" ||
      incoming.pathname.startsWith("/api/") ||
      incoming.pathname === "/__admin"
    ) {
      return proxyToOrigin(request, incoming);
    }

    const accept = request.headers.get("accept") || "";
    const isHtmlNav =
      (request.method === "GET" || request.method === "HEAD") &&
      (request.mode === "navigate" || accept.includes("text/html"));

    if (isHtmlNav && !/\.[a-z0-9]{2,6}$/i.test(incoming.pathname)) {
      const gateHeaders = new Headers();
      const cookie = request.headers.get("cookie");
      if (cookie) gateHeaders.set("cookie", cookie);
      gateHeaders.set("Origin", API_ORIGIN);
      const probe = await fetch(`${API_ORIGIN}/api/app-version`, {
        method: "GET",
        headers: gateHeaders,
        redirect: "manual",
      }).catch(() => null);
      if (probe && probe.status === 503) {
        return proxyToOrigin(request, new URL("/", incoming.origin));
      }
    }

    return env.ASSETS.fetch(request);
  },
};
