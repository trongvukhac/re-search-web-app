(() => {
  const MASCOT_GUIDE = "/public/assets/points/mascot-guide.png";
  const MASCOT_CAT = "/public/assets/points/mascot-cat.png";
  const LIVE_PIN_POST_ID = 57;
  const LIVE_PIN_DOC_ID = 4;

  const STAGE_TITLES = [
    "",
    "Khám phá Bảng tin",
    "Bài đăng",
    "Trang cá nhân",
    "Tạo bài đăng",
    "Thư viện",
    "Nhật ký hoạt động",
    "Cộng đồng",
    "Phòng tự học",
    "Đấu trường",
    "Sổ tay khám phá"
  ];

  let active = null; // { stage, stepIdx, steps, flags, cleanups }
  let root = null;
  let welcomeEl = null;
  let bannerEl = null;
  let currentOnboarding = null;

  function safe(v) {
    return String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function apiPost(payload) {
    if (typeof window.requestAPI !== "function") return Promise.resolve({ ok: true });
    return window.requestAPI("/api/handbook/onboarding", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  function closeOpenDialogs(except) {
    document.querySelectorAll("dialog[open]").forEach((d) => {
      if (d !== except) {
        try { d.close(); } catch (e) {}
      }
    });
  }

  function ensureRoot() {
    if (root) return root;
    const el = document.createElement("div");
    el.id = "rsOnboardOverlay";
    el.className = "rs-guide-tour rs-onboard-tour";
    el.setAttribute("popover", "manual");
    el.hidden = true;
    el.innerHTML = `
      <div class="rs-guide-mask"></div>
      <div class="rs-guide-mask"></div>
      <div class="rs-guide-mask"></div>
      <div class="rs-guide-mask"></div>
      <div class="rs-guide-spot" aria-hidden="true"></div>
      <div class="rs-guide-bubble rs-onboard-bubble" role="dialog" aria-live="polite">
        <span class="rs-guide-arrow" aria-hidden="true"></span>
        <img class="rs-guide-mascot" id="rsObMascot" src="${MASCOT_GUIDE}" alt="Nhân vật hướng dẫn" />
        <div class="rs-guide-head">
          <span class="rs-guide-badge" id="rsObStageBadge">Chặng 1/10</span>
          <button type="button" class="rs-guide-close" id="rsObPauseBtn">Tạm dừng</button>
        </div>
        <h3 class="rs-guide-title" id="rsObTitle"></h3>
        <p class="rs-guide-desc" id="rsObDesc"></p>
        <div class="rs-ob-extra" id="rsObExtra" hidden></div>
        <div class="rs-guide-actions">
          <button type="button" class="rs-guide-btn is-ghost" id="rsObPrevBtn">Quay lại</button>
          <button type="button" class="rs-guide-btn is-next" id="rsObNextBtn">Tiếp theo</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    root = el;

    el.querySelectorAll(".rs-guide-mask").forEach((mask) => {
      ["click", "dblclick", "mousedown", "mouseup", "pointerdown", "pointerup", "touchstart", "contextmenu"].forEach((evt) => {
        mask.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
        }, true);
      });
    });

    document.addEventListener("keydown", (e) => {
      if (!active || !root || root.hidden) return;
      const step = active.steps[active.stepIdx];
      if (!step) return;
      const isFullLock = Boolean(step.fullPageLock || !step.selectors || !step.selectors.length);
      if (!isFullLock) return;
      const bubble = root.querySelector(".rs-onboard-bubble");
      if (bubble && bubble.contains(e.target)) return;
      if (["Tab", "Enter", " ", "Escape"].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    el.querySelector("#rsObPauseBtn")?.addEventListener("click", () => {
      const wasStage9 = active?.stage === 9;
      stop();
      if (wasStage9) window.rsArenaOnboarding?.deactivate?.();
      window.toast?.("Đã tạm dừng. Mở Nhiệm vụ Tân binh để tiếp tục bất cứ lúc nào.");
    });
    el.querySelector("#rsObPrevBtn")?.addEventListener("click", () => {
      if (active && active.stepIdx > 0) renderStep(active.stepIdx - 1);
    });
    el.querySelector("#rsObNextBtn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!active) return;
      const cur = active.steps[active.stepIdx];
      if (cur?.lockUntilFlag && !active.flags[cur.lockUntilFlag]) {
        window.toast?.(cur.lockHint || "Hãy thực hiện thao tác đang sáng trước nhé.");
        return;
      }
      advance();
    });
    window.addEventListener("resize", positionSpotlight);
    window.addEventListener("scroll", positionSpotlight, { passive: true });
    return el;
  }

  function clearCleanups() {
    if (!active) return;
    for (const fn of active.cleanups) {
      try { fn(); } catch (e) {}
    }
    active.cleanups = [];
  }

  function stop() {
    clearCleanups();
    active = null;
    if (root) {
      try { root.hidePopover?.(); } catch (e) {}
      root.hidden = true;
      if (root.parentElement !== document.body) {
        document.body.appendChild(root);
      }
      root.dataset.lastOpenKey = "";
    }
  }

  function promoteAboveDialogs(el) {
    if (!el) return;
    const openDialogs = Array.from(document.querySelectorAll("dialog[open]")).filter(
      (d) => d.id !== "rsOnboardLevelBanner" && d.id !== "rsWelcomeChoiceDialog" && d.id !== "rsArenaDemoDialog" && d.id !== "rsRedChestDialog"
    );
    const topDialog = openDialogs.length ? openDialogs[openDialogs.length - 1] : null;
    const desiredHost = topDialog || document.body;
    const key = openDialogs.map((d) => d.id || d.className).join("|");
    // Mount inside the active modal <dialog> so the browser's modal `inert` state on <body> NEVER blocks clicks on Quay lại / Tiếp theo / Tạm dừng!
    if (el.parentElement !== desiredHost) {
      try {
        if (el.matches?.(":popover-open")) el.hidePopover?.();
      } catch (e) {}
      desiredHost.appendChild(el);
    }
    const isOpen = el.matches?.(":popover-open");
    if (!isOpen || el.dataset.lastOpenKey !== key) {
      try {
        if (isOpen) el.hidePopover?.();
        el.showPopover?.();
        el.dataset.lastOpenKey = key;
      } catch (e) {}
    }
  }

  function waitForVisible(selectors, timeoutMs = 1500) {
    const start = Date.now();
    return new Promise((resolve) => {
      const check = () => {
        const el = findVisible(selectors);
        if (el || Date.now() - start >= timeoutMs) return resolve(el);
        setTimeout(check, 80);
      };
      check();
    });
  }

  function findVisible(selectors) {
    if (!selectors || !selectors.length) return null;
    for (const sel of selectors) {
      try {
        const list = document.querySelectorAll(sel);
        for (const n of list) {
          const r = n.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && getComputedStyle(n).visibility !== "hidden") {
            return n;
          }
        }
      } catch (e) {}
    }
    return null;
  }

  function positionSpotlight() {
    if (!active || !root || root.hidden) return;
    const step = active.steps[active.stepIdx];
    const spot = root.querySelector(".rs-guide-spot");
    const bubble = root.querySelector(".rs-onboard-bubble");
    const arrow = root.querySelector(".rs-guide-arrow");
    const [mTop, mBot, mLeft, mRight] = root.querySelectorAll(".rs-guide-mask");

    if (step?.dockFreeInQuiz) {
      // Used while answering a question inside #competitionQuizModal so options & confirm button remain clickable
      spot.style.cssText = "width:0;height:0;opacity:0;";
      mTop.style.cssText = "display:none;";
      mBot.style.cssText = "display:none;";
      mLeft.style.cssText = "display:none;";
      mRight.style.cssText = "display:none;";
      bubble.classList.add("is-intro-docked");
      bubble.style.left = "auto";
      bubble.style.bottom = "auto";
      bubble.style.right = "18px";
      bubble.style.top = "66px";
      bubble.style.transform = "none";
      bubble.style.zIndex = "9612";
      arrow.style.display = "none";
      return;
    }

    const target = step?.fullPageLock ? null : findVisible(step?.selectors);

    if (!target) {
      // Keep the entire interface 100% bright (no dim/blur), block ALL background interactions, and dock bubble at bottom-right!
      spot.style.cssText = "width:0;height:0;opacity:0;";
      mTop.style.cssText = "display:block;position:fixed;inset:0;width:100vw;height:100vh;background:transparent;pointer-events:auto;z-index:9605;cursor:not-allowed;";
      mBot.style.cssText = "display:none;";
      mLeft.style.cssText = "display:none;";
      mRight.style.cssText = "display:none;";
      bubble.classList.add("is-intro-docked");
      bubble.style.left = "auto";
      bubble.style.top = "auto";
      bubble.style.right = "22px";
      bubble.style.bottom = "22px";
      bubble.style.transform = "none";
      bubble.style.zIndex = "9612";
      arrow.style.display = "none";
      return;
    }
    bubble.classList.remove("is-intro-docked");
    bubble.style.right = "auto";
    bubble.style.bottom = "auto";
    bubble.style.zIndex = "9612";

    const r = target.getBoundingClientRect();
    const pad = 6;
    const sx = Math.max(0, r.left - pad);
    const sy = Math.max(0, r.top - pad);
    const sw = Math.min(window.innerWidth - sx, r.width + pad * 2);
    const sh = Math.min(window.innerHeight - sy, r.height + pad * 2);

    mTop.style.cssText = `display:block;top:0;left:0;right:0;height:${sy}px;z-index:9605;`;
    mBot.style.cssText = `display:block;top:${sy + sh}px;left:0;right:0;bottom:0;z-index:9605;`;
    mLeft.style.cssText = `display:block;top:${sy}px;left:0;width:${sx}px;height:${sh}px;z-index:9605;`;
    mRight.style.cssText = `display:block;top:${sy}px;left:${sx + sw}px;right:0;height:${sh}px;z-index:9605;`;
    spot.style.cssText = `opacity:1;left:${sx}px;top:${sy}px;width:${sw}px;height:${sh}px;z-index:9608;`;

    const bw = bubble.offsetWidth || 336;
    const bh = bubble.offsetHeight || 190;
    const gap = 18;
    const placeBelow = r.bottom + gap + bh < window.innerHeight - 12 || r.top < bh + gap + 12;
    bubble.classList.toggle("is-below", placeBelow);
    const top = placeBelow
      ? Math.min(window.innerHeight - bh - 14, sy + sh + gap)
      : Math.max(12, sy - bh - gap);
    const left = Math.max(12, Math.min(window.innerWidth - bw - 12, sx + sw / 2 - bw / 2));

    bubble.style.transform = "none";
    bubble.style.left = `${left}px`;
    bubble.style.top = `${top}px`;

    const arrowX = Math.max(20, Math.min(bw - 20, sx + sw / 2 - left));
    arrow.style.display = "block";
    arrow.style.left = `${arrowX}px`;
    arrow.classList.toggle("is-top", placeBelow);
    arrow.classList.toggle("is-bottom", !placeBelow);
  }

  function advance() {
    if (!active) return;
    if (active.stepIdx < active.steps.length - 1) {
      renderStep(active.stepIdx + 1);
    } else {
      completeCurrentStage();
    }
  }

  async function renderStep(idx) {
    if (!active) return;
    clearCleanups();
    active.stepIdx = Math.max(0, Math.min(active.steps.length - 1, idx));
    const step = active.steps[active.stepIdx];

    if (typeof step.before === "function") {
      try { await step.before(active); } catch (e) {}
    }

    // Dismiss any floating top-right reward toast, PWA banner, or seasonal lag warning modal so they never cover spotlighted targets
    document.querySelectorAll(".hb-reward-close").forEach((b) => { try { b.click(); } catch (e) {} });
    const xmasWarn = document.getElementById("xmasLagWarningModal");
    if (xmasWarn?.open) { try { xmasWarn.close(); } catch (e) {} }
    const pwaBanner = document.getElementById("pwaInstallBanner");
    if (pwaBanner && pwaBanner.style.display !== "none") {
      try { window.dismissPWAInstall ? window.dismissPWAInstall() : (pwaBanner.style.display = "none"); } catch (e) {}
    }

    const el = ensureRoot();
    el.hidden = false;
    promoteAboveDialogs(el);

    const mascot = el.querySelector("#rsObMascot");
    mascot.src = step.mascot || MASCOT_GUIDE;
    mascot.classList.toggle("is-cat", String(step.mascot || "").includes("mascot-cat"));
    el.querySelector("#rsObStageBadge").textContent = `Chặng ${active.stage}/10 (${active.stepIdx + 1}/${active.steps.length})`;
    el.querySelector("#rsObTitle").textContent = step.title;
    el.querySelector("#rsObDesc").textContent = step.desc;

    const extra = el.querySelector("#rsObExtra");
    if (typeof step.renderExtra === "function") {
      extra.hidden = false;
      extra.innerHTML = "";
      step.renderExtra(extra, active, () => refreshButtons());
    } else {
      extra.hidden = true;
      extra.innerHTML = "";
    }

    const refreshButtons = () => {
      const prevBtn = el.querySelector("#rsObPrevBtn");
      const nextBtn = el.querySelector("#rsObNextBtn");
      prevBtn.disabled = active.stepIdx === 0;
      const locked = Boolean(step.lockUntilFlag && !active.flags[step.lockUntilFlag]);
      nextBtn.disabled = locked;
      nextBtn.hidden = Boolean(step.hideNext);
      nextBtn.textContent = active.stepIdx >= active.steps.length - 1
        ? (active.stage === 10 ? "Hoàn tất" : "Xong chặng")
        : "Tiếp theo";
    };
    refreshButtons();

    if (step.selectors?.some((s) => s.includes("data-route=") || s.includes("#nav"))) {
      document.getElementById("siteHeader")?.classList.remove("is-compact", "is-scrolled", "is-nav-peek");
      window.scrollTo({ top: 0, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 80));
    }

    const target = step.selectors?.length
      ? (findVisible(step.selectors) || await waitForVisible(step.selectors, step.waitMs || 900))
      : null;
    // Never hard-lock a user if a required click target is missing or hidden
    if (step.selectors?.length && !target && step.lockUntilFlag) {
      const nextBtn = el.querySelector("#rsObNextBtn");
      if (nextBtn) {
        nextBtn.hidden = false;
        nextBtn.disabled = false;
      }
      if (step.lockUntilFlag) active.flags[step.lockUntilFlag] = true;
    }
    // Re-check top-layer order after async modal finished opening!
    promoteAboveDialogs(el);
    if (target) {
      if (target.closest("header, .topbar, .mobile-nav")) {
        window.scrollTo({ top: 0, behavior: "instant" });
      } else {
        target.scrollIntoView({ behavior: "smooth", block: step.scrollBlock || "center", inline: "nearest" });
      }
      if (step.onAttach) {
        try {
          step.onAttach(target, active, {
            unlock: (flag) => {
              active.flags[flag] = true;
              refreshButtons();
            },
            advance: () => setTimeout(advance, step.advanceDelay || 340),
            listen: (node, evt, fn, opts) => {
              if (!node) return;
              node.addEventListener(evt, fn, opts);
              active.cleanups.push(() => node.removeEventListener(evt, fn, opts));
            }
          });
        } catch (e) {}
      }
      if (step.advanceOnClick) {
        const handler = () => {
          if (step.setFlagOnClick) active.flags[step.setFlagOnClick] = true;
          refreshButtons();
          setTimeout(advance, step.advanceDelay || 340);
        };
        target.addEventListener("click", handler, { once: true });
        active.cleanups.push(() => target.removeEventListener("click", handler));
      }
    }

    // Re-measure after smooth scroll settles WITHOUT re-toggling popover (which would drop clicks in flight!)
    requestAnimationFrame(positionSpotlight);
    setTimeout(positionSpotlight, 280);
    setTimeout(positionSpotlight, 600);
  }

  function showLevelBanner(level, unlockedFeature, onContinue) {
    if (!bannerEl) {
      bannerEl = document.createElement("dialog");
      bannerEl.id = "rsOnboardLevelBanner";
      bannerEl.className = "rs-onboard-banner";
      document.body.appendChild(bannerEl);
    }
    const unlockHtml = unlockedFeature
      ? `<div class="rs-ob-unlock">Mở khóa tính năng mới: <strong>${safe(unlockedFeature)}</strong></div>`
      : "";
    bannerEl.innerHTML = `
      <div class="rs-ob-banner-card">
        <img src="${MASCOT_GUIDE}" alt="Chúc mừng lên cấp" class="rs-ob-banner-mascot" />
        <div class="rs-ob-banner-kicker">Chúc mừng lên cấp</div>
        <h2>Cấp ${level}</h2>
        ${unlockHtml}
        <p>${level < 10 ? `Chuyển sang chặng tiếp theo: ${safe(STAGE_TITLES[level])}.` : "Bạn đã mở khóa Sổ tay khám phá."}</p>
        <div class="rs-welcome-actions">
          <button type="button" class="rs-welcome-btn is-ghost" id="rsObBannerStop">Để sau</button>
          <button type="button" class="rs-welcome-btn is-primary" id="rsObBannerNext">${level <= 10 ? "Tiếp tục" : "Đóng"}</button>
        </div>
      </div>
    `;
    bannerEl.querySelector("#rsObBannerStop")?.addEventListener("click", () => bannerEl.close());
    bannerEl.querySelector("#rsObBannerNext")?.addEventListener("click", () => {
      bannerEl.close();
      if (typeof onContinue === "function") onContinue();
    });
    if (!bannerEl.open) bannerEl.showModal();
  }

  async function completeCurrentStage() {
    if (!active) return;
    const finishedStage = active.stage;
    stop();

    if (finishedStage >= 10) {
      window.toast?.("Chúc mừng bạn đã hoàn thành hướng dẫn Tân binh!");
      window.loadHandbookState?.(true);
      window.hydrateServer?.(true);
      return;
    }

    try {
      const res = await apiPost({ action: "stage_done", stage: finishedStage });
      if (res?.onboarding) currentOnboarding = res.onboarding;
      if (res?.progression) window.rsJourney?.update?.(res);
      window.loadHandbookState?.(false);
      const nextStage = finishedStage + 1;
      showLevelBanner(res?.level || nextStage, res?.unlocked || null, () => {
        startStage(nextStage);
      });
    } catch (err) {
      window.toast?.(err.message || "Chưa lưu được tiến độ chặng.");
    }
  }

  const isMobileViewport = () => window.matchMedia("(max-width: 767px)").matches;

  /* ==================== 10 STAGE DEFINITIONS ==================== */
  function buildStageSteps(stage) {
    switch (stage) {
      case 1:
        return [
          {
            before: async () => {
              closeOpenDialogs();
              window.go?.("home");
              try {
                const resetBtn = document.querySelector("#resetFeedTopic");
                if (resetBtn && !resetBtn.hidden) resetBtn.click();
              } catch (e) {}
              window.scrollTo({ top: 0, behavior: "instant" });
              await new Promise((r) => setTimeout(r, 320));
            },
            selectors: [],
            title: "Chào mừng đến với Bảng tin",
            desc: "Bảng tin của RE:SEARCH là nơi kết nối, chia sẻ góc nhìn và trao đổi học thuật của toàn bộ cộng đồng sinh viên.",
            mascot: MASCOT_GUIDE
          },
          {
            before: async () => {
              window.go?.("home");
              await waitForVisible(["#homePostList .post-card", "#homePostList article", "#homePostList"], 1200);
            },
            selectors: ["#homePostList", ".journal-stream"],
            title: "Danh sách bài đăng",
            desc: "Khu vực bên trái hiển thị các bài thảo luận và câu hỏi mới nhất trên Bảng tin.",
            mascot: MASCOT_GUIDE,
            scrollBlock: "start"
          },
          {
            selectors: ["#feedRail", "#homeContributionCard"],
            title: "Khu vực tổng quan",
            desc: "Khu vực bên phải hiển thị banner thông báo, thẻ thành tích năng động và khám phá theo chủ đề.",
            mascot: MASCOT_GUIDE,
            scrollBlock: "start"
          },
          {
            selectors: ["#homeContributionCard"],
            title: "Thẻ thành tích năng động",
            desc: "Tại đây bạn theo dõi chuỗi ngày học, khiên bảo vệ chuỗi và nút mở Sổ tay khám phá.",
            mascot: MASCOT_GUIDE
          },
          {
            before: async () => {
              window.go?.("home");
              if (window.session?.id && !findVisible(["#streakFlameHero"])) {
                try { await window.refreshFeedActivity?.(); } catch (e) {}
                await waitForVisible(["#streakFlameHero"], 1500);
              }
            },
            selectors: ["#streakFlameHero"],
            waitMs: 800,
            title: "Mở hành trình giữ chuỗi",
            desc: "Bấm trực tiếp vào biểu tượng ngọn lửa chuỗi để xem các cột mốc và đặc quyền.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "streakOpened",
            lockHint: "Hãy bấm vào biểu tượng chuỗi trước nhé.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("streakOpened");
                helper.advance();
              }, { once: true });
            }
          },
          {
            before: async () => {
              await waitForVisible(["#streakJourneyModal[open] #closeStreakJourney", "#closeStreakJourney"], 1200);
            },
            selectors: ["#streakJourneyModal[open] #closeStreakJourney", "#closeStreakJourney"],
            title: "Đóng hộp thoại chuỗi",
            desc: "Hoạt động mỗi ngày sẽ giúp tăng số chuỗi và mở khoá nhiều đặc quyền hấp dẫn. Bấm nút đóng để hoàn tất chặng 1.",
            mascot: MASCOT_CAT,
            hideNext: true,
            lockUntilFlag: "streakClosed",
            lockHint: "Hãy bấm đóng hộp thoại chuỗi để tiếp tục.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("streakClosed");
                if (root && root.parentElement !== document.body) {
                  try { if (root.matches?.(":popover-open")) root.hidePopover?.(); } catch (e) {}
                  document.body.appendChild(root);
                  root.dataset.lastOpenKey = "";
                }
                helper.advance();
              }, { capture: true, once: true });
            }
          }
        ];

      case 2: {
        const topicIntroSteps = isMobileViewport() ? [
          {
            before: async () => {
              closeOpenDialogs();
              window.go?.("home");
              await waitForVisible(["#showFeedTopics", "#openFeedTopicsBtn"], 1200);
            },
            selectors: ["#showFeedTopics", "#openFeedTopicsBtn"],
            title: "Mở danh sách chủ đề",
            desc: "Trên điện thoại, bấm nút Chủ đề để mở bảng lọc bài đăng theo lĩnh vực.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "topicsModalOpened",
            lockHint: "Hãy bấm nút Chủ đề trước nhé.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("topicsModalOpened");
                helper.advance();
              }, { once: true });
            }
          },
          {
            before: async () => {
              const dlg = document.getElementById("feedTopicsModal");
              if (dlg && !dlg.open) dlg.showModal?.();
              await waitForVisible(["#feedTopicsModal[open] #dialogTopicCloud .topic", "#dialogTopicCloud .topic"], 1400);
            },
            selectors: [
              '#feedTopicsModal[open] #dialogTopicCloud .topic[data-topic="Thảo luận chung"]',
              '#feedTopicsModal[open] #dialogTopicCloud .topic',
              "#dialogTopicCloud .topic"
            ],
            title: "Chọn chủ đề Thảo luận chung",
            desc: "Bấm trực tiếp vào nút Thảo luận chung đang sáng để lọc bài viết.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "topicChosen",
            lockHint: "Hãy bấm chọn chủ đề Thảo luận chung.",
            advanceDelay: 460,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("topicChosen");
                helper.advance();
              }, { once: true });
            }
          }
        ] : [
          {
            before: async () => {
              closeOpenDialogs();
              window.go?.("home");
              await waitForVisible(["#topicCloud .topic", "#mobileTopicCloud .topic"], 1200);
            },
            selectors: ["#topicCloud", "#mobileTopicCloud"],
            title: "Khám phá theo chủ đề",
            desc: "Mục Khám phá theo chủ đề giúp bạn lọc nhanh bài đăng theo lĩnh vực quan tâm.",
            mascot: MASCOT_GUIDE
          },
          {
            selectors: [
              '#topicCloud .topic[data-topic="Thảo luận chung"]',
              '#mobileTopicCloud .topic[data-topic="Thảo luận chung"]',
              "#topicCloud .topic",
              "#mobileTopicCloud .topic"
            ],
            title: "Chọn chủ đề Thảo luận chung",
            desc: "Bấm trực tiếp vào nút Thảo luận chung đang sáng để lọc bài viết.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "topicChosen",
            lockHint: "Hãy bấm chọn chủ đề Thảo luận chung.",
            advanceDelay: 460,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("topicChosen");
                helper.advance();
              }, { once: true });
            }
          }
        ];
        return [
          ...topicIntroSteps,
          {
            before: async () => {
              await waitForVisible([
                `#homePostList [data-id="${LIVE_PIN_POST_ID}"]`,
                "#homePostList .post-card",
                "#homePostList article"
              ], 1800);
            },
            selectors: [
              `#homePostList [data-id="${LIVE_PIN_POST_ID}"]`,
              "#homePostList .post-card",
              "#homePostList article"
            ],
            title: "Mở bài đăng đầu tiên",
            desc: "Bấm trực tiếp vào bài đăng đang sáng để xem nội dung chi tiết và khu vực tương tác.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            scrollBlock: "center",
            lockUntilFlag: "postOpened",
            lockHint: "Hãy bấm mở bài đăng đang sáng.",
            advanceDelay: 460,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("postOpened");
                helper.advance();
              }, { once: true });
            }
          },
          {
            before: async () => {
              await waitForVisible(["#detailContent", "#detail"], 1500);
            },
            selectors: ["#detailContent", "#detail"],
            title: "Nội dung bài đăng",
            desc: "Đây là nội dung chính của bài viết.",
            mascot: MASCOT_GUIDE,
            scrollBlock: "start"
          },
          {
            before: async () => {
              await waitForVisible(["#detailAside .detail-author-section", "#detailAside"], 1200);
            },
            selectors: ["#detailAside .detail-author-section", "#detailAside"],
            title: "Thông tin tác giả",
            desc: "Khu vực này hiển thị tên, cấp độ, danh hiệu và số liệu đóng góp của tác giả bài viết.",
            mascot: MASCOT_GUIDE
          },
          {
            before: async () => {
              await waitForVisible(["#replyForm", "#detailContent"], 1200);
            },
            selectors: ["#replyForm", "#detailContent .reply-bar"],
            title: "Khu vực phản hồi",
            desc: "Bấm dấu + để mở tùy chọn soạn thảo; bấm vào avatar để chuyển phản hồi công khai hoặc ẩn danh.",
            mascot: MASCOT_CAT
          },
          {
            selectors: ["#postDetailShareBtn"],
            title: "Sao chép liên kết",
            desc: "Bấm Sao chép link để lấy đường dẫn chia sẻ bài viết này.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "copiedPost",
            lockHint: "Hãy bấm Sao chép link bài viết.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("copiedPost");
                helper.advance();
              }, { once: true });
            }
          },
          {
            selectors: ["#postDetailSaveBtn"],
            title: "Lưu bài viết",
            desc: "Bấm Lưu để cất bài viết vào Nhật ký hoạt động trong trang cá nhân của bạn.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "savedPost",
            lockHint: "Hãy bấm Lưu bài viết trước khi xong chặng 2.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("savedPost");
                helper.advance();
              }, { once: true });
            }
          }
        ];
      }

      case 3:
        return [
          {
            before: () => closeOpenDialogs(),
            selectors: ["#navProfileChip", '.nav-link[data-route="account"]', '.mobile-link[data-route="account"]'],
            title: "Mở trang cá nhân",
            desc: "Trang cá nhân giúp bạn quản lý thẻ tên, thành tựu và hoạt động. Bấm avatar trên thanh điều hướng.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "navAccount",
            lockHint: "Hãy bấm vào avatar trên thanh điều hướng.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("navAccount");
                helper.advance();
              }, { once: true });
            }
          },
          {
            before: async () => {
              window.go?.("account");
              await waitForVisible(["#viewMyNamecardBtn", '#account [onclick*="openMyNamecard"]'], 1500);
            },
            selectors: ["#viewMyNamecardBtn", '#account [onclick*="openMyNamecard"]'],
            title: "Xem thẻ tên",
            desc: "Bấm Xem thẻ tên để mở danh thiếp công khai của bạn.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "openedNamecard",
            lockHint: "Hãy bấm Xem thẻ tên trước nhé.",
            advanceDelay: 460,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("openedNamecard");
                helper.advance();
              }, { once: true });
            }
          },
          {
            before: async () => {
              await waitForVisible(["#namecardModal[open] #namecardEditBtn", "#namecardEditBtn"], 3500);
            },
            selectors: ["#namecardModal[open] #namecardEditBtn", "#namecardEditBtn"],
            waitMs: 3500,
            title: "Sửa Namecard ngay trong thẻ tên",
            desc: "Bấm nút Sửa Namecard ngay góc dưới thẻ tên để mở Namecard Studio.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "openedStudio",
            lockHint: "Hãy bấm Sửa Namecard trong thẻ tên.",
            advanceDelay: 120,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", async () => {
                helper.unlock("openedStudio");
                // Wait for async openEditNamecardModal() fetches + dialog.showModal()
                await waitForVisible(["#editNamecardModal[open] #studioTabBtnCover"], 4500);
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              await waitForVisible(["#editNamecardModal[open] #studioTabBtnCover"], 4500);
            },
            selectors: ["#editNamecardModal[open] #studioTabBtnCover", "#studioTabBtnCover"],
            waitMs: 4500,
            title: "Mở mục Ảnh bìa",
            desc: "Bấm tab Ảnh bìa để xem danh sách ảnh bìa có thể thay đổi.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "coverTab",
            lockHint: "Hãy bấm tab Ảnh bìa trước nhé.",
            advanceDelay: 220,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("coverTab");
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              await waitForVisible(['[data-cover-id="emerald_gradient"]', '[data-cover-id="basic_emerald"]', "#studioPanelCover"], 1500);
            },
            selectors: ['[data-cover-id="emerald_gradient"]', '[data-cover-id="basic_emerald"]', '[title*="Ngọc lục bảo" i]'],
            title: "Chọn ảnh bìa Ngọc lục bảo",
            desc: "Bấm trực tiếp vào mẫu ảnh bìa Ngọc lục bảo để thay đổi diện mạo thẻ tên.",
            mascot: MASCOT_CAT,
            hideNext: true,
            lockUntilFlag: "coverEmerald",
            lockHint: "Hãy bấm chọn ảnh bìa Ngọc lục bảo trước nhé.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("coverEmerald");
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              document.querySelector("#studioTabBtnInfo")?.click();
              await waitForVisible(["#studioPanelInfo", "#editNamecardModal"], 1200);
            },
            selectors: ["#studioPanelInfo .avatar-picker", "#studioPanelInfo", "#editNamecardModal"],
            title: "Đổi emoji avatar",
            desc: "Bạn có thể chọn một emoji có sẵn hoặc nhập emoji bất kỳ tại tab Hồ sơ (có thể bấm Tiếp theo để bỏ qua).",
            mascot: MASCOT_CAT,
            hideNext: false
          },
          {
            before: async () => {
              await waitForVisible(["#saveNamecardBtn"], 1200);
            },
            selectors: ["#saveNamecardBtn"],
            title: "Lưu thẻ tên",
            desc: "Bấm Lưu để áp dụng ảnh bìa Ngọc lục bảo và hoàn tất chỉnh sửa thẻ tên.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "savedNamecard",
            lockHint: "Hãy bấm nút Lưu thẻ tên trước khi kết thúc chặng 3.",
            advanceDelay: 460,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("savedNamecard");
                setTimeout(() => {
                  if (root && root.parentElement !== document.body) {
                    try { if (root.matches?.(":popover-open")) root.hidePopover?.(); } catch (e) {}
                    document.body.appendChild(root);
                    root.dataset.lastOpenKey = "";
                  }
                  helper.advance();
                }, 460);
              }, { capture: true, once: true });
            }
          }
        ];

      case 4:
        return [
          {
            before: async () => {
              closeOpenDialogs();
              window.go?.("submit");
              window.switchSubmitTab?.("post");
              await waitForVisible(["#submitPostForm", "#submit"], 1500);
            },
            selectors: [],
            title: "Tạo bài đăng & chia sẻ tài liệu",
            desc: "Đây là khu vực soạn bài thảo luận và đề xuất tài liệu học thuật gửi tới cộng đồng RE:SEARCH.",
            mascot: MASCOT_GUIDE
          },
          {
            selectors: ["#submitPostTitle"],
            title: "Tiêu đề bài đăng",
            desc: "Nhập tiêu đề rõ ràng, súc tích (tối thiểu 12 ký tự) để người đọc dễ nắm chủ đề.",
            mascot: MASCOT_GUIDE
          },
          {
            selectors: ["#submitContentContainer"],
            title: "Nội dung bài viết",
            desc: "Soạn nội dung câu hỏi, phân tích hoặc chia sẻ kinh nghiệm học tập tại đây.",
            mascot: MASCOT_GUIDE
          },
          {
            selectors: ["#submitAddTopicBtn"],
            title: "Chọn chủ đề",
            desc: "Bấm nút chọn chủ đề và chọn Thảo luận chung (tối đa 3 chủ đề cho mỗi bài).",
            mascot: MASCOT_GUIDE
          },
          {
            selectors: ["#submitLinkedDocsContainer"],
            title: "Đính kèm tài liệu",
            desc: "Gắn kèm tài liệu từ Kho tài liệu RE:SEARCH để bài thảo luận giàu dẫn chứng hơn.",
            mascot: MASCOT_CAT
          },
          {
            selectors: ["#submitIdentitySwitch"],
            title: "Chọn danh tính",
            desc: "Chọn đăng bằng tên thật hoặc chế độ ẩn danh tùy nhu cầu trao đổi của bạn.",
            mascot: MASCOT_CAT
          },
          {
            selectors: ["#submitSaveDraftBtn"],
            title: "Lưu bản nháp",
            desc: "Khi chưa viết xong, bấm Lưu bản nháp để giữ lại toàn bộ nội dung đang soạn.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "savedDraft",
            lockHint: "Hãy bấm Lưu bản nháp để tiếp tục.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("savedDraft");
                helper.advance();
              }, { once: true });
            }
          },
          {
            selectors: ["#openSubmitDraftsBtn"],
            title: "Mở và khôi phục bản nháp",
            desc: "Bấm nút Bản nháp để xem lại các bài đã lưu và khôi phục khi cần viết tiếp.",
            mascot: MASCOT_GUIDE,
            advanceOnClick: true,
            advanceDelay: 420
          },
          {
            before: async () => {
              closeOpenDialogs();
              window.switchSubmitTab?.("document");
              await waitForVisible(["#documentForm", "#submitTabDoc"], 1200);
            },
            selectors: ["#submitTabDoc", "#documentForm"],
            title: "Đề xuất tài liệu",
            desc: "Bạn muốn chia sẻ tài liệu hữu ích cho cộng đồng? Chuyển sang tab Đề xuất tài liệu ngay tại đây.",
            mascot: MASCOT_CAT
          },
          {
            selectors: ["#submitBackBtn"],
            title: "Quay lại trang chủ",
            desc: "Bấm Quay lại để về Bảng tin và mở khóa tính năng Thư viện.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "backHomeFromSubmit",
            lockHint: "Hãy bấm nút Quay lại.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("backHomeFromSubmit");
                helper.advance();
              }, { once: true });
            }
          }
        ];

      case 5:
        return [
          {
            before: async () => {
              closeOpenDialogs();
              window.go?.("documents");
              document.querySelector("#libraryPillarRepoBtn")?.click();
              await waitForVisible(["#documents"], 1200);
            },
            selectors: [],
            title: "Thư viện RE:SEARCH",
            desc: "Thư viện gồm Kho tài liệu chung của cộng đồng và Thư viện cá nhân 2D lưu trữ riêng trên trình duyệt.",
            mascot: MASCOT_GUIDE
          },
          {
            before: async () => {
              await waitForVisible([`#documents .document-card[data-doc="${LIVE_PIN_DOC_ID}"]`, "#documents .document-card"], 2000);
            },
            selectors: [`#documents .document-card[data-doc="${LIVE_PIN_DOC_ID}"]`, "#documents .document-card"],
            waitMs: 2000,
            title: "Mở tài liệu đầu tiên",
            desc: "Bấm chọn tài liệu đầu tiên để mở trình đọc tài liệu.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "openedDoc",
            lockHint: "Hãy bấm mở một tài liệu để tiếp tục.",
            advanceDelay: 180,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", async () => {
                helper.unlock("openedDoc");
                await waitForVisible(["#documentViewerModal[open] #docDiscussionToggleBtn"], 2500);
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              await waitForVisible(["#documentViewerModal[open] #docDiscussionToggleBtn", "#docDiscussionToggleBtn"], 2500);
            },
            selectors: ["#documentViewerModal[open] #docDiscussionToggleBtn", "#docDiscussionToggleBtn"],
            waitMs: 2500,
            title: "Thảo luận tài liệu",
            desc: "Bấm nút Thảo luận để trao đổi về tài liệu này, sau đó bấm Tiếp theo.",
            mascot: MASCOT_CAT,
            hideNext: false
          },
          {
            selectors: ["#documentViewerModal[open] #docViewerShareBtn", "#docViewerShareBtn"],
            title: "Sao chép liên kết tài liệu",
            desc: "Bấm Chia sẻ để sao chép liên kết tài liệu.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "copiedDoc",
            lockHint: "Hãy bấm Chia sẻ tài liệu.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("copiedDoc");
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            selectors: ["#documentViewerModal[open] #docViewerSaveBtn", "#docViewerSaveBtn"],
            title: "Lưu tài liệu",
            desc: "Bấm Lưu để cất tài liệu vào Nhật ký hoạt động của bạn.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "savedDoc",
            lockHint: "Hãy bấm Lưu tài liệu.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("savedDoc");
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            selectors: ["#documentViewerModal[open] .close-modal", "#documentViewerModal .close-modal"],
            title: "Đóng trình đọc tài liệu",
            desc: "Bấm nút đóng để quay lại Thư viện và mở kệ sách cá nhân.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "closedDoc",
            lockHint: "Hãy đóng hộp thoại tài liệu.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("closedDoc");
                if (root && root.parentElement !== document.body) {
                  try { if (root.matches?.(":popover-open")) root.hidePopover?.(); } catch (e) {}
                  document.body.appendChild(root);
                  root.dataset.lastOpenKey = "";
                }
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              window.__rsSuppressAutoShelfTour = true;
              document.querySelector("#libraryPillarShelfBtn")?.click();
              await waitForVisible(["#cozyLibraryApp"], 1200);
            },
            selectors: ["#libraryPillarShelfBtn", "#cozyLibraryApp"],
            title: "Thư viện cá nhân",
            desc: "Đây là kệ sách cá nhân 2D của bạn — nơi lưu trữ, sắp xếp và đọc tài liệu PDF riêng tư trên trình duyệt. Hãy bấm Khám phá kệ sách để bắt đầu hướng dẫn 7 bước.",
            mascot: MASCOT_CAT,
            hideNext: true,
            renderExtra: (box) => {
              const btn = document.createElement("button");
              btn.type = "button";
              btn.className = "rs-guide-choice";
              btn.textContent = "Khám phá kệ sách (7 bước)";
              btn.addEventListener("click", () => {
                // Close Stage 5 overlay completely BEFORE starting the 7-step bookshelf tour so nothing overlaps!
                stop();
                const finishStage5 = () => {
                  window.__rsSuppressAutoShelfTour = false;
                  apiPost({ action: "stage_done", stage: 5 }).then((res) => {
                    if (res?.onboarding) currentOnboarding = res.onboarding;
                    window.loadHandbookState?.(false);
                    showLevelBanner(res?.level || 6, res?.unlocked || null, () => startStage(6));
                  }).catch(() => {
                    showLevelBanner(6, null, () => startStage(6));
                  });
                };
                if (window.REBookReader?.startTour) {
                  window.REBookReader.startTour(finishStage5);
                } else {
                  finishStage5();
                }
              });
              box.appendChild(btn);
            }
          }
        ];

      case 6:
        return [
          {
            before: async () => {
              closeOpenDialogs();
              window.go?.("account");
              await waitForVisible(["#account"], 1200);
            },
            selectors: [],
            title: "Nhật ký hoạt động",
            desc: "Trang cá nhân lưu trữ toàn bộ bài đăng đã lưu, tài liệu đã lưu và thông tin hồ sơ của bạn.",
            mascot: MASCOT_GUIDE
          },
          {
            selectors: ["#tabSavedPostsBtn"],
            title: "Bài đăng đã lưu",
            desc: "Bấm mục này để xem lại các bài viết bạn đã lưu từ Bảng tin.",
            mascot: MASCOT_GUIDE,
            advanceOnClick: true
          },
          {
            selectors: ["#tabSavedDocsBtn"],
            title: "Tài liệu đã lưu",
            desc: "Mục này tập hợp toàn bộ tài liệu bạn đã đánh dấu trong Thư viện.",
            mascot: MASCOT_GUIDE,
            advanceOnClick: true
          },
          {
            selectors: ["#editProfile", "#account .profile-large"],
            title: "Cập nhật hồ sơ",
            desc: "Bạn có thể chỉnh sửa thông tin cá nhân và tiểu sử tại đây.",
            mascot: MASCOT_CAT
          },
          {
            selectors: ['.nav-link[data-route="home"]', '.mobile-link[data-route="home"]'],
            title: "Quay về trang chủ",
            desc: "Bấm Bảng tin trên thanh điều hướng để về trang chủ và mở khóa tính năng Cộng đồng.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "backHome6",
            lockHint: "Hãy bấm Bảng tin để về trang chủ.",
            onAttach: (_target, _ctx, helper) => {
              let done = false;
              const finish = () => {
                if (done) return;
                done = true;
                helper.unlock("backHome6");
                helper.advance();
              };
              helper.listen(document, "click", (e) => {
                if (e.target.closest?.('.nav-link[data-route="home"], .mobile-link[data-route="home"]')) finish();
              }, { capture: true });
              helper.listen(window, "hashchange", () => {
                if (location.hash === "#home" || location.hash === "") finish();
              });
            }
          }
        ];

      case 7:
        return [
          {
            before: async () => {
              closeOpenDialogs();
              window.go?.("communities");
              await waitForVisible(["#communities"], 1200);
            },
            selectors: [],
            title: "Cộng đồng học thuật",
            desc: "Cộng đồng là nơi tập hợp các nhóm học thuật theo từng chuyên ngành để bạn cùng trao đổi và chia sẻ tài liệu.",
            mascot: MASCOT_GUIDE
          },
          {
            before: async () => {
              await waitForVisible([
                'button[data-community="phuong-phap-nghien-cuu"]',
                '.community-sidebar-item[onclick*="phuong-phap-nghien-cuu"]',
                "button[data-community]",
                ".community-sidebar-item"
              ], 1600);
            },
            selectors: [
              'button[data-community="phuong-phap-nghien-cuu"]',
              '.community-sidebar-item[onclick*="phuong-phap-nghien-cuu"]',
              "button[data-community]",
              ".community-sidebar-item"
            ],
            title: "Chọn cộng đồng",
            desc: "Bấm trực tiếp vào nút Vào nhóm của cộng đồng re/phuong-phap-nghien-cuu để xem chi tiết.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "pickedCommunity",
            lockHint: "Hãy bấm chọn một cộng đồng để tiếp tục.",
            advanceDelay: 420,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("pickedCommunity");
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              await waitForVisible(["#btnCommJoinHero", ".community-hero"], 1600);
            },
            selectors: ["#btnCommJoinHero", ".community-hero"],
            title: "Tham gia cộng đồng",
            desc: "Bấm nút Tham gia ở phần thông tin cộng đồng phía trên để trở thành thành viên.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "joinedCommunity",
            lockHint: "Hãy bấm nút Tham gia cộng đồng trước nhé.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("joinedCommunity");
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            selectors: ["#forumPostList", "#commPostsList", "#communities .post-list"],
            title: "Danh sách bài đăng",
            desc: "Khu vực phía dưới bên trái hiển thị các bài thảo luận trong cộng đồng.",
            mascot: MASCOT_GUIDE,
            scrollBlock: "start"
          },
          {
            selectors: ["#commRulesCard", "#communities aside"],
            title: "Giới thiệu & nội quy",
            desc: "Khu vực phía dưới bên phải hiển thị mô tả ngắn và nội quy sinh hoạt của cộng đồng.",
            mascot: MASCOT_CAT
          },
          {
            selectors: ['.nav-link[data-route="home"]', '.mobile-link[data-route="home"]'],
            title: "Quay về trang chủ",
            desc: "Bấm Bảng tin trên thanh điều hướng để về trang chủ và mở khóa Phòng tự học.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "backHome7",
            lockHint: "Hãy bấm Bảng tin để về trang chủ.",
            onAttach: (_target, _ctx, helper) => {
              let done = false;
              const finish = () => {
                if (done) return;
                done = true;
                helper.unlock("backHome7");
                helper.advance();
              };
              helper.listen(document, "click", (e) => {
                if (e.target.closest?.('.nav-link[data-route="home"], .mobile-link[data-route="home"]')) finish();
              }, { capture: true });
              helper.listen(window, "hashchange", () => {
                if (location.hash === "#home" || location.hash === "") finish();
              });
            }
          }
        ];

      case 8:
        return [
          {
            before: () => closeOpenDialogs(),
            selectors: ['.nav-link[data-route="study"]', '.mobile-link[data-route="study"]', "#navStudyDesktop"],
            title: "Mở Phòng tự học",
            desc: "Bấm mục Phòng tự học trên thanh điều hướng để vào không gian rèn luyện sự tập trung.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "openedStudyNav",
            lockHint: "Hãy bấm mở mục Phòng tự học.",
            advanceDelay: 380,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("openedStudyNav");
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              window.go?.("study");
              await waitForVisible(["#study"], 1500);
              window.scrollTo({ top: 0, behavior: "instant" });
            },
            selectors: [],
            fullPageLock: true,
            title: "Phương pháp Pomodoro",
            desc: "Phòng tự học của RE:SEARCH vận hành theo phương pháp Pomodoro: chia thời gian thành các ca tập trung sâu 25 phút xen kẽ 5 phút nghỉ ngắn để duy trì năng lượng bền bỉ.",
            mascot: MASCOT_GUIDE
          },
          {
            before: async () => {
              if (document.querySelector("#studyActiveRoomView")?.style.display !== "none" && document.querySelector("#btnLeaveSpace")) {
                window.confirmLeaveCurrentRoom?.();
                await new Promise((r) => setTimeout(r, 450));
              }
              await waitForVisible(['#studySpacesFilterBar [data-space-tab="library"]'], 1600);
            },
            selectors: ['#studySpacesFilterBar [data-space-tab="library"]'],
            title: "Chọn mục Thư viện",
            desc: "Trong thẻ Không gian Tự học, bấm chọn tab Thư viện để xem các phòng học đồng bộ 24/7.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "clickedLibraryTab",
            lockHint: "Hãy bấm chọn tab Thư viện.",
            advanceDelay: 320,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("clickedLibraryTab");
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              window.switchStudySpaceCategoryTab?.("library");
              await waitForVisible(['.btn-join-library-room[data-room-id="lib_study_25_5"]', "#libraryRoomsGrid"], 1600);
            },
            selectors: ['.btn-join-library-room[data-room-id="lib_study_25_5"]', ".btn-join-library-room", "#libraryRoomsGrid"],
            title: "Tham gia Khu vực tự học (25/5)",
            desc: "Bấm Tham gia ở Khu vực tự học (25/5) để đồng bộ đồng hồ Pomodoro 25 phút học – 5 phút nghỉ.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "joinedStudy25",
            lockHint: "Hãy bấm Tham gia Khu vực tự học (25/5).",
            advanceDelay: 220,
            onAttach: (_target, _ctx, helper) => {
              // Listen on stable #libraryRoomsGrid container because _studySpacesTicker re-renders innerHTML every 1s!
              const grid = document.getElementById("libraryRoomsGrid") || document;
              let triggered = false;
              helper.listen(grid, "click", async (e) => {
                const btn = e.target.closest?.('.btn-join-library-room[data-room-id="lib_study_25_5"], .btn-join-library-room');
                if (!btn || triggered) return;
                triggered = true;
                helper.unlock("joinedStudy25");
                setTimeout(() => {
                  const confirmModal = document.getElementById("studySwitchSpaceConfirmModal");
                  if (confirmModal?.open) window.executeConfirmedSwitchSpace?.();
                }, 120);
                await waitForVisible(["#btnLeaveSpace", "#studyActiveRoomView"], 3500);
                helper.advance();
              }, { capture: true });
            }
          },
          {
            before: async () => {
              await waitForVisible(["#studyQuickTaskPrompt", "#studyGoalBox"], 1500);
            },
            selectors: ["#studyQuickTaskPrompt"],
            title: "Mở ô mục tiêu phiên học",
            desc: "Nhấp trực tiếp vào dòng “Bạn đang tập trung vào việc gì?” để đặt mục tiêu cho ca học này.",
            mascot: MASCOT_CAT,
            hideNext: true,
            lockUntilFlag: "openedGoalPrompt",
            lockHint: "Hãy nhấp vào dòng “Bạn đang tập trung vào việc gì?”.",
            advanceDelay: 240,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("openedGoalPrompt");
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              window.focusStudyGoalInput?.();
              await waitForVisible(["#studyGoalBox", "#studyGoalInput"], 1200);
            },
            selectors: ["#studyGoalBox", "#studyGoalInput", ".study-quick-task-wrap"],
            title: "Nhập mục tiêu tập trung",
            desc: "Nhập mục tiêu bạn muốn hoàn thành rồi nhấn Enter hoặc bấm Tiếp theo.",
            mascot: MASCOT_CAT,
            hideNext: false,
            onAttach: (_target, _ctx, helper) => {
              const inp = document.querySelector("#studyGoalInput");
              if (inp) {
                helper.listen(inp, "keydown", (e) => {
                  if (e.key === "Enter") helper.advance();
                });
              }
            }
          },
          {
            before: async () => {
              const gInp = document.querySelector("#studyGoalInput");
              const gBox = document.querySelector("#studyGoalBox");
              if (gInp && gBox && gBox.style.display !== "none") {
                if (!String(gInp.value || "").trim()) gInp.value = "Tự học 25 phút";
                window.handleStudyGoalSubmit?.();
              }
              const personalSec = document.querySelector("#integratedPersonalTasksSection");
              if (personalSec) personalSec.style.display = "block";
              const bodyWrap = document.querySelector("#personalTasksBodyWrap");
              if (bodyWrap && bodyWrap.style.display === "none") window.togglePersonalTasksCollapse?.(false);
              await waitForVisible([".todo-input-wrap", "#addTodoBtn"], 1500);
            },
            selectors: [".todo-input-wrap", "#personalTasksBodyWrap"],
            title: "Thêm việc cần làm",
            desc: "Nhập công việc vào ô rồi bấm nút dấu + để hiển thị trong danh sách (nếu bỏ trống sẽ tự điền Tự học 25 phút).",
            mascot: MASCOT_CAT,
            hideNext: true,
            lockUntilFlag: "addedStudyTodo",
            lockHint: "Hãy bấm nút dấu + để thêm việc cần làm.",
            advanceDelay: 320,
            onAttach: (_target, _ctx, helper) => {
              const addBtn = document.querySelector("#addTodoBtn");
              const inp = document.querySelector("#newTodoInput");
              const ensureDefault = () => {
                if (inp && !String(inp.value || "").trim()) {
                  inp.value = "Tự học 25 phút";
                }
              };
              if (addBtn) {
                helper.listen(addBtn, "click", () => {
                  ensureDefault();
                  helper.unlock("addedStudyTodo");
                  helper.advance();
                }, { capture: true, once: true });
              }
              if (inp) {
                helper.listen(inp, "keydown", (e) => {
                  if (e.key === "Enter") {
                    ensureDefault();
                    helper.unlock("addedStudyTodo");
                    helper.advance();
                  }
                }, { capture: true });
              }
            }
          },
          {
            before: async () => {
              await waitForVisible(["#studySettingsBtn"], 1200);
            },
            selectors: ["#studySettingsBtn"],
            title: "Mở Cài đặt Phòng tự học",
            desc: "Bấm biểu tượng Cài đặt để tùy chỉnh đồng hồ và tiện ích tự học.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "openedStudySettings",
            lockHint: "Hãy bấm nút Cài đặt.",
            advanceDelay: 60,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", async () => {
                helper.unlock("openedStudySettings");
                await waitForVisible(['#studySettingsModal[open] [data-settings-tab="extras"]'], 2000);
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              await waitForVisible(['#studySettingsModal[open] [data-settings-tab="extras"]'], 2000);
            },
            selectors: ['#studySettingsModal[open] [data-settings-tab="extras"]'],
            title: "Chọn mục Tiện ích",
            desc: "Bấm tab Tiện ích (biểu tượng tia sét) để mở phần tự động hóa và mục tiêu.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "openedExtrasTab",
            lockHint: "Hãy bấm chọn tab Tiện ích.",
            advanceDelay: 120,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("openedExtrasTab");
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              window.switchStudySettingsTab?.("extras");
              await waitForVisible(["#paneSettingsExtras .setting-inline-row", "#settingDailyGoal"], 1500);
            },
            selectors: ["#paneSettingsExtras .setting-inline-row", "#settingDailyGoal"],
            title: "Thiết lập Mục tiêu hàng ngày",
            desc: "Tại đây bạn đặt số ca tập trung mục tiêu mỗi ngày. Xem xong hãy bấm Tiếp theo để đóng cài đặt.",
            mascot: MASCOT_GUIDE,
            hideNext: false
          },
          {
            before: async () => {
              await waitForVisible(["#studySettingsModal[open] .close-modal"], 1200);
            },
            selectors: ["#studySettingsModal[open] .close-modal"],
            title: "Đóng Cài đặt",
            desc: "Bấm nút đóng để quay lại Phòng tự học.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "closedStudySettings",
            lockHint: "Hãy bấm đóng hộp thoại Cài đặt.",
            advanceDelay: 160,
            onAttach: (target, _ctx, helper) => {
              const modal = document.getElementById("studySettingsModal");
              let done = false;
              const finishClose = () => {
                if (done) return;
                done = true;
                helper.unlock("closedStudySettings");
                if (root && root.parentElement !== document.body) {
                  try { if (root.matches?.(":popover-open")) root.hidePopover?.(); } catch (e) {}
                  document.body.appendChild(root);
                  root.dataset.lastOpenKey = "";
                }
                helper.advance();
              };
              helper.listen(target, "click", finishClose, { capture: true, once: true });
              if (modal) helper.listen(modal, "close", finishClose, { once: true });
            }
          },
          {
            before: async () => {
              closeOpenDialogs();
              await waitForVisible(["#btnLeaveSpace", "#studyCompleteBtn"], 1600);
            },
            selectors: ["#btnLeaveSpace", "#studyCompleteBtn"],
            title: "Rời phòng",
            desc: "Bấm nút Thoát phòng / Rời phòng để kết thúc phiên trải nghiệm trong Khu vực tự học.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "leftStudySpace",
            lockHint: "Hãy bấm Rời phòng.",
            advanceDelay: 200,
            onAttach: (_target, _ctx, helper) => {
              let left = false;
              const onLeave = async () => {
                if (left) return;
                left = true;
                helper.unlock("leftStudySpace");
                await waitForVisible(["#studySpacesBrowseView"], 3500);
                helper.advance();
              };
              ["#btnLeaveSpace", "#studyCompleteBtn"].forEach((sel) => {
                const b = document.querySelector(sel);
                if (b) helper.listen(b, "click", onLeave, { capture: true, once: true });
              });
            }
          },
          {
            selectors: ['.nav-link[data-route="home"]', '.mobile-link[data-route="home"]'],
            title: "Quay về trang chủ",
            desc: "Bấm Bảng tin trên thanh điều hướng để về trang chủ, lên cấp 9 và mở khóa Đấu trường.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "backHome8",
            lockHint: "Hãy bấm Bảng tin để về trang chủ.",
            onAttach: (_target, _ctx, helper) => {
              let done = false;
              const finish = () => {
                if (done) return;
                done = true;
                helper.unlock("backHome8");
                helper.advance();
              };
              helper.listen(document, "click", (e) => {
                if (e.target.closest?.('.nav-link[data-route="home"], .mobile-link[data-route="home"]')) finish();
              }, { capture: true });
              helper.listen(window, "hashchange", () => {
                if (location.hash === "#home" || location.hash === "") finish();
              });
            }
          }
        ];

      case 9: {
        const bindArenaMatchCallbacks = () => {
          window.rsArenaOnboarding?.setCallbacks?.({
            onQuestionLoaded: (qIndex) => {
              if (!active || active.stage !== 9) return;
              // Question 0 -> stepIdx 3, Question 1 -> stepIdx 5, Question 2 -> stepIdx 7
              const targetStep = qIndex === 0 ? 3 : (qIndex === 1 ? 5 : 7);
              if (active.stepIdx !== targetStep) renderStep(targetStep);
            },
            onItemUsed: (qIndex) => {
              if (!active || active.stage !== 9) return;
              const answerStep = qIndex === 0 ? 4 : (qIndex === 1 ? 6 : 8);
              if (active.stepIdx === answerStep - 1) {
                active.flags["item_" + qIndex] = true;
                renderStep(answerStep);
              }
            },
            onMatchFinished: () => {
              if (!active || active.stage !== 9) return;
              renderStep(9);
            },
            onOpenedLeaderboard: () => {
              if (!active || active.stage !== 9) return;
              if (root && root.parentElement !== document.body) {
                try { if (root.matches?.(":popover-open")) root.hidePopover?.(); } catch (e) {}
                document.body.appendChild(root);
                root.dataset.lastOpenKey = "";
              }
              setTimeout(() => {
                if (active && active.stage === 9) renderStep(11);
              }, 260);
            }
          });
        };

        return [
          {
            before: () => {
              closeOpenDialogs();
              window.rsArenaOnboarding?.activate?.();
              bindArenaMatchCallbacks();
            },
            selectors: ['.nav-link[data-route="arena"]', '.mobile-link[data-route="arena"]', "#navArenaDesktop"],
            title: "Mở Đấu trường",
            desc: "Bấm mục Đấu trường trên thanh điều hướng để khám phá cổng thi đấu học thuật.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "openedArenaNav",
            lockHint: "Hãy bấm mục Đấu trường trên thanh điều hướng.",
            advanceDelay: 360,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("openedArenaNav");
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              window.rsArenaOnboarding?.activate?.();
              bindArenaMatchCallbacks();
              window.go?.("arena");
              await waitForVisible(["#arenaMainContent", "#compTabGateway"], 1600);
              window.scrollTo({ top: 0, behavior: "instant" });
            },
            selectors: [],
            fullPageLock: true,
            title: "Cổng thi đấu Arena",
            desc: "Đấu trường Arena gồm 3 chặng thi mỗi tuần với vật phẩm hỗ trợ và bảng xếp hạng trực tiếp. Lượt thi hướng dẫn này không tính thành tích hay xếp hạng thật.",
            mascot: MASCOT_GUIDE
          },
          {
            before: async () => {
              bindArenaMatchCallbacks();
              await waitForVisible(["#gatewayStartQuizBtn"], 1600);
            },
            selectors: ["#gatewayStartQuizBtn"],
            title: "Bắt đầu lượt thi",
            desc: "Bấm nút Bắt đầu lượt thi để vào phòng thi gồm 3 câu hỏi cơ bản (15 phút mỗi câu).",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "startedArenaQuiz",
            lockHint: "Hãy bấm nút Bắt đầu lượt thi.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("startedArenaQuiz");
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              bindArenaMatchCallbacks();
              await waitForVisible(["#competitionQuizModal[open] #rsArenaItemLamp", "#rsArenaItemLamp"], 2000);
            },
            selectors: ["#competitionQuizModal[open] #rsArenaItemLamp", "#rsArenaItemLamp"],
            title: "Dùng Đèn thần (Câu 1/3)",
            desc: "Bạn thấy câu này khó ư? Bấm vào biểu tượng Đèn thần ở thanh dưới để mở gợi ý.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "item_0",
            lockHint: "Hãy bấm vào Đèn thần để xem gợi ý."
          },
          {
            before: () => bindArenaMatchCallbacks(),
            selectors: [],
            dockFreeInQuiz: true,
            title: "Chọn đáp án câu 1",
            desc: "Xem gợi ý vừa hiện ra, chọn đáp án đúng rồi bấm Qua câu tiếp theo ở góc dưới phải.",
            mascot: MASCOT_CAT,
            hideNext: true
          },
          {
            before: async () => {
              bindArenaMatchCallbacks();
              await waitForVisible(["#competitionQuizModal[open] #rsArenaItemLoupe", "#rsArenaItemLoupe"], 1600);
            },
            selectors: ["#competitionQuizModal[open] #rsArenaItemLoupe", "#rsArenaItemLoupe"],
            title: "Dùng Kính lúp thường (Câu 2/3)",
            desc: "Bạn đang phân vân? Bấm dùng Kính lúp thường để loại bỏ một phương án sai.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "item_1",
            lockHint: "Hãy bấm vào Kính lúp thường để loại một đáp án sai."
          },
          {
            before: () => bindArenaMatchCallbacks(),
            selectors: [],
            dockFreeInQuiz: true,
            title: "Chọn đáp án câu 2",
            desc: "Một đáp án sai đã bị gạch bỏ! Hãy chọn đáp án đúng rồi bấm Qua câu tiếp theo.",
            mascot: MASCOT_CAT,
            hideNext: true
          },
          {
            before: async () => {
              bindArenaMatchCallbacks();
              await waitForVisible(["#competitionQuizModal[open] #rsArenaItemHourglass", "#rsArenaItemHourglass"], 1600);
            },
            selectors: ["#competitionQuizModal[open] #rsArenaItemHourglass", "#rsArenaItemHourglass"],
            title: "Dùng Đồng hồ cát 5s (Câu 3/3)",
            desc: "Bạn cần thêm thời gian suy nghĩ? Bấm dùng Đồng hồ cát 5s để ngưng đọng thời gian đếm ngược.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "item_2",
            lockHint: "Hãy bấm vào Đồng hồ cát 5s."
          },
          {
            before: () => bindArenaMatchCallbacks(),
            selectors: [],
            dockFreeInQuiz: true,
            title: "Hoàn thành câu cuối",
            desc: "Thời gian đang ngưng đọng! Hãy chọn đáp án đúng và bấm Hoàn thành bài thi.",
            mascot: MASCOT_CAT,
            hideNext: true
          },
          {
            before: async () => {
              await waitForVisible(["#competitionQuizModal[open] #quizResultView", "#resultTotalScore"], 2000);
            },
            selectors: ["#resultTotalScore", "#quizResultView .result-score-card", "#quizResultView"],
            title: "Tổng kết điểm lượt thi",
            desc: "Bảng tổng kết ghi nhận điểm chính thức 1.000 ⭐ cùng chi tiết điểm thưởng từng phần của bạn.",
            mascot: MASCOT_GUIDE,
            hideNext: false
          },
          {
            before: async () => {
              bindArenaMatchCallbacks();
              await waitForVisible(["#quizResultView .result-actions .button-primary"], 1500);
            },
            selectors: ["#quizResultView .result-actions .button-primary"],
            title: "Mở Bảng xếp hạng",
            desc: "Bấm nút Xem bảng xếp hạng để kiểm tra thứ hạng của bạn trong chặng thi.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "clickedViewArenaLb",
            lockHint: "Hãy bấm nút Xem bảng xếp hạng.",
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("clickedViewArenaLb");
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              await waitForVisible(["#compPodiumWrap .mini-namecard", "#compPodiumWrap"], 1800);
            },
            selectors: ["#compPodiumWrap", "#compTabLeaderboard"],
            title: "Bảng xếp hạng Đấu trường",
            desc: "Thẻ tên của bạn đang đứng ở vị trí Top 1 trên bục vinh danh với 1.000 điểm! Xem xong hãy bấm Tiếp theo.",
            mascot: MASCOT_CAT,
            hideNext: false,
            scrollBlock: "start"
          },
          {
            selectors: ['.nav-link[data-route="home"]', '.mobile-link[data-route="home"]'],
            title: "Quay về trang chủ",
            desc: "Bấm Bảng tin để về trang chủ, đồng bộ lại trạng thái Đấu trường thực tế và mở khóa Sổ tay khám phá ở cấp 10.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "backHome9",
            lockHint: "Hãy bấm Bảng tin để về trang chủ.",
            onAttach: (_target, _ctx, helper) => {
              let done = false;
              const finish = () => {
                if (done) return;
                done = true;
                helper.unlock("backHome9");
                window.rsArenaOnboarding?.deactivate?.();
                helper.advance();
              };
              helper.listen(document, "click", (e) => {
                if (e.target.closest?.('.nav-link[data-route="home"], .mobile-link[data-route="home"]')) finish();
              }, { capture: true });
              helper.listen(window, "hashchange", () => {
                if (location.hash === "#home" || location.hash === "") finish();
              });
            }
          }
        ];
      }

      case 10:
        return [
          {
            before: () => {
              window.rsArenaOnboarding?.deactivate?.();
              closeOpenDialogs();
            },
            selectors: ['.nav-link[data-route="handbook"]', '.mobile-link[data-route="handbook"]'],
            title: "Mở Sổ tay khám phá",
            desc: "Bấm mục Khám phá trên thanh điều hướng để bước vào Sổ tay khám phá vừa mở khóa ở cấp 10.",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "openedHandbookNav",
            lockHint: "Hãy bấm mục Khám phá trên thanh điều hướng.",
            advanceDelay: 380,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                helper.unlock("openedHandbookNav");
                helper.advance();
              }, { capture: true, once: true });
            }
          },
          {
            before: async () => {
              window.go?.("handbook");
              await window.loadHandbookState?.(true);
              await waitForVisible(["#handbook", "#hbStreakCalendarBody"], 1800);
              window.scrollTo({ top: 0, behavior: "instant" });
            },
            selectors: [],
            fullPageLock: true,
            title: "Sổ tay khám phá",
            desc: "Sổ tay khám phá là nơi quy tụ lịch năng động, nhiệm vụ năng lượng hằng ngày, túi vật phẩm và rương kho báu của bạn.",
            mascot: MASCOT_GUIDE
          },
          {
            before: async () => {
              await waitForVisible(["#hbStreakCalendarBody"], 1500);
            },
            selectors: ["#hbStreakCalendarBody"],
            title: "Lịch năng động",
            desc: "Lịch năng động theo dõi những ngày bạn thắp sáng chuỗi học tập và các mốc nhận thưởng năng động trong tháng.",
            mascot: MASCOT_GUIDE
          },
          {
            before: async () => {
              await waitForVisible(["#hbTasksBody"], 1500);
            },
            selectors: ["#hbTasksBody"],
            title: "Năng lượng mỗi ngày",
            desc: "Hoàn thành các hoạt động học thuật hằng ngày để tích lũy năng lượng, nhận XP, RP và chìa khóa mở rương.",
            mascot: MASCOT_CAT
          },
          {
            before: async () => {
              try {
                await apiPost({ action: "grant_keys" });
              } catch (e) {}
              await window.loadHandbookState?.(true);
              await waitForVisible(["#hbLimitedBannerCard"], 1600);
            },
            selectors: ["#hbLimitedBannerCard"],
            title: "Quà mở thưởng Tân binh",
            desc: "Bạn vừa nhận 10 chìa khóa và 2 vé hộp thường vào ví! Bấm banner Mở thưởng để vào Rương báu và mở quà tốt nghiệp Tân binh.",
            mascot: MASCOT_GUIDE,
            onAttach: (target, _ctx, helper) => {
              helper.listen(target, "click", () => {
                setTimeout(() => {
                  if (active && active.stage === 10 && active.stepIdx === 4) {
                    renderStep(5);
                  }
                }, 120);
              });
            }
          },
          {
            before: async () => {
              const chestBtn = document.getElementById("hbOpenChestX10Btn");
              const isBtnVisible = chestBtn && chestBtn.getBoundingClientRect().width > 0;
              if (!isBtnVisible && typeof window.hbOpenLimitedModal === "function") {
                const targetTab = (typeof window.hbState !== "undefined" && window.hbState?.data?.rotatingChest?.isVisible)
                  ? "chest_rot"
                  : "chest";
                await window.hbOpenLimitedModal(targetTab);
                if (!document.getElementById("hbOpenChestX10Btn")) {
                  await window.hbOpenLimitedModal("chest");
                }
              }
              await waitForVisible(["#hbOpenChestX10Btn", ".hb-lim-pull-btn.is-x10"], 2000);
            },
            selectors: ["#hbOpenChestX10Btn", ".hb-lim-pull-btn.is-x10"],
            title: "Mở rương ×10",
            desc: "Bấm nút Mở ×10 đang sáng, sau đó chạm liên tiếp vào rương kho báu để nhận trọn bộ quà tốt nghiệp Tân binh!",
            mascot: MASCOT_GUIDE,
            hideNext: true,
            lockUntilFlag: "openedRookieX10",
            lockHint: "Hãy bấm nút Mở ×10 để mở rương quà Tân binh.",
            onAttach: (target, _ctx, helper) => {
              const onChestClosed = (ev) => {
                if (!active || active.stage !== 10) return;
                if (ev?.detail?.opened) {
                  window.removeEventListener("rs:chest-modal-closed", onChestClosed);
                  helper.unlock("openedRookieX10");
                  window.go?.("handbook");
                  if (root) root.hidden = false;
                  renderStep(6);
                } else {
                  window.removeEventListener("rs:chest-modal-closed", onChestClosed);
                  if (root) root.hidden = false;
                  renderStep(5);
                }
              };
              window.addEventListener("rs:chest-modal-closed", onChestClosed);
              active.cleanups.push(() => window.removeEventListener("rs:chest-modal-closed", onChestClosed));

              const host = document.getElementById("limitedPage") || document;
              helper.listen(host, "click", (e) => {
                if (!e.target.closest?.("#hbOpenChestX10Btn, .hb-lim-pull-btn.is-x10")) return;
                if (root) {
                  try { if (root.matches?.(":popover-open")) root.hidePopover?.(); } catch (err) {}
                  root.hidden = true;
                }
              }, { capture: true });
            }
          },
          {
            before: async () => {
              await window.loadHandbookState?.(true);
            },
            selectors: [],
            fullPageLock: true,
            title: "Chúc mừng tốt nghiệp Tân binh",
            desc: "Bạn đã hoàn thành toàn bộ hành trình hướng dẫn! Đừng quên sử dụng 2 vé hộp thường đã tặng tại mục Hộp mù Thường trong trang Mở thưởng nhé.",
            mascot: MASCOT_GUIDE,
            hideNext: false
          }
        ];

      default:
        return [];
    }
  }

  function startStage(stage = 1) {
    try { localStorage.setItem("re_search_xmas_lag_dismissed", String(Date.now())); } catch (e) {}
    closeOpenDialogs();
    const s = Math.max(1, Math.min(10, Number(stage) || 1));
    if (s !== 9) window.rsArenaOnboarding?.deactivate?.();
    active = {
      stage: s,
      stepIdx: 0,
      steps: buildStageSteps(s),
      flags: {},
      cleanups: []
    };
    renderStep(0);
  }

  function showWelcome(user, onboarding) {
    if (onboarding?.done) return;
    currentOnboarding = onboarding || currentOnboarding;
    const name = String(user?.displayName || window.session?.displayName || "").trim();

    if (!welcomeEl) {
      welcomeEl = document.createElement("dialog");
      welcomeEl.id = "rsWelcomeChoiceDialog";
      welcomeEl.className = "rs-welcome-dialog";
      welcomeEl.setAttribute("aria-labelledby", "rsWelcomeChoiceTitle");
      welcomeEl.innerHTML = `
        <div class="rs-welcome-card rs-welcome-choice-card">
          <h2 id="rsWelcomeChoiceTitle">Chào mừng đến với RE:SEARCH</h2>
          <p id="rsWelcomeChoiceDesc"></p>
          <div class="rs-welcome-choices">
            <button type="button" class="rs-choice-card is-rookie" id="rsChoiceRookieBtn">
              <img src="${MASCOT_GUIDE}" alt="Tân binh" />
              <strong>Mình là Tân binh</strong>
              <span>Hướng dẫn từng bước từ cấp 1 đến cấp 10</span>
            </button>
            <button type="button" class="rs-choice-card is-explore" id="rsChoiceSkipBtn">
              <img src="${MASCOT_CAT}" alt="Tự khám phá" />
              <strong>Mình muốn tự khám phá</strong>
              <span>Bỏ qua hướng dẫn và lên thẳng cấp 10</span>
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(welcomeEl);

      welcomeEl.querySelector("#rsChoiceRookieBtn")?.addEventListener("click", async () => {
        welcomeEl.close();
        try {
          const res = await apiPost({ action: "choose_rookie" });
          if (res?.onboarding) currentOnboarding = res.onboarding;
          if (res?.progression) window.rsJourney?.update?.(res);
        } catch (e) {}
        startStage(currentOnboarding?.stage || 1);
      });
      welcomeEl.querySelector("#rsChoiceSkipBtn")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        try {
          const res = await apiPost({ action: "skip" });
          if (res?.onboarding) currentOnboarding = res.onboarding;
          if (res?.progression) window.rsJourney?.update?.(res);
          welcomeEl.close();
          window.loadHandbookState?.(true);
          window.toast?.("Chào mừng bạn! Toàn bộ tính năng và cấp 10 đã mở khóa.");
        } catch (err) {
          btn.disabled = false;
          window.toast?.(err.message || "Không thể bỏ qua hướng dẫn.");
        }
      });
    }

    const desc = welcomeEl.querySelector("#rsWelcomeChoiceDesc");
    if (desc) {
      desc.textContent = name
        ? `Chào ${name}, bạn muốn bắt đầu hành trình theo cách nào?`
        : "Bạn muốn bắt đầu hành trình theo cách nào?";
    }
    if (!welcomeEl.open) welcomeEl.showModal();
  }

  window.rsOnboardingTour = {
    showWelcome,
    startStage,
    stop,
    setState: (ob) => { currentOnboarding = ob; },
    getStage: () => currentOnboarding?.stage || 1,
    isDone: () => Boolean(currentOnboarding?.done)
  };
})();
