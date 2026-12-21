/* RE:SEARCH — Local PDF Shelf, Book Reader, Draggable Bookmark, Quote Card & Study Notes */
(function () {
  "use strict";

  const DB_NAME = "research_local_shelf";
  const DB_VERSION = 1;
  const PDFJS_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.8.69/pdf.min.mjs";
  const PDFJS_WORKER_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.8.69/pdf.worker.min.mjs";

  let dbPromise = null;
  let pdfjsPromise = null;
  let pendingCustomizeQueue = [];
  let activePendingBook = null;

  window.rsBookPage = () => state.currentBook && state.pdfDoc && $("#bookReaderModal")?.open
    ? {book:state.currentBook.id,page:state.currentPage,pages:state.totalPages,spread:getEffectiveMode()==="spread"} : null;
  const state = {
    books: [],
    bookmarks: [],
    notes: [],
    quotes: [],
    activeSubtab: "books",
    currentBook: null,
    pdfDoc: null,
    currentPage: 1,
    totalPages: 0,
    zoom: 1,
    mode: localStorage.getItem("re_br_mode") || "spread",
    paper: localStorage.getItem("re_br_paper") || "ivory",
    bookmarkStyleId: localStorage.getItem("re_br_bm_style") || "classic-emerald",
    drawerOpen: false,
    drawerTab: "notes",
    qnTab: "quote",
    qnTheme: "ivory",
    qnHlColor: "amber",
    sentences: [],
    selStart: -1,
    selEnd: -1,
    renderToken: 0,
    scrollObserver: null
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function notify(msg) {
    if (typeof window.toast === "function") window.toast(msg);
    else console.log("[BookReader]", msg);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isMobileViewport() {
    return window.innerWidth <= 860;
  }

  function getEffectiveMode() {
    return isMobileViewport() ? "scroll" : state.mode;
  }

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
      } catch (e) { }
      lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
      return lib;
    });
    return pdfjsPromise;
  }

  function formatSize(bytes) {
    if (!bytes) return "";
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  async function refreshShelfData() {
    const [books, bookmarks, notes, quotes] = await Promise.all([
      idbGetAll("books"),
      idbGetAll("bookmarks"),
      idbGetAll("notes"),
      idbGetAll("quotes")
    ]);
    state.books = books.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    state.bookmarks = bookmarks.sort((a, b) => a.page - b.page);
    state.notes = notes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    state.quotes = quotes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    renderShelf();
  }

  function renderShelf() {
    const bookCountEl = $("#shelfBookCount");
    const quoteCountEl = $("#shelfQuoteCount");
    const noteCountEl = $("#shelfNoteCount");
    if (bookCountEl) bookCountEl.textContent = state.books.length;
    if (quoteCountEl) quoteCountEl.textContent = state.quotes.length;
    if (noteCountEl) noteCountEl.textContent = state.notes.length;

    const continueBar = $("#shelfContinueBar");
    if (continueBar) {
      const latest = state.books[0];
      if (latest) {
        const pct = latest.totalPages ? Math.round((latest.currentPage / latest.totalPages) * 100) : 0;
        continueBar.style.display = "flex";
        continueBar.innerHTML = `
          <div>
            <strong>Đang đọc dở:</strong> ${escapeHtml(latest.title)}
            <span style="color:var(--muted); margin-left:6px;">Trang ${latest.currentPage || 1}/${latest.totalPages || "?"} (${pct}%)</span>
          </div>
          <button type="button" class="button button-primary button-sm" data-open-book="${latest.id}">Đọc tiếp →</button>
        `;
      } else {
        continueBar.style.display = "none";
      }
    }

    const grid = $("#shelfBookGrid");
    if (grid) {
      if (state.books.length === 0) {
        grid.innerHTML = `
          <div class="shelf-empty-state">
            <p style="font-size:16px; font-weight:700; margin-bottom:6px;">Kệ sách của bạn đang trống</p>
            <p style="font-size:13px; margin:0;">Kéo thả file PDF vào đây hoặc bấm <strong>+ Thêm sách PDF</strong> để bắt đầu đọc dạng sách, đánh dấu bookmark và ghi chú học tập.</p>
          </div>
        `;
      } else {
        grid.innerHTML = state.books.map((b) => {
          const pct = b.totalPages ? Math.min(100, Math.round(((b.currentPage || 1) / b.totalPages) * 100)) : 0;
          const bmCount = state.bookmarks.filter((m) => m.bookId === b.id).length;
          const noteCount = state.notes.filter((n) => n.bookId === b.id).length;
          const theme = b.coverTheme || "emerald";
          const coverStyle = b.coverImage ? `style="background-image:url('${b.coverImage}')"` : "";
          const coverClass = b.coverImage ? "shelf-book-cover has-custom-cover" : "shelf-book-cover";
          return `
            <article class="shelf-book-card">
              <div class="${coverClass}" data-cover-theme="${escapeHtml(theme)}" ${coverStyle} data-open-book="${b.id}">
                <span class="shelf-book-cover-badge">PDF · ${formatSize(b.fileSize)}</span>
                <div class="shelf-book-cover-title">${escapeHtml(b.title)}</div>
              </div>
              <div class="shelf-book-body">
                <div class="shelf-book-meta">
                  <span>Trang ${b.currentPage || 1}/${b.totalPages || "?"}</span>
                  <span>${pct}%</span>
                </div>
                <div class="shelf-book-progress-bar"><span style="width:${pct}%"></span></div>
                <div class="shelf-book-meta">
                  <span>${bmCount} bookmark</span>
                  <span>${noteCount} ghi chú</span>
                </div>
                <div class="shelf-book-actions">
                  <button type="button" class="button button-primary button-sm" data-open-book="${b.id}">Đọc sách</button>
                  <button type="button" class="button button-outline button-sm" data-del-book="${b.id}" title="Xoá sách khỏi trình duyệt">✕</button>
                </div>
              </div>
            </article>
          `;
        }).join("");
      }
    }

    const quotesList = $("#shelfQuotesList");
    if (quotesList) {
      if (state.quotes.length === 0) {
        quotesList.innerHTML = `<div class="shelf-empty-state">Chưa có câu trích nào. Hãy mở một cuốn sách và dùng nút <strong>Trích câu</strong>.</div>`;
      } else {
        quotesList.innerHTML = state.quotes.map((q) => `
          <article class="shelf-entry-card">
            <div class="shelf-entry-quote">“${escapeHtml(q.text)}”</div>
            <div class="shelf-entry-foot">
              <span>${escapeHtml(q.bookTitle)} · Trang ${q.page}</span>
              <button type="button" class="button button-outline button-sm" data-del-quote="${q.id}">Xoá</button>
            </div>
          </article>
        `).join("");
      }
    }

    const notesList = $("#shelfNotesList");
    if (notesList) {
      if (state.notes.length === 0) {
        notesList.innerHTML = `<div class="shelf-empty-state">Chưa có ghi chú học tập nào. Hãy mở sách và chọn <strong>Ghi chú</strong> để highlight và giải thích nội dung.</div>`;
      } else {
        notesList.innerHTML = state.notes.map((n) => `
          <article class="shelf-entry-card">
            ${n.quotedText ? `<div class="shelf-entry-quote">“${escapeHtml(n.quotedText)}”</div>` : ""}
            <div class="shelf-entry-explain">${escapeHtml(n.explanation)}</div>
            <div class="shelf-entry-foot">
              <span>${escapeHtml(n.bookTitle || "Sách PDF")} · Trang ${n.page}</span>
              <div style="display:flex; gap:6px;">
                <button type="button" class="button button-outline button-sm" data-jump-book="${n.bookId}" data-jump-page="${n.page}">Mở trang</button>
                <button type="button" class="button button-outline button-sm" data-del-note="${n.id}">Xoá</button>
              </div>
            </div>
          </article>
        `).join("");
      }
    }
  }

  /* ==================== CUSTOMIZE COVER & TITLE BEFORE ADDING ==================== */
  async function addPdfFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    if (files.length === 0) {
      notify("Vui lòng chọn tệp định dạng PDF.");
      return;
    }
    notify("Đang đọc tệp PDF...");
    let pdfjs = null;
    try {
      pdfjs = await loadPdfJs();
    } catch (err) {
      notify("Không tải được thư viện đọc PDF. Kiểm tra kết nối mạng.");
      return;
    }

    for (const file of files) {
      try {
        const buf = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: buf }).promise;
        const numPages = doc.numPages;
        await doc.destroy();
        pendingCustomizeQueue.push({
          id: `book_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          file,
          title: file.name.replace(/\.pdf$/i, ""),
          fileSize: file.size,
          totalPages: numPages,
          coverTheme: "emerald",
          coverImage: ""
        });
      } catch (e) {
        console.error(e);
        notify(`Không thể đọc tệp "${file.name}".`);
      }
    }
    openNextCustomizeModal();
  }

  function openNextCustomizeModal() {
    if (activePendingBook || pendingCustomizeQueue.length === 0) return;
    activePendingBook = pendingCustomizeQueue.shift();
    const modal = $("#customizeBookModal");
    if (!modal) return;
    $("#cbTitleInput").value = activePendingBook.title;
    $("#cbPageBadge").textContent = `PDF · ${activePendingBook.totalPages} trang`;
    $("#cbPreviewTitle").textContent = activePendingBook.title;
    $("#cbClearCoverImgBtn").style.display = "none";
    updateCustomizePreview();
    if (!modal.open) modal.showModal();
    $("#cbTitleInput").focus();
  }

  function updateCustomizePreview() {
    if (!activePendingBook) return;
    const preview = $("#cbCoverPreview");
    const titleEl = $("#cbPreviewTitle");
    if (!preview || !titleEl) return;
    titleEl.textContent = $("#cbTitleInput").value.trim() || "Tên sách";
    preview.dataset.coverTheme = activePendingBook.coverTheme;
    if (activePendingBook.coverImage) {
      preview.classList.add("has-custom-cover");
      preview.style.backgroundImage = `url('${activePendingBook.coverImage}')`;
    } else {
      preview.classList.remove("has-custom-cover");
      preview.style.backgroundImage = "";
    }
    $$(".cb-swatch").forEach((s) => s.classList.toggle("active", s.dataset.cbTheme === activePendingBook.coverTheme));
  }

  async function confirmCustomizeBook() {
    if (!activePendingBook) return;
    const title = ($("#cbTitleInput").value || "").trim() || activePendingBook.title;
    const book = {
      id: activePendingBook.id,
      title,
      fileSize: activePendingBook.fileSize,
      totalPages: activePendingBook.totalPages,
      currentPage: 1,
      coverTheme: activePendingBook.coverTheme,
      coverImage: activePendingBook.coverImage || "",
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await idbPut("files", { id: book.id, blob: activePendingBook.file });
    await idbPut("books", book);
    activePendingBook = null;
    $("#customizeBookModal")?.close();
    await refreshShelfData();
    notify(`Đã đưa "${book.title}" lên Kệ sách.`);
    if (window.session && typeof window.requestAPI === "function") {
      window.requestAPI("/api/handbook/heartbeat", {
        method: "POST",
        body: JSON.stringify({ visibleSeconds: 0, action: "special_shelf_upload", refKey: book.id })
      }).then(() => {
        if (typeof window.loadHandbookState === "function") window.loadHandbookState(true);
      }).catch(() => {});
    }
    openNextCustomizeModal();
  }

  function cancelCustomizeBook() {
    activePendingBook = null;
    $("#customizeBookModal")?.close();
    openNextCustomizeModal();
  }

  async function deleteBook(bookId) {
    if (!confirm("Xoá cuốn sách này khỏi kệ sách trình duyệt?")) return;
    await idbDelete("books", bookId);
    await idbDelete("files", bookId);
    for (const bm of state.bookmarks.filter((m) => m.bookId === bookId)) {
      await idbDelete("bookmarks", bm.id);
    }
    for (const nt of state.notes.filter((n) => n.bookId === bookId)) {
      await idbDelete("notes", nt.id);
    }
    await refreshShelfData();
    notify("Đã xoá sách khỏi kệ.");
  }

  /* ==================== BOOK READER ==================== */
  async function openBook(bookId, targetPage) {
    const book = state.books.find((b) => b.id === bookId) || await idbGet("books", bookId);
    const fileRec = await idbGet("files", bookId);
    if (!book || !fileRec || !fileRec.blob) {
      notify("Không tìm thấy dữ liệu PDF của sách này trong trình duyệt.");
      return;
    }

    const dialog = $("#bookReaderModal");
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();

    state.currentBook = book;
    state.currentPage = Math.max(1, Math.min(targetPage || book.currentPage || 1, book.totalPages || 1));
    $("#brBookTitle").textContent = book.title;
    $("#brLoadingOverlay").style.display = "flex";
    applyReaderThemeAndMode();

    try {
      const pdfjs = await loadPdfJs();
      if (state.pdfDoc) {
        try { await state.pdfDoc.destroy(); } catch (e) { }
      }
      const buf = await fileRec.blob.arrayBuffer();
      state.pdfDoc = await pdfjs.getDocument({ data: buf }).promise;
      state.totalPages = state.pdfDoc.numPages;
      $("#brTotalPages").textContent = state.totalPages;
      $("#brPageInput").max = state.totalPages;

      await renderReader();
    } catch (err) {
      console.error(err);
      notify("Lỗi khi mở sách PDF.");
    } finally {
      $("#brLoadingOverlay").style.display = "none";
    }
  }

  function applyReaderThemeAndMode() {
    const shell = $(".br-shell");
    if (!shell) return;
    const effectiveMode = getEffectiveMode();
    shell.dataset.paper = state.paper;
    shell.dataset.mode = effectiveMode;
    $$(".br-paper-swatch").forEach((b) => b.classList.toggle("active", b.dataset.brPaper === state.paper));
    $$(".br-mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.brMode === effectiveMode));
    const spreadEl = $("#brSpreadView");
    const scrollEl = $("#brScrollView");
    if (spreadEl && scrollEl) {
      spreadEl.style.display = effectiveMode === "spread" ? "flex" : "none";
      scrollEl.style.display = effectiveMode === "scroll" ? "flex" : "none";
    }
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
        // Map white paper (255) -> #16181c (22,24,28), dark text (0) -> #f8fafc (248,250,252)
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

    // Double-buffering: render to offscreen canvas first to eliminate page-turn flicker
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
    const ctx = canvas.getContext("2d");
    ctx.drawImage(offscreen, 0, 0);
  }

  function triggerPageFlipSnapshot(flipDir) {
    const flipEl = $("#brFlipOverlay");
    const flipCanvas = $("#brFlipCanvas");
    const flipBackCanvas = $("#brFlipBackCanvas");
    if (!flipEl || !flipCanvas || !flipDir) return;
    const srcCanvas = flipDir > 0 ? $("#brCanvasRight") : $("#brCanvasLeft");
    if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return;

    flipCanvas.width = srcCanvas.width;
    flipCanvas.height = srcCanvas.height;
    flipCanvas.getContext("2d").drawImage(srcCanvas, 0, 0);

    if (flipBackCanvas) {
      flipBackCanvas.width = srcCanvas.width;
      flipBackCanvas.height = srcCanvas.height;
      const bCtx = flipBackCanvas.getContext("2d");
      bCtx.fillStyle = state.paper === "night" ? "#16181c" : (state.paper === "ivory" ? "#f0e5cd" : "#ffffff");
      bCtx.fillRect(0, 0, flipBackCanvas.width, flipBackCanvas.height);
    }

    flipEl.classList.remove("is-flip-next", "is-flip-prev");
    void flipEl.offsetWidth;
    flipEl.classList.add(flipDir > 0 ? "is-flip-next" : "is-flip-prev");
  }

  async function renderReader(flipDir) {
    if (!state.pdfDoc) return;
    const token = ++state.renderToken;
    const effectiveMode = getEffectiveMode();
    if (effectiveMode === "spread" && flipDir) {
      triggerPageFlipSnapshot(flipDir);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    applyReaderThemeAndMode();
    updateProgressUI();
    updateBookmarkUI();
    renderDrawerList();

    if (effectiveMode === "spread") {
      const stageH = Math.max(360, window.innerHeight - 170);
      const leftPage = state.currentPage;
      const rightPage = leftPage + 1 <= state.totalPages ? leftPage + 1 : null;

      const leftCanvas = $("#brCanvasLeft");
      const rightCanvas = $("#brCanvasRight");
      const rightSlot = $("#brRightSlot");
      const spine = $(".br-spine");

      await Promise.all([
        renderPdfPageToCanvas(leftPage, leftCanvas, stageH),
        rightPage && rightSlot && rightCanvas
          ? renderPdfPageToCanvas(rightPage, rightCanvas, stageH)
          : Promise.resolve()
      ]);
      if (token !== state.renderToken) return;
      $("#brLeftPageNum").textContent = leftPage;

      // Paint the newly rendered landing page onto the back face of the flipping sheet
      const flipBackCanvas = $("#brFlipBackCanvas");
      if (flipDir && flipBackCanvas) {
        const landingSrc = flipDir > 0 ? leftCanvas : rightCanvas;
        if (landingSrc && landingSrc.width && landingSrc.height) {
          flipBackCanvas.width = landingSrc.width;
          flipBackCanvas.height = landingSrc.height;
          flipBackCanvas.getContext("2d").drawImage(landingSrc, 0, 0);
        }
      }

      if (rightPage && rightSlot && rightCanvas) {
        rightSlot.style.display = "flex";
        if (spine) spine.style.display = "block";
        $("#brRightPageNum").textContent = rightPage;
      } else if (rightSlot) {
        rightSlot.style.display = "none";
        if (spine) spine.style.display = "none";
      }
    } else {
      await renderScrollMode(token);
    }

    if (state.currentBook) {
      state.currentBook.currentPage = state.currentPage;
      state.currentBook.updatedAt = Date.now();
      await idbPut("books", state.currentBook);
    }
  }

  async function renderScrollMode(token) {
    const container = $("#brScrollView");
    if (!container) return;
    if (state.scrollObserver) state.scrollObserver.disconnect();
    container.innerHTML = "";

    const firstPage = await state.pdfDoc.getPage(1);
    const baseVp = firstPage.getViewport({ scale: 1 });
    const targetH = Math.max(480, Math.min(760, window.innerHeight - 150)) * state.zoom;
    const estWidth = Math.floor((baseVp.width / baseVp.height) * targetH);
    const estHeight = Math.floor(targetH);

    const rendered = new Set();
    const observer = new IntersectionObserver((entries) => {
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
        if (entry.intersectionRatio >= 0.4) {
          state.currentPage = pageNum;
          updateProgressUI();
          updateBookmarkUI();
        }
      }
    }, { root: container, rootMargin: "250px 0px", threshold: [0.05, 0.45] });

    state.scrollObserver = observer;
    const bookBms = getBookBookmarks();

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
      if (bm) {
        const ribbon = createScrollRibbon(bm);
        wrap.appendChild(ribbon);
      }

      container.appendChild(wrap);
      observer.observe(wrap);
    }

    const targetEl = container.querySelector(`.br-scroll-page[data-page="${state.currentPage}"]`);
    if (targetEl) targetEl.scrollIntoView({ behavior: "auto", block: "start" });
  }

  function createScrollRibbon(bm) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "br-ribbon-bookmark";
    btn.dataset.bookmarkId = bm.id;
    btn.dataset.bookmarkPage = bm.page;
    btn.dataset.bookmarkStyle = bm.styleId || state.bookmarkStyleId;
    btn.style.setProperty("--bm-x", `${bm.posX ?? 86}%`);
    btn.style.setProperty("--bm-y", `${bm.posY ?? 8}%`);
    btn.title = "Kéo thả để đặt bookmark ở bất kỳ vị trí nào · Bấm đúp để gỡ";
    attachRibbonDrag(btn, () => bm.page);
    return btn;
  }

  function attachRibbonDrag(ribbonEl, getPageFn) {
    if (!ribbonEl || ribbonEl.dataset.dragBound) return;
    ribbonEl.dataset.dragBound = "1";

    ribbonEl.addEventListener("dblclick", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      await toggleBookmarkForPage(getPageFn());
    });

    ribbonEl.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const parent = ribbonEl.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      let moved = false;
      let latestX = parseFloat(ribbonEl.style.getPropertyValue("--bm-x")) || 86;
      let latestY = parseFloat(ribbonEl.style.getPropertyValue("--bm-y")) || 8;

      if (ribbonEl.setPointerCapture) {
        try { ribbonEl.setPointerCapture(e.pointerId); } catch (err) { }
      }

      const onMove = (ev) => {
        if (Math.abs(ev.clientX - startX) > 3 || Math.abs(ev.clientY - startY) > 3) moved = true;
        if (!moved) return;
        const pctX = Math.max(5, Math.min(95, ((ev.clientX - rect.left) / rect.width) * 100));
        const pctY = Math.max(5, Math.min(95, ((ev.clientY - rect.top) / rect.height) * 100));
        latestX = Math.round(pctX * 10) / 10;
        latestY = Math.round(pctY * 10) / 10;
        ribbonEl.style.setProperty("--bm-x", `${latestX}%`);
        ribbonEl.style.setProperty("--bm-y", `${latestY}%`);
      };

      const onUp = async () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        const pageNum = getPageFn();
        if (moved && state.currentBook && pageNum) {
          const bm = state.bookmarks.find((m) => m.bookId === state.currentBook.id && m.page === pageNum);
          if (bm) {
            bm.posX = latestX;
            bm.posY = latestY;
            await idbPut("bookmarks", bm);
          }
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  }

  function updateProgressUI() {
    $("#brPageInput").value = state.currentPage;
    $("#brZoomVal").textContent = `${Math.round(state.zoom * 100)}%`;
    const remain = Math.max(0, state.totalPages - state.currentPage);
    const pct = state.totalPages ? Math.round((state.currentPage / state.totalPages) * 100) : 0;
    $("#brProgressText").textContent = `Còn ${remain} trang · đã đọc ${pct}%`;
    $("#brProgressFill").style.width = `${pct}%`;
  }

  function getBookBookmarks() {
    if (!state.currentBook) return [];
    return state.bookmarks.filter((m) => m.bookId === state.currentBook.id);
  }

  function getBookNotes() {
    if (!state.currentBook) return [];
    return state.notes.filter((n) => n.bookId === state.currentBook.id);
  }

  function updateBookmarkUI() {
    const bms = getBookBookmarks();
    const effectiveMode = getEffectiveMode();
    const leftPage = state.currentPage;
    const rightPage = effectiveMode === "spread" && leftPage + 1 <= state.totalPages ? leftPage + 1 : null;

    const leftBm = bms.find((m) => m.page === leftPage);
    const rightBm = rightPage ? bms.find((m) => m.page === rightPage) : null;

    const leftRibbon = $("#brLeftRibbon");
    const rightRibbon = $("#brRightRibbon");
    if (leftRibbon) {
      leftRibbon.style.display = leftBm ? "block" : "none";
      if (leftBm) {
        leftRibbon.dataset.bookmarkStyle = leftBm.styleId || state.bookmarkStyleId;
        leftRibbon.style.setProperty("--bm-x", `${leftBm.posX ?? 86}%`);
        leftRibbon.style.setProperty("--bm-y", `${leftBm.posY ?? 8}%`);
      }
    }
    if (rightRibbon) {
      rightRibbon.style.display = rightBm ? "block" : "none";
      if (rightBm) {
        rightRibbon.dataset.bookmarkStyle = rightBm.styleId || state.bookmarkStyleId;
        rightRibbon.style.setProperty("--bm-x", `${rightBm.posX ?? 86}%`);
        rightRibbon.style.setProperty("--bm-y", `${rightBm.posY ?? 8}%`);
      }
    }

    if (effectiveMode === "scroll") {
      $$("#brScrollView .br-scroll-page").forEach((el) => {
        const p = Number(el.dataset.page);
        const bm = bms.find((m) => m.page === p);
        const existingRibbon = el.querySelector(".br-ribbon-bookmark");
        if (bm && !existingRibbon) el.appendChild(createScrollRibbon(bm));
        if (!bm && existingRibbon) existingRibbon.remove();
      });
    }

    const isCurrentBookmarked = Boolean(leftBm || rightBm);
    const btn = $("#brBookmarkBtn");
    if (btn) btn.classList.toggle("is-active", isCurrentBookmarked);
    const totalCount = bms.length + getBookNotes().length;
    const badge = $("#brDrawerBadge");
    if (badge) badge.textContent = totalCount;
  }

  async function toggleBookmarkForPage(pageNum) {
    if (!state.currentBook || !pageNum) return;
    const existing = state.bookmarks.find((m) => m.bookId === state.currentBook.id && m.page === pageNum);
    if (existing) {
      await idbDelete("bookmarks", existing.id);
      state.bookmarks = state.bookmarks.filter((m) => m.id !== existing.id);
      notify(`Đã bỏ bookmark trang ${pageNum}.`);
    } else {
      const bm = {
        id: `bm_${Date.now()}`,
        bookId: state.currentBook.id,
        page: pageNum,
        label: `Trang ${pageNum}`,
        styleId: state.bookmarkStyleId,
        posX: 86,
        posY: 8,
        createdAt: Date.now()
      };
      await idbPut("bookmarks", bm);
      state.bookmarks.push(bm);
      state.bookmarks.sort((a, b) => a.page - b.page);
      notify(`Đã gắn bookmark tại trang ${pageNum}.`);
    }
    updateBookmarkUI();
    renderDrawerList();
    renderShelf();
  }

  function renderDrawerList() {
    const bms = getBookBookmarks();
    const notes = getBookNotes();
    $("#brDrawerNoteCount").textContent = notes.length;
    $("#brDrawerBmCount").textContent = bms.length;
    const list = $("#brDrawerList");
    if (!list) return;

    if (state.drawerTab === "notes") {
      if (notes.length === 0) {
        list.innerHTML = `<div style="opacity:0.7; font-size:13px; text-align:center; padding:24px 8px;">Chưa có ghi chú nào cho cuốn sách này.</div>`;
        return;
      }
      list.innerHTML = notes.map((n) => `
        <div class="br-drawer-item" data-jump-page="${n.page}">
          <div class="br-drawer-item-head">
            <span>Trang ${n.page}</span>
            <button type="button" class="br-drawer-del" data-del-drawer-note="${n.id}" title="Xoá ghi chú">✕</button>
          </div>
          ${n.quotedText ? `<div class="br-drawer-item-quote">“${escapeHtml(n.quotedText)}”</div>` : ""}
          <div class="br-drawer-item-note">${escapeHtml(n.explanation)}</div>
        </div>
      `).join("");
    } else {
      if (bms.length === 0) {
        list.innerHTML = `<div style="opacity:0.7; font-size:13px; text-align:center; padding:24px 8px;">Chưa có bookmark nào. Bấm Bookmark để đánh dấu trang.</div>`;
        return;
      }
      list.innerHTML = bms.map((m) => `
        <div class="br-drawer-item" data-jump-page="${m.page}">
          <div class="br-drawer-item-head">
            <span>${escapeHtml(m.label || `Trang ${m.page}`)}</span>
            <button type="button" class="br-drawer-del" data-del-drawer-bm="${m.id}" title="Xoá bookmark">✕</button>
          </div>
        </div>
      `).join("");
    }
  }

  /* ==================== QUOTE & HIGHLIGHT NOTE MODAL ==================== */
  async function openQuoteNoteModal(defaultTab) {
    if (!state.pdfDoc || !state.currentBook) return;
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
      const page = await state.pdfDoc.getPage(state.currentPage);
      const tc = await page.getTextContent();
      const raw = tc.items.map((it) => it.str).join(" ").replace(/\s+/g, " ").trim();
      const parts = raw ? raw.split(/(?<=[.!?…])\s+/).filter((s) => s.trim().length > 0) : [];
      state.sentences = parts;
      if (parts.length === 0) {
        box.innerHTML = `<span style="opacity:0.7;">Trang này là hình ảnh scan hoặc không có lớp văn bản. Bạn có thể tự gõ nội dung vào ô bên dưới.</span>`;
      } else {
        box.innerHTML = parts.map((s, idx) => `<span class="qn-sentence-chip" data-sent-idx="${idx}">${escapeHtml(s)} </span>`).join("");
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
    const text = state.sentences.slice(a, b + 1).join(" ").trim();
    $("#qnTextInput").value = text;
    updateQuoteCardPreview();
  }

  function updateQuoteCardPreview() {
    const txt = ($("#qnTextInput")?.value || "").trim();
    const len = txt.length;
    const countEl = $("#qnCharCount");
    if (countEl) {
      countEl.textContent = `${len}/280 ký tự`;
      countEl.style.color = len > 280 ? "var(--danger, #ae4c3f)" : "";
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
    ctx.font = "bold 26px Inter, sans-serif";
    ctx.fillText((state.currentBook?.title || "").slice(0, 48), 72, 995);
    ctx.font = "22px Inter, sans-serif";
    ctx.fillText(`Trang ${state.currentPage} · RE:SEARCH`, 72, 1035);

    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `trich-dan-trang-${state.currentPage}.png`;
    a.click();
  }

  async function saveQuoteToNotebook() {
    const txt = ($("#qnTextInput")?.value || "").trim();
    if (!txt) return notify("Hãy chọn hoặc nhập câu trích.");
    const quote = {
      id: `qt_${Date.now()}`,
      bookId: state.currentBook.id,
      bookTitle: state.currentBook.title,
      page: state.currentPage,
      text: txt,
      theme: state.qnTheme,
      createdAt: Date.now()
    };
    await idbPut("quotes", quote);
    state.quotes.unshift(quote);
    renderShelf();
    notify("Đã lưu câu trích vào Sổ tay!");
  }

  async function saveStudyNote() {
    const quotedText = ($("#qnTextInput")?.value || "").trim();
    const explanation = ($("#qnNoteExplain")?.value || "").trim();
    if (!explanation && !quotedText) {
      return notify("Hãy chọn đoạn văn bản hoặc nhập ghi chú giải thích.");
    }
    const note = {
      id: `nt_${Date.now()}`,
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
    renderShelf();
    $("#quoteNoteModal")?.close();
    notify(`Đã lưu ghi chú cho trang ${state.currentPage}.`);
  }

  function shareQuoteToForum() {
    const txt = ($("#qnTextInput")?.value || "").trim();
    const noteText = ($("#qnNoteExplain")?.value || "").trim();
    if (!txt && !noteText) return notify("Hãy chọn hoặc nhập nội dung trích dẫn trước khi chia sẻ.");

    const bookTitle = state.currentBook?.title || "Tài liệu";
    const pageNum = state.currentPage || 1;
    $("#quoteNoteModal")?.close();
    $("#bookReaderModal")?.close();
    if (typeof window.go === "function") window.go("forum");

    setTimeout(() => {
      if (typeof window.openQuestion === "function") {
        window.openQuestion();
      }
      const titleInput = $("#questionTitle");
      if (titleInput) {
        const draftTitle = `Trích dẫn từ "${bookTitle}" (trang ${pageNum})`;
        titleInput.value = draftTitle.length >= 12 ? draftTitle : `${draftTitle} — Chia sẻ từ Kệ sách`;
      }
      if (window.RE_FORUM_SHARE_QUOTE) {
        window.RE_FORUM_SHARE_QUOTE(txt, noteText, bookTitle, pageNum);
      }
    }, 180);
  }

  function stepPage(delta) {
    if (!state.pdfDoc) return;
    const step = getEffectiveMode() === "spread" ? delta * 2 : delta;
    const next = Math.max(1, Math.min(state.totalPages, state.currentPage + step));
    if (next !== state.currentPage) {
      state.currentPage = next;
      renderReader(delta);
    }
  }

  function bindEvents() {
    attachRibbonDrag($("#brLeftRibbon"), () => state.currentPage);
    attachRibbonDrag($("#brRightRibbon"), () => state.currentPage + 1);

    document.addEventListener("click", (e) => {
      const subtab = e.target.closest("[data-shelf-subtab]");
      if (subtab) {
        const target = subtab.dataset.shelfSubtab;
        state.activeSubtab = target;
        $$("[data-shelf-subtab]").forEach((b) => b.classList.toggle("active", b.dataset.shelfSubtab === target));
        $$("[data-shelf-panel]").forEach((p) => {
          p.style.display = p.dataset.shelfPanel === target ? "block" : "none";
        });
        return;
      }

      const openBookBtn = e.target.closest("[data-open-book]");
      if (openBookBtn) {
        openBook(openBookBtn.dataset.openBook);
        return;
      }

      const jumpBtn = e.target.closest("[data-jump-book]");
      if (jumpBtn) {
        openBook(jumpBtn.dataset.jumpBook, Number(jumpBtn.dataset.jumpPage) || 1);
        return;
      }

      const delBookBtn = e.target.closest("[data-del-book]");
      if (delBookBtn) {
        deleteBook(delBookBtn.dataset.delBook);
        return;
      }

      const delQuoteBtn = e.target.closest("[data-del-quote]");
      if (delQuoteBtn) {
        const id = delQuoteBtn.dataset.delQuote;
        idbDelete("quotes", id).then(() => {
          state.quotes = state.quotes.filter((q) => q.id !== id);
          renderShelf();
        });
        return;
      }

      const delNoteBtn = e.target.closest("[data-del-note]");
      if (delNoteBtn) {
        const id = delNoteBtn.dataset.delNote;
        idbDelete("notes", id).then(() => {
          state.notes = state.notes.filter((n) => n.id !== id);
          renderShelf();
        });
        return;
      }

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
          renderShelf();
        });
        return;
      }

      const delDrawerBm = e.target.closest("[data-del-drawer-bm]");
      if (delDrawerBm) {
        e.stopPropagation();
        const id = delDrawerBm.dataset.delDrawerBm;
        idbDelete("bookmarks", id).then(() => {
          state.bookmarks = state.bookmarks.filter((m) => m.id !== id);
          updateBookmarkUI();
          renderDrawerList();
          renderShelf();
        });
        return;
      }

      const jumpPageItem = e.target.closest(".br-drawer-item[data-jump-page]");
      if (jumpPageItem) {
        state.currentPage = Number(jumpPageItem.dataset.jumpPage) || 1;
        renderReader();
      }
    });

    // Customize Book Modal controls
    $("#cbTitleInput")?.addEventListener("input", updateCustomizePreview);
    $$(".cb-swatch").forEach((sw) => {
      sw.addEventListener("click", () => {
        if (!activePendingBook) return;
        activePendingBook.coverTheme = sw.dataset.cbTheme;
        updateCustomizePreview();
      });
    });
    $("#cbCoverFileInput")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (!f || !activePendingBook) return;
      const reader = new FileReader();
      reader.onload = () => {
        activePendingBook.coverImage = String(reader.result || "");
        $("#cbClearCoverImgBtn").style.display = "inline-flex";
        updateCustomizePreview();
      };
      reader.readAsDataURL(f);
      e.target.value = "";
    });
    $("#cbClearCoverImgBtn")?.addEventListener("click", () => {
      if (!activePendingBook) return;
      activePendingBook.coverImage = "";
      $("#cbClearCoverImgBtn").style.display = "none";
      updateCustomizePreview();
    });
    $("#cbSaveBtn")?.addEventListener("click", confirmCustomizeBook);
    $("#cbCancelBtn")?.addEventListener("click", cancelCustomizeBook);
    $("#cbCloseBtn")?.addEventListener("click", cancelCustomizeBook);

    // File input + Drag & Drop
    const fileInput = $("#shelfPdfInput");
    if (fileInput) {
      fileInput.addEventListener("change", (e) => {
        if (e.target.files?.length) addPdfFiles(e.target.files);
        e.target.value = "";
      });
    }

    const dropZone = $("#shelfDropZone");
    if (dropZone) {
      dropZone.addEventListener("dragover", (e) => { e.preventDefault(); dropZone.classList.add("is-dragover"); });
      dropZone.addEventListener("dragleave", () => dropZone.classList.remove("is-dragover"));
      dropZone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropZone.classList.remove("is-dragover");
        if (e.dataTransfer?.files?.length) addPdfFiles(e.dataTransfer.files);
      });
    }

    // Book Reader controls
    $("#brCloseBtn")?.addEventListener("click", () => $("#bookReaderModal")?.close());
    $("#brPrevBtn")?.addEventListener("click", () => stepPage(-1));
    $("#brNextBtn")?.addEventListener("click", () => stepPage(1));
    $("#brSpreadPrev")?.addEventListener("click", () => stepPage(-1));
    $("#brSpreadNext")?.addEventListener("click", () => stepPage(1));
    $("#brPageInput")?.addEventListener("change", (e) => {
      const p = Math.max(1, Math.min(state.totalPages, Number(e.target.value) || 1));
      state.currentPage = p;
      renderReader();
    });
    $("#brZoomInBtn")?.addEventListener("click", () => {
      state.zoom = Math.min(2, Number((state.zoom + 0.15).toFixed(2)));
      renderReader();
    });
    $("#brZoomOutBtn")?.addEventListener("click", () => {
      state.zoom = Math.max(0.6, Number((state.zoom - 0.15).toFixed(2)));
      renderReader();
    });

    $$("[data-br-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (isMobileViewport()) return;
        state.mode = btn.dataset.brMode;
        localStorage.setItem("re_br_mode", state.mode);
        renderReader();
      });
    });

    $$("[data-br-paper]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.paper = btn.dataset.brPaper;
        localStorage.setItem("re_br_paper", state.paper);
        renderReader();
      });
    });

    $("#brBookmarkBtn")?.addEventListener("click", () => toggleBookmarkForPage(state.currentPage));
    $("#brQuoteBtn")?.addEventListener("click", () => openQuoteNoteModal("quote"));
    $("#brNoteBtn")?.addEventListener("click", () => openQuoteNoteModal("note"));

    $("#brDrawerToggleBtn")?.addEventListener("click", () => {
      state.drawerOpen = !state.drawerOpen;
      const drawer = $("#brSideDrawer");
      if (drawer) drawer.style.display = state.drawerOpen ? "flex" : "none";
    });
    $("#brDrawerCloseBtn")?.addEventListener("click", () => {
      state.drawerOpen = false;
      const drawer = $("#brSideDrawer");
      if (drawer) drawer.style.display = "none";
    });
    $$("[data-br-drawer-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.drawerTab = btn.dataset.brDrawerTab;
        $$("[data-br-drawer-tab]").forEach((b) => b.classList.toggle("active", b.dataset.brDrawerTab === state.drawerTab));
        renderDrawerList();
      });
    });

    // Quote & Note Modal controls
    $("#qnCloseBtn")?.addEventListener("click", () => $("#quoteNoteModal")?.close());
    $$("[data-qn-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.qnTab = btn.dataset.qnTab;
        $$("[data-qn-tab]").forEach((b) => b.classList.toggle("active", b.dataset.qnTab === state.qnTab));
        $("#qnQuotePane").style.display = state.qnTab === "quote" ? "flex" : "none";
        $("#qnNotePane").style.display = state.qnTab === "note" ? "flex" : "none";
      });
    });
    $$("[data-qn-theme]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.qnTheme = btn.dataset.qnTheme;
        $$("[data-qn-theme]").forEach((b) => b.classList.toggle("active", b.dataset.qnTheme === state.qnTheme));
        const card = $("#qnQuoteCard");
        if (card) card.dataset.cardTheme = state.qnTheme;
      });
    });
    $$("[data-hl-color]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.qnHlColor = btn.dataset.hlColor;
        $$("[data-hl-color]").forEach((b) => b.classList.toggle("active", b.dataset.hlColor === state.qnHlColor));
      });
    });
    $("#qnTextInput")?.addEventListener("input", updateQuoteCardPreview);
    $("#qnShowAuthorCheck")?.addEventListener("change", updateQuoteCardPreview);
    $("#qnSaveQuoteBtn")?.addEventListener("click", saveQuoteToNotebook);
    $("#qnDownloadImgBtn")?.addEventListener("click", downloadQuoteCardPng);
    $("#qnShareForumBtn")?.addEventListener("click", shareQuoteToForum);
    $("#qnSaveNoteBtn")?.addEventListener("click", saveStudyNote);

    document.addEventListener("keydown", (e) => {
      const reader = $("#bookReaderModal");
      if (!reader || !reader.open) return;
      if ($("#quoteNoteModal")?.open || $("#customizeBookModal")?.open) return;
      if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); stepPage(-1); }
      if (e.key === "ArrowRight") { e.preventDefault(); stepPage(1); }
    });

    window.addEventListener("resize", () => {
      if ($("#bookReaderModal")?.open) applyReaderThemeAndMode();
    });
  }

  function init() {
    bindEvents();
    refreshShelfData();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.REBookReader = {
    refreshShelf: refreshShelfData,
    async listShareableTitles() {
      const books = await idbGetAll("books");
      return [...new Set(books.map(book => book.title).filter(title => typeof title === "string" && title.trim()))];
    },
    openBook
  };
})();
