// Sự kiện Giáng sinh 2026 (Cây thông 3D) — đã tách khỏi server.js để gọn lõi và dễ tái sử dụng/nâng cấp.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function isValidTreeImageMagic(ext, buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return false;
  if (ext === "webp") {
    return buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  }
  if (ext === "png") {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

function decodeTreeImageDataUrl(dataUrl, maxBytes) {
  const m = typeof dataUrl === "string" && dataUrl.match(/^data:image\/(webp|png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/i);
  if (!m) return null;
  const rawMime = m[1].toLowerCase();
  const ext = rawMime === "webp" ? "webp" : (rawMime === "png" ? "png" : "jpg");
  const buf = Buffer.from(m[2], "base64");
  if (!buf.length || buf.length > maxBytes || !isValidTreeImageMagic(ext, buf)) {
    return null;
  }
  return { ext, buf };
}

async function handleChristmas2026Routes(ctx) {
  const {
    request,
    response,
    method,
    pathName,
    db,
    json,
    error,
    readJSON,
    sessionFrom,
    requireUser,
    requireCsrf,
    DATABASE_DIR,
    TREE_PHOTO_PATH,
    mediaInfo,
    uploadStorage,
    discardStoredUploads,
    isChristmas2026Window,
    CHRISTMAS_2026_EXPIRES_AT,
    calculateUserStreak,
    getAvatarEmoji,
  } = ctx;

  const TREE_STREAK_TIER_REQUIREMENTS = [0, 3, 7, 14, 30, 50];

  const TREE_POLAROID_FRAMES = new Map([
    ["classic", { frameColor: "#FFFAF0", accentColor: "#F0E68C", gradientStops: null, minTier: 0 }],
    ["warm_gold", { frameColor: "#FEF3C7", accentColor: "#F59E0B", gradientStops: null, minTier: 0 }],
    ["blush", { frameColor: "#FFE4E6", accentColor: "#FB7185", gradientStops: null, minTier: 0 }],
    ["lavender", { frameColor: "#EDE9FE", accentColor: "#A78BFA", gradientStops: null, minTier: 0 }],
    ["mint", { frameColor: "#DCFCE7", accentColor: "#34D399", gradientStops: null, minTier: 0 }],
    ["grad_frost_sky", { frameColor: "#DBEAFE", accentColor: "#0284C7", gradientStops: ["#EFF6FF", "#BAE6FD", "#60A5FA"], minTier: 1 }],
    ["grad_champagne_gold", { frameColor: "#FEF08A", accentColor: "#D97706", gradientStops: ["#FFFBEB", "#FDE047", "#F59E0B"], minTier: 2 }],
    ["grad_aurora_borealis", { frameColor: "#A7F3D0", accentColor: "#7C3AED", gradientStops: ["#34D399", "#38BDF8", "#A855F7"], minTier: 3 }],
    ["grad_crimson_velvet", { frameColor: "#FECDD3", accentColor: "#BE123C", gradientStops: ["#FFE4E6", "#FB7185", "#9F1239"], minTier: 4 }],
    ["grad_mythic_prism", { frameColor: "#F5D0FE", accentColor: "#EC4899", gradientStops: ["#F43F5E", "#F59E0B", "#10B981", "#3B82F6", "#A855F7"], minTier: 5 }]
  ]);

  const TREE_CARD_TEMPLATES = new Map([
    ["card_sparkle", { label: "Lấp lánh", frameColor: "#FFFFFF", accentColor: "#D97706", maxChars: 340, minTier: 0 }],
    ["card_gift", { label: "Món quà Giáng sinh", frameColor: "#FFFFFF", accentColor: "#15803D", maxChars: 300, minTier: 0 }],
    ["card_ribbon", { label: "Nơ nhỏ nhắn", frameColor: "#FFFFFF", accentColor: "#B91C1C", maxChars: 210, minTier: 0 }],
    ["card_snowglobe", { label: "Quả cầu tuyết", frameColor: "#FFFFFF", accentColor: "#0284C7", maxChars: 300, minTier: 0 }],
    ["card_santa_letter", { label: "Thư gửi Ông già Noel", frameColor: "#FFFFFF", accentColor: "#DC2626", maxChars: 340, minTier: 0 }],
    ["card_reindeer", { label: "Tuần lộc", frameColor: "#FFFFFF", accentColor: "#15803D", maxChars: 340, minTier: 0 }]
  ]);

  const LEGACY_CARD_TEMPLATE_MAP = {
    card_lights: "card_sparkle",
    card_envelope: "card_gift",
    card_midnight_gold: "card_ribbon"
  };

  function normalizeCardTemplateKey(style) {
    if (TREE_CARD_TEMPLATES.has(style)) return style;
    return LEGACY_CARD_TEMPLATE_MAP[style] || "card_sparkle";
  }

  const TREE_CARD_FINISHES = new Map([
    ["pastel_white", { label: "Trắng tinh khôi", bgColor: "#FFFFFF", gradientStops: null, minTier: 0 }],
    ["pastel_green", { label: "Xanh lá pastel", bgColor: "#DCFCE7", gradientStops: null, minTier: 0 }],
    ["pastel_cream", { label: "Kem vani", bgColor: "#FEF9E7", gradientStops: null, minTier: 0 }],
    ["pastel_pink", { label: "Hồng phấn", bgColor: "#FFE4E6", gradientStops: null, minTier: 0 }],
    ["pastel_sky", { label: "Xanh băng", bgColor: "#E0F2FE", gradientStops: null, minTier: 0 }],
    ["pastel_lavender", { label: "Tím oải hương", bgColor: "#F3E8FF", gradientStops: null, minTier: 0 }],
    ["grad_frost_sky", { label: "Băng Lam", bgColor: "#E0F2FE", gradientStops: ["#E0F2FE", "#DBEAFE", "#F3E8FF"], minTier: 1 }],
    ["grad_champagne_gold", { label: "Ánh Kim", bgColor: "#FEF9C3", gradientStops: ["#FFFBEB", "#FEF3C7", "#FDE68A"], minTier: 2 }],
    ["grad_aurora_borealis", { label: "Cực Quang", bgColor: "#D1FAE5", gradientStops: ["#D1FAE5", "#CCFBF1", "#E0F2FE"], minTier: 3 }],
    ["grad_crimson_velvet", { label: "Hồng Ngọc", bgColor: "#FFE4E6", gradientStops: ["#FFE4E6", "#FECDD3", "#FEF3C7"], minTier: 4 }],
    ["grad_mythic_prism", { label: "Đa sắc", bgColor: "#F3E8FF", gradientStops: ["#F3E8FF", "#FFE4E6", "#DCFCE7"], minTier: 5 }]
  ]);

  function normalizeCardFinishKey(finish) {
    if (TREE_CARD_FINISHES.has(finish)) return finish;
    if (finish === "classic" || !finish) return "pastel_white";
    return "pastel_white";
  }

  function xmasTodayDateVN() {
    return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  }

  const TREE_GIFT_STYLES = new Map([
    ["gift_red", { frameColor: "#D32F2F", accentColor: "#FFD700", gradientStops: null, minTier: 0 }],
    ["gift_blue", { frameColor: "#1976D2", accentColor: "#FFD700", gradientStops: null, minTier: 0 }],
    ["gift_gold", { frameColor: "#D97706", accentColor: "#D32F2F", gradientStops: null, minTier: 0 }],
    ["gift_emerald", { frameColor: "#15803D", accentColor: "#FFFBEB", gradientStops: null, minTier: 0 }],
    ["gift_grad_glacier", { frameColor: "#2563EB", accentColor: "#E0F2FE", gradientStops: ["#0EA5E9", "#2563EB", "#93C5FD"], minTier: 1 }],
    ["gift_grad_sunset_gold", { frameColor: "#EA580C", accentColor: "#991B1B", gradientStops: ["#FDE047", "#F59E0B", "#EA580C"], minTier: 2 }],
    ["gift_grad_aurora", { frameColor: "#06B6D4", accentColor: "#FEF08A", gradientStops: ["#10B981", "#06B6D4", "#8B5CF6"], minTier: 3 }],
    ["gift_grad_royal_ruby", { frameColor: "#DC2626", accentColor: "#FDE68A", gradientStops: ["#9F1239", "#DC2626", "#F43F5E"], minTier: 4 }],
    ["gift_grad_prism", { frameColor: "#8B5CF6", accentColor: "#FFFFFF", gradientStops: ["#EC4899", "#8B5CF6", "#3B82F6", "#10B981", "#F59E0B"], minTier: 5 }]
  ]);

  const TREE_ACCESSORY_STYLES = new Map([
    ["bauble_ruby", { frameColor: "#DC2626", accentColor: "#FEE2E2", gradientStops: null, minTier: 0 }],
    ["bauble_gold", { frameColor: "#F59E0B", accentColor: "#FEF3C7", gradientStops: null, minTier: 0 }],
    ["bauble_sapphire", { frameColor: "#2563EB", accentColor: "#DBEAFE", gradientStops: null, minTier: 0 }],
    ["bauble_emerald", { frameColor: "#10B981", accentColor: "#D1FAE5", gradientStops: null, minTier: 0 }],
    ["fairy_garland", { frameColor: "#FFD54F", accentColor: "#38BDF8", gradientStops: null, minTier: 0 }],
    ["bauble_grad_ice", { frameColor: "#38BDF8", accentColor: "#1D4ED8", gradientStops: ["#E0F2FE", "#38BDF8", "#1D4ED8"], minTier: 1 }],
    ["star_grad_gold", { frameColor: "#FBBF24", accentColor: "#D97706", gradientStops: ["#FEF9C3", "#FBBF24", "#D97706"], minTier: 2 }],
    ["bauble_grad_aurora", { frameColor: "#34D399", accentColor: "#A855F7", gradientStops: ["#34D399", "#38BDF8", "#A855F7"], minTier: 3 }],
    ["ribbon_grad_velvet", { frameColor: "#E11D48", accentColor: "#FBBF24", gradientStops: ["#F43F5E", "#BE123C", "#FBBF24"], minTier: 4 }],
    ["prism_multi_garland", { frameColor: "#EC4899", accentColor: "#38BDF8", gradientStops: ["#F43F5E", "#F59E0B", "#10B981", "#38BDF8", "#C084FC"], minTier: 5 }]
  ]);

  const decorationsClosed = () => Date.now() >= Date.parse("2026-12-25T00:00:00+07:00");
  const CHRISTMAS_2026_REVEAL_AT = "2026-12-24T20:00:00+07:00";
  const CHRISTMAS_2026_REVEAL_MS = Date.parse(CHRISTMAS_2026_REVEAL_AT);
  const CHRISTMAS_LOCKED_NOTICE = "Chờ tới Giáng sinh để mở quà nhé!";

  const TREE_PHOTO_PRESETS = new Set([
    "preset:aurora",
    "preset:fireplace",
    "preset:snowman",
    "preset:starlight",
    "preset:cabin",
    "preset:study_night"
  ]);

  function resolveOrnamentGradientStops(slotKind, itemStyle, itemFinish) {
    if (slotKind === "polaroid") {
      return (TREE_POLAROID_FRAMES.get(itemStyle) || {}).gradientStops || null;
    }
    if (slotKind === "card") {
      const fin = TREE_CARD_FINISHES.get(normalizeCardFinishKey(itemFinish));
      return (fin && fin.gradientStops) || null;
    }
    if (slotKind === "gift") {
      return (TREE_GIFT_STYLES.get(itemStyle) || {}).gradientStops || null;
    }
    if (slotKind === "accessory") {
      return (TREE_ACCESSORY_STYLES.get(itemStyle) || {}).gradientStops || null;
    }
    return null;
  }

  function buildChristmasTreeLikesLeaderboard(viewer, preloadedRows = null, preloadedLikesCountMap = null) {
    const rows = preloadedRows || db.prepare(`
      SELECT o.id, o.user_id, u.display_name, u.avatar, u.role, u.cover_image, u.namecard_frame
      FROM christmas_tree_ornaments o
      JOIN users u ON u.id = o.user_id
    `).all();
    let likesCountMap = preloadedLikesCountMap;
    if (!likesCountMap) {
      likesCountMap = new Map();
      db.prepare("SELECT ornament_id, COUNT(*) AS cnt FROM christmas_tree_likes GROUP BY ornament_id").all().forEach((lr) => {
        likesCountMap.set(Number(lr.ornament_id), Number(lr.cnt || 0));
      });
    }
    const userLastLikedMap = new Map();
    db.prepare(`
      SELECT o.user_id AS userId, MAX(l.created_at) AS lastLikedAt
      FROM christmas_tree_likes l
      JOIN christmas_tree_ornaments o ON o.id = l.ornament_id
      GROUP BY o.user_id
    `).all().forEach((lr) => {
      userLastLikedMap.set(Number(lr.userId), lr.lastLikedAt || "");
    });

    const perUserMap = new Map();
    for (const r of rows) {
      const uid = Number(r.user_id);
      if (!uid || uid === 89) continue;
      let agg = perUserMap.get(uid);
      if (!agg) {
        agg = {
          userId: uid,
          displayName: r.display_name || "Thành viên",
          avatar: r.avatar || getAvatarEmoji(r.display_name || "R"),
          initials: r.avatar || getAvatarEmoji(r.display_name || "R"),
          role: r.role || "student",
          coverImage: r.cover_image || "default",
          namecardFrame: (r.namecard_frame && r.namecard_frame !== "default") ? r.namecard_frame : "none",
          likesCount: 0,
          ornamentCount: 0,
          lastLikedAt: userLastLikedMap.get(uid) || ""
        };
        perUserMap.set(uid, agg);
      }
      agg.ornamentCount += 1;
      agg.likesCount += (likesCountMap.get(Number(r.id)) || 0);
    }

    const todayDate = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
    const sorted = Array.from(perUserMap.values())
      .filter((entry) => entry.likesCount > 0)
      .sort((a, b) => (
        b.likesCount - a.likesCount ||
        String(a.lastLikedAt).localeCompare(String(b.lastLikedAt)) ||
        a.userId - b.userId
      ));

    const ranked = sorted.map((entry, idx) => {
      const streakInfo = calculateUserStreak(entry.userId, todayDate);
      return {
        rank: idx + 1,
        userId: entry.userId,
        displayName: entry.displayName,
        avatar: entry.avatar,
        initials: entry.initials,
        role: entry.role,
        coverImage: entry.coverImage,
        namecardFrame: entry.namecardFrame,
        streakTier: Number(streakInfo?.streakTier || 0),
        likesCount: entry.likesCount,
        score: entry.likesCount,
        ornamentCount: entry.ornamentCount,
        isCurrentUser: Boolean(viewer && Number(viewer.id) === entry.userId)
      };
    });

    return {
      top10: ranked.slice(0, 10),
      totalRanked: ranked.length,
      currentUserEntry: viewer ? (ranked.find((e) => e.userId === Number(viewer.id)) || null) : null
    };
  }

  function buildChristmasTreePayload(viewer) {
    const rows = db.prepare(`
      SELECT o.*, u.display_name, u.avatar, u.role, u.cover_image, u.namecard_frame
      FROM christmas_tree_ornaments o
      JOIN users u ON u.id = o.user_id
      ORDER BY o.updated_at DESC, o.id DESC
    `).all();
    const likesCountMap = new Map();
    db.prepare("SELECT ornament_id, COUNT(*) AS cnt FROM christmas_tree_likes GROUP BY ornament_id").all().forEach((lr) => {
      likesCountMap.set(Number(lr.ornament_id), Number(lr.cnt || 0));
    });
    const viewerLikedSet = new Set();
    if (viewer && viewer.id) {
      db.prepare("SELECT ornament_id FROM christmas_tree_likes WHERE from_user_id = ?").all(viewer.id).forEach((lr) => {
        viewerLikedSet.add(Number(lr.ornament_id));
      });
    }

    const isAdmin = Boolean(viewer && viewer.role === "admin");
    const isRevealed = Date.now() >= CHRISTMAS_2026_REVEAL_MS;
    const viewerStreakInfo = viewer && viewer.id ? calculateUserStreak(viewer.id) : null;

    const items = rows.map((r) => {
      const slotKind = (r.slot_kind === "accessory" && String(r.item_style || "").startsWith("gift_"))
        ? "gift"
        : r.slot_kind;
      const isSelf = Boolean(viewer && r.user_id === viewer.id);
      const isAccessory = slotKind === "accessory";
      const isSealed = isAccessory ? false : Boolean(Number(r.is_sealed));
      const isMysteryLocked = !isAccessory && isSealed && !isRevealed;
      const normStyle = slotKind === "card" ? normalizeCardTemplateKey(r.item_style) : r.item_style;
      const normFinish = slotKind === "card" ? normalizeCardFinishKey(r.item_finish) : (r.item_finish || "");
      const gradientStops = resolveOrnamentGradientStops(slotKind, normStyle, normFinish);
      const cardFinishSpec = slotKind === "card" ? TREE_CARD_FINISHES.get(normFinish) : null;
      const resolvedFrameColor = (cardFinishSpec && cardFinishSpec.bgColor) ? cardFinishSpec.bgColor : (r.frame_color || "#FFFAF0");

      const item = {
        id: r.id,
        userId: r.user_id,
        authorName: r.display_name || "Thành viên",
        authorAvatar: r.avatar || getAvatarEmoji(r.display_name || "R"),
        authorRole: r.role || "student",
        slotKind,
        itemStyle: normStyle,
        itemFinish: normFinish,
        gradientStops,
        message: (isAccessory || isMysteryLocked) ? "" : (r.message || ""),
        photoData: (isAccessory || slotKind !== "polaroid" || isMysteryLocked) ? "" : (r.photo_data || ""),
        photoFullData: (isAccessory || slotKind !== "polaroid" || isMysteryLocked) ? "" : (r.photo_full_data || r.photo_data || ""),
        cardName: (slotKind === "card" && !isMysteryLocked) ? (r.card_name || r.display_name || "Thành viên") : "",
        frameColor: resolvedFrameColor,
        accentColor: r.accent_color || "#FFD700",
        posU: Number(r.pos_u),
        posAngle: Number(r.pos_angle),
        isSealed,
        isMysteryLocked,
        revealAt: CHRISTMAS_2026_REVEAL_AT,
        lockedNotice: isMysteryLocked ? CHRISTMAS_LOCKED_NOTICE : "",
        likesCount: likesCountMap.get(Number(r.id)) || 0,
        hasLiked: viewerLikedSet.has(Number(r.id)),
        createdAt: (r.created_at || "").replace(" ", "T") + "Z",
        updatedAt: (r.updated_at || "").replace(" ", "T") + "Z",
        isSelf,
        canDelete: Boolean(viewer && (isAdmin || (!decorationsClosed() && r.user_id === viewer.id)))
      };
      if (isSelf && isMysteryLocked) {
        item.ownerDraft = {
          message: r.message || "",
          photoData: r.photo_data || "",
          photoFullData: r.photo_full_data || r.photo_data || "",
          cardName: r.card_name || r.display_name || "",
          itemFinish: normFinish,
          isSealed: true
        };
      }
      return item;
    });
    const uniqueUsers = new Set(items.map((x) => x.userId));
    return {
      active: isChristmas2026Window(),
      decorationsClosed: decorationsClosed(),
      expiresAt: CHRISTMAS_2026_EXPIRES_AT,
      revealAt: CHRISTMAS_2026_REVEAL_AT,
      revealAtMs: CHRISTMAS_2026_REVEAL_MS,
      isMysteryRevealed: isRevealed,
      lockedNotice: CHRISTMAS_LOCKED_NOTICE,
      viewerAccess: viewerStreakInfo ? {
        streak: Number(viewerStreakInfo.streak || 0),
        streakTier: Number(viewerStreakInfo.streakTier || 0),
        canUploadPhoto: Number(viewerStreakInfo.streak || 0) >= 3
      } : null,
      stats: {
        totalItems: items.length,
        contributors: uniqueUsers.size,
        polaroids: items.filter((x) => x.slotKind === "polaroid").length,
        cards: items.filter((x) => x.slotKind === "card").length,
        gifts: items.filter((x) => x.slotKind === "gift").length,
        accessories: items.filter((x) => x.slotKind === "accessory").length
      },
      likesLeaderboard: buildChristmasTreeLikesLeaderboard(viewer, rows, likesCountMap),
      items
    };
  }

  function pickChristmasTreeSpot(slotKind, itemStyle, existingRows) {
    const isBaseGift = slotKind === "gift";
    const minU = isBaseGift ? 0.015 : (slotKind === "polaroid" ? 0.25 : (slotKind === "card" ? 0.23 : 0.20));
    const maxU = isBaseGift ? 0.115 : (slotKind === "polaroid" ? 0.78 : (slotKind === "card" ? 0.80 : 0.87));
    let bestU = minU + Math.random() * (maxU - minU);
    let bestAngle = Math.random() * Math.PI * 2;
    let bestScore = -1;
    for (let k = 0; k < 28; k++) {
      const candU = minU + Math.random() * (maxU - minU);
      const candA = Math.random() * Math.PI * 2;
      let minDist = 99;
      for (const r of existingRows) {
        const du = candU - Number(r.pos_u);
        let da = Math.abs(candA - Number(r.pos_angle));
        if (da > Math.PI) da = Math.PI * 2 - da;
        const d = Math.hypot(du * 1.8, da * 0.45);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestScore) {
        bestScore = minDist;
        bestU = candU;
        bestAngle = candA;
      }
    }
    return { posU: Number(bestU.toFixed(4)), posAngle: Number(bestAngle.toFixed(4)) };
  }

  const TREE_PHOTO_DIR = path.join(DATABASE_DIR, "tree-photos");
  const TREE_PHOTO_URL_PREFIX = "/api/christmas-tree/photos/";


  async function writeTreePhotoFile(userId, suffix, ext, buf, pending) {
    const token = crypto.randomBytes(12).toString("hex");
    const filename = `u${Number(userId)}_${token}_${suffix}.${ext}`;
    const url = `${TREE_PHOTO_URL_PREFIX}${filename}`;
    if (uploadStorage) {
      pending.push(url);
      await uploadStorage.write(url, buf);
    } else {
      fs.mkdirSync(TREE_PHOTO_DIR, { recursive: true });
      fs.writeFileSync(path.join(TREE_PHOTO_DIR, filename), buf);
    }
    return url;
  }

  async function cleanupOrphanedTreePhotoUrls(urls) {
    if (!Array.isArray(urls)) return;
    const seen = new Set();
    for (const url of urls) {
      if (typeof url !== "string" || !url.startsWith(TREE_PHOTO_URL_PREFIX) || seen.has(url)) continue;
      seen.add(url);
      const basename = url.slice(TREE_PHOTO_URL_PREFIX.length);
      if (!/^[a-zA-Z0-9_-]+\.(webp|png|jpe?g)$/.test(basename)) continue;
      const inUse = db.prepare("SELECT 1 FROM christmas_tree_ornaments WHERE photo_data = ? OR photo_full_data = ? LIMIT 1").get(url, url);
      if (inUse) continue;
      if (uploadStorage) await discardStoredUploads([url]);
      try {
        const target = path.join(TREE_PHOTO_DIR, basename);
        if (fs.existsSync(target)) fs.unlinkSync(target);
      } catch { }
    }
  }

  const treePhotoServeMatch = TREE_PHOTO_PATH.exec(pathName);
  if (method === "GET" && treePhotoServeMatch) {
    const filename = treePhotoServeMatch[1];
    const filePath = path.join(TREE_PHOTO_DIR, filename);
    try {
      const referenced = uploadStorage && db.prepare("SELECT 1 FROM christmas_tree_ornaments WHERE photo_data = ? OR photo_full_data = ? LIMIT 1").get(pathName, pathName);
      const stored = referenced && await uploadStorage.read(pathName);
      const data = stored || (fs.existsSync(filePath) && fs.readFileSync(filePath));
      if (!data) return error(response, 404, "Không tìm thấy ảnh Polaroid.");
      response.writeHead(200, {
        "Content-Type": mediaInfo(pathName).contentType,
        "Content-Length": data.length,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff"
      });
      response.end(data);
    } catch {
      return error(response, 500, "Không thể đọc ảnh Polaroid.");
    }
    return;
  }

  if (method === "GET" && pathName === "/api/christmas-tree") {
    try {
      const viewer = sessionFrom(request);
      return json(response, 200, { ok: true, ...buildChristmasTreePayload(viewer) });
    } catch (e) {
      console.error("[Christmas Tree GET Error]", e);
      return error(response, 500, "Không thể tải cây thông cộng đồng.");
    }
  }

  if ((method === "PUT" || method === "POST") && pathName === "/api/christmas-tree") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!isChristmas2026Window() || decorationsClosed()) {
      return error(response, 403, "Sự kiện trang trí cây thông Giáng sinh 2026 đã kết thúc.");
    }

    const pendingPhotos = [];
    let savedPhotos = false;
    try {
      const body = await readJSON(request);
      if (decorationsClosed()) return error(response, 403, "Đã hết thời gian trang trí cây thông.");
      const VALID_SLOTS = new Set(["polaroid", "card", "gift", "accessory"]);
      const slotKind = VALID_SLOTS.has(body.slotKind) ? body.slotKind : "";
      if (!slotKind) {
        return error(response, 400, "Loại trang trí không hợp lệ.");
      }

      const userRows = db.prepare("SELECT * FROM christmas_tree_ornaments WHERE user_id = ?").all(user.id);
      const existing = userRows.find((r) => r.slot_kind === slotKind) || null;
      if (!existing && userRows.length >= 2) {
        return error(
          response,
          400,
          "Mỗi tài khoản chỉ được chọn treo tối đa 2 trong 4 loại (Polaroid, Thiệp, Hộp quà, Phụ kiện). Hãy gỡ bớt 1 món trước khi treo loại mới."
        );
      }

      const streakInfo = calculateUserStreak(user.id);
      const userStreak = Number(streakInfo.streak || 0);
      const userTier = Number(streakInfo.streakTier || 0);

      const rawStyle = typeof body.itemStyle === "string" ? body.itemStyle.trim() : "";
      const rawFinish = typeof body.itemFinish === "string" ? body.itemFinish.trim() : "pastel_white";
      const shufflePosition = Boolean(body.shufflePosition);
      const isRevealed = Date.now() >= CHRISTMAS_2026_REVEAL_MS;
      let isSealed = (!isRevealed && Boolean(body.isSealed)) ? 1 : 0;

      let frameColor = "#FFFAF0";
      let accentColor = "#FFD700";
      let itemFinish = "";
      let savedStyle = rawStyle;
      let message = "";
      let photoData = "";
      let photoFullData = "";
      let cardName = "";
      const cardYear = "";

      if (slotKind === "polaroid") {
        const styleSpec = TREE_POLAROID_FRAMES.get(rawStyle);
        if (!styleSpec) {
          return error(response, 400, "Kiểu khung Polaroid không hợp lệ.");
        }
        if (userTier < styleSpec.minTier) {
          const needDays = TREE_STREAK_TIER_REQUIREMENTS[styleSpec.minTier] || 3;
          return error(response, 403, `Kiểu khung gradient này yêu cầu chuỗi hoạt động từ ${needDays} ngày trở lên.`);
        }
        frameColor = styleSpec.frameColor;
        accentColor = styleSpec.accentColor;
        message = typeof body.message === "string" ? body.message.trim().slice(0, 140) : "";

        const rawPhoto = typeof body.photoData === "string" ? body.photoData.trim() : "";
        const rawPhotoFull = typeof body.photoFullData === "string" ? body.photoFullData.trim() : "";
        if (rawPhoto) {
          if (TREE_PHOTO_PRESETS.has(rawPhoto)) {
            photoData = rawPhoto;
            photoFullData = "";
          } else if (
            existing &&
            existing.slot_kind === "polaroid" &&
            rawPhoto === existing.photo_data &&
            (rawPhoto.startsWith(TREE_PHOTO_URL_PREFIX) || rawPhoto.startsWith("data:image/"))
          ) {
            photoData = existing.photo_data;
            photoFullData = existing.photo_full_data || existing.photo_data;
          } else if (rawPhoto.startsWith("data:image/")) {
            if (userStreak < 3) {
              return error(response, 403, "Cần đạt chuỗi hoạt động từ 3 ngày trở lên để tải ảnh kỷ niệm từ máy lên Polaroid.");
            }
            const decodedThumb = decodeTreeImageDataUrl(rawPhoto, rawPhotoFull ? 48 * 1024 : 180 * 1024);
            if (!decodedThumb) {
              return error(response, 400, "Ảnh Polaroid thu gọn không hợp lệ hoặc vượt quá dung lượng cho phép.");
            }
            if (rawPhotoFull && rawPhotoFull.startsWith("data:image/")) {
              const decodedFull = decodeTreeImageDataUrl(rawPhotoFull, 180 * 1024);
              if (!decodedFull) {
                return error(response, 400, "Ảnh Polaroid độ phân giải cao không hợp lệ hoặc vượt quá ~180KB.");
              }
              photoData = await writeTreePhotoFile(user.id, "t", decodedThumb.ext, decodedThumb.buf, pendingPhotos);
              photoFullData = await writeTreePhotoFile(user.id, "hd", decodedFull.ext, decodedFull.buf, pendingPhotos);
            } else {
              const url = await writeTreePhotoFile(user.id, "hd", decodedThumb.ext, decodedThumb.buf, pendingPhotos);
              photoData = url;
              photoFullData = url;
            }
          } else {
            return error(response, 400, "Định dạng ảnh Polaroid không hợp lệ (chỉ hỗ trợ PNG, JPG, WEBP).");
          }
        }
        if (!photoData) {
          return error(response, 400, "Hãy chọn ảnh minh họa hoặc tải ảnh kỷ niệm cho khung Polaroid.");
        }
      } else if (slotKind === "card") {
        const normStyle = TREE_CARD_TEMPLATES.has(rawStyle) ? rawStyle : LEGACY_CARD_TEMPLATE_MAP[rawStyle];
        const tplSpec = normStyle ? TREE_CARD_TEMPLATES.get(normStyle) : null;
        if (!tplSpec) {
          return error(response, 400, "Mẫu thiệp Giáng sinh không hợp lệ.");
        }
        const normFinish = normalizeCardFinishKey(rawFinish || "pastel_white");
        const finishSpec = TREE_CARD_FINISHES.get(normFinish);
        if (!finishSpec) {
          return error(response, 400, "Màu nền thiệp không hợp lệ.");
        }
        if (userTier < finishSpec.minTier) {
          const needDays = TREE_STREAK_TIER_REQUIREMENTS[finishSpec.minTier] || 3;
          return error(response, 403, `Màu nền thiệp gradient này yêu cầu chuỗi hoạt động từ ${needDays} ngày trở lên.`);
        }
        savedStyle = normStyle;
        itemFinish = normFinish;
        frameColor = finishSpec.bgColor || "#FFFFFF";
        accentColor = tplSpec.accentColor;
        cardName = (typeof body.cardName === "string" ? body.cardName.trim() : "").slice(0, 40) || (user.display_name || "Thành viên");
        const maxLen = tplSpec.maxChars || 300;
        message = typeof body.message === "string" ? body.message.trim().slice(0, maxLen) : "";
        if (message.length < 2) {
          return error(response, 400, "Hãy viết lời chúc trên tấm thiệp (ít nhất 2 ký tự).");
        }
      } else if (slotKind === "gift") {
        const giftSpec = TREE_GIFT_STYLES.get(rawStyle);
        if (!giftSpec) {
          return error(response, 400, "Kiểu hộp quà không hợp lệ.");
        }
        if (userTier < giftSpec.minTier) {
          const needDays = TREE_STREAK_TIER_REQUIREMENTS[giftSpec.minTier] || 3;
          return error(response, 403, `Kiểu hộp quà gradient này yêu cầu chuỗi hoạt động từ ${needDays} ngày trở lên.`);
        }
        frameColor = giftSpec.frameColor;
        accentColor = giftSpec.accentColor;
        message = typeof body.message === "string" ? body.message.trim().slice(0, 200) : "";
      } else {
        const accSpec = TREE_ACCESSORY_STYLES.get(rawStyle);
        if (!accSpec) {
          return error(response, 400, "Loại phụ kiện không hợp lệ.");
        }
        if (userTier < accSpec.minTier) {
          const needDays = TREE_STREAK_TIER_REQUIREMENTS[accSpec.minTier] || 3;
          return error(response, 403, `Phụ kiện đặc biệt này yêu cầu chuỗi hoạt động từ ${needDays} ngày trở lên.`);
        }
        frameColor = accSpec.frameColor;
        accentColor = accSpec.accentColor;
        message = "";
        isSealed = 0;
      }

      const others = db.prepare("SELECT pos_u, pos_angle FROM christmas_tree_ornaments WHERE slot_kind = ? AND user_id != ?").all(slotKind, user.id);

      let spot;
      if (existing && !shufflePosition) {
        spot = { posU: existing.pos_u, posAngle: existing.pos_angle };
      } else {
        spot = pickChristmasTreeSpot(slotKind, rawStyle, others);
      }

      if (pendingPhotos.length) {
        const latest = db.prepare("SELECT id, photo_data, photo_full_data FROM christmas_tree_ornaments WHERE user_id=? AND slot_kind=?").get(user.id, slotKind);
        if (latest?.id !== existing?.id || latest?.photo_data !== existing?.photo_data || latest?.photo_full_data !== existing?.photo_full_data) {
          await discardStoredUploads(pendingPhotos);
          return error(response, 409, "Ảnh đã được cập nhật ở phiên khác. Vui lòng thử lại.");
        }
      }

      db.prepare(`
        INSERT INTO christmas_tree_ornaments (
          user_id, slot_kind, item_style, item_finish, message, photo_data, photo_full_data, card_name, card_year,
          frame_color, accent_color, pos_u, pos_angle, is_sealed, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id, slot_kind) DO UPDATE SET
          item_style = excluded.item_style,
          item_finish = excluded.item_finish,
          message = excluded.message,
          photo_data = excluded.photo_data,
          photo_full_data = excluded.photo_full_data,
          card_name = excluded.card_name,
          card_year = excluded.card_year,
          frame_color = excluded.frame_color,
          accent_color = excluded.accent_color,
          pos_u = excluded.pos_u,
          pos_angle = excluded.pos_angle,
          is_sealed = excluded.is_sealed,
          updated_at = CURRENT_TIMESTAMP
      `).run(
        user.id,
        slotKind,
        savedStyle,
        itemFinish,
        message,
        photoData,
        photoFullData,
        cardName,
        cardYear,
        frameColor,
        accentColor,
        spot.posU,
        spot.posAngle,
        isSealed
      );

      savedPhotos = true;
      const todayVNTree = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
      if (!existing && todayVNTree <= "2026-12-24") {
        const oneTime = db.prepare("INSERT OR IGNORE INTO special_quest_events(user_id,event_key,reference_key) VALUES(?,?,?)")
          .run(user.id, "special_event:christmas_tree_2026", "first-decoration");
        if (oneTime.changes) {
          db.prepare("INSERT OR IGNORE INTO user_chest_wallet(user_id,keys_count) VALUES(?,0)").run(user.id);
          db.prepare("UPDATE user_chest_wallet SET keys_count=keys_count+9,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").run(user.id);
        }
      }

      if (existing) {
        const replaced = [];
        if (existing.photo_data && existing.photo_data !== photoData) replaced.push(existing.photo_data);
        if (existing.photo_full_data && existing.photo_full_data !== photoFullData) replaced.push(existing.photo_full_data);
        await cleanupOrphanedTreePhotoUrls(replaced);
      }

      return json(response, 200, {
        ok: true,
        message: existing ? "Đã cập nhật đồ trang trí trên cây thông!" : "Đã treo lên cây thông Giáng sinh chung!",
        ...buildChristmasTreePayload(user)
      });
    } catch (e) {
      if (!savedPhotos && pendingPhotos.length) await discardStoredUploads(pendingPhotos);
      if (e && e.message === "PAYLOAD_TOO_LARGE") {
        return error(response, 413, "Dữ liệu tải lên quá lớn.");
      }
      console.error("[Christmas Tree PUT Error]", e);
      return error(response, 500, "Không thể lưu đồ trang trí lên cây thông.");
    }
  }

  const treeLikeMatch = pathName.match(/^\/api\/christmas-tree\/(\d+)\/like$/);
  if (method === "POST" && treeLikeMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!isChristmas2026Window()) {
      return error(response, 403, "Sự kiện trang trí cây thông Giáng sinh 2026 đã kết thúc.");
    }
    const itemId = Number(treeLikeMatch[1]);
    const target = db.prepare("SELECT id, user_id FROM christmas_tree_ornaments WHERE id = ?").get(itemId);
    if (!target) return error(response, 404, "Không tìm thấy món trang trí.");
    if (target.user_id === user.id) {
      return error(response, 400, "Không thể tự thả tim trang trí của chính mình.");
    }
    const alreadyLiked = db.prepare("SELECT id FROM christmas_tree_likes WHERE ornament_id = ? AND from_user_id = ?").get(itemId, user.id);
    if (alreadyLiked) {
      return error(response, 400, "Bạn đã thả tim món trang trí này rồi.");
    }
    const todayVN = xmasTodayDateVN();
    const todayRow = db.prepare("SELECT COUNT(*) AS cnt FROM christmas_tree_likes WHERE from_user_id = ? AND liked_date = ?").get(user.id, todayVN);
    if (Number(todayRow?.cnt || 0) >= 5) {
      return error(response, 429, "Hôm nay bạn đã thả tim hết lượt rồi, hẹn ngày mai tiếp tục nhé!");
    }
    try {
      db.prepare("INSERT INTO christmas_tree_likes (ornament_id, from_user_id, liked_date) VALUES (?, ?, ?)").run(itemId, user.id, todayVN);
    } catch (e) {
      return error(response, 400, "Không thể thả tim món trang trí.");
    }
    const cntRow = db.prepare("SELECT COUNT(*) AS cnt FROM christmas_tree_likes WHERE ornament_id = ?").get(itemId);
    return json(response, 200, {
      ok: true,
      id: itemId,
      likesCount: Number(cntRow?.cnt || 0),
      hasLiked: true,
      likesLeaderboard: buildChristmasTreeLikesLeaderboard(user)
    });
  }

  const treeLikesListMatch = pathName.match(/^\/api\/christmas-tree\/(\d+)\/likes$/);
  if (method === "GET" && treeLikesListMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    const itemId = Number(treeLikesListMatch[1]);
    const target = db.prepare("SELECT id, user_id FROM christmas_tree_ornaments WHERE id = ?").get(itemId);
    if (!target) return error(response, 404, "Không tìm thấy món trang trí.");
    if (target.user_id !== user.id && user.role !== "admin") {
      return error(response, 403, "Chỉ chủ nhân món trang trí mới có thể xem danh sách này.");
    }
    const likes = db.prepare(`
      SELECT u.id AS userId, u.display_name AS displayName, u.avatar, u.role, l.created_at AS createdAt
      FROM christmas_tree_likes l
      JOIN users u ON u.id = l.from_user_id
      WHERE l.ornament_id = ?
      ORDER BY l.id DESC
    `).all(itemId).map((row) => ({
      ...row,
      createdAt: (row.createdAt || "").replace(" ", "T") + "Z"
    }));
    return json(response, 200, { ok: true, id: itemId, total: likes.length, likes });
  }

  const treeDeleteMatch = pathName.match(/^\/api\/christmas-tree\/(\d+)$/);
  if (method === "DELETE" && treeDeleteMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (user.role !== "admin") return error(response, 403, "Sự kiện trang trí cây thông Giáng sinh 2026 đã kết thúc.");
    const itemId = Number(treeDeleteMatch[1]);
    if (!itemId) return error(response, 400, "Mã vật trang trí không hợp lệ.");

    const existing = db.prepare("SELECT * FROM christmas_tree_ornaments WHERE id = ?").get(itemId);
    if (!existing) return error(response, 404, "Không tìm thấy vật trang trí.");

    const isAdmin = user.role === "admin";
    if (existing.user_id !== user.id && !isAdmin) {
      return error(response, 403, "Chỉ chủ nhân món quà và admin mới có quyền gỡ món quà của cá nhân đó.");
    }

    db.prepare("DELETE FROM christmas_tree_ornaments WHERE id = ?").run(itemId);
    await cleanupOrphanedTreePhotoUrls([existing.photo_data, existing.photo_full_data]);
    return json(response, 200, {
      ok: true,
      message: "Đã gỡ khỏi cây thông Giáng sinh.",
      ...buildChristmasTreePayload(user)
    });
  }

  return false;
}

module.exports = {
  handleChristmas2026Routes,
  isValidTreeImageMagic,
  decodeTreeImageDataUrl,
};
