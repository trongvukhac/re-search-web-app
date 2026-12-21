const fs = require("fs"),
  pp = require("puppeteer"),
  assert = require("assert"),
  dir = fs.mkdtempSync(
    require("node:path").join(require("node:os").tmpdir(), "rs-startup-"),
  ),
  url = "http://127.0.0.1:31948";
const proc = require("child_process").spawn(
  process.execPath,
  ["server.js", "--trial"],
  {
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      RESEARCH_TRIAL_DIR: dir,
      RESEARCH_TRIAL_PORT: "31948",
      HOST: "127.0.0.1",
    },
    stdio: ["ignore", "ignore", "inherit"],
  },
);
(async () => {
  let b;
  try {
    b = await pp.launch({
      pipe: true,
      headless: "shell",
      args: ["--disable-gpu"],
    });
    const p = await b.newPage();
    p.setDefaultTimeout(30000);
    await p.setBypassServiceWorker(true);
    await p.setViewport({ width: 1380, height: 990 });
    await p.setRequestInterception(true);
    p.on("request", (r) => {
      if (
        !r.url().startsWith(url) &&
        !r
          .url()
          .startsWith(
            "https://cdnjs.cloudflare.com/ajax/libs/dompurify/3.0.6/",
          ) &&
        !r.url().startsWith("https://fonts.googleapis.com/") &&
        !r.url().startsWith("https://fonts.gstatic.com/") &&
        !r.url().startsWith("https://cdn.jsdelivr.net/npm/quill@2.0.2/dist/")
      )
        return r.abort();
      return r.continue();
    });
    p.on("pageerror", (e) => console.log(e.stack?.slice(0, 260)));
    p.on("console", (e) => {
      if (e.type() === "error" && !e.text().includes("resource"))
        console.log(e.text().slice(0, 130));
    });
    p.on("response", (r) => {
      if (r.status() >= 400 && r.status() !== 401)
        console.log(r.status(), r.url().slice(0, 80));
    });
    for (let attempt = 0; attempt < 100; attempt++) {
      if (proc.exitCode !== null) throw Error("Trial server stopped");
      if (
        fs.existsSync(dir + "/trial.db") &&
        (await fetch(url + "/api/health")
          .then((r) => r.ok)
          .catch(() => false))
      )
        break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(proc.exitCode, null);
    await p.goto(url + "/api/health");
    assert.equal(
      await p.evaluate(
        async () =>
          (
            await fetch("/api/trial/start", {
              method: "POST",
              headers: { "x-research-trial": "start" },
            })
          ).status,
      ),
      201,
    );
    const db = new (require("node:sqlite").DatabaseSync)(dir + "/trial.db");
    const uid = db
      .prepare("select id from users where role='student' order by id desc")
      .get().id;
    db.prepare("update users set role='admin' where id=?").run(uid);
    db.prepare(
      "INSERT INTO communities(name,slug,creator_id,description,academic_subject,accent_color) VALUES('Góc nghiên cứu','nghien-cuu',?,'Cùng trao đổi về phương pháp nghiên cứu khoa học.','Nghiên cứu','#237975')",
    ).run(uid);
    db.prepare(
      "INSERT INTO posts(author_id,title,content,topic) VALUES(?,'Làm thế nào để chọn đề tài nghiên cứu?','Mình muốn tìm tài liệu về thói quen đọc sách của sinh viên.','Đề tài')",
    ).run(uid);
    await p.evaluate(() => {
      localStorage.setItem("research.navPosition", "left");
      localStorage.setItem(
        "rs.christmas.welcome.2026.closedAt",
        String(Date.now()),
      );
      localStorage.setItem("re_search_xmas_lag_dismissed", String(Date.now()));
    });
    db.close();
    await p.evaluateOnNewDocument(() => {
      const orig = window.fetch;
      window.events = [];
      window.errs = [];
      window.addEventListener("error", (e) => errs.push(e.message));
      window.fetch = async function (u, ...args) {
        if (typeof u !== "string" || !u.startsWith("/api/"))
          return orig(u, ...args);
        events.push(u.split("?")[0]);
        if (u.includes("/leaderboard"))
          await new Promise((r) => (window.releaseLeaderboard = r));
        else await new Promise((r) => setTimeout(r, 125));
        return orig(u, ...args);
      };
      new MutationObserver(() => {
        if (
          !window.firstFeed &&
          document.querySelector("#homePostList .post-card")
        )
          window.firstFeed = performance.now();
        if (
          !window.firstComm &&
          document.querySelector(
            "#verticalGroups [data-community],#directoryList [data-community]",
          )
        )
          window.firstComm = performance.now();
      }).observe(document, { subtree: true, childList: true });
    });

    for (const state of ["cold", "returning", "guest"]) {
      if (state === "guest") {
        await p.evaluate(() => localStorage.clear());
        const context = p.browserContext();
        await context.deleteCookie(...(await context.cookies()));
        await p.setViewport({ width: 390, height: 844 });
      }
      await p.goto(url + "/?startup=" + state + "#home", {
        waitUntil: "domcontentloaded",
      });
      await p.waitForFunction(
        () =>
          window.firstFeed &&
          window.firstComm &&
          window.releaseLeaderboard &&
          (location.search.includes("guest") ||
            events.includes("/api/me/feed-activity")),
      );
      const metrics = await p.evaluate(() => {
        const start =
          performance.getEntriesByType("navigation")[0]
            .domContentLoadedEventEnd;
        return {
          feedMs: Math.round(firstFeed - start),
          communitiesMs: Math.round(firstComm - start),
          calls: events,
        };
      });
      console.log(state, metrics);
      for (const path of [
        "/api/session",
        "/api/feed",
        "/api/leaderboard",
        "/api/site-reviews",
        "/api/communities",
      ]) {
        assert.equal(metrics.calls.filter((u) => u === path).length, 1, path);
      }
      assert(
        !metrics.calls.some((u) =>
          /saved-posts|saved-documents|admin\/overview|study\/lounge/.test(u),
        ),
      );
      await p.evaluate(() => releaseLeaderboard());
      await p.waitForFunction(() =>
        Array.isArray(cachedHomeLeaderboardData?.leaderboard),
      );
      if (state === "guest") {
        assert.deepEqual(await p.evaluate(() => errs), []);
        assert(!metrics.calls.includes("/api/me/feed-activity"));
        continue;
      }
      await p.evaluate(() => go("account"));
      await p.waitForFunction(
        () =>
          document.querySelector("#savedPostsContainer").innerHTML.trim() &&
          document.querySelector("#savedDocsContainer").innerHTML.trim() &&
          events.includes("/api/admin/overview"),
      );
      assert.deepEqual(await p.evaluate(() => errs), []);
    }
  } finally {
    proc.kill();
    await b?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();
