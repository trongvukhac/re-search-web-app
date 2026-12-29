/* RE:SEARCH — Personal Library Studio, Backdrops, Bookmarks, Audio & Shelfie Exporter */
(function () {
  "use strict";

  const ASSETS = {
    bgCozyBrick: "/public/assets/bookshelf/bg_cozy_brick.jpg",
    coverDune: "/public/assets/bookshelf/cover_dune.jpg",
    coverBotanical: "/public/assets/bookshelf/cover_botanical.jpg",
    coverMidnightCafe: "/public/assets/bookshelf/cover_midnight_cafe.jpg",
    coverStarlight: "/public/assets/bookshelf/cover_starlight.jpg",
    mascotOwl: "/public/assets/bookshelf/mascot_owl.jpg"
  };

  const CURATED_COVERS = [
    { label: "Tiệm Sách Phố Mưa", url: ASSETS.coverMidnightCafe },
    { label: "Xứ Cát Hoàng Hôn", url: ASSETS.coverDune },
    { label: "Dương Xỉ Cổ Điển", url: ASSETS.coverBotanical },
    { label: "Chìa Khóa Ánh Sao", url: ASSETS.coverStarlight }
  ];

  const WALL_THEMES = [
    {
      id: "emerald-study",
      name: "Phòng Học RE:SEARCH",
      description: "Tường gỗ xanh rừng học thuật, phào cổ điển và ánh đèn đồng ấm",
      previewBg: "linear-gradient(145deg, #16382c 0%, #0d231b 60%, #091712 100%)",
      isLight: false
    },
    {
      id: "espresso-brick",
      name: "Tường Gạch Ánh Nến",
      description: "Gạch nung cổ điển phủ ánh đèn tường vàng dịu",
      previewBg: "linear-gradient(135deg, #432b1e 0%, #231610 100%)",
      isLight: false
    },
    {
      id: "rainy-window",
      name: "Cửa Sổ Mưa Đêm",
      description: "Khung kính nhìn ra phố đêm mờ sương cùng vệt mưa rơi nhẹ",
      previewBg: "linear-gradient(180deg, #172636 0%, #1e354a 55%, #101b27 100%)",
      isLight: false
    },
    {
      id: "morning-sunbeam",
      name: "Góc Đọc Ban Mai",
      description: "Tường kem giấy mỹ thuật đón vệt nắng sớm xuyên qua tán lá",
      previewBg: "linear-gradient(145deg, #f6f0e4 0%, #e7decb 100%)",
      isLight: true
    },
    {
      id: "fable-sky",
      name: "Bầu Trời Mây Vẽ",
      description: "Nền trời xanh dịu điểm mây bồng bềnh phong cách minh họa",
      previewBg: "linear-gradient(180deg, #275b87 0%, #4b86b4 100%)",
      isLight: false
    },
    {
      id: "sunset-glow",
      name: "Hoàng Hôn Thư Phòng",
      description: "Ánh chiều cam đào và hồng đất ấm áp qua vòm cửa lớn",
      previewBg: "linear-gradient(155deg, #8e4a64 0%, #c97252 52%, #5a2a27 100%)",
      isLight: false
    },
    {
      id: "starry-attic",
      name: "Gác Mái Tinh Tú",
      description: "Bầu trời đêm chàm thẫm điểm chòm sao và trăng lưỡi liềm",
      previewBg: "linear-gradient(180deg, #11182b 0%, #1d2847 60%, #0b101d 100%)",
      isLight: false
    },
    {
      id: "custom-photo",
      name: "Ảnh Nền Tự Chọn",
      description: "Tải ảnh nền cá nhân của bạn và tùy chỉnh độ mờ, ánh sáng",
      previewBg: "linear-gradient(135deg, #34495e 0%, #7f5539 50%, #1d352b 100%)",
      isLight: false
    }
  ];

  const WOOD_FINISHES = [
    { id: "oak-brass", name: "Gỗ sồi viền đồng" },
    { id: "walnut", name: "Gỗ óc chó trầm" },
    { id: "light-pine", name: "Gỗ thông Bắc Âu" },
    { id: "warm-cedar", name: "Gỗ tuyết tùng ấm" },
    { id: "white-birch", name: "Gỗ bạch dương kem" },
    { id: "mahogany-rose", name: "Gỗ gụ đỏ cổ điển" }
  ];

  const SHELF_TRIMS = [
    { id: "none", name: "Tối giản", description: "Giữ nguyên vân gỗ mộc tự nhiên" },
    { id: "fairy-lights", name: "Đèn đom đóm", description: "Dây đèn vàng ấm treo rủ lung linh dưới mép kệ" },
    { id: "ivy-vines", name: "Lá thường xuân", description: "Nhánh dây leo xanh mướt rủ mềm hai đầu kệ" },
    { id: "brass-rail", name: "Thanh chắn đồng", description: "Thanh đồng thau mảnh chạy dọc mặt kệ cổ điển" },
    { id: "lace-trim", name: "Diềm ren vintage", description: "Đường ren thêu kem thanh lịch dưới gờ gỗ" },
    { id: "bunting-flags", name: "Cờ vải học thuật", description: "Dây cờ tam giác tông màu trầm ấm" },
    { id: "star-garland", name: "Chuỗi sao đồng", description: "Dây sao ánh kim và hạt pha lê treo nhẹ dưới kệ" }
  ];

  const SPINE_SWATCHES = [
    "#194a3a", "#2d6a4f", "#8c5735", "#c97268",
    "#d16a3e", "#d9b882", "#6e7546", "#2e4057",
    "#5a6577", "#7c5c8a", "#9e3b3b", "#d9cfc6",
    "#3c322c", "#22252a"
  ];

  const ACCESSORY_CATALOG = [
    { type: "scholar_owl", width: 92, height: 125, label: "Cú học giả", category: "Học thuật", description: "Chú cú đeo kính đồng đậu trên cuốn sách bọc da" },
    { type: "hourglass", width: 71, height: 120, label: "Đồng hồ cát cổ", category: "Học thuật", description: "Khung gỗ óc chó & đồng thau cho giờ đọc sâu" },
    { type: "vintage_typewriter", width: 118, height: 95, label: "Máy đánh chữ xanh", category: "Học thuật", description: "Máy chữ cổ màu xanh rừng kẹp trang bản thảo" },
    { type: "vintage_globe", width: 82, height: 118, label: "Quả địa cầu cổ", category: "Học thuật", description: "Địa cầu giấy da xanh trầm trên đế gỗ đồng" },
    { type: "vintage_phone", width: 108, height: 79, label: "Điện thoại quay số", category: "Học thuật", description: "Điện thoại Bakelite cổ điển vòng số ánh kim" },
    { type: "weather_clock", width: 132, height: 87, label: "Đồng hồ bàn gỗ", category: "Học thuật", description: "Đồng hồ theo múi giờ đã chọn" },
    { type: "potted_palm", width: 101, height: 140, label: "Chậu cọ gốm mộc", category: "Thiên nhiên", description: "Chậu đất nung sọc rãnh cùng tán lá xanh sâu" },
    { type: "potted_succulent", width: 82, height: 73, label: "Chậu sen đá sứ", category: "Thiên nhiên", description: "Hoa sen đá đa lớp trong bát gốm chấm men" },
    { type: "flower_camellia", width: 108, height: 136, label: "Trà mi trắng", category: "Chậu hoa", description: "Trà mi trắng · Camellia japonica" },
    { type: "flower_narcissus", width: 75, height: 123, label: "Thủy tiên trắng", category: "Chậu hoa", description: "Thủy tiên trắng · Narcissus" },
    { type: "flower_african", width: 90, height: 111, label: "Cúc châu Phi hồng", category: "Chậu hoa", description: "Cúc châu Phi hồng · Osteospermum" },
    { type: "flower_callared", width: 85, height: 120, label: "Hoa rum đỏ", category: "Chậu hoa", description: "Hoa rum đỏ · Zantedeschia" },
    { type: "flower_bell", width: 92, height: 132, label: "Hoa chuông hồng", category: "Chậu hoa", description: "Hoa chuông hồng · Campanula" },
    { type: "flower_callagold", width: 85, height: 120, label: "Hoa rum vàng", category: "Chậu hoa", description: "Hoa rum vàng · Zantedeschia" },
    { type: "flower_dandelion", width: 86, height: 106, label: "Bồ công anh", category: "Chậu hoa", description: "Bồ công anh · Taraxacum" },
    { type: "flower_callapurple", width: 85, height: 120, label: "Hoa rum tím", category: "Chậu hoa", description: "Hoa rum tím · Zantedeschia" },
    { type: "flower_hyacinth", width: 71, height: 126, label: "Dạ lan hương tím", category: "Chậu hoa", description: "Dạ lan hương tím · Hyacinthus orientalis" },
    { type: "flower_pompink", width: 88, height: 116, label: "Cúc ping pong hồng", category: "Chậu hoa", description: "Cúc ping pong hồng · Chrysanthemum" },
    { type: "flower_pomgold", width: 88, height: 116, label: "Cúc ping pong cam", category: "Chậu hoa", description: "Cúc ping pong cam · Chrysanthemum" },
    { type: "flower_pomwhite", width: 89, height: 116, label: "Cúc ping pong trắng", category: "Chậu hoa", description: "Cúc ping pong trắng · Chrysanthemum" },
    { type: "flower_anthurium", width: 93, height: 115, label: "Hồng môn đỏ", category: "Chậu hoa", description: "Hồng môn đỏ · Anthurium" },
    { type: "flower_jasmine", width: 94, height: 128, label: "Nhài mùa đông", category: "Chậu hoa", description: "Nhài mùa đông · Jasminum nudiflorum" },
    { type: "flower_astilbe", width: 95, height: 137, label: "Lạc tân phụ hồng", category: "Chậu hoa", description: "Lạc tân phụ hồng · Astilbe" },
    { type: "flower_balloon", width: 90, height: 112, label: "Cát cánh tím", category: "Chậu hoa", description: "Cát cánh tím · Platycodon grandiflorus" },
    { type: "flower_daisy", width: 86, height: 107, label: "Cúc họa mi", category: "Chậu hoa", description: "Cúc họa mi · Chrysanthemum" },
    { type: "flower_blue", width: 90, height: 109, label: "Thanh tú", category: "Chậu hoa", description: "Thanh tú · Evolvulus" },
    { type: "flower_holly", width: 107, height: 125, label: "Nhựa ruồi quả đỏ", category: "Chậu hoa", description: "Nhựa ruồi quả đỏ · Ilex" },
    { type: "flower_hibiscus", width: 92, height: 115, label: "Dâm bụt hồng cận", category: "Chậu hoa", description: "Dâm bụt hồng cận · Hibiscus syriacus" },
    { type: "flower_petunia", width: 88, height: 109, label: "Dạ yến thảo hồng", category: "Chậu hoa", description: "Dạ yến thảo hồng · Petunia" },
    { type: "flower_petunialemon", width: 88, height: 109, label: "Dạ yến thảo vàng", category: "Chậu hoa", description: "Dạ yến thảo vàng · Petunia" },
    { type: "flower_anthuriumwhite", width: 92, height: 115, label: "Hồng môn trắng", category: "Chậu hoa", description: "Hồng môn trắng · Anthurium" },
    { type: "flower_clematis", width: 93, height: 112, label: "Ông lão tím", category: "Chậu hoa", description: "Ông lão tím · Clematis" },
    { type: "flower_lily", width: 82, height: 126, label: "Hoa ly hồng", category: "Chậu hoa", description: "Hoa ly hồng · Lilium" },
    { type: "flower_guzmania", width: 112, height: 120, label: "Phong lộc hoa", category: "Chậu hoa", description: "Phong lộc hoa · Guzmania" },
    { type: "flower_hollyhock", width: 95, height: 135, label: "Thục quỳ hồng", category: "Chậu hoa", description: "Thục quỳ hồng · Alcea rosea" },
    { type: "dried_flowers", width: 82, height: 122, label: "Bình hoa oải hương", category: "Thiên nhiên", description: "Bình gốm kem cắm nhánh lavender & lá bạch đàn" },
    { type: "book_tree", width: 102, height: 124, label: "Tháp sách mạ vàng", category: "Thiên nhiên", description: "Chồng sách cổ xếp tầng điểm ngôi sao đồng" },
    { type: "brass_lamp", width: 102, height: 136, label: "Đèn bàn thư viện", category: "Góc đọc", description: "Đèn chao xanh ngọc tỏa quầng sáng vàng ấm" },
    { type: "ghost_candle", width: 72, height: 100, label: "Nến sáp ong đế đồng", category: "Góc đọc", description: "Nến trụ thủ công trên đĩa đồng tỏa sáng dịu" },
    { type: "tea_mug", width: 82, height: 74, label: "Tách trà gốm mộc", category: "Góc đọc", description: "Tách trà men kem trên đế bần thoảng làn khói ấm" },
    { type: "iced_coffee", width: 58, height: 112, label: "Ly cà phê sữa đá", category: "Góc đọc", description: "Ly thủy tinh sọc vân espresso sữa & ống hút đồng" },
    { type: "sleeping_cat", width: 108, height: 54, label: "Mèo mướp ngủ say", category: "Bạn đồng hành", description: "Chú mèo cam kem cuộn tròn bên gáy sách" },
    { type: "plush_bunny", width: 56, height: 118, label: "Thỏ len thủ công", category: "Bạn đồng hành", description: "Thỏ vải bố mặc áo len xanh cổ điển" },
    { type: "noel_2026_globe", width: 102, height: 105, label: "Quả cầu Noel 2026", category: "Kỷ niệm", description: "Lưu giữ nguyên vẹn cây thông Noel 2026 (chỉ để trưng bày)", lockedKeepsake: true }
  ];

  const BOOKMARK_ART = {
    bm_grove: { name: "Suối rừng nấm", img: "/public/assets/bookshelf/bookmarks/bm_grove.png?v=2", category: "square", cutout: true },
    bm_moon: { name: "Đêm trăng non", img: "/public/assets/bookshelf/bookmarks/bm_moon.png", category: "square", cutout: true },
    bm_blossom: { name: "Tháp hoa xuân", img: "/public/assets/bookshelf/bookmarks/bm_blossom.png", category: "square", cutout: true },
    bm_wave: { name: "Sóng đón bình minh", img: "/public/assets/bookshelf/bookmarks/bm_wave.png", category: "square", cutout: true },
    bm_kitten: { name: "Mèo mê sách", img: "/public/assets/bookshelf/bookmarks/bm_kitten.png?v=2", category: "icon", cutout: true },
    bm_bunny: { name: "Thỏ ôm dâu", img: "/public/assets/bookshelf/bookmarks/bm_bunny.png", category: "icon", cutout: true },
    bm_fox: { name: "Cáo giữ đèn", img: "/public/assets/bookshelf/bookmarks/bm_fox.png", category: "icon", cutout: true },
    bm_cetus: { name: "Cá voi chở sao", img: "/public/assets/bookshelf/bookmarks/bm_cetus.png", category: "icon", cutout: true },
    bm_classic: { name: "Cổ điển vàng", img: "/public/assets/bookshelf/bookmarks/bm_classic.jpg" },
    bm_botanical: { name: "Thảo mộc rừng xanh", img: "/public/assets/bookshelf/bookmarks/bm_botanical.jpg" },
    bm_starlight: { name: "Trăng sao đêm nay", img: "/public/assets/bookshelf/bookmarks/bm_starlight.jpg" },
    bm_vintage_gold: { name: "Quán đêm cổ điển", img: "/public/assets/bookshelf/bookmarks/bm_vintage_gold.jpg" },
    bm_sakura: { name: "Mùa hoa anh đào", img: "/public/assets/bookshelf/bookmarks/bm_sakura.jpg" },
    bm_whale: { name: "Khúc hát đại dương", img: "/public/assets/bookshelf/bookmarks/bm_whale.jpg" },
    bm_maple: { name: "Tháp giữa mùa phong", img: "/public/assets/bookshelf/bookmarks/bm_maple.jpg" },
    bm_aurora: { name: "Cực quang trên tuyết", img: "/public/assets/bookshelf/bookmarks/bm_aurora.jpg" },
    bm_koi: { name: "Cá chép hồ sen", img: "/public/assets/bookshelf/bookmarks/bm_koi.jpg" },
  };
  const BOOKMARK_TEMPLATES = [
    ...Object.entries(BOOKMARK_ART).map(([id, { name, category = "vertical" }]) => ({ id, name, category, defaultColor: "#dbad60" })),
    { id: "v-cat-house", category: "vertical", name: "Ngôi Nhà Mèo", defaultColor: "#F3D27E" },
    { id: "v-ghost", category: "vertical", name: "Bóng Ma Vá Vải", defaultColor: "#F7F4EE" },
    { id: "v-potion", category: "vertical", name: "Lọ Thuốc Phép", defaultColor: "#6E5AE0" },
    { id: "v-shiba", category: "vertical", name: "Chú Chó Shiba", defaultColor: "#E59446" },
    { id: "v-black-cat", category: "vertical", name: "Mèo Đen Mắt Tròn", defaultColor: "#232225" },
    { id: "v-pencil", category: "vertical", name: "Bút Chì Học Thuật", defaultColor: "#F0AE4A" },
    { id: "s-calico-book", category: "square", name: "Mèo Tam Thể Đọc Sách", defaultColor: "#F6C682" },
    { id: "s-siamese-seat", category: "square", name: "Mèo Xiêm Ngồi Sách", defaultColor: "#F5EFE3" },
    { id: "s-tuxedo-read", category: "square", name: "Mèo Xám Kẹp Trang", defaultColor: "#F4C585" },
    { id: "s-ginger-hug", category: "square", name: "Mèo Cam Ôm Sách", defaultColor: "#F7F1E5" },
    { id: "i-help-me", category: "icon", name: "Nhân Vật Ghi Nhớ", defaultColor: "#76B947" },
    { id: "i-sleepy-moon", category: "icon", name: "Trăng Khuyết Ngủ Gật", defaultColor: "#F2C96B" },
    { id: "i-star-paw", category: "icon", name: "Đệm Chân Mèo", defaultColor: "#E58A7E" },
    { id: "i-sprout", category: "icon", name: "Mầm Lá Tri Thức", defaultColor: "#6EB061" }
  ];

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const defaultZone = "Asia/Ho_Chi_Minh";
  const zones = [...new Set([defaultZone, "UTC", ...(Intl.supportedValuesOf?.("timeZone") ||
    ["Asia/Tokyo","Asia/Seoul","Europe/Paris","Europe/London","America/New_York","Australia/Sydney"])])];
  function zoneLabel(zone) {
    if (zone === defaultZone) return "TP.HCM";
    return zone.split("/").pop().replaceAll("_", " ");
  }
  function nowHHMM(timeZone) {
    return new Intl.DateTimeFormat("vi-VN", { timeZone, hour:"2-digit", minute:"2-digit", hourCycle:"h23" }).format(new Date());
  }
  function clockFace(angle) {
    const a = angle * Math.PI / 180;
    return { shift: 16.5*Math.sin(a), scale: Math.max(0,Math.cos(a)), rise: -.065*Math.sin(a) };
  }
  function poseClock(el, angle) {
    if (!el) return;
    const {shift,scale,rise} = clockFace(angle);
    el.style.visibility = scale < .06 ? "hidden" : "";
    el.style.transform = `translateX(${shift / .82}%) matrix(${scale},${rise},0,1,0,0)`;
  }

  function renderEmblemSvg(emblem, color, size = 13) {
    const c = esc(color || "#F3D299");
    switch (emblem) {
      case "star":
        return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="${c}" aria-hidden="true"><path d="M8 1 L9.9 5.8 L15 6.4 L11.1 9.8 L12.3 14.8 L8 12.1 L3.7 14.8 L4.9 9.8 L1 6.4 L6.1 5.8 Z"/></svg>`;
      case "moon":
        return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="${c}" aria-hidden="true"><path d="M10.5 1.8 A6.2 6.2 0 1 0 14.2 11.4 A4.8 4.8 0 1 1 10.5 1.8 Z"/></svg>`;
      case "flower":
        return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="${c}" aria-hidden="true"><circle cx="8" cy="4" r="2.3"/><circle cx="12" cy="8" r="2.3"/><circle cx="8" cy="12" r="2.3"/><circle cx="4" cy="8" r="2.3"/><circle cx="8" cy="8" r="1.6" fill="rgba(0,0,0,0.25)"/></svg>`;
      case "diamond":
        return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="${c}" aria-hidden="true"><polygon points="8,1 14,8 8,15 2,8"/></svg>`;
      case "crown":
        return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="${c}" aria-hidden="true"><path d="M2 12 L1.5 5 L5.2 8 L8 3.5 L10.8 8 L14.5 5 L14 12 Z"/></svg>`;
      default:
        return "";
    }
  }

  // Shared by the catalogue, interactive shelves and the PNG renderer.
  const studioAsset = name => `/public/assets/bookshelf/studio/${name}.webp`;
  const trimHeights = { "fairy-lights": 32, "star-garland": 34, "ivy-vines": 46, "bunting-flags": 36, "lace-trim": 17, "brass-rail": 22 };
  function shelfPartitions(slots, interval) {
    const cuts = new Set();
    if (!interval) return cuts;
    let next = interval;
    for (let i = interval; i < slots.length; i++) {
      if (i < next || slots[i-1].book?.pose === "leaning-right" || slots[i].book?.pose === "leaning-left") continue;
      cuts.add(i);
      next = i + interval;
    }
    return cuts;
  }

  function shelfMaterials(shelf, lib) {
    const wood = WOOD_FINISHES.find(w => w.id === (shelf.woodFinish || lib.woodFinish)) || WOOD_FINISHES[0];
    const trim = SHELF_TRIMS.find(t => t.id === shelf.trimDecor && t.id !== "none");
    return {
      partition: lib.frameStyle === "cabinet" ? ({"oak-brass":5, walnut:4, "mahogany-rose":4, "white-birch":6}[wood.id] || 0) : 0,
      post: studioAsset(wood.id+"-post"), side: studioAsset(wood.id+"-side"),
      plank: studioAsset(wood.id),
      bay: lib.frameStyle === "cabinet" ? studioAsset(wood.id + "-bay") : "",
      trim: trim ? studioAsset(trim.id) : "",
      trimHeight: trim ? trimHeights[trim.id] : 0,
      trimTop: trim?.id === "brass-rail" ? -14 : 24
    };
  }

  const globeAngles = new Map();
  const globeSpins = acc => acc.autoSpin ?? !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const globeAngle = acc => globeAngles.get(acc.id) ?? yawOf(acc);
  function drawGlobe(angle, canvas = document.createElement("canvas")) {
    if (canvas.width !== 204) { canvas.width=204; canvas.height=210; }
    return window.rsSnowGlobe?.keepsake(canvas,angle) ? canvas : null;
  }
  let globeObserver;
  const globeTimers = new Map();
  function syncNoelGlobes(host, accessories) {
    globeObserver?.disconnect();
    globeTimers.forEach(clearTimeout);
    globeTimers.clear();
    const nodes = host.querySelectorAll(".cozy-accessory-item .is-noel-keepsake");
    if (!nodes.length) return;
    globeObserver = new IntersectionObserver(entries => {
      for (const {target,isIntersecting} of entries) {
        clearTimeout(globeTimers.get(target));
        globeTimers.delete(target);
        const acc = accessories[target.closest("[data-accessory-id]")?.dataset.accessoryId];
        if (!acc || !isIntersecting || !target.isConnected) continue;
        const canvas = target.querySelector("canvas") || document.createElement("canvas");
        let last = performance.now();
        function tick() {
          if (!target.isConnected) return;
          const now=performance.now();
          if (!document.hidden && !target.querySelector(".cozy-angle-preview")) {
            const delta = globeSpins(acc) ? Math.min(now-last,150)*.012 : 0;
            const angle = (globeAngle(acc)+delta+540)%360-180;
            try {
              if (!drawGlobe(angle,canvas)) return;
              globeAngles.set(acc.id,angle);
              if (!canvas.isConnected) {
                canvas.className = "cozy-event-globe";
                target.append(canvas);
              }
            } catch (err) {
              console.warn("Noel 2026",err);
              return;
            }
          }
          last=now;
          if (globeSpins(acc)) globeTimers.set(target,setTimeout(tick,65));
        }
        tick();
      }
    });
    nodes.forEach(node => globeObserver.observe(node));
  }
  function setGlobeAngle(acc,angle) {
    acc.yaw = Math.round(angle);
    globeAngles.set(acc.id,acc.yaw);
  }

  // One shared renderer. Keep only the last few geometries and flattened shelf previews.
  const models = new Map(), views = new Map();
  let renderer, scene, camera, surface;
  const yawOf = acc => Math.max(-180, Math.min(180, Math.round(Number(acc.yaw ?? (acc.turned ? -30 : 0)) || 0)));
  async function loadModel(type) {
    const pet = /^may_pet_([0-9]|[1-5][0-9])$/.exec(type);
    if (!pet && !ACCESSORY_CATALOG.some(item => item.type === type)) throw Error("Unknown accessory");
    const response = await fetch("/public/assets/bookshelf/studio/" + (pet ? "may-" + pet[1] : type) + ".mesh");
    if (!response.ok) throw Error("Missing mesh " + type);
    const data = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const count = new DataView(data).getUint32(0, true);
    const xyz = new Int16Array(data, 4, count*3);
    const attrs = new Uint8Array(data, 4+6*count, 7*count);
    const pos = new Float32Array(xyz.length), normal = new Float32Array(xyz.length);
    const colors = new Float32Array(count*4);
    for (let i=0; i<count; i++) {
      for (let j=0; j<3; j++) {
        pos[i*3+j] = xyz[i*3+j]/32000;
        normal[i*3+j] = (attrs[i*7+j]-128)/127;
      }
      for (let j=0; j<4; j++) colors[4*i+j] = attrs[7*i+3+j]/255;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.BufferAttribute(pos,3));
    geo.setAttribute("normal",new THREE.BufferAttribute(normal,3));
    geo.setAttribute("tint",new THREE.BufferAttribute(colors,4));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(data.slice(4+13*count)),1));
    geo.userData.type = type;
    geo.computeBoundingBox();
    return geo;
  }
  function modelFor(type) {
    if (!models.has(type)) {
      const loading = loadModel(type).catch(err => { models.delete(type); throw err; });
      models.set(type,loading);
      if (models.size > 5) {
        const key = models.keys().next().value;
        models.get(key).then(g => g.dispose(), () => {});
        models.delete(key);
      }
    }
    return models.get(type);
  }
  function renderAngle(geo, angle, width, height, canvas) {
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({alpha:true,antialias:true});
      renderer.setSize(320,320,false);
      scene = new THREE.Scene();
      camera = new THREE.OrthographicCamera(-1,1,1,-1,.01,20);
      camera.position.set(0,-6,.39);
      camera.up.set(0,0,1);
      camera.lookAt(0,0,0);
      surface = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        vertexShader: `attribute vec4 tint;
          varying vec4 paint; varying vec3 n;
          void main(){paint=tint; n=normalMatrix*normal;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec4 paint; varying vec3 n;
          void main(){
            vec3 v=normalize(n)*(gl_FrontFacing?1.:-1.);
            vec3 key=normalize(vec3(-.65,.92,.66));
            float light=.59+.48*max(dot(v,key),0.)+.17*max(v.x,0.);
            float glint=pow(max(dot(v,normalize(key+vec3(0.,0.,1.))),0.),26.);
            float rim=pow(1.-abs(v.z),3.)*.13;
            gl_FragColor=vec4(paint.rgb*light+vec3(rim+glint*(.24+.45*paint.a)),1.);
          }`
      });
    }
    const obj = new THREE.Mesh(geo,surface);
    obj.rotation.z = angle*Math.PI/180;
    // A fixed fit for the whole revolution keeps the footprint on the shelf.
    // Use actual vertex radii, not the empty corners of the bounding box.
    if (!geo.userData.fit) {
      const points = geo.attributes.position.array;
      let radius = 0;
      for (let i = 0; i < points.length; i += 3) {
        radius = Math.max(radius, Math.hypot(points[i], points[i + 1]));
      }
      geo.userData.fit = {radius, halfHeight: geo.boundingBox.max.z + radius * .065};
    }
    const {radius, halfHeight} = geo.userData.fit;
    const extent = Math.max(halfHeight, radius * height / width);
    camera.bottom = -halfHeight;
    camera.top = 2 * extent - halfHeight;
    camera.right = extent * width / height;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    scene.add(obj);
    renderer.render(scene,camera);
    scene.remove(obj);
    const c = canvas || document.createElement("canvas");
    if (!canvas) {
      c.width = Math.round(width * 2);
      c.height = Math.round(height * 2);
    }
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(renderer.domElement, 0, 0, c.width, c.height);
    return c;
  }
  async function angleView(acc, spec) {
    const angle=yawOf(acc), key=acc.type+":"+angle;
    if (!angle) return spec.src;
    if (!views.has(key)) {
      const geo=await modelFor(acc.type);
      views.set(key, renderAngle(geo,angle,spec.width,spec.height).toDataURL());
      if (views.size>80) views.delete(views.keys().next().value);
    }
    return views.get(key);
  }

  function getAccessorySpec(type, customText, turned = false) {
    if (String(type || "").startsWith("may_pet_")) {
      const petId = Number(String(type).slice(8));
      const petSrc = `/public/assets/bookshelf/companions/may-${Number.isFinite(petId) ? petId : 0}.webp?v=11`;
      // The horns and headdresses occupy more of the goat silhouettes.
      const goat = petId >= 45 && petId < 60;
      const height = goat ? 143 : 124;
      const width = goat ? 123 : 100;
      return {
        width, height, src: petSrc, city: "", time: "",
        isMayPet: true,
        html: `<img src="${petSrc}" alt="" class="cozy-may-figure" draggable="false" style="height:${height}px;width:auto;object-fit:contain;filter:drop-shadow(0 8px 10px rgba(0,0,0,0.32));" />`
      };
    }
    const item = ACCESSORY_CATALOG.find(entry => entry.type === type) || ACCESSORY_CATALOG[0];
    const {width, height} = item;
    if (item.type === "noel_2026_globe") {
      const noelSrc = "/public/assets/bookshelf/studio/noel_2026_globe.webp?v=2";
      return {
        width, height, src: noelSrc, city: "", time: "",
        lockedKeepsake: true,
        html: `<span class="cozy-object is-noel-keepsake" data-keepsake="noel-2026" style="--object-width:${width}px;--thumb-width:${Math.round(width*60/height)}px;aspect-ratio:${width}/${height};pointer-events:none"><img src="${noelSrc}" alt="Quả cầu Noel 2026" style="width:100%;height:100%;object-fit:contain;object-position:bottom center;display:block;pointer-events:none" /></span>`
      };
    }
    const src = studioAsset(item.type + (turned && item.type !== "weather_clock" ? "-turn" : "")) + "?v=standing";
    const zone = zones.includes(customText) ? customText : defaultZone;
    const city = item.type === "weather_clock" ? zoneLabel(zone) : "";
    const time = city ? nowHHMM(zone) : "";
    const display = city ? `<span class="cozy-desk-display" data-zone="${esc(zone)}"><span>${esc(city)}</span><b>${time}</b></span>` : "";
    return {width, height, src, city, time, html:
      `<span class="cozy-object" style="--object-width:${width}px;--thumb-width:${Math.round(width*60/height)}px;aspect-ratio:${width}/${height}">
         <img src="${src}" alt="" draggable="false">${display}
       </span>`};
  }

  // Only refresh while there is a desk clock on screen.
  let clockTimer;
  function syncDeskClocks() {
    clearTimeout(clockTimer);
    const clocks = document.querySelectorAll(".cozy-desk-display b");
    if (!clocks.length) return;
    clocks.forEach(clock => { clock.textContent = nowHHMM(clock.parentElement.dataset.zone); });
    clockTimer = setTimeout(syncDeskClocks, 60000 - Date.now() % 60000);
  }

  function renderBookmarkGraphicHtml(design, size = "reader") {
    const d = design || { category: "icon", templateId: "i-sprout", accentColor: "#6EB061" };
    if (d.customImage) {
      const cls = size === "shelf-peek" ? "cozy-bm-img is-peek" : size === "preview" ? "cozy-bm-img is-preview" : "cozy-bm-img is-reader";
      return `<img src="${esc(d.customImage)}" alt="Dấu trang" class="${cls}" data-bm-cat="${esc(d.category)}"/>`;
    }
    const print = BOOKMARK_ART[d.templateId];
    if (print?.img) {
      const cls = size === "shelf-peek" ? "peek" : size === "preview" ? "preview" : "reader";
      return '<img class="cozy-print ' + (print.cutout ? "is-cutout " : "") + 'is-' + cls + '" src="' + print.img + '" alt="' + esc(print.name) + '"/>';
    }
    const accent = esc(d.accentColor || "");
    if (size === "shelf-peek") {
      if (d.category === "icon") {
        return `<svg viewBox="0 0 28 24" class="cozy-bm-peek-icon" aria-hidden="true"><circle cx="14" cy="14" r="10" fill="${accent || "#8AC968"}" stroke="rgba(0,0,0,0.32)" stroke-width="1.5"/><circle cx="11" cy="13" r="1.3" fill="#1F2E16"/><circle cx="17" cy="13" r="1.3" fill="#1F2E16"/><path d="M12 17 L16 17" stroke="#1F2E16" stroke-width="1.4" stroke-linecap="round"/></svg>`;
      }
      if (d.category === "square") {
        return `<svg viewBox="0 0 26 22" class="cozy-bm-peek-sq" aria-hidden="true"><path d="M4 21 L4 10 L8 3 L12 8 L14 8 L18 3 L22 10 L22 21 Z" fill="${accent || "#F6C682"}" stroke="#593B22" stroke-width="1.4"/><circle cx="10.5" cy="13" r="1.2" fill="#2D1E13"/><circle cx="15.5" cy="13" r="1.2" fill="#2D1E13"/></svg>`;
      }
      return `<svg viewBox="0 0 18 22" class="cozy-bm-peek-vert" aria-hidden="true"><path d="M2 22 L2 5 C2 2 16 2 16 5 L16 22 Z" fill="${accent || "#D86C58"}" stroke="rgba(0,0,0,0.22)" stroke-width="1"/><circle cx="9" cy="8" r="2.2" fill="#FFF8EC" opacity="0.85"/></svg>`;
    }

    const szCls = size === "preview" ? "is-preview" : "is-reader";
    switch (d.templateId) {
      case "v-cat-house":
        return `<svg viewBox="0 0 80 190" class="cozy-bm-svg is-vertical ${szCls}" aria-hidden="true">
          <path d="M4 34 L40 6 L76 34 L76 186 L4 186 Z" fill="${accent || "#FCEFC7"}" stroke="#B5382A" stroke-width="2.5"/>
          <path d="M2 34 L40 4 L78 34" fill="none" stroke="#B5382A" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="40" cy="30" r="11" fill="#3B689E" stroke="#F6E9C7" stroke-width="2"/>
          <path d="M40 19 L40 41 M29 30 L51 30" stroke="#F6E9C7" stroke-width="2"/>
          <rect x="14" y="68" width="52" height="10" rx="2" fill="#F2AE30"/>
          <path d="M18 52 L18 68 M32 52 L32 68 M48 52 L48 68 M62 52 L62 68 M16 55 L64 55" stroke="#C63D2F" stroke-width="2.5"/>
          <circle cx="34" cy="60" r="5" fill="#2A588E"/>
          <rect x="14" y="108" width="52" height="10" rx="2" fill="#F2AE30"/>
          <path d="M14 142 L30 132 L46 142 L46 184 L14 184 Z" fill="#3D6FA6"/>
          <rect x="20" y="148" width="20" height="34" rx="2" fill="#E8C258"/>
          <circle cx="58" cy="156" r="5" fill="#C93E33"/>
        </svg>`;
      case "v-ghost":
        return `<svg viewBox="0 0 80 190" class="cozy-bm-svg is-vertical ${szCls}" aria-hidden="true">
          <path d="M40 8 C62 8 74 24 74 52 L74 184 L62 176 L51 184 L40 176 L29 184 L18 176 L6 184 L6 52 C6 24 18 8 40 8 Z" fill="${accent || "#FAF7F2"}" stroke="#DDD4C6" stroke-width="2"/>
          <ellipse cx="29" cy="42" rx="4.2" ry="7" fill="#232225"/><ellipse cx="51" cy="42" rx="4.2" ry="7" fill="#232225"/>
          <path d="M36 46 Q40 52 44 46" fill="none" stroke="#232225" stroke-width="2.4" stroke-linecap="round"/>
          <circle cx="15" cy="57" r="7" fill="#F08A8F" opacity="0.8"/><circle cx="65" cy="57" r="7" fill="#F08A8F" opacity="0.8"/>
          <rect x="44" y="88" width="22" height="22" rx="2" fill="#C8CF46" stroke="#899228" stroke-width="1.5" stroke-dasharray="3 2"/>
          <rect x="12" y="128" width="22" height="22" rx="2" fill="#5D6BE2" stroke="#3641A3" stroke-width="1.5" stroke-dasharray="3 2"/>
        </svg>`;
      case "v-potion":
        return `<svg viewBox="0 0 80 190" class="cozy-bm-svg is-vertical ${szCls}" aria-hidden="true">
          <rect x="14" y="8" width="52" height="24" rx="4" fill="#D87D4A" stroke="#9C4E26" stroke-width="1.5"/>
          <rect x="8" y="32" width="64" height="150" rx="16" fill="${accent || "#5C4CD6"}" stroke="#3A2D9C" stroke-width="2"/>
          <path d="M14 62 Q30 56 44 64 T66 60 L66 170 C66 174 62 176 58 176 L22 176 C18 176 14 174 14 170 Z" fill="#C5CE3B"/>
          <circle cx="28" cy="76" r="6" fill="#F2F7B0" opacity="0.85"/>
          <rect x="10" y="92" width="60" height="32" rx="4" fill="#252329" stroke="#D87D4A" stroke-width="2"/>
          <circle cx="40" cy="108" r="5" fill="#FAF6EE"/>
        </svg>`;
      case "v-shiba":
        return `<svg viewBox="0 0 80 190" class="cozy-bm-svg is-vertical ${szCls}" aria-hidden="true">
          <path d="M8 34 L14 8 L32 22 L48 22 L66 8 L72 34 L72 184 L8 184 Z" fill="${accent || "#E89545"}"/>
          <path d="M16 58 C24 44 56 44 64 58 L64 184 L16 184 Z" fill="#FBEAD2"/>
          <circle cx="25" cy="48" r="7" fill="#FFFFFF"/><circle cx="25" cy="48" r="4.8" fill="#5A3016"/>
          <circle cx="55" cy="48" r="7" fill="#FFFFFF"/><circle cx="55" cy="48" r="4.8" fill="#5A3016"/>
          <ellipse cx="40" cy="56" rx="4.5" ry="3.2" fill="#3B2314"/>
          <path d="M10 74 Q40 84 70 74 L40 100 Z" fill="#2A5CD6"/>
        </svg>`;
      case "v-black-cat":
        return `<svg viewBox="0 0 80 190" class="cozy-bm-svg is-vertical ${szCls}" aria-hidden="true">
          <path d="M8 34 L14 8 L32 22 L48 22 L66 8 L72 34 L72 184 L8 184 Z" fill="${accent || "#1E1D21"}"/>
          <circle cx="26" cy="48" r="9" fill="none" stroke="#FAF6EE" stroke-width="2.2"/><circle cx="54" cy="48" r="9" fill="none" stroke="#FAF6EE" stroke-width="2.2"/>
          <circle cx="26" cy="48" r="3.8" fill="#FAF6EE"/><circle cx="54" cy="48" r="3.8" fill="#FAF6EE"/>
          <polygon points="37,56 43,56 40,60" fill="#FAF6EE"/>
          <path d="M68 122 C52 108 32 120 34 134 C36 146 54 146 56 134" fill="none" stroke="#FAF6EE" stroke-width="2.2" stroke-linecap="round"/>
        </svg>`;
      case "v-pencil":
        return `<svg viewBox="0 0 80 190" class="cozy-bm-svg is-vertical ${szCls}" aria-hidden="true">
          <polygon points="40,6 72,38 8,38" fill="#FAF0D7"/><polygon points="40,6 52,18 28,18" fill="#232B3A"/>
          <circle cx="28" cy="34" r="5" fill="#232B3A"/><circle cx="52" cy="34" r="5" fill="#232B3A"/>
          <rect x="8" y="42" width="64" height="106" fill="${accent || "#F2AF4A"}"/>
          <line x1="28" y1="42" x2="28" y2="148" stroke="#D98F2E" stroke-width="2"/>
          <line x1="52" y1="42" x2="52" y2="148" stroke="#D98F2E" stroke-width="2"/>
          <rect x="8" y="148" width="64" height="16" fill="#E8ECEF" stroke="#313946" stroke-width="2"/>
          <rect x="8" y="164" width="64" height="22" rx="4" fill="#EB6C4F"/>
        </svg>`;
      case "s-calico-book":
        return `<svg viewBox="0 0 110 120" class="cozy-bm-svg is-square ${szCls}" aria-hidden="true">
          <path d="M12 36 L34 36 C36 16 44 10 55 10 C66 10 74 16 76 36 L98 36 C104 36 106 40 106 46 L106 106 C106 112 102 116 96 116 L14 116 C8 116 4 112 4 106 L4 46 C4 40 6 36 12 36 Z" fill="${accent || "#F6C682"}"/>
          <path d="M36 42 L38 18 L48 28 L62 28 L72 18 L74 42 Z" fill="#FFFFFF" stroke="#2D221B" stroke-width="2.2" stroke-linejoin="round"/>
          <circle cx="47" cy="36" r="2" fill="#2D221B"/><circle cx="63" cy="36" r="2" fill="#2D221B"/>
          <path d="M28 44 L55 52 L82 44 L80 80 L55 88 L30 80 Z" fill="#5D8FB8" stroke="#2D221B" stroke-width="2.2" stroke-linejoin="round"/>
          <line x1="55" y1="52" x2="55" y2="88" stroke="#2D221B" stroke-width="2"/>
        </svg>`;
      case "s-siamese-seat":
        return `<svg viewBox="0 0 110 120" class="cozy-bm-svg is-square ${szCls}" aria-hidden="true">
          <path d="M12 36 L34 36 C36 16 44 10 55 10 C66 10 74 16 76 36 L98 36 C104 36 106 40 106 46 L106 106 C106 112 102 116 96 116 L14 116 C8 116 4 112 4 106 L4 46 C4 40 6 36 12 36 Z" fill="${accent || "#F5EFE3"}"/>
          <polygon points="28,68 78,62 84,78 36,86" fill="#E37B29" stroke="#2D221B" stroke-width="2"/>
          <path d="M40 68 C38 52 44 44 55 44 C66 44 72 54 70 68 Z" fill="#FAF6EE" stroke="#2D221B" stroke-width="2"/>
          <path d="M42 42 L44 20 L53 28 L61 28 L68 20 L70 42 Z" fill="#FAF6EE" stroke="#2D221B" stroke-width="2"/>
          <ellipse cx="56" cy="37" rx="8" ry="5.5" fill="#5A4035"/>
        </svg>`;
      case "s-tuxedo-read":
        return `<svg viewBox="0 0 110 120" class="cozy-bm-svg is-square ${szCls}" aria-hidden="true">
          <path d="M12 36 L34 36 C36 16 44 10 55 10 C66 10 74 16 76 36 L98 36 C104 36 106 40 106 46 L106 106 C106 112 102 116 96 116 L14 116 C8 116 4 112 4 106 L4 46 C4 40 6 36 12 36 Z" fill="${accent || "#F4C585"}"/>
          <path d="M26 70 L55 76 L84 70 L88 86 L55 92 L22 86 Z" fill="#8FB6D8" stroke="#2D221B" stroke-width="2"/>
          <path d="M42 74 L44 44 L40 24 L50 31 L60 31 L70 24 L66 44 L68 74 Z" fill="#52565E" stroke="#2D221B" stroke-width="2"/>
          <path d="M48 46 L55 41 L62 46 L60 68 L50 68 Z" fill="#FFFFFF"/>
        </svg>`;
      case "s-ginger-hug":
        return `<svg viewBox="0 0 110 120" class="cozy-bm-svg is-square ${szCls}" aria-hidden="true">
          <path d="M12 36 L34 36 C36 16 44 10 55 10 C66 10 74 16 76 36 L98 36 C104 36 106 40 106 46 L106 106 C106 112 102 116 96 116 L14 116 C8 116 4 112 4 106 L4 46 C4 40 6 36 12 36 Z" fill="${accent || "#F7F1E5"}"/>
          <polygon points="56,36 82,24 94,54 68,66" fill="#7FB264" stroke="#2D221B" stroke-width="2"/>
          <ellipse cx="44" cy="60" rx="18" ry="15" fill="#F0B15E" stroke="#2D221B" stroke-width="2"/>
          <path d="M30 48 L32 28 L42 36 L52 36 L60 28 L62 48 Z" fill="#F0B15E" stroke="#2D221B" stroke-width="2"/>
        </svg>`;
      case "i-help-me":
        return `<svg viewBox="0 0 120 124" class="cozy-bm-svg is-icon ${szCls}" aria-hidden="true">
          <path d="M62 10 C82 10 96 22 96 42 C96 52 92 58 96 66 C102 74 96 86 84 88 C78 96 68 110 56 114 C44 118 32 108 32 98 C20 100 10 90 12 78 C14 68 24 62 28 58 C18 46 22 30 34 26 C40 16 50 10 62 10 Z" fill="${accent || "#9AD376"}" stroke="#599B32" stroke-width="2.5"/>
          <text x="60" y="30" text-anchor="middle" font-size="13" font-weight="700" fill="#255A13" font-family="Georgia,serif">${esc(d.customCaption || "đọc tiếp")}</text>
          <circle cx="64" cy="56" r="18" fill="#E8F0D6" stroke="#3F7A23" stroke-width="2"/>
          <circle cx="58" cy="54" r="2" fill="#2F5E1A"/><circle cx="71" cy="53" r="2" fill="#2F5E1A"/>
          <line x1="60" y1="63" x2="68" y2="63" stroke="#2F5E1A" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M52 72 L74 72 L72 94 L50 92 Z" fill="#4BA229" stroke="#2E6B19" stroke-width="2"/>
        </svg>`;
      case "i-sleepy-moon":
        return `<svg viewBox="0 0 110 110" class="cozy-bm-svg is-icon ${szCls}" aria-hidden="true">
          <circle cx="55" cy="55" r="46" fill="#FFF4D8" stroke="#D8A743" stroke-width="3"/>
          <path d="M68 22 A32 32 0 1 0 84 74 A25 25 0 1 1 68 22 Z" fill="${accent || "#F2C96B"}" stroke="#9B6E1D" stroke-width="2.5"/>
          <path d="M41 56 Q46 60 51 56" fill="none" stroke="#6B4710" stroke-width="2.4" stroke-linecap="round"/>
          <polygon points="78,34 80,40 86,40 81,44 83,50 78,46 73,50 75,44 70,40 76,40" fill="#E9B84A"/>
        </svg>`;
      case "i-star-paw":
        return `<svg viewBox="0 0 110 110" class="cozy-bm-svg is-icon ${szCls}" aria-hidden="true">
          <path d="M55 12 C74 12 96 30 96 58 C96 82 78 96 55 96 C32 96 14 82 14 58 C14 30 36 12 55 12 Z" fill="#FCEBE8" stroke="#C86D63" stroke-width="2.8"/>
          <ellipse cx="55" cy="66" rx="18" ry="15" fill="${accent || "#E58A7E"}"/>
          <ellipse cx="32" cy="48" rx="8" ry="10" transform="rotate(-18 32 48)" fill="${accent || "#E58A7E"}"/>
          <ellipse cx="47" cy="36" rx="8" ry="10" transform="rotate(-6 47 36)" fill="${accent || "#E58A7E"}"/>
          <ellipse cx="64" cy="36" rx="8" ry="10" transform="rotate(6 64 36)" fill="${accent || "#E58A7E"}"/>
          <ellipse cx="78" cy="48" rx="8" ry="10" transform="rotate(18 78 48)" fill="${accent || "#E58A7E"}"/>
        </svg>`;
      case "i-sprout":
      default:
        return `<svg viewBox="0 0 110 110" class="cozy-bm-svg is-icon ${szCls}" aria-hidden="true">
          <circle cx="55" cy="56" r="44" fill="#EAF4E4" stroke="#4D8A43" stroke-width="2.8"/>
          <path d="M55 86 L55 48" stroke="#3F7836" stroke-width="4" stroke-linecap="round"/>
          <path d="M55 56 C30 56 22 36 32 28 C44 26 55 38 55 56 Z" fill="${accent || "#6EB061"}" stroke="#34682C" stroke-width="2"/>
          <path d="M55 52 C80 50 88 30 78 24 C66 22 55 34 55 52 Z" fill="#8CC979" stroke="#34682C" stroke-width="2"/>
          <circle cx="48" cy="68" r="2" fill="#2A4D24"/><circle cx="62" cy="68" r="2" fill="#2A4D24"/>
          <path d="M52 73 Q55 76 58 73" fill="none" stroke="#2A4D24" stroke-width="2" stroke-linecap="round"/>
        </svg>`;
    }
  }

  function renderBackdropDecorHtml(libState) {
    const theme = libState.wallTheme || "emerald-study";
    const bgImg = libState.customWallpaper || "";
    const dim = Number.isFinite(libState.wallpaperDim) ? libState.wallpaperDim : 48;
    const blur = Number.isFinite(libState.wallpaperBlur) ? libState.wallpaperBlur : 2;
    const atmos = libState.atmosphere || { spotlight: true, sunbeams: false, particles: true };

    let baseHtml = "";
    if (theme === "espresso-brick") {
      baseHtml = `<img src="${ASSETS.bgCozyBrick}" alt="" class="cozy-wall-photo"/><div class="cozy-wall-scrim is-brick"></div>`;
    } else if (theme === "custom-photo" && bgImg) {
      baseHtml = `<img src="${esc(bgImg)}" alt="" class="cozy-wall-photo" style="filter:blur(${blur}px) scale(1.04);"/><div class="cozy-wall-scrim" style="background:rgba(12,16,18,${(dim / 100).toFixed(2)});"></div>`;
    } else if (theme === "rainy-window") {
      baseHtml = `
        <div class="cozy-wall-rainy">
          <svg viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" class="cozy-wall-svg">
            <defs>
              <radialGradient id="rwCity1" cx="25%" cy="62%" r="22%"><stop offset="0%" stop-color="#F5B971" stop-opacity="0.34"/><stop offset="100%" stop-color="#F5B971" stop-opacity="0"/></radialGradient>
              <radialGradient id="rwCity2" cx="74%" cy="55%" r="26%"><stop offset="0%" stop-color="#7CC6FE" stop-opacity="0.26"/><stop offset="100%" stop-color="#7CC6FE" stop-opacity="0"/></radialGradient>
            </defs>
            <circle cx="300" cy="430" r="210" fill="url(#rwCity1)"/>
            <circle cx="880" cy="380" r="240" fill="url(#rwCity2)"/>
            <!-- Window mullions -->
            <rect x="0" y="340" width="1200" height="10" fill="rgba(12,20,28,0.55)"/>
            <rect x="395" y="0" width="10" height="700" fill="rgba(12,20,28,0.55)"/>
            <rect x="795" y="0" width="10" height="700" fill="rgba(12,20,28,0.55)"/>
          </svg>
          <div class="cozy-rain-streaks"></div>
        </div>`;
    } else if (theme === "morning-sunbeam") {
      baseHtml = `
        <div class="cozy-wall-morning">
          <svg viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" class="cozy-wall-svg">
            <polygon points="0,0 440,0 920,700 220,700" fill="rgba(255,244,214,0.55)"/>
            <polygon points="520,0 760,0 1180,700 880,700" fill="rgba(255,247,224,0.42)"/>
            <ellipse cx="140" cy="110" rx="110" ry="38" transform="rotate(-18 140 110)" fill="rgba(118,142,108,0.08)"/>
            <ellipse cx="210" cy="165" rx="95" ry="32" transform="rotate(14 210 165)" fill="rgba(118,142,108,0.07)"/>
          </svg>
        </div>`;
    } else if (theme === "fable-sky") {
      baseHtml = `
        <div class="cozy-wall-fable">
          <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" class="cozy-wall-svg">
            <path d="M120 180 C160 130 260 140 290 185 C340 180 370 230 320 255 L110 255 C60 245 75 190 120 180 Z" fill="rgba(242,246,250,0.22)"/>
            <path d="M1080 120 C1140 60 1280 75 1315 135 C1375 140 1390 200 1320 220 L1050 220 C990 205 1015 145 1080 120 Z" fill="rgba(242,246,250,0.2)"/>
            <path d="M980 620 C1040 570 1160 580 1200 635 C1260 645 1270 705 1205 725 L960 725 C900 710 920 650 980 620 Z" fill="rgba(235,243,249,0.18)"/>
          </svg>
        </div>`;
    } else if (theme === "starry-attic") {
      baseHtml = `
        <div class="cozy-wall-starry">
          <svg viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" class="cozy-wall-svg">
            <path d="M980 86 A38 38 0 1 0 1016 142 A30 30 0 1 1 980 86 Z" fill="#F6DEA2" opacity="0.72"/>
            ${[[140, 92, 2.2], [260, 148, 1.6], [420, 74, 2.4], [580, 126, 1.5], [740, 68, 2.1], [860, 168, 1.8], [190, 290, 1.7], [1060, 255, 2.2], [650, 240, 1.4], [340, 220, 2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFF7DE" opacity="0.7"/>`).join("")}
            <polyline points="260,148 340,220 420,74 580,126" fill="none" stroke="rgba(255,247,222,0.14)" stroke-width="1" stroke-dasharray="3 3"/>
          </svg>
        </div>`;
    } else if (theme === "sunset-glow") {
      baseHtml = `
        <div class="cozy-wall-sunset">
          <svg viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" class="cozy-wall-svg">
            <circle cx="880" cy="210" r="150" fill="rgba(255,232,186,0.22)"/>
            <path d="M700 700 L700 220 A180 180 0 0 1 1060 220 L1060 700 Z" fill="none" stroke="rgba(255,235,205,0.14)" stroke-width="3"/>
          </svg>
        </div>`;
    } else {
      // emerald-study signature wainscoting & library lamp warmth
      baseHtml = `
        <div class="cozy-wall-emerald">
          <div class="cozy-wall-wainscot"></div>
        </div>`;
    }

    const spotlightHtml = atmos.spotlight ? `<div class="cozy-atmos-spotlight"></div>` : "";
    const sunbeamHtml = atmos.sunbeams ? `<div class="cozy-atmos-sunbeams"></div>` : "";
    const particlesHtml = atmos.particles ? `<div class="cozy-atmos-particles"><span></span><span></span><span></span><span></span><span></span><span></span></div>` : "";

    return `<div class="cozy-room-backdrop" data-wall-theme="${esc(theme)}" aria-hidden="true">${baseHtml}${spotlightHtml}${sunbeamHtml}${particlesHtml}</div>`;
  }

  /* ==================== WEB AUDIO AMBIENT & PHYSICS SFX ==================== */
  class CozyAudioEngine {
    constructor() {
      this.ctx = null;
      this.sourceNode = null;
      this.gainNode = null;
      this.currentType = "off";
    }
    ensureContext() {
      if (typeof window === "undefined") return null;
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        this.ctx = new Ctx();
      }
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    setAmbient(type, volume = 0.2) {
      this.stopAmbient();
      this.currentType = type;
      if (type === "off") return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const sr = ctx.sampleRate;
      const len = sr * 4;
      const buffer = ctx.createBuffer(1, len, sr);
      const ch = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        if (type === "rain") {
          lastOut = (lastOut + 0.04 * white) / 1.04;
          ch[i] = lastOut * 2.2 + white * 0.05;
        } else {
          lastOut = (lastOut + 0.018 * white) / 1.018;
          const crackle = Math.random() > 0.9991 ? (Math.random() * 0.5 - 0.25) : 0;
          ch[i] = lastOut * 3.3 + crackle;
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type === "rain" ? "bandpass" : "lowpass";
      filter.frequency.value = type === "rain" ? 950 : 340;
      filter.Q.value = type === "rain" ? 0.6 : 1.0;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      this.sourceNode = src;
      this.gainNode = gain;
    }
    stopAmbient() {
      if (this.sourceNode) {
        try { this.sourceNode.stop(); this.sourceNode.disconnect(); } catch (e) {}
        this.sourceNode = null;
      }
      if (this.gainNode) {
        try { this.gainNode.disconnect(); } catch (e) {}
        this.gainNode = null;
      }
      this.currentType = "off";
    }
    playWoodThud() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(142, now);
      osc.frequency.exponentialRampToValueAtTime(50, now + 0.14);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    }
    playLockKnock() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      [0, 0.09].forEach((offset) => {
        const t = ctx.currentTime + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(220, t);
        osc.frequency.exponentialRampToValueAtTime(110, t + 0.06);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.08);
      });
    }
    playPageTurn() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const dur = 0.13;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI) * 0.11;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1800;
      filter.Q.value = 1.1;
      src.connect(filter);
      filter.connect(ctx.destination);
      src.start();
    }
  }

  /* ==================== HIGH-RES MY SHELFIE PNG EXPORTER ==================== */
  function loadImgSafe(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const timer = setTimeout(() => done(null), 2500);
      const img = new Image();
      if (/^https?:\/\//i.test(src) && (typeof location === "undefined" || !src.startsWith(location.origin))) {
        img.crossOrigin = "anonymous";
      }
      img.onload = () => done(img);
      img.onerror = () => done(null);
      img.src = src;
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCoverImg(ctx, img, dx, dy, dw, dh) {
    const ir = img.width / Math.max(1, img.height);
    const br = dw / Math.max(1, dh);
    let sw = img.width;
    let sh = img.height;
    if (ir > br) sw = img.height * br;
    else sh = img.width / br;
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, dx, dy, dw, dh);
  }

  async function renderShelfiePng(libState, groupSlotsFn, captionText, handleText, opts = {}) {
    const format = opts.format || "portrait"; // portrait (4:5), square (1:1), story (9:16)
    const template = opts.template || "poster"; // poster, gallery, polaroid
    const fontStyle = opts.font || "serif";
    const showStats = opts.showStats !== false;
    const showShelfNames = opts.showShelfNames !== false;
    const showAccessories = opts.showAccessories !== false;
    const subtitle = (opts.subtitle || "").trim();

    const width = 1080;
    const height = format === "square" ? 1080 : format === "story" ? 1920 : 1350;
    const shelfCount = Math.min(format === "square" ? 2 : format === "story" ? 4 : 3, libState.shelves.length);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";

    const theme = libState.wallTheme || "emerald-study";
    const isLight = theme === "morning-sunbeam";
    const padOuter = template === "polaroid" ? 56 : 0;
    const innerX = padOuter;
    const innerY = padOuter;
    const innerW = width - padOuter * 2;
    const innerH = template === "polaroid" ? height - padOuter - 168 : height;

    // Outer polaroid frame if selected
    if (template === "polaroid") {
      ctx.fillStyle = "#FAF5EC";
      ctx.fillRect(0, 0, width, height);
    }

    ctx.save();
    if (template === "polaroid") {
      roundRect(ctx, innerX, innerY, innerW, innerH, 20);
      ctx.clip();
    }

    // Wall Backdrop
    if (theme === "espresso-brick") {
      ctx.fillStyle = "#221610";
      ctx.fillRect(innerX, innerY, innerW, innerH);
      const brick = await loadImgSafe(ASSETS.bgCozyBrick);
      if (brick) {
        ctx.save();
        ctx.globalAlpha = 0.56;
        drawCoverImg(ctx, brick, innerX, innerY, innerW, innerH);
        ctx.restore();
      }
      const scrim = ctx.createLinearGradient(0, innerY, 0, innerY + innerH);
      scrim.addColorStop(0, "rgba(28,18,13,0.72)");
      scrim.addColorStop(1, "rgba(18,11,8,0.86)");
      ctx.fillStyle = scrim;
      ctx.fillRect(innerX, innerY, innerW, innerH);
    } else if (theme === "custom-photo" && libState.customWallpaper) {
      ctx.fillStyle = "#141a1d";
      ctx.fillRect(innerX, innerY, innerW, innerH);
      const custom = await loadImgSafe(libState.customWallpaper);
      if (custom) {
        ctx.save();
        ctx.globalAlpha = .6;
        ctx.filter = `blur(${Number(libState.wallpaperBlur ?? 2)}px)`;
        drawCoverImg(ctx, custom, innerX, innerY, innerW, innerH);
        ctx.restore();
      }
      const dim = (Number.isFinite(libState.wallpaperDim) ? libState.wallpaperDim : 48) / 100;
      ctx.fillStyle = `rgba(12, 16, 18, ${dim})`;
      ctx.fillRect(innerX, innerY, innerW, innerH);
    } else {
      const grad = ctx.createLinearGradient(0, innerY, width * 0.35, innerY + innerH);
      if (theme === "morning-sunbeam") {
        grad.addColorStop(0, "#F7F1E5"); grad.addColorStop(1, "#E5DAC6");
      } else if (theme === "fable-sky") {
        grad.addColorStop(0, "#245783"); grad.addColorStop(1, "#4C87B5");
      } else if (theme === "sunset-glow") {
        grad.addColorStop(0, "#753B54"); grad.addColorStop(0.5, "#C77150"); grad.addColorStop(1, "#4B2220");
      } else if (theme === "rainy-window") {
        grad.addColorStop(0, "#152332"); grad.addColorStop(0.55, "#1E3448"); grad.addColorStop(1, "#0E1823");
      } else if (theme === "starry-attic") {
        grad.addColorStop(0, "#10172A"); grad.addColorStop(0.6, "#1C2746"); grad.addColorStop(1, "#0A0F1C");
      } else {
        grad.addColorStop(0, "#183C30"); grad.addColorStop(0.55, "#102820"); grad.addColorStop(1, "#091813");
      }
      ctx.fillStyle = grad;
      ctx.fillRect(innerX, innerY, innerW, innerH);

      // Subtle ambient lamp halo (Fable editorial glow)
      const halo = ctx.createRadialGradient(width / 2, innerY + 120, 40, width / 2, innerY + 160, width * 0.65);
      halo.addColorStop(0, isLight ? "rgba(255,244,210,0.45)" : "rgba(240,196,120,0.16)");
      halo.addColorStop(1, "rgba(255,244,210,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(innerX, innerY, innerW, innerH);
    }

    const fg = isLight ? "#1E2923" : "#FAF3E8";
    const sub = isLight ? "rgba(30,41,35,0.72)" : "rgba(250,243,232,0.78)";
    const titleFont =
      fontStyle === "sans"
        ? "700 54px 'Inter', system-ui, sans-serif"
        : fontStyle === "italic"
        ? "italic 700 60px Georgia, serif"
        : "700 58px Georgia, serif";

    const booksArr = Object.values(libState.books);
    const finishedCount = booksArr.filter((b) => b.status === "finished").length;
    const readingCount = booksArr.filter((b) => b.status === "reading").length;
    const goal = Math.max(1, libState.yearlyGoal || 12);
    const goalPct = Math.min(100, Math.round((finishedCount / goal) * 100));

    // Header inside backdrop (unless Polaroid puts caption in white chin)
    let shelfAreaTop = innerY + 170;
    if (template !== "polaroid") {
      ctx.textAlign = "center";
      ctx.fillStyle = fg;
      ctx.font = titleFont;
      ctx.fillText(captionText || libState.libraryName || "Thư Viện Của Tôi", width / 2, innerY + 108);

      if (subtitle) {
        ctx.fillStyle = sub;
        ctx.font = "500 22px system-ui, sans-serif";
        ctx.fillText(subtitle, width / 2, innerY + 148);
      }

      if (template === "poster" && showStats) {
        const pillY = innerY + (subtitle ? 182 : 148);
        const pillW = Math.min(720, innerW - 110);
        const pillX = (width - pillW) / 2;
        roundRect(ctx, pillX, pillY, pillW, 66, 33);
        ctx.fillStyle = isLight ? "rgba(255,255,255,0.72)" : "rgba(10,18,15,0.52)";
        ctx.fill();
        ctx.strokeStyle = isLight ? "rgba(30,41,35,0.12)" : "rgba(243,201,126,0.32)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.font = "600 21px system-ui, sans-serif";
        ctx.fillStyle = fg;
        ctx.textAlign = "center";
        ctx.fillText(
          `${booksArr.length} cuốn  ·  ${readingCount} đang đọc  ·  Mục tiêu ${finishedCount}/${goal} (${goalPct}%)`,
          width / 2,
          pillY + 41
        );
        shelfAreaTop = pillY + 110;
      } else {
        shelfAreaTop = innerY + (subtitle ? 210 : 178);
      }
    } else {
      shelfAreaTop = innerY + 72;
    }

    // Preload images
    const coverMap = new Map();
    const accMap = new Map();
    const shelves = libState.shelves.slice(0, shelfCount);
    const materials = shelves.map(s => shelfMaterials(s, libState));
    const placed = new Set(shelves.flatMap(s => s.items.map(item => item.id)));
    const textures = new Map();
    const sources = new Set(materials.flatMap(m => [m.bay, m.plank, m.trim, m.post]).filter(Boolean));
    const { getBookDimensions, computePairGapAdjustment, gap } = window.REBookReader.shelfLayout;

    await Promise.all([
      ...Array.from(sources, async src => textures.set(src, await loadImgSafe(src))),
      ...booksArr.filter(b => placed.has(b.id)).map(async (b) => {
        if (b.coverImage) {
          const im = await loadImgSafe(b.coverImage);
          if (im) coverMap.set(b.id, im);
        }
      }),
      ...(showAccessories
        ? Object.values(libState.accessories).filter(a => placed.has(a.id)).map(async (a) => {
            const spec = getAccessorySpec(a.type, a.customText, a.turned);
            let src = spec.src;
            if (spec.lockedKeepsake) {
              try { src = drawGlobe(globeAngle(a))?.toDataURL() || src; } catch { /* static event art */ }
            } else src = await angleView(a,spec).catch(() => spec.src);
            const img = await loadImgSafe(src);
            const width = spec.isMayPet && img && img.naturalWidth && img.naturalHeight
              ? Math.max(48, Math.round((spec.height * img.naturalWidth) / img.naturalHeight))
              : spec.width;
            accMap.set(a.id, { ...spec, width, img, flipped: !spec.lockedKeepsake && !spec.city && Boolean(a.flipped) });
          })
        : [])
    ]);

    const shelfAreaBottom = innerY + innerH - (template === "polaroid" ? 48 : 88);
    const availH = Math.max(260, shelfAreaBottom - shelfAreaTop);
    const stepY = Math.min(402, availH / Math.max(1, shelfCount));
    shelfAreaTop += (availH - stepY * shelfCount) / 2;
    const shelfX = innerX + 62;
    const shelfW = innerW - 124;
    const usableW = shelfW - 44;

    for (let sIdx = 0; sIdx < shelfCount; sIdx++) {
      const shelf = libState.shelves[sIdx];
      const plankY = Math.round(shelfAreaTop + (sIdx + 1) * stepY - 52);

      const material = materials[sIdx];
      const bay = textures.get(material.bay);
      const plank = textures.get(material.plank);
      const trim = textures.get(material.trim);
      const bayHeight = Math.max(70, Math.min(245, stepY - (showShelfNames ? 113 : 82)));
      if (showShelfNames) {
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = sub;
        ctx.font = "600 20px Georgia, serif";
        ctx.fillText(shelf.name, shelfX + 6, plankY - bayHeight - 10, shelfW - 12);
      }
      if (bay) {
        ctx.drawImage(bay, shelfX, plankY - bayHeight, shelfW, bayHeight);
        const shade = ctx.createLinearGradient(0, plankY - bayHeight, 0, plankY);
        shade.addColorStop(0, "#1b0c0699");
        shade.addColorStop(.35, "#1b0c0626");
        shade.addColorStop(1, "#1b0c0666");
        ctx.fillStyle = shade;
        ctx.fillRect(shelfX + 16, plankY - bayHeight + 6, shelfW - 32, bayHeight - 6);
      }
      ctx.save();
      ctx.shadowColor = "#12090299";
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 10;
      if (plank) ctx.drawImage(plank, shelfX, plankY - 6, shelfW, 38);
      else {
        ctx.fillStyle = "#885532";
        ctx.fillRect(shelfX, plankY, shelfW, 30);
      }
      ctx.restore();

      const items = showAccessories ? shelf.items : shelf.items.filter((it) => it.kind === "book");
      const slots = groupSlotsFn(items, libState.books, libState.accessories);
      const widths = slots.map(sl => {
        if (sl.type === "book") {
          const dim = getBookDimensions(sl.book.spine);
          return sl.book.pose === "cover-front" ? dim.coverW + 5 : dim.w;
        }
        if (sl.type === "stack") return Math.max(...sl.books.map(b => getBookDimensions(b.spine).h));
        return accMap.get(sl.accessory.id)?.width || 100;
      });
      const gaps = slots.map((sl, i) => i ? gap + computePairGapAdjustment(slots[i-1], sl) : 0);
      const cuts = shelfPartitions(slots, material.partition);
      for (const index of cuts) gaps[index] = 60;
      const totalW = widths.reduce((sum, width, i) => sum + width + gaps[i], 0);
      const overhang = sl => sl?.type === "book" ? getBookDimensions(sl.book.spine).h * Math.sin((sl.book.leanAngle || 10) * Math.PI / 180) : 0;
      const left = slots[0]?.book?.pose === "leaning-left" ? overhang(slots[0]) : 0;
      const last = slots[slots.length - 1];
      const right = last?.book?.pose === "leaning-right" ? overhang(last) : 0;
      const scale = Math.min(1.12, (bayHeight - 18) / 192, (usableW - 40) / Math.max(1, totalW + left + right));
      ctx.save();
      ctx.translate(shelfX + 42 + left * scale, plankY);
      ctx.scale(scale, scale);
      let cx = 0;

      for (const [i, sl] of slots.entries()) {
        if (cuts.has(i) && textures.get(material.post)) {
          ctx.save();
          ctx.translate(cx + 23, 0);
          ctx.shadowColor = "#1b0a06aa";
          ctx.shadowBlur = 10;
          ctx.drawImage(textures.get(material.post), 0, -bayHeight/scale, 14, bayHeight/scale);
          ctx.restore();
        }
        cx += gaps[i];
        const slotWidth = widths[i];
        if (sl.type === "book") {
          const b = sl.book;
          if (b.pose === "cover-front") {
            const bh = getBookDimensions(b.spine).h;
            const bw = getBookDimensions(b.spine).coverW;
            ctx.fillStyle = "#EFE6D5";
            roundRect(ctx, cx + bw - 2, -bh + 3, 6, bh - 6, 2);
            ctx.fill();
            ctx.save();
            ctx.shadowColor = "rgba(0,0,0,0.42)";
            ctx.shadowBlur = 16;
            ctx.shadowOffsetY = 8;
            roundRect(ctx, cx, -bh, bw, bh, 5);
            ctx.fillStyle = b.spine.bgColor;
            ctx.fill();
            ctx.restore();
            const im = coverMap.get(b.id);
            if (im) {
              ctx.save();
              roundRect(ctx, cx, -bh, bw, bh, 5);
              ctx.clip();
              drawCoverImg(ctx, im, cx, -bh, bw, bh);
              const sc = ctx.createLinearGradient(0, -52, 0, 0);
              sc.addColorStop(0, "rgba(0,0,0,0)");
              sc.addColorStop(1, "rgba(0,0,0,0.8)");
              ctx.fillStyle = sc;
              ctx.fillRect(cx, -52, bw, 52);
              ctx.fillStyle = "#FAF3E8";
              ctx.textAlign = "left";
              ctx.font = "600 12px Georgia, serif";
              ctx.fillText(b.title.length > 16 ? `${b.title.slice(0, 15)}…` : b.title, cx + 8, -12);
              ctx.restore();
            } else {
              ctx.fillStyle = b.spine.textColor;
              ctx.textAlign = "center";
              ctx.font = "700 13px Georgia, serif";
              ctx.fillText(b.title.slice(0, 14), cx + bw / 2, -bh / 2);
            }
          } else {
            const { w: bw, h: bh } = getBookDimensions(b.spine);
            const tilt = (b.leanAngle || 10) * Math.PI / 180 * (b.pose === "leaning-left" ? -1 : b.pose === "leaning-right" ? 1 : 0);
            ctx.save();
            const pivot = tilt < 0 ? 0 : tilt > 0 ? bw : bw / 2;
            ctx.translate(cx + pivot, 0);
            ctx.rotate(tilt);
            ctx.translate(bw / 2 - pivot, 0);

            ctx.shadowColor = "rgba(0,0,0,0.36)";
            ctx.shadowBlur = 10;
            ctx.shadowOffsetY = 4;
            roundRect(ctx, -bw / 2, -bh, bw, bh, 4);
            ctx.fillStyle = b.spine.bgColor;
            ctx.fill();
            ctx.shadowColor = "transparent";
            const cyl = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
            cyl.addColorStop(0, "rgba(255,255,255,0.22)");
            cyl.addColorStop(0.25, "rgba(255,255,255,0.03)");
            cyl.addColorStop(0.85, "rgba(0,0,0,0.1)");
            cyl.addColorStop(1, "rgba(0,0,0,0.28)");
            ctx.fillStyle = cyl;
            roundRect(ctx, -bw / 2, -bh, bw, bh, 4);
            ctx.fill();
            if (b.spine.emblem !== "none") {
              ctx.fillStyle = b.spine.accentColor;
              ctx.fillRect(-bw / 2 + 4, -bh + 10, bw - 8, 2.2);
              ctx.fillRect(-bw / 2 + 4, -13, bw - 8, 2.2);
            }
            ctx.save();
            ctx.translate(0, -bh / 2 + 4);
            ctx.rotate(Math.PI / 2);
            ctx.fillStyle = b.spine.textColor;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.font = "700 13px Georgia, serif";
            ctx.fillText(b.title.length > 18 ? `${b.title.slice(0, 17)}…` : b.title, 0, 0);
            ctx.restore();
            ctx.restore();
          }
        } else if (sl.type === "stack") {
          let sy = 0;
          for (let i = 0; i < sl.books.length; i++) {
            const sb = sl.books[i];
            const sh = sb.spine.thickness === "thick" ? 34 : sb.spine.thickness === "slim" ? 26 : 30;
            const len = getBookDimensions(sb.spine).h;
            const ox = (slotWidth - len) / 2 + (i % 2 === 0 ? 0 : 4);
            roundRect(ctx, cx + ox, sy - sh, len, sh, 4);
            ctx.fillStyle = sb.spine.bgColor;
            ctx.fill();
            ctx.fillStyle = sb.spine.textColor;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.font = "600 13px Georgia, serif";
            ctx.fillText(sb.title.length > 18 ? `${sb.title.slice(0, 17)}…` : sb.title, cx + ox + 14, sy - sh / 2);
            sy -= sh + 1;
          }
        } else if (sl.type === "accessory") {
          const ac = accMap.get(sl.accessory.id);
          if (ac && ac.img) {
            const w = ac.width, h = ac.height;
            ctx.save();
            ctx.translate(cx + w / 2, 0);
            ctx.fillStyle = "#160b0680";
            ctx.beginPath();
            ctx.ellipse(0, -1, w * .42, 4, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.save();
            if (ac.flipped) ctx.scale(-1, 1);
            ctx.shadowColor = "#180a0680";
            ctx.shadowBlur = 9;
            ctx.shadowOffsetY = 3;
            const fit = Math.min(w/ac.img.naturalWidth, h/ac.img.naturalHeight);
            const iw = ac.img.naturalWidth*fit, ih = ac.img.naturalHeight*fit;
            ctx.drawImage(ac.img, -iw/2, -ih, iw, ih);
            ctx.restore();
            if (ac.city) {
              const face = clockFace(yawOf(sl.accessory));
              ctx.translate(face.shift*w/100,0);
              ctx.transform(face.scale,face.rise,0,1,0,0);
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillStyle = "#ffda94";
              ctx.font = "600 10px system-ui";
              ctx.fillText(ac.city, 0, -.71*h, w*.77);
              ctx.fillStyle = "#fff6df";
              ctx.font = "bold 27px monospace";
              ctx.fillText(ac.time, 0, -.44*h);
            }
            ctx.restore();
          }
        }
        cx += slotWidth;
      }
      ctx.restore();
      if (trim) ctx.drawImage(trim, shelfX, plankY + material.trimTop, shelfW, material.trimHeight);
    }

    if (template !== "polaroid") {
      ctx.textAlign = "center";
      ctx.fillStyle = sub;
      ctx.font = "600 20px system-ui, sans-serif";
      ctx.fillText(`${handleText || libState.ownerHandle || "RE:SEARCH"}  ·  RE:SEARCH Thư Viện`, width / 2, innerY + innerH - 36);
    }

    ctx.restore();

    // Polaroid bottom chin caption
    if (template === "polaroid") {
      ctx.textAlign = "left";
      ctx.fillStyle = "#1F2622";
      ctx.font = fontStyle === "sans" ? "700 40px system-ui, sans-serif" : "italic 700 44px Georgia, serif";
      ctx.fillText(captionText || libState.libraryName || "My Shelfie", padOuter + 8, height - 92);

      ctx.fillStyle = "#5C6861";
      ctx.font = "500 22px system-ui, sans-serif";
      ctx.fillText(
        subtitle || `${handleText || libState.ownerHandle || "RE:SEARCH"} · ${booksArr.length} cuốn sách`,
        padOuter + 8,
        height - 50
      );

      ctx.textAlign = "right";
      ctx.font = "600 20px ui-monospace, monospace";
      ctx.fillStyle = "#8C968F";
      ctx.fillText(showStats ? `${finishedCount}/${goal} · RE:SEARCH` : "RE:SEARCH", width - padOuter - 8, height - 50);
    }

    return canvas.toDataURL("image/png");
  }

  window.RSCozyArt = {
    ASSETS,
    CURATED_COVERS,
    WALL_THEMES,
    WOOD_FINISHES,
    SHELF_TRIMS,
    SPINE_SWATCHES,
    ACCESSORY_CATALOG,
    BOOKMARK_ART,
    BOOKMARK_TEMPLATES,
    zones, zoneLabel, nowHHMM, poseClock, getAccessorySpec, yawOf, angleView, modelFor, renderAngle,
    syncDeskClocks, syncNoelGlobes, globeSpins, globeAngle, setGlobeAngle, drawGlobe,
    renderEmblemSvg,
    shelfMaterials, shelfPartitions,
    studioAsset,
    renderBookmarkGraphicHtml,
    renderBackdropDecorHtml,
    renderShelfiePng,
    audio: new CozyAudioEngine()
  };
})();
