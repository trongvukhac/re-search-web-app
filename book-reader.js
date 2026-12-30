/* RE:SEARCH — Cozy Personal Library ("Thư viện của tôi"), Physics Bookshelf, Radial Ring & Unified Reader */
(function () {
  "use strict";

  const DB_NAME = "research_local_shelf";
  const DB_VERSION = 2;
  const PDFJS_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.8.69/pdf.min.mjs";
  const PDFJS_WORKER_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.8.69/pdf.worker.min.mjs";

  const MAX_SHELF_CAPACITY = 30;
  const SHELF_ROW_GAP = 10;
  const MAX_LEAN_DEG = 40;
  const BOOK_HEIGHTS = { short: 152, medium: 172, tall: 192 };
  const BOOK_WIDTHS = { slim: 32, normal: 39, thick: 46 };
  const BADGE_COLORS = [
    "#194a3a", "#8C5735", "#C97268", "#2E4057", "#7C5C8A",
    "#B8862D", "#5E6B47", "#3C3E40", "#A64B4B", "#2F6F6F"
  ];

  function getBookDimensions(spine) {
    const h = BOOK_HEIGHTS[spine?.height] || BOOK_HEIGHTS.medium;
    const w = BOOK_WIDTHS[spine?.thickness] || BOOK_WIDTHS.normal;
    return { h, w, coverW: Math.round(h * 0.69) };
  }

  function getDefaultLibraryName() {
    const fullName = String(window.session?.displayName || "").trim();
    return fullName ? `Thư viện của ${fullName}` : "Thư viện của tôi";
  }

  const POSE_LABELS = {
    standing: "Đứng thẳng",
    "leaning-left": "Nghiêng trái",
    "leaning-right": "Nghiêng phải",
    "cover-front": "Quay bìa trước",
    stacked: "Xếp ngang"
  };

  const STATUS_LABELS = {
    reading: "Đang đọc",
    "up-next": "Sắp đọc",
    finished: "Đã xong"
  };

  const DEFAULT_SPINE = {
    bgColor: "#194a3a",
    accentColor: "#F3D299",
    textColor: "#FAF3E8",
    material: "linen",
    emblem: "bands",
    font: "serif",
    height: "medium",
    thickness: "normal"
  };

  const DEFAULT_BOOKMARK_DESIGN = {
    category: "vertical",
    templateId: "bm_classic",
    accentColor: "#dbad60",
    customCaption: "đọc tiếp"
  };

  let dbPromise = null;
  let pdfjsPromise = null;
  let saveTimer = null;
  let toastTimer = null;
  let animClearTimer = null;
  let focusTimerInterval = null;
  let suppressClickUntil = 0;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function art() {
    return window.RSCozyArt;
  }

  function notify(msg) {
    if (typeof window.toast === "function") window.toast(msg);
    else console.log("[PersonalLibrary]", msg);
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function uid(prefix = "id") {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function getContrastingText(bgHex) {
    const clean = String(bgHex || "#194a3a").replace("#", "").trim();
    const norm = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0").slice(0, 6);
    const r = parseInt(norm.slice(0, 2), 16) || 30;
    const g = parseInt(norm.slice(2, 4), 16) || 60;
    const b = parseInt(norm.slice(4, 6), 16) || 50;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.58 ? "#221812" : "#FAF3E8";
  }

  function hexToHsl(hex) {
    const clean = String(hex || "#194a3a").replace("#", "").trim();
    const norm = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0").slice(0, 6);
    const r = (parseInt(norm.slice(0, 2), 16) || 0) / 255;
    const g = (parseInt(norm.slice(2, 4), 16) || 0) / 255;
    const b = (parseInt(norm.slice(4, 6), 16) || 0) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  function getProgressPct(book) {
    if (!book || book.totalPages <= 0) return 0;
    return Math.round((Math.min(Math.max(book.currentPage || 0, 0), book.totalPages) / book.totalPages) * 100);
  }

  /* ==================== DEFAULT SEED LIBRARY ==================== */
  function createDefaultLibraryState() {
    const owner = (window.session && window.session.displayName) ? `@${window.session.displayName}` : "@ThanhVienRESEARCH";
    return {
      id: "main",
      libraryName: getDefaultLibraryName(),
      ownerHandle: owner,
      wallTheme: "emerald-study",
      woodFinish: "oak-brass",
      frameStyle: "cabinet",
      customWallpaper: "",
      wallpaperDim: 48,
      wallpaperBlur: 2,
      atmosphere: {
        spotlight: true,
        sunbeams: true,
        particles: true
      },
      yearlyGoal: 12,
      readingMinutes: 0,
      shelves: [
        {
          id: "shelf-1",
          name: "Tầng 1",
          badgeColor: "#194a3a",
          woodFinish: "oak-brass",
          trimDecor: "none",
          items: [
            { kind: "book", id: "seed-pr-theory" },
            { kind: "accessory", id: "acc-globe" }
          ]
        }
      ],
      accessories: {
        "acc-globe": { id: "acc-globe", type: "vintage_globe", label: "Quả địa cầu cổ" }
      },
      books: {
        "seed-pr-theory": {
          id: "seed-pr-theory",
          title: "Public Relations Theory: Application and Understanding",
          author: "Brigitta R. Brunner",
          genre: "Truyền thông · Quan hệ công chúng",
          status: "reading",
          pose: "cover-front",
          rating: 5,
          currentPage: 1,
          totalPages: 457,
          coverImage: "/public/assets/bookshelf/cover_pr_theory.jpg",
          hasPdf: true,
          pdfUrl: "/public/assets/bookshelf/public-relations-theory.pdf",
          favorite: false,
          spine: {
            bgColor: "#141e3c",
            accentColor: "#f3c653",
            textColor: "#f8fafc",
            material: "cloth",
            emblem: "globe",
            font: "serif",
            height: "tall",
            thickness: "thick"
          },
          review: "",
          bookmarks: [],
          notes: [],
          samplePages: [
            {
              chapter: "Giới thiệu",
              title: "Public Relations Theory: Application and Understanding",
              paragraphs: [
                "Biên tập: Brigitta R. Brunner · Wiley Blackwell (2019).",
                "Cuốn sách tổng hợp các lý thuyết nền tảng và ứng dụng thực tiễn của ngành Quan hệ công chúng hiện đại."
              ]
            }
          ],
          addedAt: "2026-12-23"
        }
      }
    };
  }

  /* ==================== RUNTIME STATE ==================== */
  const state = {
    lib: null,
    hydrated: false,
    legacyBookmarks: [],
    notes: [],
    quotes: [],

    // UI filtering & sorting
    filterTab: "all",
    filterBarOpen: false,
    searchQuery: "",
    sortMode: "custom",
    badgeColorPickerShelfId: null,
    leanAngles: {}, // bookId -> deg (positive magnitude)
    leanGapAdjust: {}, // "shelfId:slotIdx" -> px margin adjustment on left of slot

    // Radial Action Ring state
    radial: null, // { kind: 'book'|'accessory', id, shelfId, rect, showPoseArc: boolean, confirmDelete: boolean }

    // Physics feedback state
    physicsToast: null,
    recentlyFallenIds: new Set(),
    stackBlockingIds: new Set(),
    blockedBookId: null,

    // Pointer Drag & Drop state
    drag: null,

    // Unified Reader state (#bookReaderModal)
    currentBook: null,
    pdfDoc: null,
    currentPage: 1,
    totalPages: 0,
    zoom: 1,
    fontSize: 18,
    mode: localStorage.getItem("re_br_mode") || "spread",
    paper: localStorage.getItem("re_br_paper") || "ivory",
    ambient: "off",
    timerRunning: false,
    elapsedSeconds: 0,
    drawerOpen: false,
    drawerTab: "notes",
    draftBmDesign: { ...DEFAULT_BOOKMARK_DESIGN },
    qnTab: "quote",
    qnTheme: "ivory",
    qnHlColor: "amber",
    sentences: [],
    selStart: -1,
    selEnd: -1,
    renderToken: 0,
    scrollObserver: null,
    scrollHandler: null,
    scrollRafId: null,
    isProgrammaticScroll: false,

    // Active studio modal state
    studioDraft: null,
    hubTab: "stats",
    shelfiePreviewUrl: "",
    shelfieRendering: false
  };

  // Achievement reading tracker hook required by public/assets/titles/ui.js
  window.rsBookPage = () =>
    state.currentBook && $("#bookReaderModal")?.open
      ? {
          book: state.currentBook.id,
          page: state.currentPage,
          pages: Math.max(1, state.totalPages),
          spread: Boolean(state.pdfDoc) && getEffectiveMode() === "spread"
        }
      : null;

  /* ==================== INDEXEDDB STORAGE & MIGRATION ==================== */
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("books")) db.createObjectStore("books", { keyPath: "id" });
        if (!db.objectStoreNames.contains("files")) db.createObjectStore("files", { keyPath: "id" });
        if (!db.objectStoreNames.contains("bookmarks")) {
          const bm = db.createObjectStore("bookmarks", { keyPath: "id" });
          bm.createIndex("bookId", "bookId", { unique: false });
        }
        if (!db.objectStoreNames.contains("notes")) {
          const nt = db.createObjectStore("notes", { keyPath: "id" });
          nt.createIndex("bookId", "bookId", { unique: false });
        }
        if (!db.objectStoreNames.contains("quotes")) {
          db.createObjectStore("quotes", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("library_state")) {
          db.createObjectStore("library_state", { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function idbGetAll(storeName) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(storeName, key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPut(storeName, value) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(value);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbDelete(storeName, key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function mapCoverThemeToHex(theme) {
    const map = {
      emerald: "#194a3a",
      leather: "#7a4d2b",
      navy: "#1e3a6e",
      burgundy: "#721c2e",
      charcoal: "#2c3540",
      amber: "#a86422"
    };
    return map[theme] || "#194a3a";
  }

  function normalizeBookmarkCategories(bookmarks) {
    if (!Array.isArray(bookmarks)) return;
    for (const mark of bookmarks) {
      if (mark?.design?.category === "painted") mark.design.category = "vertical";
    }
  }

  function normalizeLoadedLibrary(lib) {
    const base = createDefaultLibraryState();
    const merged = {
      ...base,
      ...lib,
      id: "main",
      atmosphere: { ...base.atmosphere, ...(lib.atmosphere || {}) },
      books: { ...(lib.books || {}) },
      accessories: { ...(lib.accessories || {}) },
      shelves: Array.isArray(lib.shelves) && lib.shelves.length > 0 ? lib.shelves : base.shelves
    };

    for (const book of Object.values(merged.books)) normalizeBookmarkCategories(book?.bookmarks);

    // Assign stable stackIds & badge colors
    merged.shelves.forEach((shelf, idx) => {
      shelf.woodFinish = shelf.woodFinish || merged.woodFinish || "oak-brass";
      shelf.trimDecor = shelf.trimDecor || "none";
      shelf.badgeColor = shelf.badgeColor || BADGE_COLORS[idx % BADGE_COLORS.length];
      let runStackId = null;
      let runCount = 0;
      for (const ref of shelf.items) {
        if (ref.kind === "book" && merged.books[ref.id]?.pose === "stacked") {
          const b = merged.books[ref.id];
          if (b.stackId) {
            runStackId = b.stackId;
            runCount = 1;
          } else {
            if (!runStackId || runCount >= 5) {
              runStackId = uid("stk");
              runCount = 0;
            }
            b.stackId = runStackId;
            runCount++;
          }
        } else {
          runStackId = null;
          runCount = 0;
        }
      }
    });
    const defaultName = getDefaultLibraryName();
    if (
      window.session?.displayName &&
      (!merged.libraryName || merged.libraryName === "Thư Viện Của Tôi" || merged.libraryName === "Thư viện của tôi")
    ) {
      merged.libraryName = defaultName;
    }
    const solved = resolveBookshelfPhysics(merged.shelves, merged.books, merged.accessories);
    merged.books = solved.books;
    merged.shelves = solved.shelves;
    return merged;
  }

  function persistLibraryDebounced() {
    if (!state.hydrated || !state.lib) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        await idbPut("library_state", state.lib);
        // Sync books metadata to legacy `books` store for REBookReader.listShareableTitles()
        const existingLegacy = await idbGetAll("books");
        const activeIds = new Set(Object.keys(state.lib.books));
        for (const old of existingLegacy) {
          if (!activeIds.has(old.id)) await idbDelete("books", old.id);
        }
        for (const b of Object.values(state.lib.books)) {
          await idbPut("books", {
            id: b.id,
            title: b.title,
            author: b.author,
            totalPages: b.totalPages,
            currentPage: b.currentPage,
            hasPdf: Boolean(b.hasPdf),
            coverImage: b.coverImage || "",
            updatedAt: Date.now()
          });
        }
      } catch (err) {
        console.error("Failed persisting library state:", err);
      }
    }, 120);
  }

  async function hydrateAllData() {
    try {
      const [savedLib, legacyBooks, bookmarks, notes, quotes] = await Promise.all([
        idbGet("library_state", "main"),
        idbGetAll("books"),
        idbGetAll("bookmarks"),
        idbGetAll("notes"),
        idbGetAll("quotes")
      ]);

      normalizeBookmarkCategories(bookmarks);
      state.legacyBookmarks = bookmarks.sort((a, b) => a.page - b.page);
      state.notes = notes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      state.quotes = quotes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

      if (savedLib) {
        state.lib = normalizeLoadedLibrary(savedLib);
        // Merge any newly uploaded legacy books if added externally
        for (const lb of legacyBooks) {
          if (!state.lib.books[lb.id] && lb.title) {
            const fileRec = await idbGet("files", lb.id);
            if (fileRec) {
              const bg = mapCoverThemeToHex(lb.coverTheme);
              state.lib.books[lb.id] = {
                id: lb.id,
                title: lb.title,
                author: lb.author || "Tài liệu PDF cá nhân",
                genre: "Sách PDF",
                status: (lb.currentPage || 1) >= (lb.totalPages || 1) ? "finished" : "reading",
                pose: lb.coverImage ? "cover-front" : "standing",
                rating: 0,
                currentPage: lb.currentPage || 1,
                totalPages: lb.totalPages || 1,
                coverImage: lb.coverImage || "",
                hasPdf: true,
                pdfFileName: `${lb.title}.pdf`,
                spine: { ...DEFAULT_SPINE, bgColor: bg, textColor: getContrastingText(bg) },
                review: "",
                bookmarks: bookmarks.filter((m) => m.bookId === lb.id).map((m) => ({
                  id: m.id,
                  page: m.page,
                  label: m.label || `Trang ${m.page}`,
                  createdAt: new Date(m.createdAt || Date.now()).toISOString().slice(0, 10),
                  design: m.design || { ...DEFAULT_BOOKMARK_DESIGN }
                })),
                notes: [],
                addedAt: new Date(lb.createdAt || Date.now()).toISOString().slice(0, 10),
                favorite: false
              };
              state.lib.shelves[0].items.unshift({ kind: "book", id: lb.id });
            }
          }
        }
      } else {
        const fresh = createDefaultLibraryState();
        if (legacyBooks.length > 0) {
          const migratedRefs = [];
          for (const lb of legacyBooks) {
            const bg = mapCoverThemeToHex(lb.coverTheme);
            fresh.books[lb.id] = {
              id: lb.id,
              title: lb.title || "Tài liệu PDF",
              author: lb.author || "Tài liệu PDF cá nhân",
              genre: "Tài liệu NCKH",
              status: (lb.currentPage || 1) >= (lb.totalPages || 1) ? "finished" : "reading",
              pose: lb.coverImage ? "cover-front" : "standing",
              rating: 5,
              currentPage: lb.currentPage || 1,
              totalPages: Math.max(1, lb.totalPages || 1),
              coverImage: lb.coverImage || "",
              hasPdf: true,
              pdfFileName: `${lb.title || "document"}.pdf`,
              spine: { ...DEFAULT_SPINE, bgColor: bg, textColor: getContrastingText(bg) },
              review: "",
              bookmarks: bookmarks.filter((m) => m.bookId === lb.id).map((m) => ({
                id: m.id,
                page: m.page,
                label: m.label || `Trang ${m.page}`,
                createdAt: new Date(m.createdAt || Date.now()).toISOString().slice(0, 10),
                design: m.design || { ...DEFAULT_BOOKMARK_DESIGN }
              })),
              notes: [],
              addedAt: new Date(lb.createdAt || Date.now()).toISOString().slice(0, 10),
              favorite: true
            };
            migratedRefs.push({ kind: "book", id: lb.id });
          }
          fresh.shelves.unshift({
            id: "shelf-migrated",
            name: "Tài Liệu PDF Đã Lưu Của Tôi",
            woodFinish: "oak-brass",
            trimDecor: "brass-rail",
            items: [...migratedRefs, { kind: "accessory", id: "acc-migrated-plant" }]
          });
          fresh.accessories["acc-migrated-plant"] = {
            id: "acc-migrated-plant",
            type: "potted_succulent",
            label: "Chậu Sen Đá Trắng"
          };
        }
        state.lib = normalizeLoadedLibrary(fresh);
        await idbPut("library_state", state.lib);
      }

      state.hydrated = true;
      renderPersonalLibrary();
    } catch (err) {
      console.error("Hydrate Personal Library error:", err);
      state.lib = normalizeLoadedLibrary(createDefaultLibraryState());
      state.hydrated = true;
      renderPersonalLibrary();
    }
  }

  /* ==================== BOOKSHELF SLOTS & TRUE 2D PHYSICS ENGINE ==================== */
  function groupShelfSlots(items, booksMap, accessoriesMap, allowedBookIds, hideAccessories = false) {
    const slots = [];
    let pendingStack = [];
    let pendingStackId = null;
    let stackStart = -1;
    let stackEnd = -1;

    const flush = () => {
      if (pendingStack.length > 0) {
        slots.push({
          type: "stack",
          stackId: pendingStackId || pendingStack[0].stackId || "stk",
          books: [...pendingStack],
          startIndex: stackStart,
          endIndex: stackEnd
        });
        pendingStack = [];
        pendingStackId = null;
        stackStart = -1;
        stackEnd = -1;
      }
    };

    for (let i = 0; i < items.length; i++) {
      const ref = items[i];
      if (ref.kind === "accessory") {
        if (hideAccessories) continue;
        const acc = accessoriesMap[ref.id];
        if (!acc) continue;
        flush();
        slots.push({ type: "accessory", accessory: acc, startIndex: i, endIndex: i });
      } else {
        const book = booksMap[ref.id];
        if (!book) continue;
        if (allowedBookIds && !allowedBookIds.has(book.id)) continue;

        if (book.pose === "stacked") {
          const bStackId = book.stackId || `auto_${i}`;
          if (pendingStack.length > 0 && (pendingStackId !== bStackId || pendingStack.length >= 5)) {
            flush();
          }
          if (pendingStack.length === 0) {
            stackStart = i;
            pendingStackId = bStackId;
          }
          pendingStack.push(book);
          stackEnd = i;
        } else {
          flush();
          slots.push({ type: "book", book, startIndex: i, endIndex: i });
        }
      }
    }
    flush();
    return slots;
  }

  /**
   * PHYSICS LAW #1: Horizontal Stack Top-Down Lock
   * Returns books resting directly ON TOP of `bookId` inside the same horizontal stack.
   * If `buriedCount > 0`, the book CANNOT be moved until upper books are unstacked first!
   */
  function getStackContext(bookId, lib = state.lib) {
    if (!lib) return { inStack: false, stackBooks: [], indexInStack: -1, booksAbove: [], buriedCount: 0, shelfId: null };
    for (const shelf of lib.shelves) {
      const slots = groupShelfSlots(shelf.items, lib.books, lib.accessories);
      for (const sl of slots) {
        if (sl.type === "stack") {
          const idx = sl.books.findIndex((b) => b.id === bookId);
          if (idx !== -1) {
            const booksAbove = sl.books.slice(idx + 1);
            return {
              inStack: true,
              stackId: sl.stackId,
              stackBooks: sl.books,
              indexInStack: idx,
              booksAbove,
              buriedCount: booksAbove.length,
              shelfId: shelf.id
            };
          }
        } else if (sl.type === "book" && sl.book.id === bookId) {
          return { inStack: false, stackBooks: [], indexInStack: -1, booksAbove: [], buriedCount: 0, shelfId: shelf.id };
        }
      }
    }
    return { inStack: false, stackBooks: [], indexInStack: -1, booksAbove: [], buriedCount: 0, shelfId: lib.shelves[0]?.id || null };
  }

  /**
   * Returns any leaning book(s) actively resting against the horizontal stack containing `bookId`.
   * When a leaning book rests on a stack, all books in that stack have their pose locked
   * until the leaning book is moved or stood upright first.
   */
  function getBracingLockInfo(bookId, lib = state.lib) {
    if (!lib) return { locked: false, leaningBooks: [] };
    for (const shelf of lib.shelves) {
      const slots = groupShelfSlots(shelf.items, lib.books, lib.accessories);
      for (let i = 0; i < slots.length; i++) {
        const sl = slots[i];
        if (sl.type !== "stack") continue;
        if (!sl.books.some((b) => b.id === bookId)) continue;
        const leaningBooks = [];
        const leftSlot = i > 0 ? slots[i - 1] : null;
        const rightSlot = i < slots.length - 1 ? slots[i + 1] : null;
        if (leftSlot?.type === "book" && leftSlot.book.pose === "leaning-right") {
          leaningBooks.push(leftSlot.book);
        }
        if (rightSlot?.type === "book" && rightSlot.book.pose === "leaning-left") {
          leaningBooks.push(rightSlot.book);
        }
        return { locked: leaningBooks.length > 0, leaningBooks };
      }
    }
    return { locked: false, leaningBooks: [] };
  }

  function triggerStackLockFeedback(bookId) {
    const brace = getBracingLockInfo(bookId);
    if (brace.locked) {
      const book = state.lib?.books[bookId];
      const leaner = brace.leaningBooks[0];
      state.blockedBookId = bookId;
      state.stackBlockingIds = new Set(brace.leaningBooks.map((b) => b.id));
      art()?.audio.playLockKnock();
      showPhysicsToast(
        `“${book?.title || "Chồng sách"}” đang đỡ “${leaner?.title || "sách nghiêng"}” — hãy đổi dáng sách nghiêng trước.`,
        "lock"
      );
      renderPersonalLibrary();
      if (animClearTimer) clearTimeout(animClearTimer);
      animClearTimer = setTimeout(() => {
        state.blockedBookId = null;
        state.stackBlockingIds = new Set();
        renderPersonalLibrary();
      }, 650);
      return true;
    }

    const ctx = getStackContext(bookId);
    if (ctx.buriedCount <= 0) return false;
    const book = state.lib?.books[bookId];
    const topBook = ctx.booksAbove[ctx.booksAbove.length - 1];
    state.blockedBookId = bookId;
    state.stackBlockingIds = new Set(ctx.booksAbove.map((b) => b.id));
    art()?.audio.playLockKnock();

    const msg =
      ctx.buriedCount === 1
        ? `Cuốn “${book?.title || "này"}” đang bị “${topBook?.title || "sách trên"}” đè lên — hãy xếp cuốn phía trên ra trước!`
        : `Cuốn “${book?.title || "này"}” bị ${ctx.buriedCount} cuốn chồng lên — hãy xếp cuốn “${topBook?.title || "trên cùng"}” ra trước!`;
    showPhysicsToast(msg, "lock");
    renderPersonalLibrary();

    if (animClearTimer) clearTimeout(animClearTimer);
    animClearTimer = setTimeout(() => {
      state.blockedBookId = null;
      state.stackBlockingIds = new Set();
      renderPersonalLibrary();
    }, 650);
    return true;
  }

  /**
   * PHYSICS LAW #2: Hidden Leaning Book Physics & Exact Contact Geometry
   * - Next to an accessory: reverts to `standing`.
   * - Next to empty side: topples flat (`stacked`).
   * - Next to a horizontal stack (`stacked`): leans until touching tallest edge of the stack;
   *   if required angle > 40 deg, topples flat ON TOP of that horizontal stack.
   * - Next to a same-direction leaning book: leans progressively more (+6 deg) to touch it;
   *   if angle > 40 deg, topples flat (`stacked`).
   * - Next to a standing / cover-front / opposite-leaning book: leans cleanly to touch (no overlap).
   */
  function getStackHeightPx(stackBooks) {
    let total = 0;
    for (const b of stackBooks) {
      const th = b?.spine?.thickness === "thick" ? 34 : b?.spine?.thickness === "slim" ? 26 : 30;
      total += th;
    }
    return total;
  }

  function resolveBookshelfPhysics(shelves, booksMap, accessoriesMap) {
    const nextBooks = { ...booksMap };
    const fallenEvents = [];
    const nextShelves = shelves.map((s) => ({ ...s, items: [...s.items] }));

    const computeBaseLeanForStack = (book, stackBooks) => {
      const dim = getBookDimensions(book.spine);
      const stackH = getStackHeightPx(stackBooks);
      // Realistic tilt angle against a horizontal stack:
      // 3 stacked books (~90px) -> ~25-28 deg (< 40 deg, rests cleanly & locks stack)
      // 2 stacked books (~60px) -> ~34-36 deg (< 40 deg, steeper lean & locks stack)
      // 1 stacked book (~30px)  -> ~43-44 deg (> 40 deg, topples flat onto the stack)
      const angleDeg = Math.round((1 - Math.min(1, stackH / Math.max(1, dim.h))) * 52);
      return Math.max(12, angleDeg);
    };

    for (const shelf of nextShelves) {
      const items = shelf.items;
      const len = items.length;
      const angleMap = {};
      const actions = []; // { index, id, type: 'stand'|'topple'|'topple-onto-stack', stackId?, targetStackIndex? }

      // Pass 1: find neighbor on leaning side
      for (let i = 0; i < len; i++) {
        const ref = items[i];
        if (ref.kind !== "book") continue;
        const b = nextBooks[ref.id];
        if (!b) continue;
        if (b.pose !== "leaning-left" && b.pose !== "leaning-right") continue;

        const dir = b.pose === "leaning-left" ? "left" : "right";
        const step = dir === "left" ? -1 : 1;
        const nbIdx = i + step;

        // Edge of shelf: nothing next to it -> topple flat
        if (nbIdx < 0 || nbIdx >= len) {
          actions.push({ index: i, id: b.id, title: b.title, dir, type: "topple" });
          continue;
        }

        const nbRef = items[nbIdx];
        // Next to an accessory -> revert to standing
        if (nbRef.kind === "accessory") {
          actions.push({ index: i, id: b.id, title: b.title, dir, type: "stand" });
          continue;
        }

        const nb = nextBooks[nbRef.id];
        if (!nb) {
          actions.push({ index: i, id: b.id, title: b.title, dir, type: "topple" });
          continue;
        }

        // Next to a horizontal stack -> compute angle to touch top edge
        if (nb.pose === "stacked") {
          const stackId = nb.stackId || uid("stk");
          const stackBooks = [];
          for (let k = nbIdx; k >= 0 && k < len; k += step) {
            const sr = items[k];
            if (sr.kind !== "book") break;
            const sb = nextBooks[sr.id];
            if (!sb || sb.pose !== "stacked") break;
            if (nb.stackId && sb.stackId && sb.stackId !== nb.stackId) break;
            stackBooks.push(sb);
          }
          const reqAngle = computeBaseLeanForStack(b, stackBooks);
          if (reqAngle > MAX_LEAN_DEG) {
            actions.push({ index: i, id: b.id, title: b.title, dir, type: "topple-onto-stack", stackId });
          } else {
            angleMap[b.id] = reqAngle;
          }
          continue;
        }

        // Next to standing, cover-front, or opposite leaning book -> clean base lean
        if (
          nb.pose === "standing" ||
          nb.pose === "cover-front" ||
          (dir === "left" && nb.pose === "leaning-right") ||
          (dir === "right" && nb.pose === "leaning-left")
        ) {
          angleMap[b.id] = 10;
          continue;
        }

        // Same-direction leaning book: will be computed in progressive chain pass
        angleMap[b.id] = null;
      }

      // Pass 2: progressive tilt for same-direction chains (left-to-right for leaning-left, right-to-left for leaning-right)
      for (let i = 0; i < len; i++) {
        const ref = items[i];
        if (ref.kind !== "book") continue;
        const b = nextBooks[ref.id];
        if (!b || b.pose !== "leaning-left" || angleMap[b.id] !== null) continue;
        const nbRef = items[i - 1];
        const nb = nbRef?.kind === "book" ? nextBooks[nbRef.id] : null;
        if (!nb || !angleMap[nb.id]) {
          actions.push({ index: i, id: b.id, title: b.title, dir: "left", type: "topple" });
        } else {
          const nextDeg = angleMap[nb.id] + 6;
          if (nextDeg > MAX_LEAN_DEG) {
            actions.push({ index: i, id: b.id, title: b.title, dir: "left", type: "topple" });
          } else {
            angleMap[b.id] = nextDeg;
          }
        }
      }

      for (let i = len - 1; i >= 0; i--) {
        const ref = items[i];
        if (ref.kind !== "book") continue;
        const b = nextBooks[ref.id];
        if (!b || b.pose !== "leaning-right" || angleMap[b.id] !== null) continue;
        const nbRef = items[i + 1];
        const nb = nbRef?.kind === "book" ? nextBooks[nbRef.id] : null;
        if (!nb || !angleMap[nb.id]) {
          actions.push({ index: i, id: b.id, title: b.title, dir: "right", type: "topple" });
        } else {
          const nextDeg = angleMap[nb.id] + 6;
          if (nextDeg > MAX_LEAN_DEG) {
            actions.push({ index: i, id: b.id, title: b.title, dir: "right", type: "topple" });
          } else {
            angleMap[b.id] = nextDeg;
          }
        }
      }

      // Apply state transitions
      for (const act of actions) {
        const b = nextBooks[act.id];
        if (!b) continue;
        if (act.type === "stand") {
          nextBooks[act.id] = { ...b, pose: "standing", leanAngle: undefined, stackId: undefined };
        } else if (act.type === "topple-onto-stack") {
          nextBooks[act.id] = { ...b, pose: "stacked", leanAngle: undefined, stackId: act.stackId };
          // Move item directly after the last item of that stack so it rests ON TOP
          const curPos = shelf.items.findIndex((it) => it.kind === "book" && it.id === act.id);
          if (curPos !== -1) {
            const [moved] = shelf.items.splice(curPos, 1);
            let insertAt = -1;
            for (let k = 0; k < shelf.items.length; k++) {
              const it = shelf.items[k];
              if (it.kind === "book" && nextBooks[it.id]?.pose === "stacked" && nextBooks[it.id]?.stackId === act.stackId) {
                insertAt = k + 1;
              }
            }
            if (insertAt !== -1) shelf.items.splice(insertAt, 0, moved);
            else shelf.items.splice(curPos, 0, moved);
          }
          fallenEvents.push({ id: b.id, title: b.title, direction: act.dir });
        } else {
          nextBooks[act.id] = { ...b, pose: "stacked", leanAngle: undefined, stackId: uid("toppled") };
          fallenEvents.push({ id: b.id, title: b.title, direction: act.dir });
        }
      }

      // Persist computed angle on leaning books so rendering uses exact angle
      for (const ref of shelf.items) {
        if (ref.kind !== "book") continue;
        const b = nextBooks[ref.id];
        if (!b) continue;
        if ((b.pose === "leaning-left" || b.pose === "leaning-right") && angleMap[b.id]) {
          nextBooks[b.id] = { ...b, leanAngle: angleMap[b.id] };
        } else if (b.leanAngle !== undefined) {
          nextBooks[b.id] = { ...b, leanAngle: undefined };
        }
      }
    }

    return { books: nextBooks, shelves: nextShelves, fallenEvents };
  }

  /**
   * Computes exact horizontal spacing adjustment between two adjacent shelf slots
   * so leaning books touch cleanly with ZERO overlap.
   */
  function computePairGapAdjustment(leftSlot, rightSlot) {
    const getRightEdgeShift = (slot, y) => {
      if (!slot || slot.type !== "book") return 0;
      const b = slot.book;
      const dim = getBookDimensions(b.spine);
      const deg = b.leanAngle || 10;
      const rad = (deg * Math.PI) / 180;
      if (b.pose === "leaning-left") return dim.w * (Math.cos(rad) - 1) - y * Math.tan(rad);
      if (b.pose === "leaning-right") return y * Math.tan(rad);
      return 0;
    };
    const getLeftEdgeShift = (slot, y) => {
      if (!slot || slot.type !== "book") return 0;
      const b = slot.book;
      const dim = getBookDimensions(b.spine);
      const deg = b.leanAngle || 10;
      const rad = (deg * Math.PI) / 180;
      if (b.pose === "leaning-left") return -y * Math.tan(rad);
      if (b.pose === "leaning-right") return dim.w * (1 - Math.cos(rad)) + y * Math.tan(rad);
      return 0;
    };
    const getSlotHeight = (slot) => {
      if (!slot) return 0;
      if (slot.type === "book") return getBookDimensions(slot.book.spine).h;
      if (slot.type === "stack") return getStackHeightPx(slot.books);
      if (slot.type === "accessory") return art()?.getAccessorySpec(slot.accessory.type).height || 120;
      return 120;
    };

    const getStackMaxWidth = (stackBooks) =>
      Math.max(1, ...stackBooks.map((b) => getBookDimensions(b.spine).h));

    const computeStackContactGap = (leanBook, stackBooks, leanSideOfStack) => {
      const dim = getBookDimensions(leanBook.spine);
      const rad = ((leanBook.leanAngle || 10) * Math.PI) / 180;
      const maxW = getStackMaxWidth(stackBooks);
      let yCur = 0;
      let bestGap = 0;
      for (let i = 0; i < stackBooks.length; i++) {
        const sb = stackBooks[i];
        const th = sb?.spine?.thickness === "thick" ? 34 : sb?.spine?.thickness === "slim" ? 26 : 30;
        const len = getBookDimensions(sb.spine).h;
        const ox = i % 2 === 0 ? 0 : 4;
        // Account for horizontal centering of shorter books inside .cozy-hstack-pile + alternating --stack-ox
        const baseInset = (maxW - len) / 2;
        const sideInset = leanSideOfStack === "left" ? baseInset + ox : baseInset - ox;
        const yTop = Math.min(dim.h, yCur + th);
        const need = yTop * Math.tan(rad) - sideInset;
        if (need > bestGap) bestGap = need;
        yCur += th;
      }
      return Math.max(0, bestGap);
    };

    if (leftSlot?.type === "book" && leftSlot.book.pose === "leaning-right" && rightSlot?.type === "stack") {
      return Math.round(computeStackContactGap(leftSlot.book, rightSlot.books, "left") - SHELF_ROW_GAP);
    }
    if (rightSlot?.type === "book" && rightSlot.book.pose === "leaning-left" && leftSlot?.type === "stack") {
      return Math.round(computeStackContactGap(rightSlot.book, leftSlot.books, "right") - SHELF_ROW_GAP);
    }

    const yMax = Math.min(getSlotHeight(leftSlot), getSlotHeight(rightSlot));
    const reqAt0 = getRightEdgeShift(leftSlot, 0) - getLeftEdgeShift(rightSlot, 0);
    const reqAtTop = getRightEdgeShift(leftSlot, yMax) - getLeftEdgeShift(rightSlot, yMax);
    const requiredGap = Math.max(0, reqAt0, reqAtTop);
    const involvesLean =
      (leftSlot?.type === "book" && (leftSlot.book.pose === "leaning-left" || leftSlot.book.pose === "leaning-right")) ||
      (rightSlot?.type === "book" && (rightSlot.book.pose === "leaning-left" || rightSlot.book.pose === "leaning-right"));
    if (!involvesLean) return 0;
    return Math.round(requiredGap - SHELF_ROW_GAP);
  }

  function showPhysicsToast(message, kind = "physics") {
    state.physicsToast = { message, kind };
    const banner = $("#cozyPhysicsToast");
    if (banner) {
      banner.dataset.kind = kind;
      const span = $(".cozy-toast-msg", banner);
      if (span) span.textContent = message;
      banner.hidden = false;
    }
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      state.physicsToast = null;
      const b = $("#cozyPhysicsToast");
      if (b) b.hidden = true;
    }, 3900);
  }

  function commitLibraryMutation(mutatorFn) {
    if (!state.lib) return;
    const draft = {
      ...state.lib,
      shelves: state.lib.shelves.map((s) => ({ ...s, items: [...s.items] })),
      books: { ...state.lib.books },
      accessories: { ...state.lib.accessories }
    };
    const meta = mutatorFn(draft) || {};
    const solved = resolveBookshelfPhysics(draft.shelves, draft.books, draft.accessories);
    draft.books = solved.books;
    draft.shelves = solved.shelves;
    state.lib = draft;

    if (solved.fallenEvents.length > 0) {
      const ids = solved.fallenEvents.map((e) => e.id);
      state.recentlyFallenIds = new Set(ids);
      art()?.audio.playWoodThud();
      const first = solved.fallenEvents[0];
      const msg =
        solved.fallenEvents.length === 1
          ? `“${first.title}” đã đổ nằm ngang.`
          : `${solved.fallenEvents.length} cuốn sách đã đổ nằm ngang.`;
      showPhysicsToast(msg, "topple");
      if (animClearTimer) clearTimeout(animClearTimer);
      animClearTimer = setTimeout(() => {
        state.recentlyFallenIds = new Set();
        renderPersonalLibrary();
      }, 560);
    } else if (meta.toast) {
      showPhysicsToast(meta.toast, "info");
    }

    persistLibraryDebounced();
    renderPersonalLibrary();
  }

  function moveItemAcrossShelves(shelves, itemRef, targetShelfId, targetIndex) {
    const srcShelf = shelves.find((s) => s.items.some((x) => x.kind === itemRef.kind && x.id === itemRef.id));
    const srcIdx = srcShelf ? srcShelf.items.findIndex((x) => x.kind === itemRef.kind && x.id === itemRef.id) : -1;
    let adjIdx = targetIndex;
    if (adjIdx !== undefined && srcShelf && srcShelf.id === targetShelfId && srcIdx !== -1 && srcIdx < adjIdx) {
      adjIdx -= 1;
    }
    return shelves
      .map((s) => ({
        ...s,
        items: s.items.filter((x) => !(x.kind === itemRef.kind && x.id === itemRef.id))
      }))
      .map((s) => {
        if (s.id !== targetShelfId) return s;
        const next = [...s.items];
        const at = adjIdx === undefined ? next.length : Math.max(0, Math.min(adjIdx, next.length));
        next.splice(at, 0, itemRef);
        return { ...s, items: next };
      });
  }

  /* ==================== STATS, FILTERING & SORTING ==================== */
  function computeStats(lib = state.lib) {
    const books = Object.values(lib?.books || {});
    let finished = 0;
    let reading = 0;
    let upNext = 0;
    let favorite = 0;
    let pagesRead = 0;
    let ratingSum = 0;
    let ratingCount = 0;
    let pdfCount = 0;

    for (const b of books) {
      if (b.status === "finished") finished++;
      else if (b.status === "reading") reading++;
      else upNext++;
      if (b.favorite) favorite++;
      if (b.hasPdf) pdfCount++;
      pagesRead += Math.min(Math.max(b.currentPage || 0, 0), Math.max(1, b.totalPages || 1));
      if (b.rating > 0) {
        ratingSum += b.rating;
        ratingCount++;
      }
    }
    const goal = Math.max(1, lib?.yearlyGoal || 12);
    return {
      totalBooks: books.length,
      finishedCount: finished,
      readingCount: reading,
      upNextCount: upNext,
      favoriteCount: favorite,
      totalPagesRead: pagesRead,
      averageRating: ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(1)) : 0,
      goalProgressPct: Math.min(100, Math.round((finished / goal) * 100)),
      pdfCount
    };
  }

  function filterAndSortBooks(books) {
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = books.filter((b) => {
      if (state.filterTab === "favorite" && !b.favorite) return false;
      if (state.filterTab !== "all" && state.filterTab !== "favorite" && b.status !== state.filterTab) return false;
      if (!q) return true;
      return `${b.title} ${b.author} ${b.genre}`.toLowerCase().includes(q);
    });

    if (state.sortMode === "custom") return filtered;
    const copy = [...filtered];
    if (state.sortMode === "color") {
      return copy.sort((a, b) => {
        const ha = hexToHsl(a.spine.bgColor);
        const hb = hexToHsl(b.spine.bgColor);
        const na = ha.s < 14;
        const nb = hb.s < 14;
        if (na !== nb) return na ? 1 : -1;
        if (na && nb) return hb.l - ha.l;
        return ha.h !== hb.h ? ha.h - hb.h : hb.l - ha.l;
      });
    }
    if (state.sortMode === "title") return copy.sort((a, b) => a.title.localeCompare(b.title, "vi"));
    if (state.sortMode === "author") return copy.sort((a, b) => a.author.localeCompare(b.author, "vi"));
    if (state.sortMode === "progress") return copy.sort((a, b) => getProgressPct(b) - getProgressPct(a));
    return copy;
  }

  /* ==================== BOOK & SHELF RENDERING ==================== */
  function renderBookVisualHtml(book, opts = {}) {
    const A = art();
    const pct = getProgressPct(book);
    const spine = book.spine || DEFAULT_SPINE;
    const fontCls = spine.font === "mono" ? "is-font-mono" : spine.font === "sans" ? "is-font-sans" : "is-font-serif";
    const matCls = `is-mat-${spine.material || "linen"}`;
    const bmDesign = book.bookmarks?.[0]?.design;
    const isSelected = state.radial?.kind === "book" && state.radial?.id === book.id;
    const isFallen = state.recentlyFallenIds.has(book.id);
    const isBlocking = state.stackBlockingIds.has(book.id);
    const isBlocked = state.blockedBookId === book.id;
    const interactiveAttrs = opts.preview
      ? `tabindex="-1" aria-hidden="true"`
      : `data-cozy-item="book" data-book-id="${esc(book.id)}" data-book-pose="${esc(book.pose)}" data-buried="${opts.buriedCount || 0}" aria-label="${esc(book.title)} — ${esc(book.author)}${opts.buriedCount ? ` (Bị ${opts.buriedCount} sách chồng lên)` : ""}"`;

    if (book.pose === "cover-front") {
      const dim = getBookDimensions(spine);
      const ch = dim.h;
      const cw = dim.coverW;
      return `
        <button type="button" ${interactiveAttrs}
          class="cozy-book-item is-cover-front ${isSelected ? "is-selected" : ""} ${isFallen ? "is-just-toppled" : ""}"
          style="width:${cw}px;height:${ch}px;">
          ${bmDesign ? `<span class="cozy-book-bm-peek is-cover-peek">${A ? A.renderBookmarkGraphicHtml(bmDesign, "shelf-peek") : ""}</span>` : ""}
          <span class="cozy-cover-pages-edge" aria-hidden="true"></span>
          <span class="cozy-cover-face ${matCls}" style="background-color:${esc(spine.bgColor)};color:${esc(spine.textColor)};">
            ${
              book.coverImage
                ? `<img src="${esc(book.coverImage)}" alt="" class="cozy-cover-img" draggable="false"/>
                   <span class="cozy-cover-scrim"><span class="cozy-cover-scrim-title">${esc(book.title)}</span></span>`
                : `<span class="cozy-cover-band" style="background:${esc(spine.accentColor)}"></span>
                   <span class="cozy-cover-typo ${fontCls}">
                     <strong>${esc(book.title)}</strong>
                     <small>${esc(book.author)}</small>
                   </span>
                   <span class="cozy-cover-emblem">${A ? A.renderEmblemSvg(spine.emblem, spine.accentColor, 14) : ""}</span>`
            }
            <span class="cozy-cover-hinge" aria-hidden="true"></span>
            ${book.status === "reading" && pct > 0 ? `<span class="cozy-cover-prog"><i style="width:${pct}%"></i></span>` : ""}
          </span>
        </button>`;
    }

    if (book.pose === "stacked" && !opts.preview) {
      const th = spine.thickness === "thick" ? 34 : spine.thickness === "slim" ? 26 : 30;
      const len = getBookDimensions(spine).h;
      const ox = (opts.stackIndex || 0) % 2 === 0 ? 0 : 4;
      const locked = (opts.buriedCount || 0) > 0;
      return `
        <button type="button" ${interactiveAttrs}
          class="cozy-book-item is-stacked ${matCls} ${locked ? "is-buried-locked" : "is-stack-top"} ${isSelected ? "is-selected" : ""} ${isFallen ? "is-just-toppled" : ""} ${isBlocking ? "is-stack-blocking" : ""} ${isBlocked ? "is-buried-blocked" : ""}"
          style="width:${len}px;height:${th}px;background-color:${esc(spine.bgColor)};color:${esc(spine.textColor)};--stack-ox:${ox}px;">
          ${spine.emblem !== "none" ? `<span class="cozy-hstack-band" style="background:${esc(spine.accentColor)}"></span>` : ""}
          <span class="cozy-hstack-title ${fontCls}">${esc(book.title)}</span>
          <span class="cozy-hstack-meta">
            ${locked ? `<svg class="cozy-lock-ico" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>` : ""}
            <span>${esc((book.author || "").split(" ").slice(-1)[0])}</span>
          </span>
        </button>`;
    }

    // Standing or Leaning spine (exact same height as front cover!)
    const dim = getBookDimensions(spine);
    const h = dim.h;
    const w = dim.w;
    const poseCls =
      book.pose === "leaning-left"
        ? "is-leaning-left"
        : book.pose === "leaning-right"
        ? "is-leaning-right"
        : "is-standing";
    const leanDeg = book.leanAngle || 10;
    const leanStyle =
      book.pose === "leaning-left"
        ? `--lean-rot:-${leanDeg}deg;`
        : book.pose === "leaning-right"
        ? `--lean-rot:${leanDeg}deg;`
        : "";

    return `
      <button type="button" ${interactiveAttrs}
        class="cozy-book-item is-spine ${poseCls} ${matCls} ${isSelected ? "is-selected" : ""} ${isFallen ? "is-just-toppled" : ""}"
        style="width:${w}px;height:${h}px;background-color:${esc(spine.bgColor)};color:${esc(spine.textColor)};${leanStyle}">
        ${
          bmDesign
            ? `<span class="cozy-book-bm-peek">${A ? A.renderBookmarkGraphicHtml(bmDesign, "shelf-peek") : ""}</span>`
            : book.status === "reading"
            ? `<span class="cozy-book-ribbon-peek" aria-hidden="true"></span>`
            : ""
        }
        <span class="cozy-spine-cap">
          ${spine.emblem !== "none" ? `<i class="cozy-spine-line" style="background:${esc(spine.accentColor)}"></i>` : ""}
          ${spine.emblem !== "none" && spine.emblem !== "bands" && A ? A.renderEmblemSvg(spine.emblem, spine.accentColor, spine.thickness === "slim" ? 10 : 12) : ""}
        </span>
        <span class="cozy-spine-title-wrap">
          <span class="cozy-spine-title ${fontCls} ${spine.thickness === "slim" ? "is-slim" : ""}">${esc(book.title)}</span>
        </span>
        <span class="cozy-spine-foot">
          ${spine.thickness !== "slim" ? `<small>${esc((book.author || "").split(" ").slice(-1)[0])}</small>` : ""}
          ${spine.emblem !== "none" ? `<i class="cozy-spine-line" style="background:${esc(spine.accentColor)}"></i>` : ""}
        </span>
      </button>`;
  }

  // Export the same ordering and filters that the reader sees, without changing saved shelves.
  function visibleShelves(lib, visibleBooks, filtering) {
    if (state.sortMode === "custom") {
      if (!filtering) return lib.shelves;
      const ids = new Set(visibleBooks.map(book => book.id));
      return lib.shelves.map(shelf => ({
        ...shelf, items: shelf.items.filter(item => item.kind === "book" && ids.has(item.id))
      }));
    }
    const per = Math.max(1, Math.ceil(visibleBooks.length / Math.max(1, lib.shelves.length)));
    return lib.shelves.map((shelf, index) => ({
      ...shelf,
      items: [
        ...visibleBooks.slice(index * per, (index + 1) * per).map(book => ({ kind: "book", id: book.id })),
        ...(filtering ? [] : shelf.items.filter(item => item.kind === "accessory"))
      ]
    }));
  }

  const shelfObservers = new WeakMap();
  // Graphics preferences belong to this device, not the shared book collection.
  const roomKey = "research.library.graphics.v1";
  const room = { quality: "medium", weather: "auto", night: false, lamps: true, warmth: 4000, wind: 35 };
  try {
    const saved = JSON.parse(localStorage.getItem(roomKey));
    for (const key of Object.keys(room)) {
      if (typeof saved?.[key] === typeof room[key]) room[key] = saved[key];
    }
  } catch {}
  if (!["low","medium","high"].includes(room.quality)) room.quality = "medium";
  if (!["auto","sun","rain","wind"].includes(room.weather)) room.weather = "auto";
  room.warmth = Math.max(2400, Math.min(6500, room.warmth));
  room.wind = Math.max(-100, Math.min(100, room.wind));

  function configureRoom(shell) {
    if (!shell) return;
    const wall = shell.querySelector(".cozy-room-backdrop");
    if (!wall) return;
    const weather = room.weather === "auto" ? (wall.dataset.wallTheme === "rainy-window" ? "rain" : "clear") : room.weather;
    Object.assign(shell.dataset, { quality: room.quality, weather, time: room.night ? "night" : "day", lamps: room.lamps ? "on" : "off" });
    const warmth = (6500 - room.warmth) / 4100;
    const gust = room.wind / 100 * (weather === "wind" ? 1 : weather === "rain" ? .48 : .12);
    const tone = [255, Math.round(250-100*warmth), Math.round(246-175*warmth)].join(" ");
    shell.style.setProperty("--room-tone", tone);
    shell.style.setProperty("--room-wash", .025 + warmth * .15);
    shell.style.setProperty("--bend", -gust * 9 + "deg");
    shell.style.setProperty("--drift", gust * 44 + "px");
    shell.style.setProperty("--sway-time", (4.6 - Math.abs(gust)*2.5) + "s");
    shell.dispatchEvent(new Event("roomchange"));
    const density = {low:0, medium:18, high:40}[room.quality];
    const count = weather === "wind" ? Math.floor(density/2) : 0;
    shell.style.setProperty("--wind-sign", Math.sign(gust));
    shell.style.setProperty("--wind-time", (12 - Math.abs(gust)*9) + "s");
    shell.classList.toggle("room-still", !gust);
    let sky = wall.querySelector(".room-sky");
    if (!sky) {
      sky = document.createElement("div");
      sky.className = "room-sky";
      wall.append(sky);
    }
    if (sky.childElementCount !== count) {
      sky.innerHTML = Array.from({length: count}, (_,i) =>
        `<i style="left:${(i*61.803)%100}%;top:${(i*37.3)%91}%;--drop:${3+i%6}px;animation-delay:-${i*.87}s"></i>`
      ).join("");
    }
  }

  // The shelf scrollport clips anything outside the board. Keep the larger
  // bounce lights on the bay so they can extend past the shelf.
  // One continuous rain field behind the cabinets. Only runoff crosses glass.
  function shelfRain(shell, bays, signal) {
    const air = document.createElement("canvas");
    air.className = "shelf-rain-air";
    air.setAttribute("aria-hidden","true");
    const sky = air.getContext("2d");
    const panes = new Map();
    const visible = new Set();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let timer;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      refresh();
    });
    const resize = new ResizeObserver(layout);
    function layout() {
      const bounds = shell.getBoundingClientRect();
      for (const [glass, pane] of panes) {
        const rect = glass.getBoundingClientRect();
        pane.left = rect.left-bounds.left;
        pane.roof = rect.top-bounds.top;
      }
      refresh();
    }
    function change() {
      if (shell.dataset.weather !== "rain") {
        clearTimeout(timer);
        observer.disconnect();
        resize.disconnect();
        air.remove();
        for (const glass of panes.keys()) {
          glass.remove();
        }
        panes.clear();
        visible.clear();
        return;
      }
      if (!air.parentNode) {
        shell.append(air);
        observer.observe(shell);
        resize.observe(shell);
        for (const bay of bays) {
          const glass = document.createElement("canvas");
          glass.className = "shelf-glass";
          glass.setAttribute("aria-hidden","true");
          bay.append(glass);
          const beads = Array.from({length:720},(_,i)=>({
            x: (i*.618034+Math.random()*.02)%1,
            phase:Math.random(), speed:380+Math.random()*300,
            size:Math.random(), cycle:3.8+Math.random()*3.2,
            delay:.46+Math.random()*1.15, slide:i%5===0
          }));
          panes.set(glass,{ctx:glass.getContext("2d"),beads});
          observer.observe(bay);
          resize.observe(glass);
        }
      }
      layout();
    }
    function clear(ctx,w,h,scale) {
      const canvas=ctx.canvas;
      if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
        canvas.width=Math.round(w*scale);
        canvas.height=Math.round(h*scale);
        ctx.setTransform(scale,0,0,scale,0,0);
      }
      ctx.clearRect(0,0,w,h);
    }
    function refresh() {
      clearTimeout(timer);
      if (!visible.size || document.hidden || !shell.isConnected) return;
      const high = room.quality==="high";
      const animate = !reduced.matches;
      const t = animate ? performance.now()/1000 : 0;
      const width=air.clientWidth, height=air.clientHeight;
      if(!width||!height)return;
      const scale=high?Math.min(2,devicePixelRatio):1;
      const slope=room.wind*.0012;
      clear(sky,width,height,Math.min(scale,4096/height,4096/width));
      sky.save();
      sky.beginPath();
      sky.rect(0,0,width,height);
      for(const [glass,{left,roof}] of panes){
        sky.rect(left,roof,glass.clientWidth,glass.clientHeight+30);
      }
      sky.clip("evenodd");
      const density={low:4200,medium:2400,high:1550}[room.quality];
      const drops=Math.min(2400,Math.ceil(width*height/density));
      for(let i=0;i<drops;i++){
        const depth=(i*.754877666)%1;
        const y=((i*.414213562%1)*(height+28)+t*(320+380*depth))%(height+28);
        const x=((i*.618033989%1)*width+y*slope+width*Math.ceil(height/width+1))%width;
        const len=8+16*depth;
        sky.strokeStyle="rgba(209,234,255,.38)";
        sky.globalAlpha=.34+.66*depth;
        sky.lineWidth=.55+.67*depth;
        sky.beginPath();sky.moveTo(x-len*slope,y-len);sky.lineTo(x,y);sky.stroke();
      }
      sky.restore();
      for (const [glass,pane] of panes) {
        if(!visible.has(glass.parentElement))continue;
        const {ctx,roof,left,beads}=pane;
        const w=glass.clientWidth, h=glass.clientHeight;
        if(!w||!h)continue;
        clear(ctx,w,h,scale);
        sky.fillStyle="#d8f7ff54";
        sky.fillRect(left,roof-1,w,1);
        const count=Math.min(beads.length,Math.ceil(width*({low:.24,medium:.45,high:.66}[room.quality])));
        // Screen-space flight and impact use one clock, including the splash.
        for(let i=0;i<count;i++){
          const d=beads[i], x=d.x*width;
          const hit=x>=left && x<=left+w;
          const age=(t+d.phase*d.cycle)%d.cycle-1;
          const lip=roof-4+4*d.size;
          if(age<0){
            const y=lip+age*d.speed;
            if(y<0||glass!==panes.keys().next().value||!hit)continue;
            const tail=y-9-15*d.size;
            sky.strokeStyle=`rgba(211,238,255,${.19+.29*d.size})`;
            sky.lineWidth=.65+d.size*.65;
            sky.beginPath();
            sky.moveTo(x+(tail-lip)*slope,tail);
            sky.lineTo(x+(y-lip)*slope,y);
            sky.stroke();
            continue;
          }
          if(!hit)continue;
          if(age<.32) {
            const p=age/.32;
            sky.strokeStyle=`rgba(219,243,255,${.63*(1-p)})`;
            sky.lineWidth=.85;
            sky.beginPath();
            sky.ellipse(x,lip,1+10*p,.45+1.2*p,0,0,Math.PI*2);
            sky.stroke();
            sky.fillStyle=sky.strokeStyle;
            for(const dir of [-1,1]){
              const spread=dir*(7+9*d.size)*p;
              const lift=4*p*(1-p)*(5+10*d.size);
              sky.beginPath();sky.arc(x+spread,lip-lift,1.1-.6*p,0,Math.PI*2);sky.fill();
              if(high)sky.fillRect(x+spread*.55,lip-lift*.62,1.2,1.2);
            }
          }
          const hold=Math.min(1,age/d.delay);
          const run=Math.max(0,(age-d.delay)/(1.45+d.size*1.6));
          if(!d.slide){
            // Tiny deposits collect along the roof before evaporating.
            const fade=Math.max(0,1-age/1.5);
            if(fade)sky.fillStyle=`rgba(217,242,255,${.52*fade})`;
            if(fade)sky.fillRect(x,lip+hold*3,1+d.size,1);
            continue;
          }
          if(run>1.1)continue;
          const r=(1.65+1.88*d.size)*(.36+.64*hold);
          const y=hold*3+run*run*(h+8);
          const front=x-left+Math.sin(13*run)*1.55;
          if(run>0 && room.quality!=="low"){
            const len=Math.min(high?65:32,y);
            const trail=ctx.createLinearGradient(front,y-len,front,y);
            trail.addColorStop(0,"#def4ff00");trail.addColorStop(1,"#e0f6ff51");
            ctx.strokeStyle=trail;ctx.lineWidth=r*.58;
            ctx.beginPath();ctx.moveTo(front,y);ctx.quadraticCurveTo(front-2,y-len*.5,front,y-len);ctx.stroke();
            if(high) {
              ctx.fillStyle="#d2f1ff6b";
              for(let n=1;n<4;n++)if(y>n*14)ctx.fillRect(front+Math.sin(i+n),y-n*14,1,1.4);
            }
          }
          const lens=ctx.createLinearGradient(front,y-r,front,y+r);
          lens.addColorStop(0,"#08172780");lens.addColorStop(.5,"#badcf01c");lens.addColorStop(1,"#effaffbe");
          ctx.fillStyle=lens;ctx.beginPath();ctx.ellipse(front,y,r,r*(1.1+run*.68),0,0,Math.PI*2);ctx.fill();
          ctx.fillStyle="#fffbe6df";ctx.beginPath();ctx.arc(front-r*.34,y-r*.5,r*.23,0,Math.PI*2);ctx.fill();
        }
      }
      if(animate)timer=setTimeout(refresh,high?32:room.quality==="medium"?46:75);
    }
    shell.addEventListener("roomchange",change,{signal});
    reduced.addEventListener("change",refresh,{signal});
    document.addEventListener("visibilitychange",refresh,{signal});
    signal.addEventListener("abort",()=>{
      clearTimeout(timer);observer.disconnect();resize.disconnect();air.remove();
    });
  }

  let disposeRoom = () => {};
  function bindRoomLights(shell) {
    disposeRoom();
    const bays = [...shell.querySelectorAll(".cozy-shelf-bay")];
    const controller = new AbortController();
    shelfRain(shell,bays,controller.signal);
    let frame = 0;
    function schedule() {
      if (!frame) frame = requestAnimationFrame(project);
    }
    function project() {
      frame = 0;
      for (const bay of bays) {
        const bounds = bay.getBoundingClientRect();
        if (!bounds.width) continue;
        const gradients = [];
        const overflows = [];
        const placed = [];
        const pools = [];
        const reflections = [];
        for (const lamp of bay.querySelectorAll('[data-prop="brass_lamp"],[data-prop="ghost_candle"]')) {
          const box = lamp.getBoundingClientRect();
          const candle = lamp.dataset.prop === "ghost_candle";
          const x = box.left + box.width / 2 - bounds.left;
          const y = box.top - bounds.top + box.height * (candle ? .1 : .25);
          if (!room.lamps || x<0 || x>bounds.width) continue;
          const power = Math.min(1,x/36,(bounds.width-x)/36);
          placed.push(x);
          reflections.push(`radial-gradient(ellipse ${candle ? "6px 14px" : "39px 6px"} at ${x+9}px ${y+7}px,rgb(var(--room-tone) / ${power*.21}),transparent)`);
          lamp.style.setProperty("--lamp-power",power);
          pools.push(`radial-gradient(ellipse 140px 19px at ${x}px calc(100% - var(--tray-foot) - 24px),rgb(var(--room-tone) / ${.23*power}),transparent)`);
          gradients.push(`radial-gradient(ellipse 178px 146px at ${x}px ${y}px,rgb(var(--room-tone) / ${power*.1}),transparent 100%)`);
          overflows.push(`radial-gradient(ellipse 245px 180px at ${x+100}px ${y+110}px,rgb(var(--room-tone) / ${power*.16}),transparent 100%)`);
        }
        bay.style.setProperty("--glass-reflection",reflections.join(",") || "none");
        bay.style.setProperty("--bay-spill",overflows.join(",") || "none");
        bay.style.setProperty("--bay-light",pools.concat(gradients).join(",") || "none");
        if (room.quality !== "high") continue;
        for (const slot of bay.querySelectorAll(".cozy-slot")) {
          const rect = slot.getBoundingClientRect();
          const x = rect.left + rect.width / 2 - bounds.left;
          const dx = placed.reduce((best,lamp) => Math.abs(x-lamp)<Math.abs(best) ? x-lamp : best, 280);
          slot.style.setProperty("--cast",Math.round(Math.max(-19,Math.min(19,dx*.17)))+"px");
          slot.style.setProperty("--lit",Math.max(0,1-Math.abs(dx)/260).toFixed(2));
        }
      }
    }
    const resize = new ResizeObserver(schedule);
    resize.observe(shell);
    for (const bay of bays) {
      const row = bay.querySelector(".cozy-shelf-row");
      const spill = document.createElement("div");
      spill.className = "room-spill";
      spill.setAttribute("aria-hidden","true");
      bay.prepend(spill);
      resize.observe(row);
      row.addEventListener("scroll",schedule,{passive:true,signal:controller.signal});
    }
    shell.addEventListener("roomchange",schedule,{signal:controller.signal});
    schedule();
    disposeRoom = () => {
      controller.abort();
      resize.disconnect();
      cancelAnimationFrame(frame);
    };
  }

  // Pivot the foliage just above the rim. The original image keeps the pot
  // and determines the footprint even when an accessory is turned or flipped.
  function splitPlants(shell) {
    const rims = {
      dried_flowers: 49, potted_succulent: 48, potted_palm: 65,
      flower_astilbe: 67, flower_bell: 66, flower_callared: 66,
      flower_callagold: 66, flower_callapurple: 66, flower_camellia: 66,
      flower_hollyhock: 66, flower_hyacinth: 66, flower_petunialemon: 66,
      flower_narcissus: 63, flower_guzmania: 62
    };
    for (const slot of shell.querySelectorAll('[data-prop^="flower_"],[data-prop^="potted_"],[data-prop="dried_flowers"]')) {
      const object = slot.querySelector(".cozy-object");
      const image = object?.querySelector("img");
      if (!image) continue;
      object.style.setProperty("--pot-rim", (rims[slot.dataset.prop] ?? 64) + "%");
      const crown = document.createElement("span");
      crown.className = "room-foliage";
      crown.setAttribute("aria-hidden","true");
      crown.append(image.cloneNode(false));
      object.append(crown);
      image.classList.add("room-pot");
    }
  }

  function mountRoom(shell) {
    if (!shell) return;
    splitPlants(shell);
    bindRoomLights(shell);
    configureRoom(shell);
    // Displace the sampled backdrop inside small refractive surfaces only.
    shell.insertAdjacentHTML("beforeend", `<svg aria-hidden="true" width="0" height="0" style="position:absolute;pointer-events:none">
      <defs><filter id="roomLens" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".064 .035" numOctaves="2" seed="7" result="surface"/>
        <feDisplacementMap in="SourceGraphic" in2="surface" scale="3" xChannelSelector="R" yChannelSelector="G"/>
      </filter></defs>
    </svg>`);
    for (const bay of shell.querySelectorAll(".cozy-shelf-bay")) {
      let frame = 0;
      bay.addEventListener("pointermove", e => {
        if (room.quality === "low" || e.pointerType === "touch" || frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          const rect = bay.getBoundingClientRect();
          bay.style.setProperty("--spot-x", e.clientX - rect.left + "px");
          bay.style.setProperty("--spot-y", e.clientY - rect.top + "px");
        });
      }, {passive:true});
      bay.addEventListener("pointerleave", () => {
        cancelAnimationFrame(frame);
        frame = 0;
        bay.style.removeProperty("--spot-x");
        bay.style.removeProperty("--spot-y");
      });
    }
  }

  function openRoomSettings() {
    const dialog = document.createElement("dialog");
    dialog.className = "room-settings";
    dialog.setAttribute("aria-labelledby","roomSettingsTitle");
    dialog.innerHTML = `<form method="dialog">
      <header><h2 id="roomSettingsTitle">Không gian thư viện</h2><button aria-label="Đóng" type="submit">×</button></header>
      <label>Chất lượng đồ họa<select name="quality"><option value="low">Thấp</option><option value="medium">Vừa</option><option value="high">Cao</option></select></label>
      <label>Chế độ đêm<input type="checkbox" name="night"></label>
      <label>Đèn trang trí<input type="checkbox" name="lamps"></label>
      <label class="room-range">Nhiệt độ màu<output for="roomKelvin"></output><input id="roomKelvin" name="warmth" type="range" min="2400" max="6500" step="100"></label>
      <label>Thời tiết<select name="weather"><option value="auto">Theo phông nền</option><option value="sun">Nắng</option><option value="rain">Mưa</option><option value="wind">Gió</option></select></label>
      <label class="room-range">Hướng gió<output for="roomWind"></output><input id="roomWind" name="wind" type="range" min="-100" max="100" step="5"></label>
      <button type="submit" class="room-done">Xong</button>
    </form>`;
    document.body.append(dialog);
    const form = dialog.querySelector("form");
    const describe = () => {
      form.querySelector('[for="roomKelvin"]').value = room.warmth + " K";
      form.querySelector('[for="roomWind"]').value = room.wind ? (room.wind < 0 ? "Trái " : "Phải ") + Math.abs(room.wind) + "%" : "Lặng";
    };
    for (const key of Object.keys(room)) {
      const input = form.elements.namedItem(key);
      if (input.type === "checkbox") input.checked = room[key];
      else input.value = room[key];
    }
    describe();
    form.oninput = ({target}) => {
      room[target.name] = target.type === "checkbox" ? target.checked : target.type === "range" ? target.valueAsNumber : target.value;
      describe();
      configureRoom(document.getElementById("cozyStageShell"));
    };
    form.onchange = () => {
      try { localStorage.setItem(roomKey, JSON.stringify(room)); } catch {}
    };
    dialog.onclose = () => {
      dialog.remove();
    };
    dialog.showModal();
  }

  function renderPersonalLibrary() {
    const host = $("#cozyLibraryApp");
    if (!host) return;
    if (!window.session) {
      host.innerHTML = `
        <div class="hb-guest-gate is-full-tab">
          <img class="hb-guest-gate-cat" src="/public/assets/points/mascot-cat.png" alt="Mèo đen đang ngủ" />
          <div class="hb-guest-gate-text">Bạn cần đăng nhập để sử dụng tính năng này</div>
          <button type="button" class="button button-primary button-sm" onclick="if (typeof openAuth === 'function') openAuth(); else if (typeof go === 'function') go('account');">Đăng nhập</button>
        </div>
      `;
      return;
    }
    if (!state.lib) return;
    const A = art();
    const lib = state.lib;
    const stats = computeStats(lib);
    const allBooks = Object.values(lib.books);
    const visibleBooks = filterAndSortBooks(allBooks);
    const isFiltering = state.filterTab !== "all" || state.searchQuery.trim().length > 0;
    const wallMeta = A?.WALL_THEMES.find((w) => w.id === lib.wallTheme) || { isLight: false };
    const isLight = Boolean(wallMeta.isLight);

    const displayShelves = visibleShelves(lib, visibleBooks, isFiltering);

    const defaultName = getDefaultLibraryName();

    const offsets = new Map();
    for (const row of $$(".cozy-shelf-row", host)) {
      shelfObservers.get(row)?.disconnect();
      offsets.set(row.dataset.shelfDropRow, row.scrollLeft);
    }
    host.innerHTML = `
      <div class="cozy-stage-shell ${isLight ? "is-light-wall" : "is-dark-wall"} ${lib.frameStyle === "cabinet" ? "is-cabinet-frame" : "is-floating-frame"}" id="cozyStageShell">
        ${A ? A.renderBackdropDecorHtml(lib) : ""}

        <!-- Top Control Bar -->
        <header class="cozy-topbar">
          <div class="cozy-brand-cluster">
            <div class="cozy-title-stack">
              <div class="cozy-title-row">
                <h2 class="cozy-room-title is-editable-title" data-cozy-action="rename-library" title="Chạm để đổi tên thư viện">${esc(lib.libraryName || defaultName)}</h2>
              </div>
              <div class="cozy-kpi-strip">
                <span><strong>${stats.totalBooks}</strong> cuốn sách</span>
                <i aria-hidden="true">·</i>
                <span><strong>${stats.readingCount}</strong> đang đọc</span>
                <i aria-hidden="true">·</i>
                <span>Mục tiêu <strong>${stats.finishedCount}/${lib.yearlyGoal}</strong></span>
              </div>
            </div>
          </div>

          <div class="cozy-studio-actions">
            <button type="button" class="cozy-act-btn is-primary" data-cozy-action="open-add-book" data-shelf-id="${esc(lib.shelves[0]?.id || "shelf-1")}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              <span>Thêm<span class="cozy-wide"> sách</span></span>
            </button>
            <button type="button" class="cozy-act-btn" data-cozy-action="open-decor" data-tab="backdrop">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
              <span>Trang trí<span class="cozy-wide"> kệ sách</span></span>
            </button>
            <button type="button" class="cozy-act-btn" data-cozy-action="open-hub" data-tab="quotes">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
              <span>Ghi chú</span>
            </button>
            <button type="button" class="cozy-act-btn" data-cozy-action="open-hub" data-tab="stats">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
              <span>Thống kê</span>
            </button>
            <button type="button" class="cozy-act-btn" data-cozy-action="open-hub" data-tab="shelfie">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
              <span>Shelfie</span>
            </button>
            <button type="button" class="cozy-act-btn ${state.filterBarOpen ? "is-active-toggle" : ""}" data-cozy-action="toggle-filter-bar" aria-expanded="${state.filterBarOpen}">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
              <span><span class="cozy-wide">${state.filterBarOpen ? "Đóng bộ " : "Mở bộ "}</span>lọc</span>
            </button>
          </div>
        </header>

        <!-- Collapsible Filter, Search & Sort Bar -->
        ${
          state.filterBarOpen
            ? `<div class="cozy-filter-bar" role="region" aria-label="Bộ lọc và sắp xếp kệ sách">
          <div class="cozy-filter-pills" role="group" aria-label="Lọc theo trạng thái đọc">
            ${[
              ["all", `Tất cả (${stats.totalBooks})`],
              ["reading", `Đang đọc (${stats.readingCount})`],
              ["up-next", `Sắp đọc (${stats.upNextCount})`],
              ["finished", `Đã xong (${stats.finishedCount})`],
              ["favorite", `Yêu thích (${stats.favoriteCount})`]
            ]
              .map(
                ([id, label]) =>
                  `<button type="button" class="cozy-pill ${state.filterTab === id ? "is-active" : ""}" data-cozy-filter="${id}" aria-pressed="${state.filterTab === id}">${esc(label)}</button>`
              )
              .join("")}
          </div>

          <div class="cozy-search-sort">
            <label class="cozy-search-box">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input type="search" id="cozySearchInput" value="${esc(state.searchQuery)}" placeholder="Tìm tên sách, tác giả…" aria-label="Tìm sách trên kệ"/>
            </label>
            <select id="cozySortSelect" class="cozy-sort-select" aria-label="Sắp xếp sách trên kệ">
              <option value="custom" ${state.sortMode === "custom" ? "selected" : ""}>Tự sắp xếp</option>
              <option value="color" ${state.sortMode === "color" ? "selected" : ""}>Màu gáy cầu vồng</option>
              <option value="title" ${state.sortMode === "title" ? "selected" : ""}>Tên sách (A–Z)</option>
              <option value="author" ${state.sortMode === "author" ? "selected" : ""}>Tác giả</option>
              <option value="progress" ${state.sortMode === "progress" ? "selected" : ""}>Tiến độ đọc</option>
            </select>
          </div>
        </div>`
            : ""
        }

        <!-- Multi-tier Architectural 2D Bookcase -->
        ${
          isFiltering && visibleBooks.length === 0
            ? `<div class="cozy-empty-filter">
                 <p>Không tìm thấy cuốn sách nào khớp với bộ lọc hiện tại.</p>
                 <button type="button" class="cozy-act-btn is-primary" data-cozy-action="reset-filter">Xem toàn bộ kệ sách</button>
               </div>`
            : `<div class="cozy-bookcase-tiers" id="cozyBookcaseTiers">
                 ${displayShelves.map((shelf, idx) => renderShelfTierHtml(shelf, idx, lib)).join("")}
               </div>
               <div class="cozy-add-tier-row">
                 <button type="button" class="cozy-add-tier-btn" data-cozy-action="add-shelf-tier">
                   <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                   <span>Thêm tầng kệ</span>
                 </button>
               </div>`
        }

        <!-- Physics & Stack-Lock Toast -->
        <div id="cozyPhysicsToast" class="cozy-physics-toast" role="status" aria-live="polite" data-kind="${esc(state.physicsToast?.kind || "physics")}" ${state.physicsToast ? "" : "hidden"}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          <span class="cozy-toast-msg">${esc(state.physicsToast?.message || "")}</span>
        </div>
      </div>
    `;

    mountRoom(host.querySelector("#cozyStageShell"));
    for (const row of $$(".cozy-shelf-row", host)) {
      row.scrollLeft = offsets.get(row.dataset.shelfDropRow) || 0;
      row.addEventListener("pointerdown", e => {
        if (e.button || e.pointerType !== "mouse" || e.target.closest("[data-cozy-item]") || row.scrollWidth <= row.clientWidth) return;
        const x = e.clientX, initial = row.scrollLeft;
        row.setPointerCapture(e.pointerId);
        const pan = event => { row.scrollLeft = initial + x - event.clientX; };
        row.addEventListener("pointermove", pan);
        row.addEventListener("lostpointercapture", () => row.removeEventListener("pointermove", pan), {once:true});
      });
      const walls = $$(".cozy-partition", row);
      if (!walls.length) continue;
      const tray = $(".cozy-carriage", row);
      // Project the visible return of each upright toward the centre of the viewport.
      const project = () => {
        const centre = row.scrollLeft + row.clientWidth / 2;
        const depths = walls.map(wall => Math.max(-15, Math.min(15, (centre - wall.offsetLeft - 7) * .055)));
        walls.forEach((wall, i) => wall.style.setProperty("--return", depths[i] + "px"));
      };
      row.addEventListener("scroll", project, {passive:true});
      const observer = new ResizeObserver(project);
      observer.observe(row);
      observer.observe(tray);
      shelfObservers.set(row, observer);
      project();
    }
    for (const button of $$(".cozy-accessory-item", host)) {
      const acc = lib.accessories[button.dataset.accessoryId];
      if (!acc || acc.type === "noel_2026_globe" || !A?.yawOf(acc)) continue;
      const img = $("img",button);
      A.poseClock($(".cozy-desk-display",button), A.yawOf(acc));
      A.angleView(acc,A.getAccessorySpec(acc.type,acc.customText)).then(src => {
        if (img?.isConnected && !button.classList.contains("is-selected")) {
          img.src = src;
          const foliage = button.querySelector(".room-foliage img");
          if (foliage) foliage.src = src;
        }
      }).catch(error => console.warn(error));
    }
    A?.syncDeskClocks();
    A?.syncNoelGlobes(host, lib.accessories);

    // Re-bind search input without losing caret if focused
    const searchEl = $("#cozySearchInput", host);
    if (searchEl) {
      searchEl.addEventListener("input", (e) => {
        state.searchQuery = e.target.value;
        const pos = e.target.selectionStart;
        renderPersonalLibrary();
        const nextInput = $("#cozySearchInput");
        if (nextInput) {
          nextInput.focus();
          try { nextInput.setSelectionRange(pos, pos); } catch (err) {}
        }
      });
    }

    const sortEl = $("#cozySortSelect", host);
    if (sortEl) {
      sortEl.addEventListener("change", (e) => {
        state.sortMode = e.target.value;
        closeRadialMenu();
        renderPersonalLibrary();
      });
    }

    renderRadialOverlay();
  }

  function renderShelfTierHtml(shelf, tierIdx, lib) {
    const A = art();
    const material = A?.shelfMaterials(shelf, lib) || {};
    const badgeColor = shelf.badgeColor || BADGE_COLORS[tierIdx % BADGE_COLORS.length];
    const slots = groupShelfSlots(shelf.items, lib.books, lib.accessories);
    const cuts = A?.shelfPartitions(slots, material.partition) || new Set();
    const totalItemCount = shelf.items.length;
    const isBadgePickerOpen = state.badgeColorPickerShelfId === shelf.id;

    return `
      <section class="cozy-shelf-tier ${material.trim ? "has-hanging-trim" : ""}" data-cozy-shelf-id="${esc(shelf.id)}"
        style="--tray-foot:${Math.max(32,(material.trimTop||0)+(material.trimHeight||0))}px;--post:url('${material.post}');--side:url('${material.side}');--tier-plank:url('${material.plank}');--tier-bay:${material.bay ? `url('${material.bay}')` : 'none'};">
        <div class="cozy-shelf-header">
          <div class="cozy-shelf-title-group">
            <div class="cozy-tier-badge-wrap">
              <button type="button" class="cozy-tier-badge" data-cozy-action="toggle-badge-color" data-shelf-id="${esc(shelf.id)}"
                style="background:${esc(badgeColor)};" title="Đổi màu khung số tầng ${tierIdx + 1}" aria-label="Đổi màu số tầng ${tierIdx + 1}">
                ${tierIdx + 1}
              </button>
              ${
                isBadgePickerOpen
                  ? `<div class="cozy-badge-color-popover" role="group" aria-label="Chọn màu số tầng ${tierIdx + 1}">
                       ${BADGE_COLORS.map(
                         (c) =>
                           `<button type="button" class="cozy-badge-swatch ${badgeColor === c ? "is-active" : ""}" data-pick-badge-color="${c}" data-shelf-id="${esc(shelf.id)}" style="background:${c};" aria-label="Màu ${c}"></button>`
                       ).join("")}
                     </div>`
                  : ""
              }
            </div>
            <h3 class="cozy-shelf-name is-editable-title" data-cozy-action="rename-tier" data-shelf-id="${esc(shelf.id)}" title="Chạm để đổi tên tầng kệ">${esc(shelf.name)}</h3>
            <span class="cozy-shelf-count">${totalItemCount} / ${MAX_SHELF_CAPACITY}</span>
          </div>
          <button type="button" class="cozy-tier-toggle" data-cozy-action="toggle-tier-tools" aria-expanded="false">
            Tùy chỉnh <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg>
          </button>
          <div class="cozy-shelf-tools">
            <button type="button" class="cozy-tier-tool" data-cozy-action="tier-wood" data-shelf-id="${esc(shelf.id)}">
              <span>Chất liệu gỗ</span>
            </button>
            <button type="button" class="cozy-tier-tool" data-cozy-action="tier-trim" data-shelf-id="${esc(shelf.id)}">
              <span>Trang trí tầng kệ</span>
            </button>
            <button type="button" class="cozy-tier-tool" data-cozy-action="tier-accessories" data-shelf-id="${esc(shelf.id)}">
              <span>Phụ kiện</span>
            </button>
            <button type="button" class="cozy-tier-tool" data-cozy-action="open-add-book" data-shelf-id="${esc(shelf.id)}">
              <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              <span>Thêm sách</span>
            </button>
            ${
              lib.shelves.length > 1
                ? `<button type="button" class="cozy-tier-tool is-icon is-danger" data-cozy-action="delete-tier" data-shelf-id="${esc(shelf.id)}" title="Xóa tầng kệ" aria-label="Xóa ${esc(shelf.name)}">
                     <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                   </button>`
                : ""
            }
          </div>
        </div>

        <div class="cozy-shelf-bay">
          <div class="cozy-shelf-row" data-shelf-drop-row="${esc(shelf.id)}">
            <div class="cozy-carriage">
              ${material.bay ? '<i aria-hidden="true" class="cozy-jamb left"></i><i aria-hidden="true" class="cozy-jamb right"></i>' : ''}
            ${
              slots.length === 0
                ? `<div class="cozy-shelf-empty">Tầng kệ trống</div>`
                : slots
                    .map((sl, sIdx) => {
                      const prevSlot = sIdx > 0 ? slots[sIdx - 1] : null;
                      const gapAdj = prevSlot && !cuts.has(sIdx) ? computePairGapAdjustment(prevSlot, sl) : 0;
                      const slotStyle = gapAdj !== 0 ? `style="margin-left:${gapAdj}px;"` : "";
                      if (sl.type === "book") {
                        return `<div class="cozy-slot" ${slotStyle} data-slot-start="${sl.startIndex}" data-slot-end="${sl.endIndex}" data-slot-kind="book">
                          ${renderBookVisualHtml(sl.book, { buriedCount: 0 })}
                        </div>`;
                      }
                      if (sl.type === "stack") {
                        return `<div class="cozy-slot is-stack-slot" ${slotStyle} data-slot-start="${sl.startIndex}" data-slot-end="${sl.endIndex}" data-slot-kind="stack" data-stack-id="${esc(sl.stackId)}" data-stack-len="${sl.books.length}">
                          <div class="cozy-stack-top-drop" data-stack-drop-indicator="${esc(sl.stackId)}">+ Xếp chồng lên đỉnh</div>
                          <div class="cozy-hstack-pile">
                            ${sl.books
                              .map((b, idx) =>
                                renderBookVisualHtml(b, {
                                  stackIndex: idx,
                                  buriedCount: sl.books.length - 1 - idx
                                })
                              )
                              .join("")}
                          </div>
                        </div>`;
                      }
                      const acc = sl.accessory;
                      const spec = A?.getAccessorySpec(acc.type, acc.customText, acc.turned);
                      const isAccSel = state.radial?.kind === "accessory" && state.radial?.id === acc.id;
                      return `<div class="cozy-slot" ${slotStyle} data-slot-start="${sl.startIndex}" data-slot-end="${sl.endIndex}" data-slot-kind="accessory" data-prop="${esc(acc.type)}">
                        <button type="button" class="cozy-accessory-item ${acc.flipped && !["weather_clock","noel_2026_globe"].includes(acc.type) ? "is-flipped" : ""} ${isAccSel ? "is-selected" : ""}"
                          data-cozy-item="accessory" data-accessory-id="${esc(acc.id)}" data-shelf-id="${esc(shelf.id)}"
                          aria-label="Phụ kiện ${esc(acc.label)}">
                          ${spec?.html || ""}
                        </button>
                      </div>`;
                    })
                    .map((html,i) => cuts.has(i) ? '<i class="cozy-partition" aria-hidden="true"></i>' + html : html)
                    .join("")
            }
              <div class="cozy-plank-wrap">
                ${material.plank ? `<img class="cozy-board" src="${material.plank}" alt="" draggable="false">` : ""}
                ${material.trim ? `<img class="cozy-edging" src="${material.trim}" alt="" draggable="false"
                  style="top:${material.trimTop}px;height:${material.trimHeight}px">` : ""}
              </div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  /* ==================== ORBITAL RADIAL ACTION RING ("VÒNG TRÒN CHỨC NĂNG") ==================== */
  function ensureRadialHost() {
    let el = $("#cozyRadialOverlay");
    if (!el) {
      el = document.createElement("div");
      el.id = "cozyRadialOverlay";
      el.className = "cozy-radial-overlay";
      el.hidden = true;
      document.body.appendChild(el);
    }
    return el;
  }

  function openClockZone(acc) {
    const A = art(), overlay = ensureRadialHost();
    const selected = A.zones.includes(acc.customText) ? acc.customText : A.zones[0];
    const left = Math.max(12, Math.min(innerWidth - 322, state.radial.cx - 155));
    const top = Math.max(8, Math.min(innerHeight - 158, state.radial.cy + 50));
    overlay.innerHTML = `<form class="cozy-angle cozy-zone" style="left:${left}px;top:${top}px">
      <label for="cozyZone">Múi giờ</label><output></output>
      <select id="cozyZone">${A.zones.map(zone => `<option value="${esc(zone)}" ${zone===selected?"selected":""}>${esc(A.zoneLabel(zone))} · ${esc(zone.split("/")[0])}</option>`).join("")}</select>
      <button type="button">Hủy</button><button type="submit">Lưu</button>
    </form>`;
    const form = $("form",overlay), select = $("select",form);
    select.onchange = () => { $("output",form).value = A.nowHHMM(select.value); };
    select.onchange();
    $("button",form).onclick = closeRadialMenu;
    form.onsubmit = e => {
      e.preventDefault();
      acc.customText = select.value;
      closeRadialMenu();
      persistLibraryDebounced();
      renderPersonalLibrary();
    };
    select.focus({preventScroll:true});
  }

  async function openAccessoryAngle(acc) {
    const A = art();
    const target = $(`.cozy-accessory-item[data-accessory-id="${CSS.escape(acc.id)}"]`);
    if (!target) return;
    const overlay = ensureRadialHost();
    const rect = target.getBoundingClientRect();
    const globe = acc.type === "noel_2026_globe";
    const initial = globe ? Math.round(A.globeAngle(acc)) : A.yawOf(acc);
    const width = Math.min(308, innerWidth - 24);
    const left = Math.max(12, Math.min(innerWidth - width - 12, rect.left + rect.width/2 - width/2));
    const top = rect.bottom + 130 < innerHeight ? rect.bottom + 8 : Math.max(8,rect.top - 125);
    overlay.innerHTML = `<form class="cozy-angle" style="left:${left}px;top:${top}px;width:${width}px">
      <label for="cozyAngle">Góc xoay</label><output for="cozyAngle">${initial}°</output>
      <input type="range" id="cozyAngle" min="-180" max="180" step="1" value="${initial}" disabled>
      <button type="button">Đặt lại</button><button type="submit" disabled>Đang tải…</button>
    </form>`;
    const form = $("form",overlay), slider = $("input",form), save = $('[type="submit"]',form);
    const img = $("img",target);
    const spec = A.getAccessorySpec(acc.type,acc.customText);
    let frame, preview;
    state.radial.cleanup = () => {
      cancelAnimationFrame(frame);
      preview?.remove();
      A.poseClock($(".cozy-desk-display",target), initial);
      img.style.visibility = "";
    };
    form.onsubmit = e => {
      e.preventDefault();
      if (save.disabled) return;
      acc.yaw = Number(slider.value);
      if (globe) { acc.autoSpin = false; A.setGlobeAngle(acc,acc.yaw); }
      delete acc.turned;
      closeRadialMenu();
      persistLibraryDebounced();
      renderPersonalLibrary();
    };
    try {
      const model = globe ? null : await A.modelFor(acc.type);
      if (!form.isConnected) return;
      function update() {
        const angle = Number(slider.value);
        $("output",form).value = angle + "°";
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          if (!form.isConnected) return;
          A.poseClock($(".cozy-desk-display",target),angle);
          if (globe) A.drawGlobe(angle,preview);
          else A.renderAngle(model,angle,spec.width,spec.height,preview);
        });
      }
      preview = globe ? A.drawGlobe(initial) : A.renderAngle(model,initial,spec.width,spec.height);
      preview.className = "cozy-angle-preview";
      img.after(preview);
      img.style.visibility = "hidden";
      slider.disabled = save.disabled = false;
      slider.oninput = update;
      $("button",form).onclick = () => { slider.value = 0; update(); };
      save.textContent = "Lưu";
      slider.focus({preventScroll:true});
    } catch (error) {
      if (form.isConnected) {
        closeRadialMenu();
        notify("Không tải được mô hình 3D.");
        console.warn(error);
      }
    }
  }

  function closeRadialMenu() {
    if (!state.radial) return;
    state.radial.cleanup?.();
    state.radial = null;
    const el = $("#cozyRadialOverlay");
    if (el) {
      el.hidden = true;
      el.innerHTML = "";
    }
    $$(".cozy-book-item.is-selected, .cozy-accessory-item.is-selected").forEach((n) =>
      n.classList.remove("is-selected")
    );
  }

  function openRadialMenuForTarget(kind, id, targetEl) {
    if (!state.lib || !targetEl) return;
    state.radial?.cleanup?.();
    const rect = targetEl.getBoundingClientRect();
    const shelfEl = targetEl.closest("[data-cozy-shelf-id]");
    const shelfId = shelfEl?.dataset.cozyShelfId || state.lib.shelves[0]?.id || "shelf-1";
    state.radial = {
      kind,
      id,
      shelfId,
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      showPoseArc: false,
      confirmDelete: false
    };
    $$(".cozy-book-item.is-selected, .cozy-accessory-item.is-selected").forEach((n) =>
      n.classList.remove("is-selected")
    );
    targetEl.classList.add("is-selected");
    renderRadialOverlay();
  }

  function renderRadialOverlay() {
    const overlay = ensureRadialHost();
    if (!state.radial || !state.lib) {
      overlay.hidden = true;
      overlay.innerHTML = "";
      return;
    }

    const { kind, id, shelfId } = state.radial;
    const marginX = 156;
    const marginY = 142;
    const cx = Math.max(marginX, Math.min(window.innerWidth - marginX, state.radial.cx));
    const cy = Math.max(marginY, Math.min(window.innerHeight - marginY, state.radial.cy));

    if (kind === "book") {
      const book = state.lib.books[id];
      if (!book) return closeRadialMenu();
      const stackCtx = getStackContext(book.id);
      const braceLock = getBracingLockInfo(book.id);
      const locked = stackCtx.buriedCount > 0 || braceLock.locked;
      const lockLabel = braceLock.locked ? "Đang đỡ" : `Bị đè (${stackCtx.buriedCount})`;
      const pct = getProgressPct(book);

      const poseMeta = {
        standing: {
          angle: -90,
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="9" y="3" width="6" height="18" rx="1"/></svg>`
        },
        "leaning-left": {
          angle: -18,
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="m8 5 5-1 3 16-5 1z"/></svg>`
        },
        "leaning-right": {
          angle: 54,
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="m11 4 5 1-3 16-5-1z"/></svg>`
        },
        "cover-front": {
          angle: 126,
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7h6"/></svg>`
        },
        stacked: {
          angle: 198,
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="3" y="14" width="18" height="5" rx="1"/><rect x="4" y="7" width="16" height="5" rx="1"/></svg>`
        }
      };

      const nodes = state.radial.showPoseArc
        ? ["standing", "leaning-left", "leaning-right", "cover-front", "stacked"].map((p) => ({
            angle: poseMeta[p].angle,
            pose: p,
            label: POSE_LABELS[p],
            cls: book.pose === p ? "is-active-node" : "",
            icon: poseMeta[p].icon
          }))
        : [
            {
              angle: -90,
              action: "radial-read",
              label: "Đọc",
              cls: "is-primary-node",
              icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`
            },
            {
              angle: -30,
              action: "radial-toggle-poses",
              label: locked ? lockLabel : "Dáng đặt",
              cls: locked ? "is-locked-node" : "",
              icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="4" y="4" width="5" height="16" rx="1"/><path d="m13 5 4-1 3 15-4 1z"/></svg>`
            },
            {
              angle: 32,
              action: "radial-edit-studio",
              label: "Trang trí sách",
              cls: "",
              icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`
            },
            {
              angle: 90,
              action: "radial-detail",
              label: "Ghi chú",
              cls: "",
              icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>`
            },
            {
              angle: 148,
              action: "radial-move-shelf",
              label: "Chuyển tầng",
              cls: "",
              icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>`
            },
            {
              angle: -150,
              action: state.radial.confirmDelete ? "radial-delete-confirm" : "radial-delete-ask",
              label: state.radial.confirmDelete ? "Xác nhận gỡ?" : "Gỡ sách",
              cls: state.radial.confirmDelete ? "is-danger-confirm" : "is-danger-node",
              icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>`
            }
          ];

      const radius = 84;
      overlay.hidden = false;
      overlay.innerHTML = `
        <div class="cozy-radial-hub" style="left:${cx}px;top:${cy}px;" role="menu" aria-label="${state.radial.showPoseArc ? "Chọn dáng đặt sách" : `Vòng tròn chức năng cho sách ${esc(book.title)}`}">
          <div class="cozy-radial-orbit-ring" aria-hidden="true"></div>

          ${
            state.radial.showPoseArc
              ? `<button type="button" class="cozy-radial-center-badge is-back-center" data-radial-act="radial-pose-back" title="Quay lại">
                   <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
                   <strong>Quay lại</strong>
                 </button>`
              : `<button type="button" class="cozy-radial-center-badge" data-radial-act="radial-cycle-status" title="Bấm để chuyển trạng thái đọc">
                   <strong>${esc(book.title)}</strong>
                   <small>${pct}%</small>
                 </button>`
          }

          ${nodes
            .map((n, idx) => {
              const rad = (n.angle * Math.PI) / 180;
              const nx = Math.round(Math.cos(rad) * radius);
              const ny = Math.round(Math.sin(rad) * radius);
              const attr = n.pose ? `data-radial-pose="${n.pose}"` : `data-radial-act="${n.action}"`;
              return `
                <button type="button" role="menuitem" class="cozy-radial-node ${n.cls}"
                  ${attr}
                  style="--nx:${nx}px;--ny:${ny}px;animation-delay:${idx * 24}ms;"
                  title="${esc(n.label)}">
                  <span class="cozy-radial-circle">${n.icon}</span>
                  <span class="cozy-radial-label">${esc(n.label)}</span>
                </button>`;
            })
            .join("")}
        </div>
      `;
      return;
    }

    // Accessory radial menu
    const acc = state.lib.accessories[id];
    if (!acc) return closeRadialMenu();
    const accNodes = [
      {
        action:"acc-turn", label:"Góc xoay", cls:"",
        icon:'<span aria-hidden="true" style="font-size:21px">↻</span>'
      },
      {
        angle: -90,
        action: acc.type === "noel_2026_globe" ? "acc-spin" : acc.type === "weather_clock" ? "acc-zone" : "acc-flip",
        label: acc.type === "noel_2026_globe" ? (art().globeSpins(acc) ? "Tắt tự xoay" : "Bật tự xoay") : acc.type === "weather_clock" ? "Múi giờ" : "Lật hướng",
        cls: "is-primary-node",
        icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`
      },
      {
        angle: 0,
        action: "acc-next-shelf",
        label: "Chuyển tầng",
        cls: "",
        icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`
      },
      {
        angle: 90,
        action: "acc-open-catalog",
        label: "Thêm đồ decor",
        cls: "",
        icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`
      },
      {
        angle: 180,
        action: "acc-remove",
        label: "Cất khỏi kệ",
        cls: "is-danger-node",
        icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>`
      }
    ];

    overlay.hidden = false;
    overlay.innerHTML = `
      <div class="cozy-radial-hub is-acc-hub" style="left:${cx}px;top:${cy}px;" role="menu" aria-label="Chức năng phụ kiện ${esc(acc.label)}">
        <div class="cozy-radial-orbit-ring" aria-hidden="true"></div>
        <div class="cozy-radial-center-badge">
          <strong>${esc(acc.label)}</strong>
          <small>Kéo thả để dời vị trí</small>
        </div>
        ${accNodes
          .map((n, idx) => {
            const rad = (idx * 360 / accNodes.length - 90) * Math.PI / 180;
            const nx = Math.round(Math.cos(rad) * 78);
            const ny = Math.round(Math.sin(rad) * 78);
            return `
              <button type="button" role="menuitem" class="cozy-radial-node ${n.cls}"
                data-radial-act="${n.action}" data-shelf-id="${esc(shelfId)}"
                style="--nx:${nx}px;--ny:${ny}px;animation-delay:${idx * 24}ms;">
                <span class="cozy-radial-circle">${n.icon}</span>
                <span class="cozy-radial-label">${esc(n.label)}</span>
              </button>`;
          })
          .join("")}
      </div>
    `;
  }

  /* ==================== POINTER DRAG-AND-DROP ENGINE ==================== */
  function createDropMarkerEl() {
    let m = $("#cozyDropGapMarker");
    if (!m) {
      m = document.createElement("div");
      m.id = "cozyDropGapMarker";
      m.className = "cozy-drop-gap-marker";
      m.hidden = true;
      document.body.appendChild(m);
    }
    return m;
  }

  function cleanupDragState() {
    const d = state.drag;
    if (!d) return;
    document.documentElement.classList.remove("is-cozy-dragging");
    if (d.ghostEl) d.ghostEl.remove();
    if (d.sourceEl) d.sourceEl.classList.remove("is-drag-source");
    const marker = $("#cozyDropGapMarker");
    if (marker) marker.hidden = true;
    $$("[data-stack-drop-indicator].is-visible").forEach((el) => el.classList.remove("is-visible"));
    $$(".cozy-shelf-row.is-drop-hover").forEach((el) => el.classList.remove("is-drop-hover"));
    state.drag = null;
  }

  function computeDropDestination(clientX, clientY, dragItem) {
    // Only allow reordering within the item's own shelf tier (no arbitrary cross-shelf drag/drop).
    // Moving between shelves requires selecting the numbered circular shelf badge.
    const originRow = dragItem.originShelfId
      ? $(`[data-shelf-drop-row="${CSS.escape(dragItem.originShelfId)}"]`)
      : null;
    if (!originRow) return null;
    const rect = originRow.getBoundingClientRect();
    const dist = clientY < rect.top ? rect.top - clientY : clientY > rect.bottom ? clientY - rect.bottom : 0;
    if (dist > 140) return null;
    const bestRow = originRow;

    const shelfId = bestRow.dataset.shelfDropRow;
    const shelfObj = state.lib?.shelves.find((s) => s.id === shelfId);
    if (!shelfObj) return null;

    // Check if hovering upper 58% of a horizontal stack (or horizontal book) to stack ON TOP
    if (dragItem.kind === "book") {
      const stackSlots = $$(".cozy-slot.is-stack-slot", bestRow);
      for (const st of stackSlots) {
        const sr = st.getBoundingClientRect();
        const stackLen = Number(st.dataset.stackLen) || 1;
        const containsDragged = Boolean(st.querySelector(`[data-book-id="${CSS.escape(dragItem.id)}"]`));
        if (
          !containsDragged &&
          stackLen < 5 &&
          clientX >= sr.left + 8 &&
          clientX <= sr.right - 8 &&
          clientY >= sr.top - 26 &&
          clientY <= sr.top + sr.height * 0.62
        ) {
          return {
            mode: "stack-top",
            shelfId,
            stackId: st.dataset.stackId,
            targetIndex: Number(st.dataset.slotEnd) + 1,
            stackEl: st,
            rowEl: bestRow
          };
        }
      }
    }

    // Standard horizontal gap calculation from layout midpoints
    const slotEls = $$(".cozy-slot", bestRow);
    const rowRect = bestRow.getBoundingClientRect();
    if (slotEls.length === 0) {
      return {
        mode: "gap",
        shelfId,
        targetIndex: 0,
        markerX: rowRect.left + 32,
        markerTop: rowRect.top + 22,
        markerH: Math.max(120, rowRect.height - 28),
        rowEl: bestRow
      };
    }

    for (let i = 0; i < slotEls.length; i++) {
      const sl = slotEls[i];
      const r = sl.getBoundingClientRect();
      const mid = r.left + r.width / 2;
      if (clientX < mid) {
        const prevRect = i > 0 ? slotEls[i - 1].getBoundingClientRect() : null;
        const mx = prevRect ? (prevRect.right + r.left) / 2 : Math.max(rowRect.left + 12, r.left - 8);
        return {
          mode: "gap",
          shelfId,
          targetIndex: Number(sl.dataset.slotStart),
          markerX: mx,
          markerTop: rowRect.top + 24,
          markerH: Math.max(124, rowRect.height - 30),
          rowEl: bestRow
        };
      }
    }

    const last = slotEls[slotEls.length - 1];
    const lr = last.getBoundingClientRect();
    return {
      mode: "gap",
      shelfId,
      targetIndex: Number(last.dataset.slotEnd) + 1,
      markerX: Math.min(rowRect.right - 12, lr.right + 10),
      markerTop: rowRect.top + 24,
      markerH: Math.max(124, rowRect.height - 30),
      rowEl: bestRow
    };
  }

  function handleShelfPointerDown(e) {
    if (e.button !== 0) return;
    const itemEl = e.target.closest("[data-cozy-item]");
    if (!itemEl || !state.lib) return;

    const kind = itemEl.dataset.cozyItem;
    const id = kind === "book" ? itemEl.dataset.bookId : itemEl.dataset.accessoryId;
    if (!id) return;

    const rect = itemEl.getBoundingClientRect();
    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    const offsetX = e.clientX - rect.left;
    const offsetY = e.clientY - rect.top;

    const originShelfId = itemEl.closest("[data-cozy-shelf-id]")?.dataset.cozyShelfId || null;

    state.drag = {
      pointerId,
      kind,
      id,
      originShelfId,
      sourceEl: itemEl,
      startX,
      startY,
      offsetX,
      offsetY,
      started: false,
      ghostEl: null,
      dest: null
    };

    const row = itemEl.closest(".cozy-shelf-row");
    const startScroll = row?.scrollLeft || 0;
    const pressTime = e.timeStamp;
    let swiping = false;
    const onMove = (ev) => {
      const d = state.drag;
      if (!d || ev.pointerId !== d.pointerId) return;
      const dx = ev.clientX - d.startX;
      const dy = ev.clientY - d.startY;

      if (!d.started) {
        if (Math.hypot(dx, dy) < 6) return;

        // A quick touch swipe pans the shelf. A deliberate hold keeps item dragging.
        if (swiping || (e.pointerType === "touch" && ev.timeStamp - pressTime < 230 &&
            Math.abs(dx) > Math.abs(dy) && row && row.scrollWidth > row.clientWidth)) {
          swiping = true;
          row.scrollLeft = startScroll - dx;
          suppressClickUntil = Date.now() + 260;
          return;
        }

        // Enforce Physics Law: Buried books or stacks actively bracing a leaning book CANNOT be moved!
        if (d.kind === "book") {
          const ctx = getStackContext(d.id);
          const brace = getBracingLockInfo(d.id);
          if (ctx.buriedCount > 0 || brace.locked) {
            suppressClickUntil = Date.now() + 260;
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onCancel);
            cleanupDragState();
            triggerStackLockFeedback(d.id);
            return;
          }
        }

        d.started = true;
        closeRadialMenu();
        document.documentElement.classList.add("is-cozy-dragging");
        d.sourceEl.classList.add("is-drag-source");

        const ghost = d.sourceEl.cloneNode(true);
        ghost.className = `${d.sourceEl.className.replace("is-drag-source", "")} cozy-drag-ghost`;
        ghost.style.width = `${rect.width}px`;
        ghost.style.height = `${rect.height}px`;
        document.body.appendChild(ghost);
        d.ghostEl = ghost;
      }

      ev.preventDefault();
      if (d.ghostEl) {
        d.ghostEl.style.transform = `translate3d(${Math.round(ev.clientX - d.offsetX)}px, ${Math.round(ev.clientY - d.offsetY)}px, 0) rotate(2.5deg) scale(1.04)`;
      }

      // Auto-scroll window vertically near viewport top/bottom
      if (ev.clientY < 72) window.scrollBy(0, -10);
      else if (ev.clientY > window.innerHeight - 72) window.scrollBy(0, 10);

      const dest = computeDropDestination(ev.clientX, ev.clientY, { kind: d.kind, id: d.id, originShelfId: d.originShelfId });
      d.dest = dest;

      // Auto-scroll horizontal shelf row near left/right edge
      if (dest?.rowEl) {
        const rr = dest.rowEl.getBoundingClientRect();
        if (ev.clientX < rr.left + 48) dest.rowEl.scrollLeft -= 12;
        else if (ev.clientX > rr.right - 48) dest.rowEl.scrollLeft += 12;
      }

      const marker = createDropMarkerEl();
      $$("[data-stack-drop-indicator].is-visible").forEach((el) => el.classList.remove("is-visible"));
      $$(".cozy-shelf-row.is-drop-hover").forEach((el) => el.classList.remove("is-drop-hover"));

      if (!dest) {
        marker.hidden = true;
      } else if (dest.mode === "stack-top") {
        marker.hidden = true;
        dest.rowEl.classList.add("is-drop-hover");
        const ind = $(`[data-stack-drop-indicator="${CSS.escape(dest.stackId)}"]`, dest.stackEl);
        if (ind) ind.classList.add("is-visible");
      } else {
        dest.rowEl.classList.add("is-drop-hover");
        marker.hidden = false;
        marker.style.transform = `translate3d(${Math.round(dest.markerX - 2)}px, ${Math.round(dest.markerTop)}px, 0)`;
        marker.style.height = `${Math.round(dest.markerH)}px`;
      }
    };

    const onUp = (ev) => {
      const d = state.drag;
      if (!d || ev.pointerId !== d.pointerId) return;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);

      if (!d.started) {
        if (swiping) suppressClickUntil = Date.now() + 260;
        cleanupDragState();
        return;
      }

      suppressClickUntil = Date.now() + 260;
      const dest = d.dest;
      cleanupDragState();
      if (!dest) return;

      state.sortMode = "custom";
      commitLibraryMutation((draft) => {
        let toastMsg = null;
        if (kind === "book") {
          const prevCtx = getStackContext(id, draft);
          const b = draft.books[id];
          if (b) {
            if (dest.mode === "stack-top") {
              draft.books[id] = { ...b, pose: "stacked", stackId: dest.stackId };
              toastMsg = `Đã xếp chồng “${b.title}” lên đỉnh chồng sách.`;
            } else if (prevCtx.inStack && prevCtx.stackBooks.length > 1) {
              // Unstacking the top book onto an open shelf slot: stand it up cleanly so it unlocks the book below!
              draft.books[id] = { ...b, pose: "standing", stackId: undefined };
              const unlockedBelow = prevCtx.stackBooks[prevCtx.stackBooks.length - 2];
              if (unlockedBelow) {
                toastMsg = `Đã dời “${b.title}” khỏi đỉnh chồng — cuốn “${unlockedBelow.title}” bên dưới đã được mở khóa!`;
              }
            } else if (b.pose === "stacked") {
              draft.books[id] = { ...b, stackId: b.stackId || uid("stk") };
            }
          }
        }
        draft.shelves = moveItemAcrossShelves(
          draft.shelves,
          { kind, id },
          dest.shelfId,
          dest.targetIndex
        );
        return { toast: toastMsg };
      });
    };

    const onCancel = (ev) => {
      if (state.drag && ev.pointerId === state.drag.pointerId) {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        cleanupDragState();
      }
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  }

  /* ==================== PDF.JS & DOMINANT COLOR HELPERS ==================== */
  async function loadPdfJs() {
    if (pdfjsPromise) return pdfjsPromise;
    pdfjsPromise = import(PDFJS_CDN).then(async (lib) => {
      try {
        const res = await fetch(PDFJS_WORKER_CDN);
        if (res.ok) {
          const blob = new Blob([await res.arrayBuffer()], { type: "application/javascript" });
          lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
          return lib;
        }
      } catch (e) {}
      lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
      return lib;
    });
    return pdfjsPromise;
  }

  function extractDominantColorFromCanvas(canvas) {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx || !canvas.width || !canvas.height) return "#194a3a";
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let cnt = 0;
    for (let i = 0; i < data.length; i += 64) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 128 || (r > 236 && g > 236 && b > 236)) continue;
      rSum += r;
      gSum += g;
      bSum += b;
      cnt++;
    }
    if (!cnt) return "#194a3a";
    const hex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
    return `#${hex(rSum / cnt)}${hex(gSum / cnt)}${hex(bSum / cnt)}`;
  }

  function extractColorFromImageUrl(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = 64;
        c.height = 84;
        const ctx = c.getContext("2d");
        if (!ctx) return resolve("#194a3a");
        ctx.drawImage(img, 0, 0, 64, 84);
        resolve(extractDominantColorFromCanvas(c));
      };
      img.onerror = () => resolve("#194a3a");
      img.src = url;
    });
  }

  async function inspectUploadedPdfFile(file) {
    const pdfjs = await loadPdfJs();
    const buf = await file.arrayBuffer();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
    const numPages = doc.numPages;
    const page1 = await doc.getPage(1);
    const vp1 = page1.getViewport({ scale: 1 });
    const scale = 320 / Math.max(1, vp1.width);
    const vp = page1.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page1.render({ canvasContext: ctx, viewport: vp }).promise;
    const coverDataUrl = canvas.toDataURL("image/jpeg", 0.84);
    const dominantColor = extractDominantColorFromCanvas(canvas);
    await doc.destroy();
    return {
      numPages,
      coverDataUrl,
      dominantColor,
      titleGuess: file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim() || "Tài liệu PDF"
    };
  }

  async function quickImportPdfFiles(fileList, targetShelfId) {
    const files = Array.from(fileList || []).filter(
      (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );
    if (!files.length) {
      notify("Vui lòng chọn tệp định dạng PDF (.pdf).");
      return;
    }
    if (files.length === 1) {
      // Open full Add/Edit Book & Spine Studio pre-populated with the uploaded PDF!
      openBookStudioModal("add", null, targetShelfId || state.lib?.shelves[0]?.id || "shelf-1", files[0]);
      return;
    }
    notify(`Đang nhập ${files.length} sách PDF lên kệ...`);
    for (const file of files) {
      try {
        const meta = await inspectUploadedPdfFile(file);
        const bookId = uid("book");
        await idbPut("files", { id: bookId, blob: file });
        const bookObj = {
          id: bookId,
          title: meta.titleGuess,
          author: "Tài liệu PDF cá nhân",
          genre: "Tài liệu NCKH",
          status: "reading",
          pose: "cover-front",
          rating: 0,
          currentPage: 1,
          totalPages: meta.numPages,
          coverImage: meta.coverDataUrl,
          hasPdf: true,
          pdfFileName: file.name,
          spine: {
            ...DEFAULT_SPINE,
            bgColor: meta.dominantColor,
            textColor: getContrastingText(meta.dominantColor)
          },
          review: "",
          bookmarks: [],
          notes: [],
          addedAt: new Date().toISOString().slice(0, 10),
          favorite: false
        };
        commitLibraryMutation((draft) => {
          draft.books[bookId] = bookObj;
          const sid = targetShelfId || draft.shelves[0]?.id;
          const sh = draft.shelves.find((s) => s.id === sid) || draft.shelves[0];
          if (sh) sh.items.push({ kind: "book", id: bookId });
        });
        recordHandbookShelfUpload(bookId);
      } catch (err) {
        console.error(err);
        notify(`Không thể đọc tệp "${file.name}".`);
      }
    }
    notify(`Đã xếp ${files.length} sách PDF lên Thư viện của tôi!`);
  }

  function recordHandbookShelfUpload(bookId) {
    if (window.session && typeof window.requestAPI === "function") {
      window
        .requestAPI("/api/handbook/heartbeat", {
          method: "POST",
          body: JSON.stringify({ visibleSeconds: 0, action: "special_shelf_upload", refKey: bookId })
        })
        .then(() => {
          if (typeof window.loadHandbookState === "function") window.loadHandbookState(true);
        })
        .catch(() => {});
    }
  }

  /* ==================== NATIVE DIALOG HELPER ==================== */
  function ensureStudioDialog(id, extraClass = "") {
    let dlg = document.getElementById(id);
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = id;
      dlg.className = `cozy-modal-dialog ${extraClass}`.trim();
      dlg.setAttribute("closedby", "any");
      // Fallback light-dismiss for browsers without native dialog closedby="any"
      let pressedOutside = false;
      dlg.addEventListener("pointerdown", (e) => {
        const r = dlg.getBoundingClientRect();
        pressedOutside = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      });
      dlg.addEventListener("pointerup", (e) => {
        const r = dlg.getBoundingClientRect();
        const out = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        if (pressedOutside && out && dlg.open) dlg.close();
        pressedOutside = false;
      });
      document.body.appendChild(dlg);
    }
    return dlg;
  }

  /* ==================== 1. ADD/EDIT BOOK + COVER & SPINE STUDIO MODAL ==================== */
  function openBookStudioModal(mode = "add", existingBook = null, defaultShelfId = "shelf-1", preloadPdfFile = null) {
    if (!state.lib) return;
    closeRadialMenu();
    const currentShelf =
      existingBook
        ? state.lib.shelves.find((s) => s.items.some((i) => i.kind === "book" && i.id === existingBook.id))?.id || defaultShelfId
        : defaultShelfId;

    state.studioDraft = {
      mode,
      tab: "info",
      shelfId: currentShelf,
      id: existingBook?.id || uid("book"),
      title: existingBook?.title || "",
      author: existingBook?.author || "",
      genre: existingBook?.genre || "Nghiên cứu & Học thuật",
      status: existingBook?.status || "up-next",
      pose: existingBook?.pose || "standing",
      stackId: existingBook?.stackId,
      totalPages: existingBook?.totalPages || 220,
      currentPage: existingBook?.currentPage || 0,
      coverImage: existingBook?.coverImage || "",
      hasPdf: Boolean(existingBook?.hasPdf),
      pdfFileName: existingBook?.pdfFileName || "",
      pdfFileBlob: null,
      pdfLoading: false,
      spine: existingBook?.spine ? { ...existingBook.spine } : { ...DEFAULT_SPINE },
      error: ""
    };

    const dlg = ensureStudioDialog("cozyBookStudioDialog", "is-wide-studio");
    dlg.setAttribute("aria-labelledby", "cozyBookStudioHeading");
    renderBookStudioContent(dlg);
    if (!dlg.open) dlg.showModal();

    if (preloadPdfFile) {
      handleStudioPdfFile(dlg, preloadPdfFile);
    }
  }

  async function handleStudioPdfFile(dlg, file) {
    const d = state.studioDraft;
    if (!d) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      d.error = "Vui lòng chọn tệp PDF (.pdf).";
      renderBookStudioContent(dlg);
      return;
    }
    d.pdfLoading = true;
    d.error = "";
    renderBookStudioContent(dlg);
    try {
      const meta = await inspectUploadedPdfFile(file);
      d.pdfFileBlob = file;
      d.hasPdf = true;
      d.pdfFileName = file.name;
      d.totalPages = meta.numPages;
      d.currentPage = Math.min(d.currentPage || 1, meta.numPages);
      if (!d.title.trim()) d.title = meta.titleGuess;
      if (!d.author.trim()) d.author = "Tài liệu PDF cá nhân";
      d.coverImage = meta.coverDataUrl;
      d.spine.bgColor = meta.dominantColor;
      d.spine.textColor = getContrastingText(meta.dominantColor);
      if (d.mode === "add") d.pose = "cover-front";
    } catch (err) {
      console.error(err);
      d.error = "Không thể đọc tệp PDF này. Vui lòng kiểm tra lại tệp.";
    } finally {
      d.pdfLoading = false;
      renderBookStudioContent(dlg);
    }
  }

  function renderBookStudioContent(dlg) {
    const d = state.studioDraft;
    if (!d || !state.lib) return;
    const A = art();
    const previewBook = {
      id: d.id,
      title: d.title.trim() || "Tên Cuốn Sách",
      author: d.author.trim() || "Tác Giả",
      genre: d.genre,
      status: d.status,
      pose: d.pose === "leaning-left" || d.pose === "leaning-right" ? d.pose : "standing",
      currentPage: d.currentPage,
      totalPages: Math.max(1, d.totalPages),
      coverImage: d.coverImage,
      hasPdf: d.hasPdf,
      spine: d.spine,
      bookmarks: []
    };

    dlg.innerHTML = `
      <div class="cozy-dlg-shell">
        <header class="cozy-dlg-head">
          <div>
            <h1 id="cozyBookStudioHeading" class="cozy-dlg-title">${d.mode === "add" ? "Thêm Sách Lên Kệ Cá Nhân" : "Thiết Kế Sách, Ảnh Bìa & Gáy"}</h1>
            <p class="cozy-dlg-sub">Đính kèm tệp PDF để đọc trực tiếp hoặc lưu sách giấy bạn đang theo dõi</p>
          </div>
          <button type="button" class="cozy-dlg-close" data-dlg-close aria-label="Đóng">✕</button>
        </header>

        <div class="cozy-dlg-tabs" role="tablist">
          ${[
            ["info", "Thông tin & PDF"],
            ["cover", "Ảnh bìa sách"],
            ["spine", "Trang trí gáy sách"]
          ]
            .map(
              ([id, label]) =>
                `<button type="button" role="tab" aria-selected="${d.tab === id}" class="cozy-dlg-tab ${d.tab === id ? "is-active" : ""}" data-studio-tab="${id}">${label}</button>`
            )
            .join("")}
        </div>

        <div class="cozy-studio-grid">
          <!-- Left Live 2D Preview Stage -->
          <aside class="cozy-studio-preview">
            <span class="cozy-preview-caption">Xem trước gáy &amp; bìa trên kệ gỗ</span>
            <div class="cozy-preview-stage">
              <div class="cozy-preview-books">
                ${renderBookVisualHtml(previewBook, { preview: true })}
                ${renderBookVisualHtml({ ...previewBook, pose: "cover-front" }, { preview: true })}
              </div>
              <div class="cozy-preview-plank"></div>
            </div>
            <div class="cozy-preview-meta">
              <strong>${esc(previewBook.title)}</strong>
              <small>${esc(POSE_LABELS[d.pose])} · ${Math.max(1, d.totalPages)} trang${d.hasPdf ? " · Đã gắn PDF" : ""}</small>
            </div>
          </aside>

          <!-- Right Form Controls -->
          <div class="cozy-studio-body">
            ${d.error ? `<div class="cozy-form-error" role="alert">${esc(d.error)}</div>` : ""}

            ${
              d.tab === "info"
                ? `
              <div class="cozy-pdf-dropcard">
                <div>
                  <strong>${d.hasPdf ? `Đã đính kèm PDF: ${esc(d.pdfFileName || "Tệp PDF")}` : "Tải tệp PDF lên kệ (Tùy chọn)"}</strong>
                  <p>Tự động đếm số trang, trích ảnh bìa từ trang đầu và phối màu gáy hài hòa.</p>
                </div>
                <label class="cozy-act-btn is-primary" style="cursor:pointer;">
                  <span>${d.pdfLoading ? "Đang xử lý…" : d.hasPdf ? "Đổi tệp PDF" : "Chọn tệp PDF"}</span>
                  <input type="file" id="studioPdfFileInput" accept=".pdf,application/pdf" hidden ${d.pdfLoading ? "disabled" : ""}/>
                </label>
              </div>

              <div class="cozy-field-row is-2col">
                <label class="cozy-field">
                  <span>Tên cuốn sách *</span>
                  <input type="text" id="studioTitleInput" value="${esc(d.title)}" placeholder="Ví dụ: Nghệ thuật Nghiên cứu Khoa học" maxlength="140"/>
                </label>
                <label class="cozy-field">
                  <span>Tác giả *</span>
                  <input type="text" id="studioAuthorInput" value="${esc(d.author)}" placeholder="Ví dụ: Wayne C. Booth" maxlength="100"/>
                </label>
              </div>

              <div class="cozy-field-row is-2col">
                <label class="cozy-field">
                  <span>Thể loại / Chủ đề</span>
                  <input type="text" id="studioGenreInput" value="${esc(d.genre)}" placeholder="Phương pháp NCKH, Tiểu thuyết…"/>
                </label>
                <label class="cozy-field">
                  <span>Đặt ở tầng kệ</span>
                  <select id="studioShelfSelect">
                    ${state.lib.shelves.map((s) => `<option value="${esc(s.id)}" ${s.id === d.shelfId ? "selected" : ""}>${esc(s.name)}</option>`).join("")}
                  </select>
                </label>
              </div>

              <div class="cozy-field-row is-3col">
                <label class="cozy-field">
                  <span>Trạng thái đọc</span>
                  <select id="studioStatusSelect">
                    ${Object.entries(STATUS_LABELS).map(([k, v]) => `<option value="${k}" ${d.status === k ? "selected" : ""}>${v}</option>`).join("")}
                  </select>
                </label>
                <label class="cozy-field">
                  <span>Tổng số trang</span>
                  <input type="number" id="studioTotalPages" min="1" value="${Math.max(1, d.totalPages)}"/>
                </label>
                <label class="cozy-field">
                  <span>Trang đang đọc</span>
                  <input type="number" id="studioCurrentPage" min="0" max="${Math.max(1, d.totalPages)}" value="${Math.max(0, d.currentPage)}"/>
                </label>
              </div>
              `
                : d.tab === "cover"
                ? `
              <div class="cozy-cover-actions">
                <label class="cozy-act-btn is-primary" style="cursor:pointer;">
                  <span>Tải ảnh bìa từ máy</span>
                  <input type="file" id="studioCoverFileInput" accept="image/*" hidden/>
                </label>
                ${
                  d.coverImage
                    ? `<button type="button" class="cozy-act-btn" id="studioSampleCoverColorBtn">Lấy màu gáy theo ảnh bìa</button>
                       <button type="button" class="cozy-act-btn is-danger" id="studioClearCoverBtn">Gỡ ảnh bìa</button>`
                    : ""
                }
              </div>

              <div class="cozy-sub-heading">Hoặc chọn bìa minh họa nghệ thuật có sẵn</div>
              <div class="cozy-curated-covers">
                ${(A?.CURATED_COVERS || [])
                  .map(
                    (c) => `
                  <button type="button" class="cozy-curated-card ${d.coverImage === c.url ? "is-selected" : ""}" data-pick-cover="${esc(c.url)}">
                    <img src="${esc(c.url)}" alt="${esc(c.label)}"/>
                    <span>${esc(c.label)}</span>
                  </button>`
                  )
                  .join("")}
              </div>
              `
                : `
              <div class="cozy-field">
                <span>Dáng đặt sách trên kệ (áp dụng vật lý thực)</span>
                <div class="cozy-choice-chips">
                  ${Object.entries(POSE_LABELS)
                    .map(
                      ([k, v]) =>
                        `<button type="button" class="cozy-chip-btn ${d.pose === k ? "is-active" : ""}" data-set-pose="${k}">${v}</button>`
                    )
                    .join("")}
                </div>
              </div>

              <div class="cozy-field">
                <div class="cozy-field-head">
                  <span>Màu nền gáy sách</span>
                  <label class="cozy-inline-color">Tự chọn <input type="color" id="studioSpineBgPicker" value="${esc(d.spine.bgColor)}"/></label>
                </div>
                <div class="cozy-swatch-row">
                  ${(A?.SPINE_SWATCHES || [])
                    .map(
                      (hex) =>
                        `<button type="button" class="cozy-color-dot ${d.spine.bgColor.toLowerCase() === hex.toLowerCase() ? "is-active" : ""}" style="background:${hex}" data-set-spine-bg="${hex}" aria-label="Màu ${hex}"></button>`
                    )
                    .join("")}
                </div>
              </div>

              <div class="cozy-field-row is-2col">
                <div class="cozy-field">
                  <span>Chất liệu bề mặt</span>
                  <div class="cozy-choice-chips">
                    ${[
                      ["matte", "Giấy nhám"],
                      ["linen", "Vải bố cổ"],
                      ["leather", "Da thuộc"],
                      ["foil", "Ép nhũ vàng"]
                    ]
                      .map(
                        ([k, v]) =>
                          `<button type="button" class="cozy-chip-btn ${d.spine.material === k ? "is-active" : ""}" data-set-mat="${k}">${v}</button>`
                      )
                      .join("")}
                  </div>
                </div>
                <div class="cozy-field">
                  <span>Kiểu chữ trên gáy</span>
                  <div class="cozy-choice-chips">
                    ${[
                      ["serif", "Cổ điển"],
                      ["sans", "Hiện đại"],
                      ["mono", "Máy chữ"]
                    ]
                      .map(
                        ([k, v]) =>
                          `<button type="button" class="cozy-chip-btn ${d.spine.font === k ? "is-active" : ""}" data-set-font="${k}">${v}</button>`
                      )
                      .join("")}
                  </div>
                </div>
              </div>

              <div class="cozy-field">
                <div class="cozy-field-head">
                  <span>Họa tiết ép trên gáy</span>
                  <label class="cozy-inline-color">Màu nhũ/viền <input type="color" id="studioAccentPicker" value="${esc(d.spine.accentColor)}"/></label>
                </div>
                <div class="cozy-choice-chips">
                  ${[
                    ["none", "Tối giản"],
                    ["bands", "Chỉ đôi"],
                    ["star", "Ngôi sao"],
                    ["moon", "Trăng khuyết"],
                    ["flower", "Hoa cỏ"],
                    ["diamond", "Kim cương"],
                    ["crown", "Vương miện"]
                  ]
                    .map(
                      ([k, v]) =>
                        `<button type="button" class="cozy-chip-btn ${d.spine.emblem === k ? "is-active" : ""}" data-set-emblem="${k}">${v}</button>`
                    )
                    .join("")}
                </div>
              </div>

              <div class="cozy-field-row is-2col">
                <div class="cozy-field">
                  <span>Chiều cao sách</span>
                  <div class="cozy-choice-chips">
                    ${[
                      ["short", "Nhỏ"],
                      ["medium", "Vừa"],
                      ["tall", "Cao"]
                    ]
                      .map(
                        ([k, v]) =>
                          `<button type="button" class="cozy-chip-btn ${d.spine.height === k ? "is-active" : ""}" data-set-height="${k}">${v}</button>`
                      )
                      .join("")}
                  </div>
                </div>
                <div class="cozy-field">
                  <span>Độ dày gáy</span>
                  <div class="cozy-choice-chips">
                    ${[
                      ["slim", "Mỏng"],
                      ["normal", "Vừa"],
                      ["thick", "Dày"]
                    ]
                      .map(
                        ([k, v]) =>
                          `<button type="button" class="cozy-chip-btn ${d.spine.thickness === k ? "is-active" : ""}" data-set-thick="${k}">${v}</button>`
                      )
                      .join("")}
                  </div>
                </div>
              </div>
              `
            }

            <footer class="cozy-dlg-foot">
              <button type="button" class="cozy-act-btn" data-dlg-close>Hủy</button>
              <button type="button" class="cozy-act-btn is-primary" id="studioSaveBookBtn">${d.mode === "add" ? "Đặt sách lên kệ" : "Lưu thay đổi"}</button>
            </footer>
          </div>
        </div>
      </div>
    `;

    bindBookStudioEvents(dlg);
  }

  function bindBookStudioEvents(dlg) {
    const d = state.studioDraft;
    if (!d) return;

    $$("[data-dlg-close]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
    $$("[data-studio-tab]", dlg).forEach((b) =>
      b.addEventListener("click", () => {
        d.tab = b.dataset.studioTab;
        renderBookStudioContent(dlg);
      })
    );

    $("#studioPdfFileInput", dlg)?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (f) handleStudioPdfFile(dlg, f);
    });
    $("#studioTitleInput", dlg)?.addEventListener("input", (e) => {
      d.title = e.target.value;
      const strong = $(".cozy-preview-meta strong", dlg);
      if (strong) strong.textContent = d.title.trim() || "Tên Cuốn Sách";
    });
    $("#studioAuthorInput", dlg)?.addEventListener("input", (e) => {
      d.author = e.target.value;
    });
    $("#studioGenreInput", dlg)?.addEventListener("input", (e) => {
      d.genre = e.target.value;
    });
    $("#studioShelfSelect", dlg)?.addEventListener("change", (e) => {
      d.shelfId = e.target.value;
    });
    $("#studioStatusSelect", dlg)?.addEventListener("change", (e) => {
      d.status = e.target.value;
      if (d.status === "finished") d.currentPage = d.totalPages;
      if (d.status === "up-next") d.currentPage = 0;
      renderBookStudioContent(dlg);
    });
    $("#studioTotalPages", dlg)?.addEventListener("input", (e) => {
      d.totalPages = Math.max(1, Number(e.target.value) || 1);
    });
    $("#studioCurrentPage", dlg)?.addEventListener("input", (e) => {
      d.currentPage = Math.max(0, Math.min(d.totalPages, Number(e.target.value) || 0));
    });

    $("#studioCoverFileInput", dlg)?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const url = String(reader.result || "");
        if (!url) return;
        d.coverImage = url;
        const dom = await extractColorFromImageUrl(url);
        d.spine.bgColor = dom;
        d.spine.textColor = getContrastingText(dom);
        renderBookStudioContent(dlg);
      };
      reader.readAsDataURL(f);
    });
    $("#studioSampleCoverColorBtn", dlg)?.addEventListener("click", async () => {
      if (!d.coverImage) return;
      const dom = await extractColorFromImageUrl(d.coverImage);
      d.spine.bgColor = dom;
      d.spine.textColor = getContrastingText(dom);
      renderBookStudioContent(dlg);
    });
    $("#studioClearCoverBtn", dlg)?.addEventListener("click", () => {
      d.coverImage = "";
      renderBookStudioContent(dlg);
    });
    $$("[data-pick-cover]", dlg).forEach((b) =>
      b.addEventListener("click", async () => {
        d.coverImage = b.dataset.pickCover;
        const dom = await extractColorFromImageUrl(d.coverImage);
        d.spine.bgColor = dom;
        d.spine.textColor = getContrastingText(dom);
        renderBookStudioContent(dlg);
      })
    );

    $$("[data-set-pose]", dlg).forEach((b) =>
      b.addEventListener("click", () => {
        if (d.mode === "edit" && getStackContext(d.id).buriedCount > 0) {
          d.error = "Cuốn sách đang bị sách khác chồng lên trên — hãy xếp sách phía trên ra trước khi đổi dáng đặt!";
          renderBookStudioContent(dlg);
          return;
        }
        d.pose = b.dataset.setPose;
        renderBookStudioContent(dlg);
      })
    );
    $$("[data-set-spine-bg]", dlg).forEach((b) =>
      b.addEventListener("click", () => {
        d.spine.bgColor = b.dataset.setSpineBg;
        d.spine.textColor = getContrastingText(d.spine.bgColor);
        renderBookStudioContent(dlg);
      })
    );
    $("#studioSpineBgPicker", dlg)?.addEventListener("input", (e) => {
      d.spine.bgColor = e.target.value;
      d.spine.textColor = getContrastingText(d.spine.bgColor);
      renderBookStudioContent(dlg);
    });
    $("#studioAccentPicker", dlg)?.addEventListener("input", (e) => {
      d.spine.accentColor = e.target.value;
      renderBookStudioContent(dlg);
    });
    $$("[data-set-mat]", dlg).forEach((b) =>
      b.addEventListener("click", () => {
        d.spine.material = b.dataset.setMat;
        renderBookStudioContent(dlg);
      })
    );
    $$("[data-set-font]", dlg).forEach((b) =>
      b.addEventListener("click", () => {
        d.spine.font = b.dataset.setFont;
        renderBookStudioContent(dlg);
      })
    );
    $$("[data-set-emblem]", dlg).forEach((b) =>
      b.addEventListener("click", () => {
        d.spine.emblem = b.dataset.setEmblem;
        renderBookStudioContent(dlg);
      })
    );
    $$("[data-set-height]", dlg).forEach((b) =>
      b.addEventListener("click", () => {
        d.spine.height = b.dataset.setHeight;
        renderBookStudioContent(dlg);
      })
    );
    $$("[data-set-thick]", dlg).forEach((b) =>
      b.addEventListener("click", () => {
        d.spine.thickness = b.dataset.setThick;
        renderBookStudioContent(dlg);
      })
    );

    $("#studioSaveBookBtn", dlg)?.addEventListener("click", async () => {
      if (!d.title.trim()) {
        d.error = "Vui lòng nhập tên cuốn sách.";
        d.tab = "info";
        renderBookStudioContent(dlg);
        return;
      }
      if (!d.author.trim()) d.author = "Tác giả";

      if (d.pdfFileBlob) {
        await idbPut("files", { id: d.id, blob: d.pdfFileBlob });
        recordHandbookShelfUpload(d.id);
      }

      const prev = state.lib.books[d.id];
      const nextBook = {
        id: d.id,
        title: d.title.trim(),
        author: d.author.trim(),
        genre: d.genre.trim() || "Sách cá nhân",
        status: d.status,
        pose: d.pose,
        stackId: d.pose === "stacked" ? (d.stackId || uid("stk")) : undefined,
        rating: prev?.rating || 0,
        currentPage: d.status === "finished" ? Math.max(1, d.totalPages) : Math.max(0, Math.min(d.currentPage, d.totalPages)),
        totalPages: Math.max(1, d.totalPages),
        coverImage: d.coverImage || "",
        hasPdf: d.hasPdf,
        pdfFileName: d.pdfFileName || "",
        spine: { ...d.spine },
        review: prev?.review || "",
        bookmarks: prev?.bookmarks || [],
        notes: prev?.notes || [],
        samplePages: prev?.samplePages || [
          {
            chapter: "Trang mở đầu",
            title: d.title.trim(),
            paragraphs: [
              `Cuốn sách “${d.title.trim()}” (${d.author.trim()}) đã được lưu trên Thư viện cá nhân của bạn.`,
              "Bạn có thể đính kèm tệp PDF thật bất cứ lúc nào tại mục Thiết kế Bìa & Gáy để đọc toàn văn từng trang, trích câu hay và tạo thẻ chia sẻ lên cộng đồng RE:SEARCH."
            ]
          }
        ],
        addedAt: prev?.addedAt || new Date().toISOString().slice(0, 10),
        favorite: prev?.favorite || false
      };

      commitLibraryMutation((draft) => {
        const existed = Boolean(draft.books[d.id]);
        draft.books[d.id] = nextBook;
        if (existed) {
          const curShelfId = draft.shelves.find((s) => s.items.some((i) => i.kind === "book" && i.id === d.id))?.id;
          if (curShelfId && curShelfId !== d.shelfId) {
            if (getStackContext(d.id, draft).buriedCount === 0) {
              draft.shelves = moveItemAcrossShelves(draft.shelves, { kind: "book", id: d.id }, d.shelfId);
            }
          }
        } else {
          const sh = draft.shelves.find((s) => s.id === d.shelfId) || draft.shelves[0];
          if (sh) sh.items.push({ kind: "book", id: d.id });
        }
      });

      dlg.close();
      notify(d.mode === "add" ? `Đã đặt “${nextBook.title}” lên kệ!` : `Đã cập nhật “${nextBook.title}”.`);
    });
  }

  /* ==================== 2. DECOR STUDIO (2 TABS ONLY) & SEPARATE SINGLE-TIER MODALS ==================== */
  function openDecorStudioModal(initialTab = "backdrop") {
    if (!state.lib) return;
    closeRadialMenu();
    const dlg = ensureStudioDialog("cozyDecorStudioDialog", "is-decor-studio");
    dlg.setAttribute("aria-labelledby", "cozyDecorHeading");
    let activeTab = initialTab === "architecture" ? "architecture" : "backdrop";

    const render = () => {
      const A = art();
      const lib = state.lib;

      dlg.innerHTML = `
        <div class="cozy-dlg-shell">
          <header class="cozy-dlg-head">
            <div>
              <h1 id="cozyDecorHeading" class="cozy-dlg-title">Trang trí kệ sách</h1>
            </div>
            <button type="button" class="cozy-dlg-close" data-dlg-close aria-label="Đóng">✕</button>
          </header>

          <div class="cozy-dlg-tabs" role="tablist">
            <button type="button" role="tab" aria-selected="${activeTab === "backdrop"}" class="cozy-dlg-tab ${activeTab === "backdrop" ? "is-active" : ""}" data-decor-tab="backdrop">Phông nền</button>
            <button type="button" role="tab" aria-selected="${activeTab === "architecture"}" class="cozy-dlg-tab ${activeTab === "architecture" ? "is-active" : ""}" data-decor-tab="architecture">Kiến trúc tủ sách</button>
          </div>

          <div class="cozy-dlg-scroll">
            ${
              activeTab === "backdrop"
                ? `
              <div class="cozy-decor-section">
                <div class="cozy-wall-grid">
                  ${(A?.WALL_THEMES || [])
                    .map(
                      (w) => `
                    <button type="button" class="cozy-wall-card ${lib.wallTheme === w.id ? "is-active" : ""}" data-pick-wall="${w.id}">
                      <span class="cozy-wall-swatch" style="background:${w.previewBg}"></span>
                      <span class="cozy-wall-info">
                        <strong>${esc(w.name)}</strong>
                        <small>${esc(w.description)}</small>
                      </span>
                    </button>`
                    )
                    .join("")}
                </div>
              </div>

              <div class="cozy-decor-section">
                <div class="cozy-sub-heading">Ảnh nền cá nhân</div>
                <div class="cozy-custom-bg-panel">
                  <div class="cozy-cover-actions">
                    <label class="cozy-act-btn is-primary" style="cursor:pointer;">
                      <span>Tải ảnh nền</span>
                      <input type="file" id="decorCustomWallInput" accept="image/*" hidden/>
                    </label>
                    ${
                      lib.customWallpaper
                        ? `<button type="button" class="cozy-act-btn" id="decorUseCustomWallBtn">Dùng ảnh đã tải</button>
                           <button type="button" class="cozy-act-btn is-danger" id="decorClearCustomWallBtn">Xóa ảnh nền</button>`
                        : ""
                    }
                  </div>
                  ${
                    lib.wallTheme === "custom-photo" && lib.customWallpaper
                      ? `<div class="cozy-field-row is-2col" style="margin-top:12px;">
                           <label class="cozy-field">
                             <span>Độ tối nền (${lib.wallpaperDim ?? 48}%)</span>
                             <input type="range" id="decorWallDimRange" min="10" max="85" value="${lib.wallpaperDim ?? 48}"/>
                           </label>
                           <label class="cozy-field">
                             <span>Độ mờ nền (${lib.wallpaperBlur ?? 2}px)</span>
                             <input type="range" id="decorWallBlurRange" min="0" max="14" value="${lib.wallpaperBlur ?? 2}"/>
                           </label>
                         </div>`
                      : ""
                  }
                </div>
              </div>
              `
                : `
              <div class="cozy-decor-section">
                <div class="cozy-atmos-grid">
                  <button type="button" class="cozy-toggle-tile ${lib.frameStyle === "cabinet" ? "is-on" : ""}" id="decorToggleFrameBtn">
                    <strong>${lib.frameStyle === "cabinet" ? "Khung tủ gỗ cổ điển" : "Kệ gỗ treo tường"}</strong>
                    <small>Đổi kiểu khung tủ</small>
                  </button>
                  <button type="button" class="cozy-toggle-tile ${lib.atmosphere?.spotlight ? "is-on" : ""}" data-toggle-atmos="spotlight">
                    <strong>Đèn rọi từng tầng</strong>
                  </button>
                  <button type="button" class="cozy-toggle-tile ${lib.atmosphere?.sunbeams ? "is-on" : ""}" data-toggle-atmos="sunbeams">
                    <strong>Vệt nắng xiên</strong>
                  </button>
                  <button type="button" class="cozy-toggle-tile ${lib.atmosphere?.particles ? "is-on" : ""}" data-toggle-atmos="particles">
                    <strong>Hạt bụi nắng</strong>
                  </button>
                </div>
              </div>
              `
            }
          </div>
        </div>
      `;

      $$("[data-dlg-close]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
      $$("[data-decor-tab]", dlg).forEach((b) =>
        b.addEventListener("click", () => {
          activeTab = b.dataset.decorTab;
          render();
        })
      );

      $$("[data-pick-wall]", dlg).forEach((b) =>
        b.addEventListener("click", () => {
          state.lib.wallTheme = b.dataset.pickWall;
          persistLibraryDebounced();
          renderPersonalLibrary();
          render();
        })
      );

      $("#decorCustomWallInput", dlg)?.addEventListener("change", (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          const url = String(reader.result || "");
          if (!url) return;
          state.lib.customWallpaper = url;
          state.lib.wallTheme = "custom-photo";
          persistLibraryDebounced();
          renderPersonalLibrary();
          render();
        };
        reader.readAsDataURL(f);
      });
      $("#decorUseCustomWallBtn", dlg)?.addEventListener("click", () => {
        state.lib.wallTheme = "custom-photo";
        persistLibraryDebounced();
        renderPersonalLibrary();
        render();
      });
      $("#decorClearCustomWallBtn", dlg)?.addEventListener("click", () => {
        state.lib.customWallpaper = "";
        if (state.lib.wallTheme === "custom-photo") state.lib.wallTheme = "emerald-study";
        persistLibraryDebounced();
        renderPersonalLibrary();
        render();
      });
      $("#decorWallDimRange", dlg)?.addEventListener("input", (e) => {
        state.lib.wallpaperDim = Number(e.target.value);
        persistLibraryDebounced();
        renderPersonalLibrary();
      });
      $("#decorWallBlurRange", dlg)?.addEventListener("input", (e) => {
        state.lib.wallpaperBlur = Number(e.target.value);
        persistLibraryDebounced();
        renderPersonalLibrary();
      });

      $$("[data-toggle-atmos]", dlg).forEach((b) =>
        b.addEventListener("click", () => {
          const k = b.dataset.toggleAtmos;
          state.lib.atmosphere = state.lib.atmosphere || {};
          state.lib.atmosphere[k] = !state.lib.atmosphere[k];
          persistLibraryDebounced();
          renderPersonalLibrary();
          render();
        })
      );
      $("#decorToggleFrameBtn", dlg)?.addEventListener("click", () => {
        state.lib.frameStyle = state.lib.frameStyle === "cabinet" ? "floating" : "cabinet";
        persistLibraryDebounced();
        renderPersonalLibrary();
        render();
      });
    };

    render();
    if (!dlg.open) dlg.showModal();
  }

  function getShelfMeta(shelfId) {
    const idx = state.lib?.shelves.findIndex((s) => s.id === shelfId) ?? -1;
    if (idx === -1) return null;
    const shelf = state.lib.shelves[idx];
    return {
      shelf,
      idx,
      num: idx + 1,
      badgeColor: shelf.badgeColor || BADGE_COLORS[idx % BADGE_COLORS.length]
    };
  }

  function getOwnedQty(key) {
    if (["none", "oak-brass", "vintage_globe"].includes(key)) {
      const o = window.hbShelfOffer?.(key);
      return Math.max(1, Number(o?.qty || 1));
    }
    if (String(key).startsWith("may_pet_")) {
      const petId = Number(String(key).slice(8));
      const pet = window.hbCollectionState?.()?.pets?.find((p) => p.id === petId);
      return Number(pet?.count || 0);
    }
    const o = window.hbShelfOffer?.(key);
    return Math.max(0, Number(o?.qty || (o?.unlocked ? 1 : 0)));
  }

  function countPlacedAccessory(type) {
    let total = 0;
    const accs = state.lib?.accessories || {};
    for (const sh of state.lib?.shelves || []) {
      for (const ref of sh.items || []) {
        if (ref.kind === "accessory" && accs[ref.id]?.type === type) total++;
      }
    }
    return total;
  }

  function shelfLocked(key, dlg) {
    if (getOwnedQty(key) > 0) return false;
    dlg?.close();
    window.hbOpenShopModal?.("plant");
    return true;
  }

  function shelfLockLabel(key) {
    const qty = getOwnedQty(key);
    return qty > 0 ? "" : " · Mua ở Cửa hàng";
  }

  function countUsedWood(woodId, excludeShelfId) {
    return (state.lib?.shelves || []).filter((s) => s.id !== excludeShelfId && (s.woodFinish || state.lib.woodFinish || "oak-brass") === woodId).length;
  }
  function countUsedTrim(trimId, excludeShelfId) {
    return (state.lib?.shelves || []).filter((s) => s.id !== excludeShelfId && (s.trimDecor || "none") === trimId).length;
  }

  function openShelfWoodModal(shelfId) {
    const meta = getShelfMeta(shelfId);
    if (!meta) return;
    closeRadialMenu();
    const dlg = ensureStudioDialog("cozyShelfWoodDialog", "is-single-tier-modal");
    const render = () => {
      const m = getShelfMeta(shelfId);
      if (!m) return dlg.close();
      const A = art();
      const curWood = m.shelf.woodFinish || state.lib.woodFinish || "oak-brass";
      const ownedWoods = (A?.WOOD_FINISHES || []).filter((w) => w.id === "oak-brass" || getOwnedQty(w.id) > 0);
      dlg.innerHTML = `
        <div class="cozy-dlg-shell">
          <header class="cozy-dlg-head">
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="cozy-tier-badge is-static" style="background:${esc(m.badgeColor)};">${m.num}</span>
              <h1 class="cozy-dlg-title">Chất liệu gỗ — ${esc(m.shelf.name)}</h1>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <button type="button" class="cozy-btn cozy-btn-sm" data-open-shop="wood">Cửa hàng</button>
              <button type="button" class="cozy-dlg-close" data-dlg-close aria-label="Đóng">✕</button>
            </div>
          </header>
          <div class="cozy-dlg-scroll">
            <div class="cozy-wood-grid">
              ${ownedWoods
                .map((w) => {
                  const isStarter = w.id === "oak-brass";
                  const owned = isStarter ? Infinity : getOwnedQty(w.id);
                  const usedOther = isStarter ? 0 : countUsedWood(w.id, shelfId);
                  const left = isStarter ? Infinity : Math.max(0, owned - usedOther);
                  const isActive = curWood === w.id;
                  const disabled = !isActive && !isStarter && left <= 0;
                  const badge = isStarter ? "Mặc định" : isActive ? `Đang dùng · ${Math.max(0, owned - usedOther - 1)}/${owned} rảnh` : `Còn ${left}/${owned}`;
                  return `
                <button type="button" class="cozy-wood-card ${isActive ? "is-active" : ""}" data-pick-wood="${w.id}" ${disabled ? "disabled" : ""}>
                  <div class="cozy-card-top-row">
                    <strong>${esc(w.name)}</strong>
                    <small class="cozy-stock-pill ${disabled ? "is-empty" : ""}">${badge}</small>
                  </div>
                  <img class="cozy-wood-bay" src="${A.studioAsset(w.id + '-bay')}" alt="">
                  <img class="cozy-wood-bar" src="${A.studioAsset(w.id)}" alt="">
                </button>`;
                })
                .join("")}
            </div>
          </div>
        </div>
      `;
      $$("[data-dlg-close]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
      $$("[data-open-shop]", dlg).forEach((b) => b.addEventListener("click", () => { dlg.close(); window.hbOpenShopModal?.("wood"); }));
      $$("[data-pick-wood]", dlg).forEach((b) =>
        b.addEventListener("click", () => {
          const woodId = b.dataset.pickWood;
          if (woodId !== "oak-brass") {
            if (shelfLocked(woodId, dlg)) return;
            const owned = getOwnedQty(woodId);
            const usedOther = countUsedWood(woodId, shelfId);
            if (usedOther >= owned) {
              notify(`Bạn đã dùng hết ${owned}/${owned} chất liệu gỗ này ở tầng khác.`);
              return;
            }
          }
          state.lib.shelves = state.lib.shelves.map((s) =>
            s.id === shelfId ? { ...s, woodFinish: woodId } : s
          );
          persistLibraryDebounced();
          renderPersonalLibrary();
          render();
        })
      );
    };
    render();
    if (!dlg.open) dlg.showModal();
  }

  function openShelfTrimModal(shelfId) {
    const meta = getShelfMeta(shelfId);
    if (!meta) return;
    closeRadialMenu();
    const dlg = ensureStudioDialog("cozyShelfTrimDialog", "is-single-tier-modal");
    const render = () => {
      const m = getShelfMeta(shelfId);
      if (!m) return dlg.close();
      const A = art();
      const curTrim = m.shelf.trimDecor || "none";
      const ownedTrims = (A?.SHELF_TRIMS || []).filter((t) => t.id === "none" || getOwnedQty(t.id) > 0);
      dlg.innerHTML = `
        <div class="cozy-dlg-shell">
          <header class="cozy-dlg-head">
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="cozy-tier-badge is-static" style="background:${esc(m.badgeColor)};">${m.num}</span>
              <h1 class="cozy-dlg-title">Dải trang trí — ${esc(m.shelf.name)}</h1>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <button type="button" class="cozy-btn cozy-btn-sm" data-open-shop="trim">Cửa hàng</button>
              <button type="button" class="cozy-dlg-close" data-dlg-close aria-label="Đóng">✕</button>
            </div>
          </header>
          <div class="cozy-dlg-scroll">
            <div class="cozy-trim-grid">
              ${ownedTrims
                .map((t) => {
                  const isStarter = t.id === "none";
                  const owned = isStarter ? Infinity : getOwnedQty(t.id);
                  const usedOther = isStarter ? 0 : countUsedTrim(t.id, shelfId);
                  const left = isStarter ? Infinity : Math.max(0, owned - usedOther);
                  const isActive = curTrim === t.id;
                  const disabled = !isActive && !isStarter && left <= 0;
                  const badge = isStarter ? "Không dùng" : isActive ? `Đang dùng · ${Math.max(0, owned - usedOther - 1)}/${owned} rảnh` : `Còn ${left}/${owned}`;
                  return `
                <button type="button" class="cozy-trim-card ${isActive ? "is-active" : ""}" data-pick-trim="${t.id}" ${disabled ? "disabled" : ""}>
                  <div class="cozy-card-top-row">
                    <strong>${esc(t.name)}</strong>
                    <small class="cozy-stock-pill ${disabled ? "is-empty" : ""}">${badge}</small>
                  </div>
                  ${t.id === "none" ? "" : `<img class="cozy-trim-preview" src="${A.studioAsset(t.id)}" alt="">`}
                  <small>${esc(t.description)}</small>
                </button>`;
                })
                .join("")}
            </div>
          </div>
        </div>
      `;
      $$("[data-dlg-close]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
      $$("[data-open-shop]", dlg).forEach((b) => b.addEventListener("click", () => { dlg.close(); window.hbOpenShopModal?.("trim"); }));
      $$("[data-pick-trim]", dlg).forEach((b) =>
        b.addEventListener("click", () => {
          const trimId = b.dataset.pickTrim;
          if (trimId !== "none") {
            if (shelfLocked(trimId, dlg)) return;
            const owned = getOwnedQty(trimId);
            const usedOther = countUsedTrim(trimId, shelfId);
            if (usedOther >= owned) {
              notify(`Bạn đã dùng hết ${owned}/${owned} dải trang trí này ở tầng khác.`);
              return;
            }
          }
          state.lib.shelves = state.lib.shelves.map((s) =>
            s.id === shelfId ? { ...s, trimDecor: trimId } : s
          );
          persistLibraryDebounced();
          renderPersonalLibrary();
          render();
        })
      );
    };
    render();
    if (!dlg.open) dlg.showModal();
  }

  function openShelfAccessoriesModal(shelfId) {
    const meta = getShelfMeta(shelfId);
    if (!meta) return;
    closeRadialMenu();
    const dlg = ensureStudioDialog("cozyShelfAccDialog", "is-single-tier-modal");
    const render = () => {
      const m = getShelfMeta(shelfId);
      if (!m) return dlg.close();
      const A = art();
      const ownedAccs = (A?.ACCESSORY_CATALOG || []).filter((it) => getOwnedQty(it.type) > 0);
      const categories = [...new Set(ownedAccs.map((x) => x.category))];
      const ownedPets = (window.hbCollectionState?.()?.pets || []).filter((p) => Number(p.count || 0) > 0);
      const curCount = m.shelf.items.length;
      const isFull = curCount >= MAX_SHELF_CAPACITY;
      dlg.innerHTML = `
        <div class="cozy-dlg-shell">
          <header class="cozy-dlg-head">
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="cozy-tier-badge is-static" style="background:${esc(m.badgeColor)};">${m.num}</span>
              <h1 class="cozy-dlg-title">Phụ kiện — ${esc(m.shelf.name)}</h1>
              <span class="cozy-shelf-count">${curCount} / ${MAX_SHELF_CAPACITY}</span>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <button type="button" class="cozy-btn cozy-btn-sm" data-open-shop="plant">Cửa hàng</button>
              <button type="button" class="cozy-dlg-close" data-dlg-close aria-label="Đóng">✕</button>
            </div>
          </header>
          <div class="cozy-dlg-scroll">
            ${categories
              .map(
                (cat) => `
              <div class="cozy-decor-section">
                <div class="cozy-sub-heading">${esc(cat)}</div>
                <div class="cozy-acc-catalog-grid">
                  ${ownedAccs
                    .filter((it) => it.category === cat)
                    .map((it) => {
                      const spec = A.getAccessorySpec(it.type, "TP.HCM");
                      const owned = getOwnedQty(it.type);
                      const placed = countPlacedAccessory(it.type);
                      const left = Math.max(0, owned - placed);
                      return `
                        <button type="button" class="cozy-acc-card" data-add-acc="${it.type}" data-acc-label="${esc(it.label)}" ${isFull || left <= 0 ? "disabled" : ""}>
                          <span class="cozy-acc-thumb">${spec?.html || ""}</span>
                          <strong>${esc(it.label)}</strong>
                          <small class="cozy-acc-qty">${left}/${owned}</small>
                        </button>`;
                    })
                    .join("")}
                </div>
              </div>`
              )
              .join("")}
            ${ownedPets.length ? `
              <div class="cozy-decor-section">
                <div class="cozy-sub-heading">Hộp mù</div>
                <div class="cozy-acc-catalog-grid">
                  ${ownedPets.map((p) => {
                    const typeKey = `may_pet_${p.id}`;
                    const owned = Number(p.count || 0);
                    const placed = countPlacedAccessory(typeKey);
                    const left = Math.max(0, owned - placed);
                    return `
                      <button type="button" class="cozy-acc-card is-collectible" data-add-acc="${typeKey}" data-acc-label="${esc(p.name)}" ${isFull || left <= 0 ? "disabled" : ""}>
                        <span class="cozy-acc-thumb"><img src="/public/assets/bookshelf/companions/may-${p.id}.webp?v=11" alt="" style="height:56px;object-fit:contain;" /></span>
                        <strong>${esc(p.name)}</strong>
                        <small class="cozy-acc-qty">${left}/${owned}</small>
                      </button>`;
                  }).join("")}
                </div>
              </div>
            ` : ""}
            ${!ownedAccs.length && !ownedPets.length ? `<div style="padding:28px;text-align:center;color:var(--muted);">Chưa có phụ kiện. Hãy mua tại Cửa hàng hoặc mở Hộp mù.</div>` : ""}
          </div>
        </div>
      `;
      $$("[data-dlg-close]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
      $$("[data-open-shop]", dlg).forEach((b) => b.addEventListener("click", () => { dlg.close(); window.hbOpenShopModal?.("plant"); }));
      $$("[data-add-acc]", dlg).forEach((b) =>
        b.addEventListener("click", () => {
          const shCheck = state.lib.shelves.find((s) => s.id === shelfId);
          if (!shCheck || shCheck.items.length >= MAX_SHELF_CAPACITY) {
            notify(`Tầng kệ đã đạt tối đa ${MAX_SHELF_CAPACITY} mục.`);
            return;
          }
          const type = b.dataset.addAcc;
          const owned = getOwnedQty(type);
          const placed = countPlacedAccessory(type);
          if (owned <= 0) {
            dlg.close();
            window.hbOpenShopModal?.("plant");
            return;
          }
          if (placed >= owned) {
            notify(`Bạn đã bày hết ${owned}/${owned} vật phẩm này. Mua thêm tại Cửa hàng để bày nhiều hơn.`);
            return;
          }
          const label = b.dataset.accLabel;
          const id = uid("acc");
          commitLibraryMutation((draft) => {
            draft.accessories[id] = {
              id,
              type,
              label,
              customText: type === "weather_clock" ? "Asia/Ho_Chi_Minh" : undefined
            };
            const sh = draft.shelves.find((s) => s.id === shelfId);
            if (sh) sh.items.push({ kind: "accessory", id });
          });
          notify(`Đã đặt “${label}” lên tầng ${m.num}.`);
          render();
        })
      );
    };
    render();
    if (!dlg.open) dlg.showModal();
  }

  function openMoveToShelfModal(kind, id, originShelfId) {
    if (!state.lib) return;
    closeRadialMenu();
    const dlg = ensureStudioDialog("cozyMoveShelfDialog", "is-compact-modal");
    const itemLabel = kind === "book" ? state.lib.books[id]?.title : state.lib.accessories[id]?.label;
    dlg.innerHTML = `
      <div class="cozy-dlg-shell">
        <header class="cozy-dlg-head">
          <h1 class="cozy-dlg-title">Chuyển tầng</h1>
          <button type="button" class="cozy-dlg-close" data-dlg-close aria-label="Đóng">✕</button>
        </header>
        <div class="cozy-dlg-scroll">
          <div class="cozy-move-shelf-list">
            ${state.lib.shelves
              .map((s, idx) => {
                const isCurrent = s.id === originShelfId;
                const isFull = !isCurrent && s.items.length >= MAX_SHELF_CAPACITY;
                const bColor = s.badgeColor || BADGE_COLORS[idx % BADGE_COLORS.length];
                return `
                  <button type="button" class="cozy-move-shelf-item ${isCurrent ? "is-current" : ""}" data-move-target-shelf="${esc(s.id)}" ${isCurrent || isFull ? "disabled" : ""}>
                    <span class="cozy-tier-badge is-static" style="background:${esc(bColor)};">${idx + 1}</span>
                    <span class="cozy-move-shelf-name">${esc(s.name)}</span>
                    <span class="cozy-shelf-count">${s.items.length} / ${MAX_SHELF_CAPACITY}</span>
                  </button>`;
              })
              .join("")}
          </div>
        </div>
      </div>
    `;
    $$("[data-dlg-close]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
    $$("[data-move-target-shelf]", dlg).forEach((b) =>
      b.addEventListener("click", () => {
        const targetId = b.dataset.moveTargetShelf;
        const targetShelf = state.lib.shelves.find((s) => s.id === targetId);
        if (!targetShelf || targetShelf.items.length >= MAX_SHELF_CAPACITY) {
          notify(`Tầng kệ đã đạt tối đa ${MAX_SHELF_CAPACITY} mục.`);
          return;
        }
        dlg.close();
        commitLibraryMutation((draft) => {
          draft.shelves = moveItemAcrossShelves(draft.shelves, { kind, id }, targetId);
        });
        const idx = state.lib.shelves.findIndex((s) => s.id === targetId);
        notify(`Đã chuyển “${itemLabel || "mục"}” sang tầng ${idx + 1}.`);
      })
    );
    if (!dlg.open) dlg.showModal();
  }

  /* ==================== 3. BOOK INSPECTOR, DESIGNER BOOKMARK & NOTES MODAL ==================== */
  function countUsedBookmarks(templateId, excludeBookId, excludePage) {
    if (!templateId || !state.lib?.books) return 0;
    let total = 0;
    for (const [bid, bk] of Object.entries(state.lib.books)) {
      for (const bm of bk?.bookmarks || []) {
        if (bid === excludeBookId && bm.page === excludePage) continue;
        if (bm?.design?.templateId === templateId) total++;
      }
    }
    return total;
  }
  function getBookmarkStock(A, templateId, excludeBookId, excludePage) {
    if (!templateId) return { owned: 0, used: 0, left: 0, finite: true };
    const owned = getOwnedQty(templateId);
    const used = countUsedBookmarks(templateId, excludeBookId, excludePage);
    return { owned, used, left: Math.max(0, owned - used), finite: true };
  }
  function availableBookmarks(A, cat) {
    return (A?.BOOKMARK_TEMPLATES || []).filter(t => t.category === cat && getOwnedQty(t.id) > 0);
  }
  function renderBookmarkDesignerHtml(design, confirmText, ctxPage = null, ctxBookId = null) {
    const A = art();
    const cat = design.category || "vertical";
    const templates = availableBookmarks(A, cat);
    const curStock = getBookmarkStock(A, design.templateId, ctxBookId, ctxPage);
    const outOfStock = templates.length === 0 || (curStock.finite && curStock.left <= 0);
    return `
      <div class="cozy-bm-designer">
        <div class="cozy-choice-chips">
          ${[
            ["vertical", "Dạng dọc"],
            ["square", "Kẹp vuông"],
            ["icon", "Hình cắt"]
          ]
            .map(
              ([k, label]) =>
                `<button type="button" class="cozy-chip-btn ${cat === k ? "is-active" : ""}" data-bm-cat="${k}">${label}</button>`
            )
            .join("")}
        </div>

        <div class="cozy-bm-preview-box">
          <div class="cozy-bm-stage">${A ? A.renderBookmarkGraphicHtml(design, "preview") : ""}</div>
          <div class="cozy-bm-controls">
            ${curStock.finite ? `<span class="cozy-stock-pill ${outOfStock ? "is-empty" : ""}">Còn ${curStock.left}/${curStock.owned}</span>` : ""}
            <label class="cozy-inline-color" ${A?.BOOKMARK_ART?.[design.templateId] ? 'style="display:none"' : ""}>Màu nhấn <input type="color" data-bm-color value="${esc(design.accentColor || "#6EB061")}"/></label>
            ${
              design.templateId === "i-help-me"
                ? `<input type="text" class="cozy-bm-caption-input" data-bm-caption maxlength="12" value="${esc(design.customCaption || "đọc tiếp")}" placeholder="Lời nhắc ngắn…"/>`
                : ""
            }
          </div>
        </div>

        <div class="cozy-bm-tpl-grid">
          ${templates.length ? templates
            .map(
              (tpl) => {
                const st = getBookmarkStock(A, tpl.id, ctxBookId, ctxPage);
                return `
            <button type="button" class="cozy-bm-tpl-card ${!design.customImage && design.templateId === tpl.id ? "is-active" : ""} ${st.finite && st.left <= 0 ? "is-empty" : ""}"
              data-bm-tpl="${tpl.id}" data-bm-tpl-cat="${tpl.category}" data-bm-tpl-col="${tpl.defaultColor}">
              <span class="cozy-bm-tpl-art">${A ? A.renderBookmarkGraphicHtml({ category: tpl.category, templateId: tpl.id, accentColor: tpl.defaultColor }, "preview") : ""}</span>
              <small>${esc(tpl.name)}</small>
              ${st.finite ? `<span class="cozy-stock-pill ${st.left <= 0 ? "is-empty" : ""}">${st.left}/${st.owned}</span>` : ""}
            </button>`;
              }
            )
            .join("") : `<div class="cozy-muted-hint" style="grid-column:1/-1;padding:12px 6px;text-align:center;">Bạn chưa sở hữu bookmark nào thuộc nhóm này.</div>`}
        </div>

        ${confirmText ? (outOfStock
          ? `<button type="button" class="cozy-act-btn is-primary" style="width:100%;justify-content:center;" data-bm-buy>Hết bookmark · Mua thêm ở Cửa hàng</button>`
          : `<button type="button" class="cozy-act-btn is-primary" style="width:100%;justify-content:center;" data-bm-confirm>${esc(confirmText)}</button>`) : ""}
      </div>
    `;
  }

  function bindBookmarkDesignerEvents(container, getDesign, setDesign, onConfirm) {
    const A = art();
    $$("button[data-bm-cat]", container).forEach((b) =>
      b.addEventListener("click", () => {
        const cat = b.dataset.bmCat;
        const first = availableBookmarks(A, cat)[0];
        setDesign({
          category: cat,
          templateId: first?.id || "",
          accentColor: first?.defaultColor || "#dbad60",
          customCaption: cat === "icon" ? getDesign().customCaption || "đọc tiếp" : undefined
        });
      })
    );
    $$("[data-bm-tpl]", container).forEach((b) =>
      b.addEventListener("click", () => {
        setDesign({
          category: b.dataset.bmTplCat,
          templateId: b.dataset.bmTpl,
          accentColor: b.dataset.bmTplCol,
          customCaption: b.dataset.bmTpl === "i-help-me" ? getDesign().customCaption || "đọc tiếp" : undefined
        });
      })
    );
    $("[data-bm-color]", container)?.addEventListener("input", (e) => {
      setDesign({ ...getDesign(), customImage: undefined, accentColor: e.target.value });
    });
    $("[data-bm-caption]", container)?.addEventListener("input", (e) => {
      setDesign({ ...getDesign(), customCaption: e.target.value });
    });
    $("[data-bm-confirm]", container)?.addEventListener("click", () => onConfirm?.());
    $("[data-bm-buy]", container)?.addEventListener("click", () => {
      container.closest?.("dialog")?.close?.();
      window.hbOpenShopModal?.("bookmark");
    });
  }

  function openBookDetailModal(bookId) {
    if (!state.lib || !state.lib.books[bookId]) return;
    closeRadialMenu();
    const dlg = ensureStudioDialog("cozyBookDetailDialog", "is-detail-studio");
    dlg.setAttribute("aria-labelledby", "cozyDetailBookHeading");
    let showBmStudio = false;
    let draftBm = state.lib.books[bookId].bookmarks?.[0]?.design
      ? { ...state.lib.books[bookId].bookmarks[0].design }
      : { ...DEFAULT_BOOKMARK_DESIGN };

    const render = () => {
      const book = state.lib.books[bookId];
      if (!book) return dlg.close();
      const A = art();
      const pct = getProgressPct(book);
      const bookNotes = state.notes.filter((n) => n.bookId === book.id);
      const bookQuotes = state.quotes.filter((q) => q.bookId === book.id);

      dlg.innerHTML = `
        <div class="cozy-dlg-shell">
          <header class="cozy-dlg-head">
            <div>
              <h1 id="cozyDetailBookHeading" class="cozy-dlg-title">${esc(book.title)}</h1>
              <p class="cozy-dlg-sub">${esc(book.author)} · ${esc(book.genre)}</p>
            </div>
            <button type="button" class="cozy-dlg-close" data-dlg-close aria-label="Đóng">✕</button>
          </header>

          <div class="cozy-dlg-scroll">
            <div class="cozy-detail-hero">
              <div class="cozy-detail-pair">
                ${renderBookVisualHtml({ ...book, pose: "standing" }, { preview: true })}
                ${renderBookVisualHtml({ ...book, pose: "cover-front" }, { preview: true })}
              </div>
              <div class="cozy-detail-summary">
                <div class="cozy-stars-row" role="group" aria-label="Đánh giá sao">
                  ${[1, 2, 3, 4, 5]
                    .map(
                      (st) =>
                        `<button type="button" class="cozy-star-btn ${st <= (book.rating || 0) ? "is-on" : ""}" data-rate-star="${st}" aria-label="${st} sao">★</button>`
                    )
                    .join("")}
                </div>
                <div class="cozy-detail-cta">
                  <button type="button" class="cozy-act-btn is-primary" id="detailReadBtn">${book.currentPage > 0 ? "Đọc tiếp ngay" : "Mở trình đọc sách"}</button>
                  <button type="button" class="cozy-act-btn" id="detailEditStudioBtn">Sửa Bìa &amp; Gáy</button>
                </div>
                <div class="cozy-prog-block">
                  <div class="cozy-field-head">
                    <span>Tiến độ: Trang ${book.currentPage}/${book.totalPages}</span>
                    <strong>${pct}%</strong>
                  </div>
                  <input type="range" id="detailPageSlider" min="0" max="${Math.max(1, book.totalPages)}" value="${book.currentPage}"/>
                </div>
              </div>
            </div>

            <!-- Designer Bookmarks -->
            <div class="cozy-decor-section">
              <div class="cozy-field-head">
                <span class="cozy-sub-heading" style="margin:0;">Dấu trang kẹp sách (${(book.bookmarks || []).length})</span>
                <button type="button" class="cozy-act-btn is-sm" id="detailToggleBmStudioBtn">${showBmStudio ? "Thu gọn xưởng kẹp" : "+ Thiết kế dấu trang mới"}</button>
              </div>
              ${
                showBmStudio
                  ? `<div id="detailBmStudioMount" style="margin-top:10px;">
                       ${renderBookmarkDesignerHtml(draftBm, `Kẹp vào trang ${Math.max(1, book.currentPage || 1)}`)}
                     </div>`
                  : ""
              }
              ${
                (book.bookmarks || []).length > 0
                  ? `<div class="cozy-bm-list" style="margin-top:10px;">
                       ${book.bookmarks
                         .map(
                           (bm) => `
                         <div class="cozy-bm-row">
                           <button type="button" class="cozy-bm-jump" data-jump-bm-page="${bm.page}">
                             <span>${A ? A.renderBookmarkGraphicHtml(bm.design, "shelf-peek") : ""}</span>
                             <strong>${esc(bm.label || `Dấu trang trang ${bm.page}`)}</strong>
                             <small>Trang ${bm.page}</small>
                           </button>
                           <button type="button" class="cozy-bm-del" data-del-bm-id="${esc(bm.id)}" aria-label="Xóa dấu trang">✕</button>
                         </div>`
                         )
                         .join("")}
                     </div>`
                  : `<p class="cozy-muted-hint">Khi kẹp dấu trang, đầu bookmark sẽ nhô nhẹ lên trên đỉnh cuốn sách ngoài kệ gỗ.</p>`
              }
            </div>

            <!-- Personal Review -->
            <div class="cozy-decor-section">
              <label class="cozy-field">
                <span>Cảm nhận &amp; Tổng kết cá nhân</span>
                <textarea id="detailReviewArea" rows="3" placeholder="Ghi lại luận điểm cốt lõi hoặc cảm xúc của bạn về cuốn sách này…">${esc(book.review || "")}</textarea>
              </label>
            </div>

            <!-- Quick Quote / Note Adder -->
            <div class="cozy-decor-section">
              <div class="cozy-sub-heading">Trích dẫn &amp; Ghi chú của sách (${bookQuotes.length + bookNotes.length + (book.notes || []).length})</div>
              <form id="detailQuickNoteForm" class="cozy-quick-note-form">
                <input type="text" id="detailQuickQuote" placeholder="Câu trích dẫn tâm đắc (tùy chọn)…"/>
                <div style="display:flex;gap:8px;">
                  <input type="text" id="detailQuickExplain" placeholder="Ghi chú học tập / suy nghĩ của bạn…" style="flex:1;"/>
                  <button type="submit" class="cozy-act-btn is-primary">Lưu</button>
                </div>
              </form>

              <div class="cozy-notes-stack">
                ${bookQuotes
                  .map(
                    (q) => `
                  <div class="cozy-note-item">
                    <blockquote>“${esc(q.text)}”</blockquote>
                    <div class="cozy-note-foot"><span>Trang ${q.page}</span></div>
                  </div>`
                  )
                  .join("")}
                ${bookNotes
                  .map(
                    (n) => `
                  <div class="cozy-note-item">
                    ${n.quotedText ? `<blockquote>“${esc(n.quotedText)}”</blockquote>` : ""}
                    <p>${esc(n.explanation)}</p>
                    <div class="cozy-note-foot"><span>Trang ${n.page}</span></div>
                  </div>`
                  )
                  .join("")}
                ${(book.notes || [])
                  .map(
                    (n) => `
                  <div class="cozy-note-item">
                    ${n.quote ? `<blockquote>“${esc(n.quote)}”</blockquote>` : ""}
                    ${n.note ? `<p>${esc(n.note)}</p>` : ""}
                    <div class="cozy-note-foot"><span>Trang ${n.page} · ${esc(n.createdAt)}</span></div>
                  </div>`
                  )
                  .join("")}
              </div>
            </div>
          </div>
        </div>
      `;

      $$("[data-dlg-close]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
      $$("[data-rate-star]", dlg).forEach((b) =>
        b.addEventListener("click", () => {
          state.lib.books[bookId].rating = Number(b.dataset.rateStar);
          persistLibraryDebounced();
          render();
        })
      );
      $("#detailReadBtn", dlg)?.addEventListener("click", () => {
        dlg.close();
        openBook(bookId);
      });
      $("#detailEditStudioBtn", dlg)?.addEventListener("click", () => {
        const b = state.lib.books[bookId];
        dlg.close();
        openBookStudioModal("edit", b);
      });
      $("#detailPageSlider", dlg)?.addEventListener("input", (e) => {
        const b = state.lib.books[bookId];
        const nextP = Number(e.target.value);
        b.currentPage = nextP;
        b.status = nextP >= b.totalPages ? "finished" : nextP > 0 ? "reading" : "up-next";
        persistLibraryDebounced();
        renderPersonalLibrary();
      });
      $("#detailPageSlider", dlg)?.addEventListener("change", () => render());

      $("#detailToggleBmStudioBtn", dlg)?.addEventListener("click", () => {
        showBmStudio = !showBmStudio;
        render();
      });

      const bmMount = $("#detailBmStudioMount", dlg);
      if (bmMount) {
        bindBookmarkDesignerEvents(
          bmMount,
          () => draftBm,
          (next) => {
            draftBm = next;
            render();
          },
          () => {
            const b = state.lib.books[bookId];
            const pg = Math.max(1, b.currentPage || 1);
            const existing = (b.bookmarks || []).find((m) => m.page === pg);
            if (existing) {
              existing.design = { ...draftBm };
            } else {
              const defPos = getDefaultBookmarkPos(draftBm?.category || "icon");
              b.bookmarks = [
                {
                  id: uid("bm"),
                  page: pg,
                  label: `Dấu trang trang ${pg}`,
                  createdAt: new Date().toISOString().slice(0, 10),
                  posX: defPos.x,
                  posY: defPos.y,
                  design: { ...draftBm }
                },
                ...(b.bookmarks || [])
              ];
            }
            showBmStudio = false;
            persistLibraryDebounced();
            renderPersonalLibrary();
            render();
            notify(`Đã kẹp dấu trang vào trang ${pg}!`);
          }
        );
      }

      $$("[data-jump-bm-page]", dlg).forEach((b) =>
        b.addEventListener("click", () => {
          const pg = Number(b.dataset.jumpBmPage) || 1;
          dlg.close();
          openBook(bookId, pg);
        })
      );
      $$("[data-del-bm-id]", dlg).forEach((b) =>
        b.addEventListener("click", () => {
          const bmId = b.dataset.delBmId;
          const bk = state.lib.books[bookId];
          bk.bookmarks = (bk.bookmarks || []).filter((m) => m.id !== bmId);
          idbDelete("bookmarks", bmId).catch(() => {});
          state.legacyBookmarks = state.legacyBookmarks.filter((m) => m.id !== bmId);
          persistLibraryDebounced();
          renderPersonalLibrary();
          render();
        })
      );

      $("#detailReviewArea", dlg)?.addEventListener("input", (e) => {
        state.lib.books[bookId].review = e.target.value;
        persistLibraryDebounced();
      });

      $("#detailQuickNoteForm", dlg)?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const qt = ($("#detailQuickQuote", dlg)?.value || "").trim();
        const ex = ($("#detailQuickExplain", dlg)?.value || "").trim();
        if (!qt && !ex) return;
        const bk = state.lib.books[bookId];
        const pg = Math.max(1, bk.currentPage || 1);
        if (ex) {
          const note = {
            id: uid("nt"),
            bookId: bk.id,
            bookTitle: bk.title,
            page: pg,
            quotedText: qt,
            explanation: ex,
            color: "amber",
            createdAt: Date.now()
          };
          await idbPut("notes", note);
          state.notes.unshift(note);
        } else {
          const quote = {
            id: uid("qt"),
            bookId: bk.id,
            bookTitle: bk.title,
            page: pg,
            text: qt,
            theme: "ivory",
            createdAt: Date.now()
          };
          await idbPut("quotes", quote);
          state.quotes.unshift(quote);
        }
        renderPersonalLibrary();
        render();
      });
    };

    render();
    if (!dlg.open) dlg.showModal();
  }

  /* ==================== 4. STATS, NOTEBOOK HUB & MY SHELFIE MODAL ==================== */
  function openHubModal(initialTab = "stats") {
    if (!state.lib) return;
    closeRadialMenu();
    state.hubTab = initialTab;
    state.shelfiePreviewUrl = "";
    state.shelfieOpts = state.shelfieOpts || {
      format: "portrait",
      template: "poster",
      font: "serif",
      showStats: true,
      showShelfNames: true,
      showAccessories: true,
      subtitle: "Góc đọc cá nhân trên RE:SEARCH"
    };
    const dlg = ensureStudioDialog("cozyHubDialog", "is-wide-studio");
    dlg.setAttribute("aria-labelledby", "cozyHubHeading");

    const generateShelfie = async (caption, handle) => {
      const A = art();
      if (!A) return;
      state.shelfieRendering = true;
      render();
      try {
        const books = filterAndSortBooks(Object.values(state.lib.books));
        const filtering = state.filterTab !== "all" || state.searchQuery.trim().length > 0;
        state.shelfiePreviewUrl = await A.renderShelfiePng(
          { ...state.lib, shelves: visibleShelves(state.lib, books, filtering) },
          groupShelfSlots,
          caption || state.lib.libraryName,
          handle || state.lib.ownerHandle,
          state.shelfieOpts
        );
      } catch (err) {
        console.error("Shelfie render error:", err);
      } finally {
        state.shelfieRendering = false;
        render();
      }
    };

    const render = () => {
      const lib = state.lib;
      const stats = computeStats(lib);
      const tab = state.hubTab;
      const hubGroup =
        tab === "shelfie" ? "shelfie" : tab === "stats" || tab === "backup" ? "stats" : "notes";
      const headingText =
        hubGroup === "shelfie" ? "Shelfie" : hubGroup === "stats" ? "Thống kê" : "Ghi chú";

      dlg.innerHTML = `
        <div class="cozy-dlg-shell">
          <header class="cozy-dlg-head">
            <div>
              <h1 id="cozyHubHeading" class="cozy-dlg-title">${headingText}</h1>
            </div>
            <button type="button" class="cozy-dlg-close" data-dlg-close aria-label="Đóng">✕</button>
          </header>

          ${
            hubGroup === "notes"
              ? `<div class="cozy-dlg-tabs" role="tablist">
                   <button type="button" role="tab" aria-selected="${tab === "quotes"}" class="cozy-dlg-tab ${tab === "quotes" ? "is-active" : ""}" data-hub-tab="quotes">Trích câu (${state.quotes.length})</button>
                   <button type="button" role="tab" aria-selected="${tab === "notes"}" class="cozy-dlg-tab ${tab === "notes" ? "is-active" : ""}" data-hub-tab="notes">Ghi chú (${state.notes.length})</button>
                 </div>`
              : hubGroup === "stats"
              ? `<div class="cozy-dlg-tabs" role="tablist">
                   <button type="button" role="tab" aria-selected="${tab === "stats"}" class="cozy-dlg-tab ${tab === "stats" ? "is-active" : ""}" data-hub-tab="stats">Thống kê</button>
                   <button type="button" role="tab" aria-selected="${tab === "backup"}" class="cozy-dlg-tab ${tab === "backup" ? "is-active" : ""}" data-hub-tab="backup">Sao lưu</button>
                 </div>`
              : ""
          }

          <div class="cozy-dlg-scroll">
            ${
              tab === "quotes"
                ? state.quotes.length === 0
                  ? `<div class="cozy-empty-box">Chưa có câu trích nào. Hãy mở đọc một cuốn sách và chọn <strong>Trích câu</strong> để lưu câu tâm đắc hoặc chia sẻ lên Diễn đàn.</div>`
                  : `<div class="cozy-hub-entries">
                       ${state.quotes
                         .map(
                           (q) => `
                         <article class="cozy-hub-entry">
                           <blockquote>“${esc(q.text)}”</blockquote>
                           <div class="cozy-hub-entry-foot">
                             <span>${esc(q.bookTitle)} · Trang ${q.page}</span>
                             <div style="display:flex;gap:6px;">
                               ${lib.books[q.bookId] ? `<button type="button" class="cozy-act-btn is-sm" data-hub-open-book="${esc(q.bookId)}" data-hub-page="${q.page}">Mở trang</button>` : ""}
                               <button type="button" class="cozy-act-btn is-sm is-danger" data-hub-del-quote="${esc(q.id)}">Xóa</button>
                             </div>
                           </div>
                         </article>`
                         )
                         .join("")}
                     </div>`
                : tab === "notes"
                ? state.notes.length === 0
                  ? `<div class="cozy-empty-box">Chưa có ghi chú học tập nào. Hãy mở sách và chọn <strong>Ghi chú</strong> để highlight và diễn giải ý chính.</div>`
                  : `<div class="cozy-hub-entries">
                       ${state.notes
                         .map(
                           (n) => `
                         <article class="cozy-hub-entry">
                           ${n.quotedText ? `<blockquote>“${esc(n.quotedText)}”</blockquote>` : ""}
                           <p>${esc(n.explanation)}</p>
                           <div class="cozy-hub-entry-foot">
                             <span>${esc(n.bookTitle || "Sách")} · Trang ${n.page}</span>
                             <div style="display:flex;gap:6px;">
                               ${lib.books[n.bookId] ? `<button type="button" class="cozy-act-btn is-sm" data-hub-open-book="${esc(n.bookId)}" data-hub-page="${n.page}">Mở trang</button>` : ""}
                               <button type="button" class="cozy-act-btn is-sm is-danger" data-hub-del-note="${esc(n.id)}">Xóa</button>
                             </div>
                           </div>
                         </article>`
                         )
                         .join("")}
                     </div>`
                : tab === "stats"
                ? `
              <div class="cozy-kpi-cards">
                <div class="cozy-kpi-tile"><span>Tổng số sách</span><strong>${stats.totalBooks}</strong><small>${stats.pdfCount} tệp PDF</small></div>
                <div class="cozy-kpi-tile"><span>Đã hoàn thành</span><strong>${stats.finishedCount}</strong><small>${stats.readingCount} đang đọc</small></div>
                <div class="cozy-kpi-tile"><span>Trang đã đọc</span><strong>${stats.totalPagesRead.toLocaleString("vi-VN")}</strong><small>${lib.readingMinutes || 0} phút đọc</small></div>
                <div class="cozy-kpi-tile"><span>Đánh giá TB</span><strong>${stats.averageRating ? `${stats.averageRating}/5` : "—"}</strong><small>${stats.favoriteCount} yêu thích</small></div>
              </div>

              <div class="cozy-decor-section">
                <div class="cozy-field-row is-2col">
                  <label class="cozy-field">
                    <span>Tên thư viện</span>
                    <input type="text" id="hubLibNameInput" value="${esc(lib.libraryName)}"/>
                  </label>
                  <label class="cozy-field">
                    <span>Mục tiêu năm (cuốn)</span>
                    <input type="number" id="hubGoalInput" min="1" max="365" value="${lib.yearlyGoal}"/>
                  </label>
                </div>
                <div class="cozy-goal-bar"><span style="width:${stats.goalProgressPct}%"></span></div>
              </div>
              `
                : tab === "backup"
                ? `
              <div class="cozy-decor-section">
                <div class="cozy-cover-actions">
                  <button type="button" class="cozy-act-btn is-primary" id="hubExportJsonBtn">Xuất bản sao lưu JSON</button>
                  <label class="cozy-act-btn" style="cursor:pointer;">
                    <span>Khôi phục từ JSON</span>
                    <input type="file" id="hubImportJsonInput" accept=".json,application/json" hidden/>
                  </label>
                  <button type="button" class="cozy-act-btn" id="hubResetSeedBtn">Khôi phục kệ mẫu</button>
                </div>
              </div>
              `
                : `
              <div class="cozy-shelfie-grid">
                <div class="cozy-shelfie-form">
                  <div class="cozy-field">
                    <span>Tỉ lệ khung hình (kiểu Fable)</span>
                    <div class="cozy-choice-chips">
                      ${[
                        ["portrait", "4:5 Bài đăng"],
                        ["square", "1:1 Vuông"],
                        ["story", "9:16 Story"]
                      ]
                        .map(
                          ([k, v]) =>
                            `<button type="button" class="cozy-chip-btn ${state.shelfieOpts.format === k ? "is-active" : ""}" data-shelfie-opt="format" data-val="${k}">${v}</button>`
                        )
                        .join("")}
                    </div>
                  </div>

                  <div class="cozy-field">
                    <span>Phong cách thiệp</span>
                    <div class="cozy-choice-chips">
                      ${[
                        ["poster", "Tạp chí"],
                        ["gallery", "Tối giản"],
                        ["polaroid", "Polaroid"]
                      ]
                        .map(
                          ([k, v]) =>
                            `<button type="button" class="cozy-chip-btn ${state.shelfieOpts.template === k ? "is-active" : ""}" data-shelfie-opt="template" data-val="${k}">${v}</button>`
                        )
                        .join("")}
                    </div>
                  </div>

                  <div class="cozy-field">
                    <span>Kiểu chữ tiêu đề</span>
                    <div class="cozy-choice-chips">
                      ${[
                        ["serif", "Serif Cổ điển"],
                        ["italic", "Nghiêng Nghệ thuật"],
                        ["sans", "Sans Hiện đại"]
                      ]
                        .map(
                          ([k, v]) =>
                            `<button type="button" class="cozy-chip-btn ${state.shelfieOpts.font === k ? "is-active" : ""}" data-shelfie-opt="font" data-val="${k}">${v}</button>`
                        )
                        .join("")}
                    </div>
                  </div>

                  <label class="cozy-field">
                    <span>Tiêu đề Shelfie</span>
                    <input type="text" id="shelfieTitleInput" value="${esc(lib.libraryName)}"/>
                  </label>
                  <label class="cozy-field">
                    <span>Dòng mô tả ngắn / Motto</span>
                    <input type="text" id="shelfieSubtitleInput" value="${esc(state.shelfieOpts.subtitle || "")}" placeholder="Ví dụ: Hành trình đọc 2026…"/>
                  </label>
                  <label class="cozy-field">
                    <span>Chữ ký / Bút danh</span>
                    <input type="text" id="shelfieHandleInput" value="${esc(lib.ownerHandle)}"/>
                  </label>

                  <div class="cozy-shelfie-toggles">
                    <label class="cozy-check-row"><input type="checkbox" data-shelfie-toggle="showStats" ${state.shelfieOpts.showStats ? "checked" : ""}/> <span>Hiện mục tiêu &amp; thống kê đọc</span></label>
                    <label class="cozy-check-row"><input type="checkbox" data-shelfie-toggle="showShelfNames" ${state.shelfieOpts.showShelfNames ? "checked" : ""}/> <span>Hiện nhãn tên từng tầng kệ</span></label>
                    <label class="cozy-check-row"><input type="checkbox" data-shelfie-toggle="showAccessories" ${state.shelfieOpts.showAccessories ? "checked" : ""}/> <span>Hiện đồ trang trí trên kệ</span></label>
                  </div>

                  <div class="cozy-cover-actions">
                    <button type="button" class="cozy-act-btn" id="shelfieRefreshBtn" ${state.shelfieRendering ? "disabled" : ""}>${state.shelfieRendering ? "Đang vẽ ảnh…" : "Cập nhật xem trước"}</button>
                    <button type="button" class="cozy-act-btn is-primary" id="shelfieDownloadBtn" ${!state.shelfiePreviewUrl || state.shelfieRendering ? "disabled" : ""}>Tải ảnh PNG</button>
                  </div>
                </div>
                <div class="cozy-shelfie-stage">
                  ${
                    state.shelfieRendering
                      ? `<span>Đang kết xuất thiệp My Shelfie…</span>`
                      : state.shelfiePreviewUrl
                      ? `<img src="${state.shelfiePreviewUrl}" alt="Xem trước My Shelfie"/>`
                      : `<span>Nhấn “Cập nhật xem trước” để tạo ảnh.</span>`
                  }
                </div>
              </div>
              `
            }
          </div>
        </div>
      `;

      $$("[data-dlg-close]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
      $$("[data-hub-tab]", dlg).forEach((b) =>
        b.addEventListener("click", () => {
          state.hubTab = b.dataset.hubTab;
          render();
          if (state.hubTab === "shelfie" && !state.shelfiePreviewUrl && !state.shelfieRendering) {
            generateShelfie(state.lib.libraryName, state.lib.ownerHandle);
          }
        })
      );

      $$("[data-hub-open-book]", dlg).forEach((b) =>
        b.addEventListener("click", () => {
          const bid = b.dataset.hubOpenBook;
          const pg = Number(b.dataset.hubPage) || 1;
          dlg.close();
          openBook(bid, pg);
        })
      );
      $$("[data-hub-del-quote]", dlg).forEach((b) =>
        b.addEventListener("click", async () => {
          const qid = b.dataset.hubDelQuote;
          await idbDelete("quotes", qid);
          state.quotes = state.quotes.filter((q) => q.id !== qid);
          renderPersonalLibrary();
          render();
        })
      );
      $$("[data-hub-del-note]", dlg).forEach((b) =>
        b.addEventListener("click", async () => {
          const nid = b.dataset.hubDelNote;
          await idbDelete("notes", nid);
          state.notes = state.notes.filter((n) => n.id !== nid);
          renderPersonalLibrary();
          render();
        })
      );

      $("#hubLibNameInput", dlg)?.addEventListener("input", (e) => {
        state.lib.libraryName = e.target.value;
        persistLibraryDebounced();
        renderPersonalLibrary();
      });
      $("#hubGoalInput", dlg)?.addEventListener("input", (e) => {
        state.lib.yearlyGoal = Math.max(1, Number(e.target.value) || 1);
        persistLibraryDebounced();
        renderPersonalLibrary();
      });
      $("#hubExportJsonBtn", dlg)?.addEventListener("click", () => {
        const blob = new Blob([JSON.stringify(state.lib, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `thu-vien-cua-toi-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
      });
      $("#hubImportJsonInput", dlg)?.addEventListener("change", async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          const parsed = JSON.parse(await f.text());
          if (!parsed.shelves || !parsed.books) throw new Error("Invalid JSON");
          state.lib = normalizeLoadedLibrary(parsed);
          persistLibraryDebounced();
          renderPersonalLibrary();
          render();
          notify("Đã khôi phục dữ liệu Thư viện của tôi!");
        } catch (err) {
          notify("Tệp JSON không hợp lệ.");
        }
      });
      $("#hubResetSeedBtn", dlg)?.addEventListener("click", () => {
        if (!confirm("Khôi phục kệ mẫu mặc định? (Các tệp PDF bạn đã tải lên vẫn được giữ an toàn)")) return;
        const pdfBooks = Object.values(state.lib.books).filter((b) => b.hasPdf);
        const fresh = createDefaultLibraryState();
        for (const pb of pdfBooks) {
          fresh.books[pb.id] = pb;
          fresh.shelves[0].items.unshift({ kind: "book", id: pb.id });
        }
        state.lib = normalizeLoadedLibrary(fresh);
        persistLibraryDebounced();
        renderPersonalLibrary();
        render();
        notify("Đã khôi phục bố cục kệ mẫu!");
      });

      $$("[data-shelfie-opt]", dlg).forEach((btn) =>
        btn.addEventListener("click", () => {
          state.shelfieOpts[btn.dataset.shelfieOpt] = btn.dataset.val;
          const cap = $("#shelfieTitleInput", dlg)?.value || state.lib.libraryName;
          const hdl = $("#shelfieHandleInput", dlg)?.value || state.lib.ownerHandle;
          state.shelfieOpts.subtitle = $("#shelfieSubtitleInput", dlg)?.value ?? state.shelfieOpts.subtitle;
          generateShelfie(cap, hdl);
        })
      );
      $$("[data-shelfie-toggle]", dlg).forEach((chk) =>
        chk.addEventListener("change", () => {
          state.shelfieOpts[chk.dataset.shelfieToggle] = chk.checked;
          const cap = $("#shelfieTitleInput", dlg)?.value || state.lib.libraryName;
          const hdl = $("#shelfieHandleInput", dlg)?.value || state.lib.ownerHandle;
          state.shelfieOpts.subtitle = $("#shelfieSubtitleInput", dlg)?.value ?? state.shelfieOpts.subtitle;
          generateShelfie(cap, hdl);
        })
      );
      $("#shelfieRefreshBtn", dlg)?.addEventListener("click", () => {
        const cap = $("#shelfieTitleInput", dlg)?.value || state.lib.libraryName;
        const hdl = $("#shelfieHandleInput", dlg)?.value || state.lib.ownerHandle;
        state.shelfieOpts.subtitle = $("#shelfieSubtitleInput", dlg)?.value ?? state.shelfieOpts.subtitle;
        state.lib.libraryName = cap;
        state.lib.ownerHandle = hdl;
        persistLibraryDebounced();
        renderPersonalLibrary();
        generateShelfie(cap, hdl);
      });
      $("#shelfieDownloadBtn", dlg)?.addEventListener("click", () => {
        if (!state.shelfiePreviewUrl) return;
        const a = document.createElement("a");
        a.href = state.shelfiePreviewUrl;
        a.download = "research-my-shelfie.png";
        a.click();
      });
    };

    render();
    if (!dlg.open) dlg.showModal();
    if (initialTab === "shelfie") {
      generateShelfie(state.lib.libraryName, state.lib.ownerHandle);
    }
  }

  /* ==================== 5. UNIFIED BOOK READER (PDF 2-PAGE / SCROLL + LITERARY TEXT + AMBIENT + BOOKMARKS) ==================== */
  function isMobileViewport() {
    return window.innerWidth <= 860;
  }

  function getEffectiveMode() {
    return isMobileViewport() ? "scroll" : state.mode;
  }

  function getActiveBookBookmarks() {
    if (!state.currentBook) return [];
    const fromBook = state.currentBook.bookmarks || [];
    return fromBook;
  }

  function getActiveBookNotes() {
    if (!state.currentBook) return [];
    const fromStore = state.notes.filter((n) => n.bookId === state.currentBook.id);
    const fromBook = Array.isArray(state.currentBook.notes) ? state.currentBook.notes : [];
    const seen = new Set(fromStore.map((n) => n.id));
    const merged = [...fromStore];
    for (const bn of fromBook) {
      if (bn && bn.id && !seen.has(bn.id)) merged.push(bn);
    }
    return merged;
  }

  async function openBook(bookId, targetPage) {
    closeRadialMenu();
    const book = state.lib?.books[bookId] || (await idbGet("books", bookId));
    if (!book) {
      notify("Không tìm thấy cuốn sách này trên kệ.");
      return;
    }

    const dialog = $("#bookReaderModal");
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();

    state.currentBook = book;
    if (state.pdfDoc) {
      try { await state.pdfDoc.destroy(); } catch (e) {}
      state.pdfDoc = null;
    }

    $("#brBookTitle").textContent = book.title;
    const fileRec = book.hasPdf ? await idbGet("files", bookId) : null;

    if (fileRec && fileRec.blob) {
      $("#brLoadingOverlay").style.display = "flex";
      try {
        const pdfjs = await loadPdfJs();
        const buf = await fileRec.blob.arrayBuffer();
        state.pdfDoc = await pdfjs.getDocument({ data: buf }).promise;
        state.totalPages = state.pdfDoc.numPages;
        book.totalPages = state.totalPages;
      } catch (err) {
        console.error(err);
        notify("Không thể đọc dữ liệu PDF; chuyển sang chế độ trang văn bản.");
        state.pdfDoc = null;
      } finally {
        $("#brLoadingOverlay").style.display = "none";
      }
    } else if (book.pdfUrl) {
      $("#brLoadingOverlay").style.display = "flex";
      try {
        const resp = await fetch(book.pdfUrl);
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        const blob = await resp.blob();
        try { await idbPut("files", { id: bookId, blob, updatedAt: Date.now() }); } catch (e) {}
        const pdfjs = await loadPdfJs();
        const buf = await blob.arrayBuffer();
        state.pdfDoc = await pdfjs.getDocument({ data: buf }).promise;
        state.totalPages = state.pdfDoc.numPages;
        book.totalPages = state.totalPages;
      } catch (err) {
        console.error(err);
        notify("Không thể tải tệp PDF mẫu; hiển thị trang giới thiệu.");
        state.pdfDoc = null;
      } finally {
        $("#brLoadingOverlay").style.display = "none";
      }
    }

    if (!state.pdfDoc) {
      const sampleLen = book.samplePages?.length || 1;
      state.totalPages = Math.max(sampleLen, book.totalPages || 1);
    }

    state.currentPage = Math.max(1, Math.min(targetPage || book.currentPage || 1, state.totalPages));
    $("#brTotalPages").textContent = state.totalPages;
    $("#brPageInput").max = state.totalPages;

    await renderReader();
  }

  function applyReaderThemeAndMode() {
    const shell = $(".br-shell");
    if (!shell) return;
    const isPdf = Boolean(state.pdfDoc);
    const effectiveMode = getEffectiveMode();
    shell.dataset.paper = state.paper;
    shell.dataset.mode = isPdf ? effectiveMode : "text";

    $$(".br-paper-swatch").forEach((b) => b.classList.toggle("active", b.dataset.brPaper === state.paper));
    $$(".br-mode-btn[data-br-mode]").forEach((b) => b.classList.toggle("active", b.dataset.brMode === effectiveMode));

    const zoomGrp = $("#brZoomGroup");
    const fontGrp = $("#brFontGroup");
    const modeGrp = $("#brModeGroup");
    if (zoomGrp) zoomGrp.style.display = isPdf ? "inline-flex" : "none";
    if (modeGrp) modeGrp.style.display = isPdf && !isMobileViewport() ? "inline-flex" : "none";
    if (fontGrp) fontGrp.style.display = isPdf ? "none" : "inline-flex";

    const spreadEl = $("#brSpreadView");
    const scrollEl = $("#brScrollView");
    const textEl = $("#brTextView");
    if (spreadEl) spreadEl.style.display = isPdf && effectiveMode === "spread" ? "flex" : "none";
    if (scrollEl) scrollEl.style.display = isPdf && effectiveMode === "scroll" ? "flex" : "none";
    if (textEl) textEl.style.display = !isPdf ? "flex" : "none";
  }

  function applyCanvasPaperTint(canvas) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (state.paper === "ivory") {
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = "#f0e5cd";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    } else if (state.paper === "night") {
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const inv = 255 - lum;
        const boosted = inv < 35 ? 0 : Math.min(255, inv * 1.22 + 24);
        d[i] = Math.max(22, Math.min(248, Math.round(boosted)));
        d[i + 1] = Math.max(24, Math.min(250, Math.round(boosted)));
        d[i + 2] = Math.max(28, Math.min(252, Math.round(boosted + 3)));
      }
      ctx.putImageData(img, 0, 0);
    }
  }

  async function renderPdfPageToCanvas(pageNum, canvas, targetHeight) {
    if (!state.pdfDoc || pageNum < 1 || pageNum > state.totalPages) return;
    const page = await state.pdfDoc.getPage(pageNum);
    const baseVp = page.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = ((targetHeight || 680) / baseVp.height) * state.zoom;
    const vp = page.getViewport({ scale: scale * dpr });

    const offscreen = document.createElement("canvas");
    offscreen.width = Math.floor(vp.width);
    offscreen.height = Math.floor(vp.height);
    const offCtx = offscreen.getContext("2d");
    offCtx.fillStyle = "#ffffff";
    offCtx.fillRect(0, 0, offscreen.width, offscreen.height);
    await page.render({ canvasContext: offCtx, viewport: vp }).promise;
    applyCanvasPaperTint(offscreen);

    if (canvas.width !== offscreen.width) canvas.width = offscreen.width;
    if (canvas.height !== offscreen.height) canvas.height = offscreen.height;
    canvas.style.width = `${Math.floor(vp.width / dpr)}px`;
    canvas.style.height = `${Math.floor(vp.height / dpr)}px`;
    canvas.getContext("2d").drawImage(offscreen, 0, 0);
  }

  // Keep the old spread untouched until the curved leaf settles.
  async function turnPaper(direction, incomingLeft, incomingRight, token) {
    const overlay = $("#brFlipOverlay");
    const left = $("#brCanvasLeft"), right = $("#brCanvasRight");
    if (!overlay || !incomingRight || !right?.offsetWidth || !left?.offsetWidth ||
        matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const forward = direction > 0;
    const front = forward ? right : left;
    const back = forward ? incomingLeft : incomingRight;
    const underneath = forward ? incomingRight : incomingLeft;
    const frame = overlay.parentElement.getBoundingClientRect();
    const a = left.getBoundingClientRect(), b = right.getBoundingClientRect();
    const w = b.right - a.left, h = Math.max(a.height, b.height);
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    const pad = 0.034 * h;
    overlay.width = Math.round(w * scale);
    overlay.height = Math.round((h + 2 * pad) * scale);
    Object.assign(overlay.style, {
      left: (a.left - frame.left) + "px", top: (Math.min(a.top,b.top) - frame.top - pad) + "px",
      width: w + "px", height: (h + 2 * pad) + "px"
    });
    const ctx = overlay.getContext("2d");
    ctx.scale(scale, scale);
    ctx.translate(0, pad);
    const sign = forward ? 1 : -1;
    const hinge = (a.right + b.left) / 2 - a.left;
    const strips = 64;
    await new Promise(resolve => {
      let start;
      function draw(now) {
        if (token !== state.renderToken || !state.currentBook) return resolve();
        start ??= now;
        const t = Math.min(1, (now - start) / 740);
        const angle = Math.PI * t * t * (3 - 2 * t);
        const lift = Math.sin(angle);
        const span = forward ? b.width : a.width;
        ctx.clearRect(0, -pad, w, h + 2 * pad);
        ctx.drawImage(underneath, forward ? w - span : 0, 0, span, h);
        // Integrate the changing local angle from the spine to the outer edge.
        let x = hinge;
        for (let i = 0; i < strips; i++) {
          const u = (i + 0.5) / strips;
          const local = angle + (u - 0.5) * lift * 0.94;
          const dx = sign * Math.cos(local) * w / (2 * strips);
          const page = local < Math.PI / 2 ? front : back;
          const sx = (dx > 0 ? i : strips - i - 1) * page.width / strips;
          const rise = pad * lift * Math.sin(u * 2.4);
          const edge = Math.min(x, x + dx);
          ctx.drawImage(page, sx, 0, page.width / strips, page.height,
            edge, -rise, Math.abs(dx) + 0.6, h + 2 * rise);
          ctx.fillStyle = "rgba(40,29,21," + (0.21 * lift * (1 - u * 0.8)) + ")";
          ctx.fillRect(edge, -rise, Math.abs(dx) + 0.6, h + 2 * rise);
          x += dx;
        }
        overlay.style.display = "block";
        if (t < 1) requestAnimationFrame(draw);
        else resolve();
      }
      requestAnimationFrame(draw);
    });
  }

  function getDefaultBookmarkPos(cat) {
    if (cat === "square") return { x: 86, y: 12 };
    if (cat === "vertical") return { x: 88, y: 18 };
    return { x: 92, y: 30 };
  }

  function attachBookmarkFreeDrag(holder, slotEl, pageNum, bmId) {
    if (!holder) return;
    holder.dataset.pageNum = String(pageNum || "");
    if (bmId) holder.dataset.bmId = String(bmId);
    if (holder.dataset.dragBound === "1") return;
    holder.dataset.dragBound = "1";
    holder.draggable = false;

    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let startPctX = 50;
    let startPctY = 30;
    let pointerId = null;

    holder.addEventListener("dragstart", (e) => e.preventDefault());

    const onMove = (e) => {
      if (!dragging || (pointerId !== null && e.pointerId !== pointerId)) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      e.preventDefault();
      e.stopPropagation();
      const sr = slotEl.getBoundingClientRect();
      if (!sr.width || !sr.height) return;
      const nextX = Math.max(4, Math.min(96, startPctX + (dx / sr.width) * 100));
      const nextY = Math.max(4, Math.min(96, startPctY + (dy / sr.height) * 100));
      holder.style.left = `${nextX.toFixed(1)}%`;
      holder.style.top = `${nextY.toFixed(1)}%`;
      holder.dataset.posX = nextX.toFixed(1);
      holder.dataset.posY = nextY.toFixed(1);
    };

    const finishDrag = (e) => {
      if (!dragging || (pointerId !== null && e.pointerId !== pointerId)) return;
      dragging = false;
      holder.classList.remove("is-dragging-bm");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
      try { holder.releasePointerCapture(pointerId); } catch (err) {}
      pointerId = null;

      if (moved) {
        holder.dataset.suppressClick = "1";
        setTimeout(() => { delete holder.dataset.suppressClick; }, 220);
        const px = parseFloat(holder.dataset.posX);
        const py = parseFloat(holder.dataset.posY);
        const curPage = Number(holder.dataset.pageNum);
        const curBmId = holder.dataset.bmId;
        if (state.currentBook && state.lib && !Number.isNaN(px) && !Number.isNaN(py)) {
          const bk = state.lib.books[state.currentBook.id];
          const bmObj = bk?.bookmarks?.find((m) => (curBmId && m.id === curBmId) || m.page === curPage);
          if (bmObj) {
            bmObj.posX = px;
            bmObj.posY = py;
            persistLibraryDebounced();
          }
        }
      }
    };

    holder.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      moved = false;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      startPctX = parseFloat(holder.style.left) || 88;
      startPctY = parseFloat(holder.style.top) || 28;
      try { holder.setPointerCapture(pointerId); } catch (err) {}
      holder.classList.add("is-dragging-bm");
      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", finishDrag);
      window.addEventListener("pointercancel", finishDrag);
    });
  }

  function renderClippedBookmarkOnSlot(slotEl, bm, pageNumHint) {
    if (!slotEl) return;
    let holder = $(".cozy-page-clipped-bm", slotEl);
    if (!bm) {
      if (holder) holder.remove();
      return;
    }
    const pageNum = bm.page || pageNumHint || state.currentPage;
    if (!holder) {
      holder = document.createElement("button");
      holder.type = "button";
      holder.className = "cozy-page-clipped-bm";
      holder.title = "Kéo để dời vị trí · Chạm để đổi mẫu bookmark";
      holder.addEventListener("click", (e) => {
        if (holder.dataset.suppressClick === "1") return;
        e.stopPropagation();
        const curPage = Number(holder.dataset.pageNum) || state.currentPage;
        openBookmarkPickerModal(curPage);
      });
      slotEl.appendChild(holder);
    }
    const d = bm.design || DEFAULT_BOOKMARK_DESIGN;
    const defPos = getDefaultBookmarkPos(d.category || "icon");
    const posX = typeof bm.posX === "number" ? bm.posX : defPos.x;
    const posY = typeof bm.posY === "number" ? bm.posY : defPos.y;
    holder.dataset.cat = d.category || "icon";
    holder.style.left = `${posX}%`;
    holder.style.top = `${posY}%`;
    holder.style.right = "auto";
    holder.style.transform = "translate(-50%, -50%)";
    holder.innerHTML = art() ? art().renderBookmarkGraphicHtml(d, "reader") : "";
    holder.querySelectorAll("img").forEach((img) => { img.draggable = false; });
    attachBookmarkFreeDrag(holder, slotEl, pageNum, bm.id);
  }

  function renderLiteraryTextView() {
    const host = $("#brTextView");
    const book = state.currentBook;
    if (!host || !book) return;
    const samples = book.samplePages || [];
    const cur = samples[Math.min(state.currentPage - 1, Math.max(0, samples.length - 1))];
    const bm = getActiveBookBookmarks().find((m) => m.page === state.currentPage);
    const A = art();

    host.innerHTML = `
      <article class="cozy-literary-sheet" data-paper="${esc(state.paper)}">
        ${
          bm
            ? `<button type="button" class="cozy-page-clipped-bm" data-cat="${esc(bm.design?.category || "icon")}" id="brTextClippedBmBtn" title="Đổi thiết kế dấu trang">
                 ${A ? A.renderBookmarkGraphicHtml(bm.design || DEFAULT_BOOKMARK_DESIGN, "reader") : ""}
               </button>`
            : ""
        }
        <header class="cozy-lit-head">
          ${cur?.chapter ? `<span class="cozy-lit-chap">${esc(cur.chapter)}</span>` : ""}
          <h2>${esc(cur?.title || book.title)}</h2>
          <span class="cozy-lit-divider" aria-hidden="true"></span>
        </header>
        <div class="cozy-lit-prose" style="font-size:${state.fontSize}px;">
          ${(cur?.paragraphs || ["Bạn có thể đính kèm tệp PDF thật của cuốn sách này để đọc đầy đủ từng trang."])
            .map((p) => `<p>${esc(p)}</p>`)
            .join("")}
        </div>
        <footer class="cozy-lit-foot">
          <span>${esc(book.title)} · ${esc(book.author)}</span>
          <div style="display:flex;align-items:center;gap:10px;">
            <button type="button" class="cozy-lit-attach-btn" id="brAttachPdfInlineBtn">Đính kèm tệp PDF</button>
            <span>Trang ${state.currentPage} / ${state.totalPages}</span>
          </div>
        </footer>
      </article>
    `;

    const sheetEl = $(".cozy-literary-sheet", host);
    if (sheetEl && bm) {
      const defPos = getDefaultBookmarkPos(bm.design?.category || "icon");
      const px = typeof bm.posX === "number" ? bm.posX : defPos.x;
      const py = typeof bm.posY === "number" ? bm.posY : defPos.y;
      const bmBtn = $("#brTextClippedBmBtn", host);
      if (bmBtn) {
        bmBtn.style.left = `${px}%`;
        bmBtn.style.top = `${py}%`;
        bmBtn.style.right = "auto";
        bmBtn.style.transform = "translate(-50%, -50%)";
        bmBtn.querySelectorAll("img").forEach((img) => { img.draggable = false; });
        attachBookmarkFreeDrag(bmBtn, sheetEl, state.currentPage, bm.id);
        bmBtn.addEventListener("click", (e) => {
          if (bmBtn.dataset.suppressClick === "1") return;
          e.stopPropagation();
          openBookmarkPickerModal(state.currentPage);
        });
      }
    }
    $("#brAttachPdfInlineBtn", host)?.addEventListener("click", () => {
      $("#bookReaderModal")?.close();
      openBookStudioModal("edit", book);
    });
  }

  async function renderReader(flipDir) {
    if (!state.currentBook) return;
    const token = ++state.renderToken;
    const overlay = $("#brFlipOverlay");
    if (overlay) overlay.style.display = "none";
    const isPdf = Boolean(state.pdfDoc);
    const effectiveMode = getEffectiveMode();

    applyReaderThemeAndMode();
    updateProgressUI();

    if (!isPdf) {
      if (flipDir) art()?.audio.playPageTurn();
      renderLiteraryTextView();
      updateBookmarkUI();
      renderDrawerList();
    } else if (effectiveMode === "spread") {
      const stageH = Math.max(360, window.innerHeight - 170);
      const leftPage = state.currentPage;
      const rightPage = leftPage + 1 <= state.totalPages ? leftPage + 1 : null;
      const leftCanvas = $("#brCanvasLeft");
      const rightCanvas = $("#brCanvasRight");
      const rightSlot = $("#brRightSlot");
      const spine = $(".br-spine");

      if (flipDir && leftCanvas && leftCanvas.width > 0) {
        // Pre-render incoming pages OFF-SCREEN first so zero PDF/tint work stalls the 3D flip animation!
        const offLeft = document.createElement("canvas");
        const offRight = rightPage ? document.createElement("canvas") : null;
        await Promise.all([
          renderPdfPageToCanvas(leftPage, offLeft, stageH),
          rightPage && offRight ? renderPdfPageToCanvas(rightPage, offRight, stageH) : Promise.resolve()
        ]);
        if (token !== state.renderToken) return;

        art()?.audio.playPageTurn();
        await turnPaper(flipDir, offLeft, offRight, token);
        if (token !== state.renderToken) return;
        if (overlay) overlay.style.display = "none";
        if (leftCanvas && offLeft.width && offLeft.height) {
          leftCanvas.width = offLeft.width;
          leftCanvas.height = offLeft.height;
          leftCanvas.style.width = offLeft.style.width;
          leftCanvas.style.height = offLeft.style.height;
          leftCanvas.getContext("2d").drawImage(offLeft, 0, 0);
        }
        if (rightPage && offRight && rightSlot && rightCanvas && offRight.width && offRight.height) {
          rightCanvas.width = offRight.width;
          rightCanvas.height = offRight.height;
          rightCanvas.style.width = offRight.style.width;
          rightCanvas.style.height = offRight.style.height;
          rightCanvas.getContext("2d").drawImage(offRight, 0, 0);
          rightSlot.style.display = "flex";
          if (spine) spine.style.display = "block";
          $("#brRightPageNum").textContent = rightPage;
        } else if (rightSlot) {
          rightSlot.style.display = "none";
          if (spine) spine.style.display = "none";
        }
        $("#brLeftPageNum").textContent = leftPage;
      } else {
        await Promise.all([
          renderPdfPageToCanvas(leftPage, leftCanvas, stageH),
          rightPage && rightSlot && rightCanvas ? renderPdfPageToCanvas(rightPage, rightCanvas, stageH) : Promise.resolve()
        ]);
        if (token !== state.renderToken) return;
        $("#brLeftPageNum").textContent = leftPage;
        if (rightPage && rightSlot && rightCanvas) {
          rightSlot.style.display = "flex";
          if (spine) spine.style.display = "block";
          $("#brRightPageNum").textContent = rightPage;
        } else if (rightSlot) {
          rightSlot.style.display = "none";
          if (spine) spine.style.display = "none";
        }
      }

      updateBookmarkUI();
      renderDrawerList();
    } else {
      await renderScrollMode(token);
      updateBookmarkUI();
      renderDrawerList();
    }

    // Sync reading progress back into library state (never re-render shelf while reader is open!)
    syncBookReadingProgress(state.currentPage);
  }

  function syncBookReadingProgress(pageNum) {
    if (!state.currentBook || !state.lib) return;
    const b = state.lib.books[state.currentBook.id];
    if (b) {
      b.currentPage = pageNum;
      b.totalPages = Math.max(1, state.totalPages);
      b.status = pageNum >= b.totalPages ? "finished" : "reading";
      state.currentBook = b;
      persistLibraryDebounced();
      if (!$("#bookReaderModal")?.open) renderPersonalLibrary();
    }
  }

  async function renderScrollMode(token) {
    const container = $("#brScrollView");
    if (!container || !state.pdfDoc) return;
    if (state.scrollObserver) state.scrollObserver.disconnect();
    if (state.scrollHandler) container.removeEventListener("scroll", state.scrollHandler);
    if (state.scrollRafId) {
      cancelAnimationFrame(state.scrollRafId);
      state.scrollRafId = null;
    }
    container.innerHTML = "";

    const firstPage = await state.pdfDoc.getPage(1);
    const baseVp = firstPage.getViewport({ scale: 1 });
    const targetH = Math.max(480, Math.min(760, window.innerHeight - 150)) * state.zoom;
    const estWidth = Math.floor((baseVp.width / baseVp.height) * targetH);
    const estHeight = Math.floor(targetH);

    const rendered = new Set();
    // IntersectionObserver is ONLY for lazy canvas rendering (never mutates currentPage)
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const pageNum = Number(entry.target.dataset.page);
          if (!rendered.has(pageNum)) {
            rendered.add(pageNum);
            const canvas = entry.target.querySelector("canvas");
            if (canvas && token === state.renderToken) {
              renderPdfPageToCanvas(pageNum, canvas, Math.max(480, Math.min(760, window.innerHeight - 150)));
            }
          }
        }
      },
      { root: container, rootMargin: "320px 0px", threshold: [0.01] }
    );

    state.scrollObserver = observer;
    const bookBms = getActiveBookBookmarks();

    for (let p = 1; p <= state.totalPages; p++) {
      const wrap = document.createElement("div");
      wrap.className = "br-scroll-page";
      wrap.dataset.page = p;
      wrap.style.width = `${estWidth}px`;
      wrap.style.minHeight = `${estHeight}px`;
      const canvas = document.createElement("canvas");
      canvas.style.width = `${estWidth}px`;
      canvas.style.height = `${estHeight}px`;
      wrap.appendChild(canvas);

      const bm = bookBms.find((m) => m.page === p);
      if (bm) renderClippedBookmarkOnSlot(wrap, bm, p);

      container.appendChild(wrap);
      observer.observe(wrap);
    }

    // Jitter-free, monotonic page counter: pick the single page whose center is closest to viewport center
    const pickActiveScrollPage = () => {
      state.scrollRafId = null;
      if (state.isProgrammaticScroll || token !== state.renderToken) return;
      const cRect = container.getBoundingClientRect();
      const centerY = cRect.top + cRect.height * 0.42;
      const pages = container.querySelectorAll(".br-scroll-page");
      let bestPage = state.currentPage;
      let bestDist = Infinity;
      for (const el of pages) {
        const r = el.getBoundingClientRect();
        const mid = r.top + r.height * 0.5;
        const d = Math.abs(mid - centerY);
        if (d < bestDist) {
          bestDist = d;
          bestPage = Number(el.dataset.page);
        }
      }
      if (bestPage && bestPage !== state.currentPage) {
        state.currentPage = bestPage;
        updateProgressUI();
        updateBookmarkUI();
        syncBookReadingProgress(bestPage);
      }
    };

    const onScroll = () => {
      if (state.scrollRafId !== null) return;
      state.scrollRafId = requestAnimationFrame(pickActiveScrollPage);
    };
    state.scrollHandler = onScroll;
    container.addEventListener("scroll", onScroll, { passive: true });

    const targetEl = container.querySelector(`.br-scroll-page[data-page="${state.currentPage}"]`);
    if (targetEl) {
      state.isProgrammaticScroll = true;
      targetEl.scrollIntoView({ behavior: "auto", block: "start" });
      requestAnimationFrame(() => {
        state.isProgrammaticScroll = false;
      });
    }
  }

  function updateProgressUI() {
    const inp = $("#brPageInput");
    if (inp) inp.value = state.currentPage;
    const zv = $("#brZoomVal");
    if (zv) zv.textContent = `${Math.round(state.zoom * 100)}%`;
    const fv = $("#brFontVal");
    if (fv) fv.textContent = `${state.fontSize}px`;
    const remain = Math.max(0, state.totalPages - state.currentPage);
    const pct = state.totalPages ? Math.round((state.currentPage / state.totalPages) * 100) : 0;
    const pt = $("#brProgressText");
    if (pt) pt.textContent = `Còn ${remain} trang · đã đọc ${pct}%`;
    const pf = $("#brProgressFill");
    if (pf) pf.style.width = `${pct}%`;
  }

  function updateBookmarkUI() {
    const bms = getActiveBookBookmarks();
    const isPdf = Boolean(state.pdfDoc);
    const effectiveMode = getEffectiveMode();
    const leftPage = state.currentPage;
    const rightPage = isPdf && effectiveMode === "spread" && leftPage + 1 <= state.totalPages ? leftPage + 1 : null;

    const leftBm = bms.find((m) => m.page === leftPage) || null;
    const rightBm = rightPage ? bms.find((m) => m.page === rightPage) || null : null;

    // Hide old flat CSS ribbons in favor of our illustrated 2D clipped bookmarks
    if ($("#brLeftRibbon")) $("#brLeftRibbon").style.display = "none";
    if ($("#brRightRibbon")) $("#brRightRibbon").style.display = "none";

    if (isPdf && effectiveMode === "spread") {
      renderClippedBookmarkOnSlot($("#brLeftSlot"), leftBm);
      renderClippedBookmarkOnSlot($("#brRightSlot"), rightBm);
    } else if (isPdf && effectiveMode === "scroll") {
      $$("#brScrollView .br-scroll-page").forEach((el) => {
        const p = Number(el.dataset.page);
        renderClippedBookmarkOnSlot(el, bms.find((m) => m.page === p) || null);
      });
    }

    if (leftBm?.design) {
      state.draftBmDesign = { ...leftBm.design };
    }

    const isCurrentBookmarked = Boolean(leftBm || rightBm);
    $("#brBookmarkBtn")?.classList.toggle("is-active", isCurrentBookmarked);
    const badge = $("#brDrawerBadge");
    if (badge) badge.textContent = bms.length + getActiveBookNotes().length;
  }

  function toggleBookmarkForPage(pageNum, customDesign) {
    if (!state.currentBook || !state.lib || !pageNum) return;
    const book = state.lib.books[state.currentBook.id];
    if (!book) return;
    book.bookmarks = book.bookmarks || [];
    const existingIdx = book.bookmarks.findIndex((m) => m.page === pageNum);

    if (existingIdx !== -1 && !customDesign) {
      book.bookmarks.splice(existingIdx, 1);
      notify(`Đã gỡ dấu trang ở trang ${pageNum}.`);
    } else {
      const nextDesign = customDesign ? { ...customDesign } : { ...state.draftBmDesign };
      const st = getBookmarkStock(art(), nextDesign.templateId, state.currentBook.id, pageNum);
      if (st.finite && st.left <= 0) {
        notify(`Bạn đã dùng hết ${st.owned}/${st.owned} bookmark này. Mua thêm tại Cửa hàng.`);
        return;
      }
      if (existingIdx !== -1 && customDesign) {
        book.bookmarks[existingIdx].design = nextDesign;
        notify(`Đã cập nhật mẫu dấu trang ở trang ${pageNum}.`);
      } else {
        const defPos = getDefaultBookmarkPos(nextDesign.category || "icon");
        book.bookmarks.unshift({
          id: uid("bm"),
          page: pageNum,
          label: `Trang ${pageNum}`,
          createdAt: new Date().toISOString().slice(0, 10),
          posX: defPos.x,
          posY: defPos.y,
          design: nextDesign
        });
        notify(`Đã kẹp dấu trang vào trang ${pageNum}.`);
      }
    }

    state.currentBook = book;
    persistLibraryDebounced();
    updateBookmarkUI();
    renderDrawerList();
    if (!state.pdfDoc) renderLiteraryTextView();
    renderPersonalLibrary();
  }

  function openBookmarkPickerModal(pageNum = state.currentPage) {
    if (!state.currentBook || !state.lib) return;
    const dlg = ensureStudioDialog("cozyBookmarkPickerDialog", "is-compact-modal");
    const book = state.lib.books[state.currentBook.id];
    const existing = (book?.bookmarks || []).find((m) => m.page === pageNum);
    if (existing?.design) state.draftBmDesign = { ...existing.design };

    const render = () => {
      const curBm = (state.lib.books[state.currentBook.id]?.bookmarks || []).find((m) => m.page === pageNum);
      dlg.innerHTML = `
        <div class="cozy-dlg-shell">
          <header class="cozy-dlg-head">
            <h1 class="cozy-dlg-title">Mẫu bookmark — Trang ${pageNum}</h1>
            <button type="button" class="cozy-dlg-close" data-dlg-close aria-label="Đóng">✕</button>
          </header>
          <div class="cozy-dlg-scroll">
            ${renderBookmarkDesignerHtml(
              state.draftBmDesign,
              curBm ? `Cập nhật trang ${pageNum}` : `Kẹp vào trang ${pageNum}`,
              pageNum,
              state.currentBook.id
            )}
            ${
              curBm
                ? `<div style="margin-top:10px;text-align:right;">
                     <button type="button" class="cozy-act-btn is-danger" id="bmPickerRemoveBtn">Gỡ khỏi trang ${pageNum}</button>
                   </div>`
                : ""
            }
          </div>
        </div>
      `;
      $$("[data-dlg-close]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
      bindBookmarkDesignerEvents(
        dlg,
        () => state.draftBmDesign,
        (next) => {
          state.draftBmDesign = next;
          render();
        },
        () => {
          toggleBookmarkForPage(pageNum, state.draftBmDesign);
          dlg.close();
        }
      );
      $("#bmPickerRemoveBtn", dlg)?.addEventListener("click", () => {
        toggleBookmarkForPage(pageNum);
        dlg.close();
      });
    };

    render();
    if (!dlg.open) dlg.showModal();
  }

  function renderDrawerList() {
    if (state.drawerTab !== "bookmarks") state.drawerTab = "notes";
    const bms = getActiveBookBookmarks();
    const notes = getActiveBookNotes();
    if ($("#brDrawerNoteCount")) $("#brDrawerNoteCount").textContent = notes.length;
    if ($("#brDrawerBmCount")) $("#brDrawerBmCount").textContent = bms.length;
    $$("[data-br-drawer-tab]").forEach((b) =>
      b.classList.toggle("active", b.dataset.brDrawerTab === state.drawerTab)
    );
    const list = $("#brDrawerList");
    if (!list) return;

    if (state.drawerTab === "notes") {
      if (notes.length === 0) {
        list.innerHTML = `<div style="opacity:0.7;font-size:13px;text-align:center;padding:24px 8px;">Chưa có ghi chú nào.</div>`;
        return;
      }
      list.innerHTML = notes
        .map(
          (n) => `
        <div class="br-drawer-item" data-jump-page="${n.page}">
          <div class="br-drawer-item-head">
            <span>Trang ${n.page}</span>
            <button type="button" class="br-drawer-del" data-del-drawer-note="${esc(n.id)}" title="Xoá ghi chú">✕</button>
          </div>
          ${n.quotedText ? `<div class="br-drawer-item-quote">“${esc(n.quotedText)}”</div>` : ""}
          <div class="br-drawer-item-note">${esc(n.explanation)}</div>
        </div>`
        )
        .join("");
    } else {
      if (bms.length === 0) {
        list.innerHTML = `<div style="opacity:0.7;font-size:13px;text-align:center;padding:24px 8px;">Chưa có trang nào được đánh dấu.</div>`;
        return;
      }
      const A = art();
      list.innerHTML = bms
        .map(
          (m) => `
        <div class="br-drawer-item" data-jump-page="${m.page}">
          <div class="br-drawer-item-head">
            <span style="display:inline-flex;align-items:center;gap:6px;">
              ${A ? A.renderBookmarkGraphicHtml(m.design, "shelf-peek") : ""}
              ${esc(m.label || `Trang ${m.page}`)}
            </span>
            <button type="button" class="br-drawer-del" data-del-drawer-bm="${esc(m.id)}" title="Xoá bookmark">✕</button>
          </div>
        </div>`
        )
        .join("");
    }
  }

  /* ==================== QUOTE & HIGHLIGHT NOTE MODAL ==================== */
  async function openQuoteNoteModal(defaultTab) {
    if (!state.currentBook) return;
    state.qnTab = defaultTab || "quote";
    state.selStart = -1;
    state.selEnd = -1;

    const modal = $("#quoteNoteModal");
    if (!modal) return;
    if (!modal.open) modal.showModal();

    $$(".qn-tab").forEach((t) => t.classList.toggle("active", t.dataset.qnTab === state.qnTab));
    $("#qnQuotePane").style.display = state.qnTab === "quote" ? "flex" : "none";
    $("#qnNotePane").style.display = state.qnTab === "note" ? "flex" : "none";

    $("#qnPageBadge").textContent = `TRANG ${state.currentPage}`;
    $("#qnCardBook").textContent = state.currentBook.title;
    $("#qnCardPage").textContent = `trang ${state.currentPage}`;
    $("#qnTextInput").value = "";
    $("#qnNoteExplain").value = "";
    updateQuoteCardPreview();

    const box = $("#qnSentenceList");
    box.textContent = "Đang trích xuất văn bản từ trang...";
    try {
      let raw = "";
      if (state.pdfDoc) {
        const page = await state.pdfDoc.getPage(state.currentPage);
        const tc = await page.getTextContent();
        raw = tc.items.map((it) => it.str).join(" ").replace(/\s+/g, " ").trim();
      } else {
        const samples = state.currentBook.samplePages || [];
        const cur = samples[Math.min(state.currentPage - 1, Math.max(0, samples.length - 1))];
        raw = (cur?.paragraphs || []).join(" ");
      }
      const parts = raw ? raw.split(/(?<=[.!?…])\s+/).filter((s) => s.trim().length > 0) : [];
      state.sentences = parts;
      if (!parts.length) {
        box.innerHTML = `<span style="opacity:0.7;">Trang này không có lớp văn bản. Bạn có thể tự gõ nội dung vào ô bên dưới.</span>`;
      } else {
        box.innerHTML = parts
          .map((s, idx) => `<span class="qn-sentence-chip" data-sent-idx="${idx}">${esc(s)} </span>`)
          .join("");
      }
    } catch (e) {
      box.textContent = "Không đọc được lớp văn bản của trang này.";
    }
  }

  function handleSentenceClick(idx) {
    if (state.selStart === -1 || (state.selStart !== -1 && state.selEnd !== -1)) {
      state.selStart = idx;
      state.selEnd = -1;
    } else {
      state.selEnd = idx;
    }
    const a = state.selEnd === -1 ? state.selStart : Math.min(state.selStart, state.selEnd);
    const b = state.selEnd === -1 ? state.selStart : Math.max(state.selStart, state.selEnd);
    $$(".qn-sentence-chip").forEach((el) => {
      const i = Number(el.dataset.sentIdx);
      el.classList.toggle("selected", i >= a && i <= b);
    });
    $("#qnTextInput").value = state.sentences.slice(a, b + 1).join(" ").trim();
    updateQuoteCardPreview();
  }

  function updateQuoteCardPreview() {
    const txt = ($("#qnTextInput")?.value || "").trim();
    const countEl = $("#qnCharCount");
    if (countEl) {
      countEl.textContent = `${txt.length}/280 ký tự`;
      countEl.style.color = txt.length > 280 ? "var(--danger, #ae4c3f)" : "";
    }
    const cardText = $("#qnCardText");
    if (cardText) cardText.textContent = txt || "Chạm vào một câu bên trái để tạo thẻ trích dẫn.";
    const showAuthor = $("#qnShowAuthorCheck")?.checked;
    const authorName = (window.session && window.session.displayName) || "Thành viên RE:SEARCH";
    const authorEl = $("#qnCardAuthor");
    if (authorEl) authorEl.textContent = showAuthor ? `Trích bởi ${authorName}` : "RE:SEARCH Reader";
  }

  function downloadQuoteCardPng() {
    const txt = ($("#qnTextInput")?.value || "").trim();
    if (!txt) return notify("Hãy chọn hoặc nhập câu trích trước.");
    const themeMap = {
      ivory: { bg: "#f6eedb", fg: "#1f2937", accent: "#c58536" },
      night: { bg: "#14221d", fg: "#f4f1e8", accent: "#34d399" },
      sage: { bg: "#e1ede3", fg: "#123d30", accent: "#246247" },
      sunset: { bg: "#f9e6df", fg: "#431c15", accent: "#c58536" }
    };
    const t = themeMap[state.qnTheme] || themeMap.ivory;
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1120;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = t.accent;
    ctx.font = "bold 96px Georgia, serif";
    ctx.fillText("❝", 72, 150);
    ctx.fillStyle = t.fg;
    ctx.font = "italic 34px Georgia, serif";
    const words = txt.split(/\s+/);
    let line = "";
    let y = 230;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 756) {
        ctx.fillText(line, 72, y);
        line = w;
        y += 50;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 72, y);
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(72, 950);
    ctx.lineTo(828, 950);
    ctx.stroke();
    ctx.fillStyle = t.fg;
    ctx.font = "bold 26px Inter, system-ui, sans-serif";
    ctx.fillText((state.currentBook?.title || "").slice(0, 48), 72, 995);
    ctx.font = "22px Inter, system-ui, sans-serif";
    ctx.fillText(`Trang ${state.currentPage} · RE:SEARCH`, 72, 1035);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `trich-dan-trang-${state.currentPage}.png`;
    a.click();
  }

  async function saveQuoteToNotebook() {
    const txt = ($("#qnTextInput")?.value || "").trim();
    if (!txt || !state.currentBook) return notify("Hãy chọn hoặc nhập câu trích.");
    const quote = {
      id: uid("qt"),
      bookId: state.currentBook.id,
      bookTitle: state.currentBook.title,
      page: state.currentPage,
      text: txt,
      theme: state.qnTheme,
      createdAt: Date.now()
    };
    await idbPut("quotes", quote);
    state.quotes.unshift(quote);
    renderPersonalLibrary();
    notify("Đã lưu câu trích vào Sổ tay!");
  }

  async function saveStudyNote() {
    if (!state.currentBook) return;
    const quotedText = ($("#qnTextInput")?.value || "").trim();
    const explanation = ($("#qnNoteExplain")?.value || "").trim();
    if (!explanation && !quotedText) return notify("Hãy chọn đoạn văn bản hoặc nhập ghi chú giải thích.");
    const note = {
      id: uid("nt"),
      bookId: state.currentBook.id,
      bookTitle: state.currentBook.title,
      page: state.currentPage,
      quotedText,
      explanation: explanation || "(Đã đánh dấu đoạn quan trọng)",
      color: state.qnHlColor,
      createdAt: Date.now()
    };
    await idbPut("notes", note);
    state.notes.unshift(note);
    updateBookmarkUI();
    renderDrawerList();
    renderPersonalLibrary();
    $("#quoteNoteModal")?.close();
    notify(`Đã lưu ghi chú cho trang ${state.currentPage}.`);
  }

  function shareQuoteToForum() {
    const txt = ($("#qnTextInput")?.value || "").trim();
    const noteText = ($("#qnNoteExplain")?.value || "").trim();
    if (!txt && !noteText) return notify("Hãy chọn hoặc nhập nội dung trích dẫn trước khi chia sẻ.");
    const bookTitle = state.currentBook?.title || "Tài liệu";
    const pageNum = state.currentPage || 1;
    stopReaderAmbientAndTimer();
    $("#quoteNoteModal")?.close();
    $("#bookReaderModal")?.close();
    if (typeof window.go === "function") window.go("forum");
    setTimeout(() => {
      if (typeof window.openQuestion === "function") window.openQuestion();
      const titleInput = $("#questionTitle");
      if (titleInput) {
        const draftTitle = `Trích dẫn từ "${bookTitle}" (trang ${pageNum})`;
        titleInput.value = draftTitle.length >= 12 ? draftTitle : `${draftTitle} — Chia sẻ từ Thư viện của tôi`;
      }
      if (window.RE_FORUM_SHARE_QUOTE) {
        window.RE_FORUM_SHARE_QUOTE(txt, noteText, bookTitle, pageNum);
      }
    }, 180);
  }

  let activeTurn = null;
  async function stepPage(delta) {
    if (!state.currentBook) return;
    const isPdf = Boolean(state.pdfDoc);
    const spread = isPdf && getEffectiveMode() === "spread";
    if (spread && activeTurn?.token === state.renderToken) {
      activeTurn.pending = delta;
      return;
    }
    const step = spread ? delta * 2 : delta;
    const next = Math.max(1, Math.min(state.totalPages, state.currentPage + step));
    if (next !== state.currentPage) {
      state.currentPage = next;
      if (!spread) return renderReader(delta);
      const turn = { token: state.renderToken + 1, pending: 0 };
      activeTurn = turn;
      try {
        await renderReader(delta);
      } finally {
        if (activeTurn === turn) activeTurn = null;
      }
      if (turn.pending && turn.token === state.renderToken && $("#bookReaderModal")?.open) {
        await stepPage(turn.pending);
      }
    }
  }

  function stopReaderAmbientAndTimer() {
    art()?.audio.stopAmbient();
    state.ambient = "off";
    if (focusTimerInterval) {
      clearInterval(focusTimerInterval);
      focusTimerInterval = null;
    }
    state.timerRunning = false;
    $("#brFocusTimerBtn")?.classList.remove("active");
    renderPersonalLibrary();
  }

  /* ==================== GLOBAL EVENT DELEGATION ==================== */
  function bindEvents() {
    const shelfApp = $("#cozyLibraryApp");
    if (shelfApp) {
      shelfApp.addEventListener("pointerdown", handleShelfPointerDown);
      shelfApp.addEventListener("dblclick", (e) => {
        const bookEl = e.target.closest('[data-cozy-item="book"]');
        if (bookEl && bookEl.dataset.bookId) {
          e.preventDefault();
          closeRadialMenu();
          openBook(bookEl.dataset.bookId);
        }
      });

      // Desktop file drag-and-drop directly onto bookshelf
      shelfApp.addEventListener("dragover", (e) => {
        if (e.dataTransfer?.types?.includes("Files")) {
          e.preventDefault();
          $("#cozyStageShell")?.classList.add("is-file-dropover");
        }
      });
      shelfApp.addEventListener("dragleave", (e) => {
        if (!shelfApp.contains(e.relatedTarget)) {
          $("#cozyStageShell")?.classList.remove("is-file-dropover");
        }
      });
      shelfApp.addEventListener("drop", (e) => {
        if (e.dataTransfer?.files?.length) {
          e.preventDefault();
          $("#cozyStageShell")?.classList.remove("is-file-dropover");
          const shelfEl = e.target.closest("[data-cozy-shelf-id]");
          quickImportPdfFiles(e.dataTransfer.files, shelfEl?.dataset.cozyShelfId);
        }
      });
    }

    $("#shelfPdfInput")?.addEventListener("change", (e) => {
      if (e.target.files?.length) quickImportPdfFiles(e.target.files);
      e.target.value = "";
    });

    document.addEventListener("click", (e) => {
      if (Date.now() < suppressClickUntil) return;

      // Click or keyboard Enter/Space on a shelf Book or Accessory toggles its Radial Action Ring
      const shelfItemEl = e.target.closest("[data-cozy-item]");
      if (shelfItemEl && $("#cozyLibraryApp")?.contains(shelfItemEl)) {
        const kind = shelfItemEl.dataset.cozyItem;
        const id = kind === "book" ? shelfItemEl.dataset.bookId : shelfItemEl.dataset.accessoryId;
        if (id) {
          if (state.radial && state.radial.kind === kind && state.radial.id === id) {
            closeRadialMenu();
          } else {
            openRadialMenuForTarget(kind, id, shelfItemEl);
          }
          return;
        }
      }

      // Dismiss radial menu when clicking outside radial hub and outside shelf items
      if (state.radial && !e.target.closest("#cozyRadialOverlay")) {
        closeRadialMenu();
      }

      // Filter pills
      const filterBtn = e.target.closest("[data-cozy-filter]");
      if (filterBtn) {
        state.filterTab = filterBtn.dataset.cozyFilter;
        closeRadialMenu();
        renderPersonalLibrary();
        return;
      }

      // Top & Shelf Tier actions
      const actBtn = e.target.closest("[data-cozy-action]");
      if (actBtn && state.lib) {
        const act = actBtn.dataset.cozyAction;
        if (act === "toggle-tier-tools") {
          actBtn.setAttribute("aria-expanded", String(actBtn.getAttribute("aria-expanded") !== "true"));
          return;
        }
        if (act === "open-add-book") {
          const targetSid = actBtn.dataset.shelfId || state.lib.shelves[0]?.id;
          const sh = state.lib.shelves.find((s) => s.id === targetSid);
          if (sh && sh.items.length >= MAX_SHELF_CAPACITY) {
            notify(`Tầng kệ đã đạt tối đa ${MAX_SHELF_CAPACITY} mục.`);
            return;
          }
          openBookStudioModal("add", null, targetSid);
        } else if (act === "toggle-filter-bar") {
          state.filterBarOpen = !state.filterBarOpen;
          renderPersonalLibrary();
        } else if (act === "open-decor") {
          openDecorStudioModal(actBtn.dataset.tab || "backdrop");
        } else if (act === "tier-wood") {
          openShelfWoodModal(actBtn.dataset.shelfId);
        } else if (act === "tier-trim") {
          openShelfTrimModal(actBtn.dataset.shelfId);
        } else if (act === "tier-accessories") {
          openShelfAccessoriesModal(actBtn.dataset.shelfId);
        } else if (act === "toggle-badge-color") {
          const sid = actBtn.dataset.shelfId;
          state.badgeColorPickerShelfId = state.badgeColorPickerShelfId === sid ? null : sid;
          renderPersonalLibrary();
        } else if (act === "open-hub") {
          openHubModal(actBtn.dataset.tab || "stats");
        } else if (act === "continue-latest") {
          openBook(actBtn.dataset.continueBookId);
        } else if (act === "reset-filter") {
          state.filterTab = "all";
          state.searchQuery = "";
          renderPersonalLibrary();
        } else if (act === "rename-library") {
          if (actBtn.querySelector("input")) return;
          const cur = state.lib.libraryName || getDefaultLibraryName();
          const inp = document.createElement("input");
          inp.type = "text";
          inp.className = "cozy-inline-title-input";
          inp.value = cur;
          inp.maxLength = 64;
          actBtn.textContent = "";
          actBtn.appendChild(inp);
          inp.focus();
          inp.select();
          const commit = () => {
            const val = inp.value.trim();
            state.lib.libraryName = val || getDefaultLibraryName();
            persistLibraryDebounced();
            renderPersonalLibrary();
          };
          inp.addEventListener("blur", commit);
          inp.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter") { ev.preventDefault(); inp.blur(); }
            if (ev.key === "Escape") { inp.value = cur; inp.blur(); }
          });
        } else if (act === "add-shelf-tier") {
          const newId = uid("shelf");
          const idx = state.lib.shelves.length;
          const col = window.hbCollectionState?.();
          const maxAllowed = Number(col?.maxShelvesAllowed || 1);
          if (idx >= maxAllowed) {
            if (maxAllowed < 5) {
              const lvls = col?.freeShelfLevels || [16, 28, 45, 65];
              const nextLv = lvls[maxAllowed - 1] || 65;
              notify(`Tầng kệ ${idx + 1} mở khóa miễn phí ở cấp ${nextLv}.`);
            } else {
              notify("Cần mua thêm tầng kệ (500 RP) tại Cửa hàng.");
              window.hbOpenShopModal?.("tiers");
            }
            return;
          }
          state.lib.shelves.push({
            id: newId,
            name: `Tầng kệ ${idx + 1}`,
            badgeColor: BADGE_COLORS[idx % BADGE_COLORS.length],
            woodFinish: state.lib.woodFinish,
            trimDecor: "none",
            items: []
          });
          persistLibraryDebounced();
          renderPersonalLibrary();
          notify("Đã thêm tầng kệ mới.");
        } else if (act === "rename-tier") {
          if (actBtn.querySelector("input")) return;
          const sid = actBtn.dataset.shelfId;
          const sh = state.lib.shelves.find((s) => s.id === sid);
          if (sh) {
            const cur = sh.name;
            const inp = document.createElement("input");
            inp.type = "text";
            inp.className = "cozy-inline-title-input is-tier";
            inp.value = cur;
            inp.maxLength = 48;
            actBtn.textContent = "";
            actBtn.appendChild(inp);
            inp.focus();
            inp.select();
            const commit = () => {
              const val = inp.value.trim();
              if (val) sh.name = val;
              persistLibraryDebounced();
              renderPersonalLibrary();
            };
            inp.addEventListener("blur", commit);
            inp.addEventListener("keydown", (ev) => {
              if (ev.key === "Enter") { ev.preventDefault(); inp.blur(); }
              if (ev.key === "Escape") { inp.value = cur; inp.blur(); }
            });
          }
        } else if (act === "delete-tier") {
          const sid = actBtn.dataset.shelfId;
          const sh = state.lib.shelves.find((s) => s.id === sid);
          if (sh && state.lib.shelves.length > 1) {
            if (sh.items.length > 0 && !confirm(`Xóa “${sh.name}” và chuyển mục sang tầng kệ đầu tiên?`)) return;
            commitLibraryMutation((draft) => {
              const target = draft.shelves.find((s) => s.id === sid);
              const remain = draft.shelves.filter((s) => s.id !== sid);
              if (target && remain.length) {
                remain[0].items = [...remain[0].items, ...target.items];
              }
              draft.shelves = remain;
            });
          }
        }
        return;
      }

      // Badge color swatch click
      const badgeSwatch = e.target.closest("[data-pick-badge-color]");
      if (badgeSwatch && state.lib) {
        const sid = badgeSwatch.dataset.shelfId;
        const color = badgeSwatch.dataset.pickBadgeColor;
        const sh = state.lib.shelves.find((s) => s.id === sid);
        if (sh) {
          sh.badgeColor = color;
          state.badgeColorPickerShelfId = null;
          persistLibraryDebounced();
          renderPersonalLibrary();
        }
        return;
      }

      // Dismiss badge color popover when clicking elsewhere
      if (state.badgeColorPickerShelfId && !e.target.closest(".cozy-tier-badge-wrap")) {
        state.badgeColorPickerShelfId = null;
        renderPersonalLibrary();
      }

      // Radial Ring Pose Selection
      const poseChip = e.target.closest("[data-radial-pose]");
      if (poseChip && state.radial?.kind === "book" && state.lib) {
        const bookId = state.radial.id;
        if (triggerStackLockFeedback(bookId)) return;
        const nextPose = poseChip.dataset.radialPose;
        closeRadialMenu();
        commitLibraryMutation((draft) => {
          const b = draft.books[bookId];
          if (!b) return;
          draft.books[bookId] = {
            ...b,
            pose: nextPose,
            stackId: nextPose === "stacked" ? uid("stk") : undefined
          };
        });
        return;
      }

      // Radial Ring Node Actions
      const radBtn = e.target.closest("[data-radial-act]");
      if (radBtn && state.radial && state.lib) {
        const act = radBtn.dataset.radialAct;
        const { kind, id } = state.radial;

        if (kind === "book") {
          const book = state.lib.books[id];
          if (!book) return closeRadialMenu();
          if (act === "radial-read") {
            closeRadialMenu();
            openBook(id);
          } else if (act === "radial-toggle-poses") {
            if (triggerStackLockFeedback(id)) return;
            state.radial.showPoseArc = !state.radial.showPoseArc;
            state.radial.confirmDelete = false;
            renderRadialOverlay();
          } else if (act === "radial-pose-back") {
            state.radial.showPoseArc = false;
            state.radial.confirmDelete = false;
            renderRadialOverlay();
          } else if (act === "radial-edit-studio") {
            openBookStudioModal("edit", book);
          } else if (act === "radial-detail") {
            openBookDetailModal(id);
          } else if (act === "radial-move-shelf") {
            if (triggerStackLockFeedback(id)) return;
            openMoveToShelfModal("book", id, state.radial.shelfId);
          } else if (act === "radial-fav") {
            book.favorite = !book.favorite;
            persistLibraryDebounced();
            renderRadialOverlay();
            renderPersonalLibrary();
          } else if (act === "radial-cycle-status") {
            const order = ["up-next", "reading", "finished"];
            const nextSt = order[(order.indexOf(book.status) + 1) % order.length];
            book.status = nextSt;
            if (nextSt === "finished") book.currentPage = book.totalPages;
            else if (nextSt === "up-next") book.currentPage = 0;
            else if (book.currentPage === 0) book.currentPage = 1;
            persistLibraryDebounced();
            renderPersonalLibrary();
          } else if (act === "radial-delete-ask") {
            if (triggerStackLockFeedback(id)) return;
            state.radial.confirmDelete = true;
            state.radial.showPoseArc = false;
            renderRadialOverlay();
          } else if (act === "radial-delete-confirm") {
            if (triggerStackLockFeedback(id)) return;
            closeRadialMenu();
            idbDelete("files", id).catch(() => {});
            idbDelete("books", id).catch(() => {});
            commitLibraryMutation((draft) => {
              delete draft.books[id];
              draft.shelves = draft.shelves.map((s) => ({
                ...s,
                items: s.items.filter((i) => !(i.kind === "book" && i.id === id))
              }));
            });
            notify(`Đã gỡ “${book.title}” khỏi kệ.`);
          }
        } else {
          const acc = state.lib.accessories[id];
          if (!acc) return closeRadialMenu();
          if (act === "acc-turn") {
            openAccessoryAngle(acc);
          } else if (act === "acc-spin") {
            const A = art();
            A.setGlobeAngle(acc,A.globeAngle(acc));
            acc.autoSpin = !A.globeSpins(acc);
            closeRadialMenu();
            persistLibraryDebounced();
            renderPersonalLibrary();
          } else if (act === "acc-flip") {
            acc.flipped = !acc.flipped;
            persistLibraryDebounced();
            renderPersonalLibrary();
          } else if (act === "acc-zone") {
            openClockZone(acc);
          } else if (act === "acc-next-shelf") {
            openMoveToShelfModal("accessory", id, state.radial.shelfId);
          } else if (act === "acc-open-catalog") {
            openShelfAccessoriesModal(state.radial.shelfId);
          } else if (act === "acc-remove") {
            closeRadialMenu();
            commitLibraryMutation((draft) => {
              delete draft.accessories[id];
              draft.shelves = draft.shelves.map((s) => ({
                ...s,
                items: s.items.filter((i) => !(i.kind === "accessory" && i.id === id))
              }));
            });
            notify(`Đã cất “${acc.label}” khỏi kệ.`);
          }
        }
        return;
      }

      // Reader & Quote/Note modal click delegations
      const sentChip = e.target.closest("[data-sent-idx]");
      if (sentChip) {
        handleSentenceClick(Number(sentChip.dataset.sentIdx));
        return;
      }

      const delDrawerNote = e.target.closest("[data-del-drawer-note]");
      if (delDrawerNote) {
        e.stopPropagation();
        const id = delDrawerNote.dataset.delDrawerNote;
        idbDelete("notes", id).then(() => {
          state.notes = state.notes.filter((n) => n.id !== id);
          updateBookmarkUI();
          renderDrawerList();
          renderPersonalLibrary();
        });
        return;
      }

      const delDrawerBm = e.target.closest("[data-del-drawer-bm]");
      if (delDrawerBm && state.currentBook && state.lib) {
        e.stopPropagation();
        const bmId = delDrawerBm.dataset.delDrawerBm;
        const bk = state.lib.books[state.currentBook.id];
        if (bk) {
          bk.bookmarks = (bk.bookmarks || []).filter((m) => m.id !== bmId);
          state.currentBook = bk;
          persistLibraryDebounced();
          updateBookmarkUI();
          renderDrawerList();
          if (!state.pdfDoc) renderLiteraryTextView();
          renderPersonalLibrary();
        }
        return;
      }

      const jumpPageItem = e.target.closest(".br-drawer-item[data-jump-page]");
      if (jumpPageItem) {
        state.currentPage = Number(jumpPageItem.dataset.jumpPage) || 1;
        renderReader();
      }
    });

    // Reader controls
    $("#brCloseBtn")?.addEventListener("click", () => {
      stopReaderAmbientAndTimer();
      $("#bookReaderModal")?.close();
    });
    $("#bookReaderModal")?.addEventListener("close", stopReaderAmbientAndTimer);

    $("#brPrevBtn")?.addEventListener("click", () => stepPage(-1));
    $("#brNextBtn")?.addEventListener("click", () => stepPage(1));
    $("#brSpreadPrev")?.addEventListener("click", () => stepPage(-1));
    $("#brSpreadNext")?.addEventListener("click", () => stepPage(1));
    $("#brPageInput")?.addEventListener("change", (e) => {
      state.currentPage = Math.max(1, Math.min(state.totalPages, Number(e.target.value) || 1));
      renderReader();
    });
    $("#brZoomInBtn")?.addEventListener("click", () => {
      state.zoom = Math.min(2.2, Number((state.zoom + 0.15).toFixed(2)));
      renderReader();
    });
    $("#brZoomOutBtn")?.addEventListener("click", () => {
      state.zoom = Math.max(0.6, Number((state.zoom - 0.15).toFixed(2)));
      renderReader();
    });
    $("#brFontUpBtn")?.addEventListener("click", () => {
      state.fontSize = Math.min(26, state.fontSize + 2);
      updateProgressUI();
      renderLiteraryTextView();
    });
    $("#brFontDownBtn")?.addEventListener("click", () => {
      state.fontSize = Math.max(14, state.fontSize - 2);
      updateProgressUI();
      renderLiteraryTextView();
    });

    $$("[data-br-mode]").forEach((btn) =>
      btn.addEventListener("click", () => {
        if (isMobileViewport()) return;
        state.mode = btn.dataset.brMode;
        localStorage.setItem("re_br_mode", state.mode);
        renderReader();
      })
    );
    $$("[data-br-paper]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.paper = btn.dataset.brPaper;
        localStorage.setItem("re_br_paper", state.paper);
        renderReader();
      })
    );

    // Focus Reading Timer inside Reader
    $("#brFocusTimerBtn")?.addEventListener("click", () => {
      state.timerRunning = !state.timerRunning;
      $("#brFocusTimerBtn")?.classList.toggle("active", state.timerRunning);
      if (state.timerRunning) {
        focusTimerInterval = setInterval(() => {
          state.elapsedSeconds += 1;
          const mm = String(Math.floor(state.elapsedSeconds / 60)).padStart(2, "0");
          const ss = String(state.elapsedSeconds % 60).padStart(2, "0");
          if ($("#brFocusTimerVal")) $("#brFocusTimerVal").textContent = `${mm}:${ss}`;
          if (state.elapsedSeconds > 0 && state.elapsedSeconds % 60 === 0 && state.lib) {
            state.lib.readingMinutes = (state.lib.readingMinutes || 0) + 1;
            persistLibraryDebounced();
          }
        }, 1000);
      } else if (focusTimerInterval) {
        clearInterval(focusTimerInterval);
        focusTimerInterval = null;
      }
    });

    $("#brBookmarkBtn")?.addEventListener("click", () => openBookmarkPickerModal(state.currentPage));
    $("#brQuoteBtn")?.addEventListener("click", () => openQuoteNoteModal("quote"));
    $("#brNoteBtn")?.addEventListener("click", () => openQuoteNoteModal("note"));

    $("#brDrawerToggleBtn")?.addEventListener("click", () => {
      state.drawerOpen = !state.drawerOpen;
      const drawer = $("#brSideDrawer");
      if (drawer) drawer.style.display = state.drawerOpen ? "flex" : "none";
      if (state.drawerOpen) renderDrawerList();
    });
    $("#brDrawerCloseBtn")?.addEventListener("click", () => {
      state.drawerOpen = false;
      const drawer = $("#brSideDrawer");
      if (drawer) drawer.style.display = "none";
    });
    $$("[data-br-drawer-tab]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.drawerTab = btn.dataset.brDrawerTab;
        $$("[data-br-drawer-tab]").forEach((b) =>
          b.classList.toggle("active", b.dataset.brDrawerTab === state.drawerTab)
        );
        renderDrawerList();
      })
    );

    // Quote & Note modal
    $("#qnCloseBtn")?.addEventListener("click", () => $("#quoteNoteModal")?.close());
    $$("[data-qn-tab]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.qnTab = btn.dataset.qnTab;
        $$("[data-qn-tab]").forEach((b) => b.classList.toggle("active", b.dataset.qnTab === state.qnTab));
        $("#qnQuotePane").style.display = state.qnTab === "quote" ? "flex" : "none";
        $("#qnNotePane").style.display = state.qnTab === "note" ? "flex" : "none";
      })
    );
    $$("[data-qn-theme]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.qnTheme = btn.dataset.qnTheme;
        $$("[data-qn-theme]").forEach((b) => b.classList.toggle("active", b.dataset.qnTheme === state.qnTheme));
        const card = $("#qnQuoteCard");
        if (card) card.dataset.cardTheme = state.qnTheme;
      })
    );
    $$("[data-hl-color]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.qnHlColor = btn.dataset.hlColor;
        $$("[data-hl-color]").forEach((b) => b.classList.toggle("active", b.dataset.hlColor === state.qnHlColor));
      })
    );
    $("#qnTextInput")?.addEventListener("input", updateQuoteCardPreview);
    $("#qnShowAuthorCheck")?.addEventListener("change", updateQuoteCardPreview);
    $("#qnSaveQuoteBtn")?.addEventListener("click", saveQuoteToNotebook);
    $("#qnDownloadImgBtn")?.addEventListener("click", downloadQuoteCardPng);
    $("#qnShareForumBtn")?.addEventListener("click", shareQuoteToForum);
    $("#qnSaveNoteBtn")?.addEventListener("click", saveStudyNote);

    // Global Escape & Reader Arrow Keys
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (state.drag) {
          cleanupDragState();
          notify("Đã hủy kéo thả.");
          return;
        }
        if (state.radial) {
          closeRadialMenu();
          return;
        }
      }
      const reader = $("#bookReaderModal");
      if (!reader || !reader.open) return;
      if ($("#quoteNoteModal")?.open) return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepPage(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepPage(1);
      }
    });

    window.addEventListener("resize", () => {
      if (state.radial) closeRadialMenu();
      if ($("#bookReaderModal")?.open) applyReaderThemeAndMode();
    });
  }

  /* ==================== INTERACTIVE STEP-BY-STEP SPOTLIGHT TOUR ==================== */
  const TOUR_STORAGE_KEY = "re_shelf_tour_done_v1";
  const TOUR_STEPS = [
    {
      selector: '#cozyLibraryApp [data-cozy-action="open-add-book"]',
      title: "Thêm sách",
      desc: "Chạm để thêm sách mới hoặc tải tệp PDF lên kệ."
    },
    {
      selector: '#cozyLibraryApp .cozy-book-item',
      title: "Vòng tròn chức năng",
      desc: "Chạm vào sách để mở vòng tròn thao tác. Kéo để xếp lại vị trí."
    },
    {
      selector: '#cozyLibraryApp .cozy-tier-badge',
      title: "Số thứ tự tầng",
      desc: "Bấm vào khung tròn số tầng để đổi màu nhận diện."
    },
    {
      selector: '#cozyLibraryApp .cozy-shelf-name',
      title: "Đổi tên tầng kệ",
      desc: "Chạm trực tiếp vào tên tầng kệ để sửa tên."
    },
    {
      selector: '#cozyLibraryApp .cozy-shelf-tools',
      title: "Tuỳ chỉnh từng tầng",
      desc: "Mỗi tầng chỉnh riêng chất liệu gỗ, trang trí và phụ kiện."
    },
    {
      selector: '#cozyLibraryApp [data-cozy-action="open-decor"]',
      title: "Trang trí kệ sách",
      desc: "Đổi phông nền phòng đọc và kiến trúc tủ sách."
    },
    {
      selector: '#cozyLibraryApp [data-cozy-action="open-hub"][data-tab="shelfie"]',
      title: "Shelfie",
      desc: "Xuất ảnh thiệp kệ sách cá nhân để chia sẻ."
    }
  ];

  let tourIndex = -1;
  let tourOverlayEl = null;

  function ensureTourOverlay() {
    if (tourOverlayEl) return tourOverlayEl;
    const el = document.createElement("div");
    el.id = "cozyTourOverlay";
    el.className = "cozy-tour-overlay";
    el.hidden = true;
    el.innerHTML = `
      <div class="cozy-tour-spotlight" id="cozyTourSpotlight"></div>
      <div class="cozy-tour-bubble" id="cozyTourBubble" role="dialog" aria-modal="true" aria-labelledby="cozyTourTitle">
        <span class="cozy-tour-arrow" id="cozyTourArrow" aria-hidden="true"></span>
        <div class="cozy-tour-head">
          <span class="cozy-tour-step" id="cozyTourStep">1 / ${TOUR_STEPS.length}</span>
          <button type="button" class="cozy-tour-skip" id="cozyTourSkipBtn">Bỏ qua</button>
        </div>
        <h3 class="cozy-tour-title" id="cozyTourTitle"></h3>
        <p class="cozy-tour-desc" id="cozyTourDesc"></p>
        <div class="cozy-tour-actions">
          <button type="button" class="cozy-tour-btn is-ghost" id="cozyTourPrevBtn">Quay lại</button>
          <button type="button" class="cozy-tour-btn is-next" id="cozyTourNextBtn">Tiếp theo</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    tourOverlayEl = el;

    $("#cozyTourSkipBtn", el)?.addEventListener("click", () => endShelfTour(true));
    $("#cozyTourPrevBtn", el)?.addEventListener("click", () => showTourStep(tourIndex - 1));
    $("#cozyTourNextBtn", el)?.addEventListener("click", () => {
      if (tourIndex >= TOUR_STEPS.length - 1) endShelfTour(true);
      else showTourStep(tourIndex + 1);
    });
    return el;
  }

  function positionTourStep() {
    if (tourIndex < 0 || !tourOverlayEl || tourOverlayEl.hidden) return;
    const step = TOUR_STEPS[tourIndex];
    const target = step ? document.querySelector(step.selector) : null;
    const spot = $("#cozyTourSpotlight", tourOverlayEl);
    const bubble = $("#cozyTourBubble", tourOverlayEl);
    const arrow = $("#cozyTourArrow", tourOverlayEl);
    if (!spot || !bubble || !arrow) return;

    if (!target) {
      spot.style.width = "0px";
      spot.style.height = "0px";
      bubble.style.left = "50%";
      bubble.style.top = "50%";
      bubble.style.transform = "translate(-50%, -50%)";
      arrow.style.display = "none";
      return;
    }

    const r = target.getBoundingClientRect();
    const pad = 7;
    const sx = Math.max(4, r.left - pad);
    const sy = Math.max(4, r.top - pad);
    const sw = Math.min(window.innerWidth - 8, r.width + pad * 2);
    const sh = Math.min(window.innerHeight - 8, r.height + pad * 2);

    spot.style.left = `${sx}px`;
    spot.style.top = `${sy}px`;
    spot.style.width = `${sw}px`;
    spot.style.height = `${sh}px`;

    const bw = bubble.offsetWidth || 280;
    const bh = bubble.offsetHeight || 148;
    const margin = 14;
    const placeBelow = r.bottom + margin + bh < window.innerHeight - 12 || r.top < bh + margin + 12;
    const top = placeBelow ? Math.min(window.innerHeight - bh - 12, sy + sh + margin) : Math.max(12, sy - bh - margin);
    const idealLeft = sx + sw / 2 - bw / 2;
    const left = Math.max(12, Math.min(window.innerWidth - bw - 12, idealLeft));

    bubble.style.transform = "none";
    bubble.style.left = `${left}px`;
    bubble.style.top = `${top}px`;

    const arrowX = Math.max(20, Math.min(bw - 20, sx + sw / 2 - left));
    arrow.style.display = "block";
    arrow.style.left = `${arrowX}px`;
    arrow.classList.toggle("is-top", placeBelow);
    arrow.classList.toggle("is-bottom", !placeBelow);
  }

  function showTourStep(idx) {
    const clamped = Math.max(0, Math.min(TOUR_STEPS.length - 1, idx));
    tourIndex = clamped;
    const el = ensureTourOverlay();
    const step = TOUR_STEPS[clamped];
    const target = document.querySelector(step.selector);

    $("#cozyTourStep", el).textContent = `${clamped + 1} / ${TOUR_STEPS.length}`;
    $("#cozyTourTitle", el).textContent = step.title;
    $("#cozyTourDesc", el).textContent = step.desc;
    $("#cozyTourPrevBtn", el).disabled = clamped === 0;
    $("#cozyTourNextBtn", el).textContent = clamped >= TOUR_STEPS.length - 1 ? "Hoàn tất" : "Tiếp theo";

    el.hidden = false;
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    }
    requestAnimationFrame(positionTourStep);
    setTimeout(positionTourStep, 260);
  }

  let shelfTourOnFinish = null;

  function endShelfTour(markDone = true) {
    tourIndex = -1;
    if (tourOverlayEl) tourOverlayEl.hidden = true;
    if (markDone) {
      try { localStorage.setItem(TOUR_STORAGE_KEY, "1"); } catch (e) {}
    }
    if (typeof shelfTourOnFinish === "function") {
      const cb = shelfTourOnFinish;
      shelfTourOnFinish = null;
      setTimeout(() => { try { cb(); } catch (e) {} }, 120);
    }
  }

  function startShelfTour(force = false, onFinish = null) {
    if (!force) {
      if (window.__rsSuppressAutoShelfTour) return;
      try {
        if (localStorage.getItem(TOUR_STORAGE_KEY) === "1") return;
      } catch (e) {}
    }
    shelfTourOnFinish = typeof onFinish === "function" ? onFinish : null;
    // Switch to Thư viện của tôi if currently viewing Kho tài liệu
    const shelfView = $("#personalShelfView");
    if (!shelfView || shelfView.style.display === "none") {
      $("#libraryPillarShelfBtn")?.click();
    }
    closeRadialMenu();
    setTimeout(() => {
      if ($("#cozyLibraryApp .cozy-topbar")) showTourStep(0);
    }, 180);
  }

  function init() {
    bindEvents();
    hydrateAllData();

    $("#roomSettingsBtn")?.addEventListener("click", openRoomSettings);
    $("#libraryGuideBtn")?.addEventListener("click", () => startShelfTour(true));
    $("#libraryPillarShelfBtn")?.addEventListener("click", () => {
      setTimeout(() => startShelfTour(false), 380);
    });
    window.addEventListener("resize", positionTourStep);
    window.addEventListener("scroll", positionTourStep, { passive: true });
    document.addEventListener("keydown", (e) => {
      if (tourIndex < 0) return;
      if (e.key === "Escape") endShelfTour(true);
      else if (e.key === "ArrowRight") showTourStep(tourIndex + 1);
      else if (e.key === "ArrowLeft" && tourIndex > 0) showTourStep(tourIndex - 1);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.REBookReader = {
    shelfLayout: { getBookDimensions, computePairGapAdjustment, gap: SHELF_ROW_GAP },
    refreshShelf: () => {
      if (!state.hydrated) return hydrateAllData();
      renderPersonalLibrary();
    },
    startTour: (onFinish) => startShelfTour(true, onFinish),
    async listShareableTitles() {
      if (state.lib && state.lib.books) {
        return [
          ...new Set(
            Object.values(state.lib.books)
              .map((b) => b.title)
              .filter((t) => typeof t === "string" && t.trim())
          )
        ];
      }
      const books = await idbGetAll("books");
      return [...new Set(books.map((b) => b.title).filter((t) => typeof t === "string" && t.trim()))];
    },
    openBook,
    getState: () => state.lib
  };
})();
