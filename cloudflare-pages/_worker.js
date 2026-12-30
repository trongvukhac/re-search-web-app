const API_ORIGIN = "https://re-search.fly.dev";

function proxyApi(request, incoming) {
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

function parseRemainingMs(remaining) {
  const m = /^(\d+):(\d{2}):(\d{2})$/.exec(String(remaining || "").trim());
  if (!m) return 0;
  return (Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000;
}

function maintenanceResponse(remaining) {
  const targetMs = Date.now() + parseRemainingMs(remaining);
  const initial = remaining || "00:00:00";
  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>RE:SEARCH</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { height: 100%; width: 100%; background: #0d1512; color: #f3f7f5; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; }
    main { display: flex; flex-direction: column; align-items: center; gap: 16px; }
    .line-1 { font-size: clamp(20px, 4vw, 32px); font-weight: 700; letter-spacing: -0.02em; line-height: 1.3; }
    .line-2 { font-size: clamp(32px, 7vw, 56px); font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: 0.04em; color: #86efac; }
  </style>
</head>
<body>
  <main>
    <p class="line-1">RE:SEARCH đang tiến hành bảo trì</p>
    <p class="line-2" id="cd">${initial}</p>
  </main>
  <script>
    (function () {
      var target = ${targetMs};
      var el = document.getElementById("cd");
      function pad(n) { return n < 10 ? "0" + n : String(n); }
      function tick() {
        var diff = Math.max(0, Math.floor((target - Date.now()) / 1000));
        var h = Math.floor(diff / 3600);
        var m = Math.floor((diff % 3600) / 60);
        var s = diff % 60;
        el.textContent = pad(h) + ":" + pad(m) + ":" + pad(s);
      }
      tick();
      setInterval(tick, 1000);
    })();
  </script>
</body>
</html>`;
  return new Response(html, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Pragma": "no-cache",
      "Expires": "0",
      "Retry-After": "300",
    },
  });
}

function adminLoginResponse() {
  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>RE:SEARCH Admin Access</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #0d1512; color: #f3f7f5; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 20px; }
    form { width: 100%; max-width: 360px; background: #14221c; border: 1px solid #243b31; border-radius: 14px; padding: 22px; display: flex; flex-direction: column; gap: 12px; }
    h1 { font-size: 17px; margin: 0 0 4px; }
    input { width: 100%; padding: 10px 12px; border-radius: 8px; border: 1px solid #2d4a3d; background: #0d1512; color: #fff; font-size: 14px; }
    button { padding: 11px; border: 0; border-radius: 8px; background: #16a34a; color: #fff; font-weight: 700; font-size: 14px; cursor: pointer; }
    #msg { font-size: 13px; color: #fca5a5; min-height: 18px; }
  </style>
</head>
<body>
  <form id="f">
    <h1>Admin Maintenance Login</h1>
    <input id="email" type="email" placeholder="Email Admin" required autocomplete="email" />
    <input id="pw" type="password" placeholder="Mật khẩu" required autocomplete="current-password" />
    <button type="submit">Đăng nhập</button>
    <div id="msg"></div>
  </form>
  <script>
    document.getElementById("f").addEventListener("submit", async function (e) {
      e.preventDefault();
      var msg = document.getElementById("msg");
      msg.textContent = "";
      try {
        var res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            email: document.getElementById("email").value.trim(),
            password: document.getElementById("pw").value
          })
        });
        var data = await res.json().catch(function () { return {}; });
        if (!res.ok) { msg.textContent = data.error || "Đăng nhập thất bại."; return; }
        location.href = "/";
      } catch (err) { msg.textContent = "Lỗi kết nối."; }
    });
  </script>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    if (request.headers.get("sec-fetch-dest") === "document" && /^\/(covers|public\/assets\/wallpapers)\//i.test(incoming.pathname)) {
      return new Response("Hãy xem ảnh trong RE:SEARCH.", {status:403});
    }

    if (incoming.pathname === "/api" || incoming.pathname.startsWith("/api/") || incoming.pathname === "/ws/games") {
      return proxyApi(request, incoming);
    }

    if (incoming.pathname === "/games") {
      return Response.redirect(`${incoming.origin}/games/${incoming.search}`, 302);
    }

    const gateHeaders = new Headers();
    const cookie = request.headers.get("cookie");
    if (cookie) gateHeaders.set("cookie", cookie);
    gateHeaders.set("Origin", API_ORIGIN);

    if (incoming.pathname === "/__admin") {
      const probe = await fetch(`${API_ORIGIN}/api/app-version`, { method: "GET", headers: gateHeaders }).catch(() => null);
      if (probe && probe.status === 200) {
        return Response.redirect(`${incoming.origin}/`, 302);
      }
      return adminLoginResponse();
    }

    const accept = request.headers.get("accept") || "";
    const isHtmlNav =
      (request.method === "GET" || request.method === "HEAD") &&
      (request.mode === "navigate" || accept.includes("text/html"));

    if (isHtmlNav && !/\.[a-z0-9]{2,6}$/i.test(incoming.pathname)) {
      const probe = await fetch(`${API_ORIGIN}/api/app-version`, { method: "GET", headers: gateHeaders }).catch(() => null);
      if (probe && probe.status === 503) {
        const data = await probe.json().catch(() => ({}));
        return maintenanceResponse(data.remaining);
      }
    }

    const assetRes = await env.ASSETS.fetch(request);
    if (
      assetRes.status === 404 &&
      isHtmlNav &&
      (incoming.pathname === "/submit" || incoming.pathname === "/shop" || incoming.pathname === "/limited" || incoming.pathname === "/re" || incoming.pathname.startsWith("/re/"))
    ) {
      return env.ASSETS.fetch(new Request(new URL("/index.html", incoming.origin), request));
    }
    return assetRes;
  },
};
