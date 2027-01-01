"use strict";
var C = window.FRAMEBOARD_CORE;
var KEY = C.BRAND.storageKey;
var state = null;
var lastSavedJson = "";
var searchQuery = "";
var expandedBoards = {}; /* boardId -> true; big boards render capped until expanded (10k+ bookmarks) */
var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

var $ = function (id) { return document.getElementById(id); };
var boardsEl = $("boards"), pagesEl = $("pages"), searchEl = $("search");

/* ---------- storage ---------- */
function save() {
  var json = JSON.stringify(state);
  lastSavedJson = json;
  var patch = {};
  patch[KEY] = state;
  chrome.storage.local.set(patch);
}

function load(cb) {
  /* Prefer the Frameboard key; fall back to the pre-rename REFRAME key so
     existing boards migrate on first save (save() writes the new key). */
  chrome.storage.local.get([KEY, C.BRAND.legacyStorageKey], function (data) {
    var stored = C.isValidState(data[KEY]) ? data[KEY] : data[C.BRAND.legacyStorageKey];
    state = C.isValidState(stored) ? stored : C.seedState();
    C.ensureSettings(state);
    state.trash = C.purgeTrash(state.trash || []);
    if (!state.pages.length) state = C.seedState();
    if (!state.pages.some(function (p) { return p.id === state.activePageId; })) {
      state.activePageId = state.pages[0].id;
    }
    save();
    cb();
  });
}

/* Quick-save from popup / shortcut / context menu shows up live. */
chrome.storage.onChanged.addListener(function (changes, area) {
  if (area !== "local" || !changes[KEY]) return;
  var next = changes[KEY].newValue; /* popup/worker always write the new key */
  if (!C.isValidState(next)) return;
  if (JSON.stringify(next) === lastSavedJson) return;
  state = next;
  C.ensureSettings(state);
  applySettings();
  render();
});

/* ---------- Lottie (lazy, local, original animations) ---------- */
var lottieReady = null, lottieMounts = [];
function ensureLottie() {
  if (window.FBLottie && window.FB_LOTTIE) return Promise.resolve();
  if (!lottieReady) {
    lottieReady = ["lottie-animations.js", "lottie-lite.js"].reduce(function (p, src) {
      return p.then(function () {
        return new Promise(function (res, rej) {
          var sc = document.createElement("script");
          sc.src = src; sc.onload = res; sc.onerror = rej;
          document.head.appendChild(sc);
        });
      });
    }, Promise.resolve());
  }
  return lottieReady;
}
function mountLottie(host, name, loop) {
  if (!host) return;
  ensureLottie().then(function () {
    if (!host.isConnected) return;
    var data = window.FB_LOTTIE[name];
    if (data) lottieMounts.push(window.FBLottie.play(host, data, { loop: !!loop }));
  }).catch(function () { /* animation is decoration; never break the page */ });
}
function lottieHost(cls) { var d = el("div", "lottie-host " + (cls || "")); d.setAttribute("aria-hidden", "true"); return d; }

/* ---------- toast ---------- */
var toastTimer = null;
function toast(msg, kind) {
  var el = $("toast");
  el.textContent = "";
  if (kind === "success") {
    var host = lottieHost("toast-lottie");
    el.appendChild(host);
    mountLottie(host, "success", false);
  }
  el.appendChild(document.createTextNode(msg));
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
}

/* Manual wallpaper/accent pick exits Random, keeping the rolled layout,
   so the choice the user just made is the one that sticks. */
function exitRandomKeepingLook() {
  if (state.settings.layout !== "random") return;
  state.settings.layout = rolledCombo ? rolledCombo.layout : "sleek";
  rolledCombo = null;
}

/* ---------- settings / wallpaper ---------- */
/* "random" layout: rolled once per new tab, visual override only — the
   saved wallpaper/accent underneath are untouched, switching back restores. */
var rolledCombo = null;
function applySettings() {
  var s = state.settings;
  if (!C.isLayout(s.layout)) s.layout = "sleek";
  var roll = null;
  if (s.layout === "random") {
    if (!rolledCombo) rolledCombo = C.pickRandomCombo();
    roll = rolledCombo;
  }
  var effLayout = roll ? roll.layout : s.layout;
  var effWallpaper = roll ? roll.wallpaper : s.wallpaper;
  var effAccent = roll ? roll.accent : s.accent;
  var effCustom = !!s.customWallpaper && !roll;
  if (!C.isArrangement(s.arrangement)) s.arrangement = "center-stage";
  document.body.dataset.arrangement = s.arrangement;
  document.body.dataset.layout = effLayout;
  document.body.dataset.layoutSetting = s.layout;
  document.body.dataset.wallpaper = effWallpaper;
  document.documentElement.style.setProperty("--accent", effAccent);
  $("dim").style.opacity = String(s.dim);
  $("dim-range").value = String(s.dim);
  document.body.classList.toggle("privacy", !!s.privacy);
  $("footer-hint").hidden = !!s.footerHintDismissed;
  if (!s.footerHintDismissed && !$("footer-hint").dataset.lottie) {
    $("footer-hint").dataset.lottie = "1";
    mountLottie($("footer-lottie"), "arrow", true);
  }
  $("btn-privacy").classList.toggle("on", !!s.privacy);
  document.querySelectorAll("#arrangement-picker .layout-opt").forEach(function (b) {
    b.classList.toggle("active", b.dataset.arrangement === s.arrangement);
    b.setAttribute("aria-pressed", b.dataset.arrangement === s.arrangement ? "true" : "false");
  });
  document.querySelectorAll("#layout-picker .layout-opt").forEach(function (b) {
    b.classList.toggle("active", b.dataset.layout === s.layout);
    b.setAttribute("aria-pressed", b.dataset.layout === s.layout ? "true" : "false");
  });
  document.querySelectorAll("#wallpaper-swatches .sw-wrap[data-wallpaper]").forEach(function (b) {
    b.classList.toggle("active", !effCustom && b.dataset.wallpaper === effWallpaper);
  });
  $("sw-custom").hidden = !s.customWallpaper;
  $("sw-custom").classList.toggle("active", effCustom);
  $("sw-custom-label").textContent =
    s.customWallpaperKind === "gif" ? "Custom GIF" :
    s.customWallpaperKind === "video" ? "Custom video" : "Custom";
  $("pause-animated").checked = !!s.pauseAnimated;
  $("search-scope").value = s.searchScope === "page" ? "page" : "all";
  $("search-exact").checked = !!s.searchExact;
  document.querySelectorAll("#accent-swatches .sw-dot").forEach(function (b) {
    b.classList.toggle("active", b.dataset.accent === effAccent);
  });
  $("wallpaper-remove").hidden = !s.customWallpaper;
  if (!effCustom) {
    clearCustomWallpaperImage();
    var builtin = C.wallpaperById(effWallpaper);
    if (builtin.file) {
      $("wallpaper").style.backgroundImage = "url(" + builtin.file + ")";
    }
  }
  updateTrashCount();
  refreshPickerMore();
}

function setLayout(id, quiet) {
  if (!C.isLayout(id)) id = "sleek";
  state.settings.layout = id;
  rolledCombo = null; /* picking Random (again) re-rolls immediately */
  save(); applySettings();
  if (id !== "random" && state.settings.customWallpaper) applyCustomWallpaper();
  if (!quiet) {
    toast(id === "random"
      ? "Random layout — re-rolls every new tab"
      : C.layoutById(id).label + " layout");
  }
}

function setArrangement(id) {
  if (!C.isArrangement(id)) id = "center-stage";
  state.settings.arrangement = id;
  save(); applySettings(); render();
  toast(C.arrangementById(id).label + " arrangement");
}

function updateTrashCount() {
  $("trash-count").textContent = state.trash.length ? String(state.trash.length) : "";
}

/* IndexedDB: one custom wallpaper blob, nothing else. */
function idb(cb) {
  var req = indexedDB.open(C.BRAND.idbName, 1);
  req.onupgradeneeded = function () { req.result.createObjectStore("kv"); };
  req.onsuccess = function () { cb(req.result); };
  req.onerror = function () { cb(null); };
}
function idbSetWallpaper(blob, cb) {
  idb(function (db) {
    if (!db) { cb(false); return; }
    var tx = db.transaction("kv", "readwrite");
    if (blob) tx.objectStore("kv").put(blob, "wallpaper");
    else tx.objectStore("kv").delete("wallpaper");
    tx.oncomplete = function () { cb(true); };
    tx.onerror = function () { cb(false); };
  });
}
var wallpaperUrl = null;
var frozenGifUrl = null; /* data: URL of the GIF's first frame, battery-saver mode */

function animatedPaused() {
  return !!state.settings.pauseAnimated || reducedMotion;
}

function applyCustomWallpaper() {
  if (!state.settings.customWallpaper) return;
  if (state.settings.layout === "random") return; /* rolled look overrides custom */
  idb(function (db) {
    if (!db) return;
    var req = db.transaction("kv").objectStore("kv").get("wallpaper");
    req.onsuccess = function () {
      if (!req.result) return;
      showCustomWallpaper(req.result);
    };
  });
}

function showCustomWallpaper(blob) {
  var kind = state.settings.customWallpaperKind ||
             C.wallpaperKind(blob.type, "") || "image";
  state.settings.customWallpaperKind = kind;
  if (wallpaperUrl) URL.revokeObjectURL(wallpaperUrl);
  wallpaperUrl = URL.createObjectURL(blob);
  var video = $("wallpaper-video");
  var thumb = $("sw-custom-thumb");
  if (kind === "video") {
    $("wallpaper").style.backgroundImage = "";
    video.src = wallpaperUrl;
    video.hidden = false;
    thumb.style.backgroundImage = "";
    thumb.textContent = "▶";
    syncVideoPlayback();
  } else {
    video.pause();
    video.removeAttribute("src");
    video.hidden = true;
    thumb.textContent = "";
    thumb.style.backgroundImage = "url(" + wallpaperUrl + ")";
    if (kind === "gif" && animatedPaused()) freezeGif(wallpaperUrl);
    else $("wallpaper").style.backgroundImage = "url(" + wallpaperUrl + ")";
  }
  applySettings();
}

/* GIFs can't be paused natively: swap in a canvas snapshot of frame one. */
function freezeGif(url) {
  if (frozenGifUrl) {
    $("wallpaper").style.backgroundImage = "url(" + frozenGifUrl + ")";
    return;
  }
  var img = new Image();
  img.onload = function () {
    var scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight, 1));
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    frozenGifUrl = canvas.toDataURL("image/jpeg", 0.82);
    if (state.settings.customWallpaper && animatedPaused()) {
      $("wallpaper").style.backgroundImage = "url(" + frozenGifUrl + ")";
    }
  };
  img.src = url;
}

function syncVideoPlayback() {
  var video = $("wallpaper-video");
  if (video.hidden || !video.src) return;
  if (document.hidden || animatedPaused()) video.pause();
  else video.play().catch(function () { /* autoplay refusal is harmless */ });
}

function clearCustomWallpaperImage() {
  $("wallpaper").style.backgroundImage = "";
  var video = $("wallpaper-video");
  video.pause();
  video.removeAttribute("src");
  video.hidden = true;
  frozenGifUrl = null;
  if (wallpaperUrl) { URL.revokeObjectURL(wallpaperUrl); wallpaperUrl = null; }
}

/* ---------- clock (once a minute, paused when hidden) ---------- */
var clockTimer = null;
function tickClock() {
  var now = new Date();
  var h = now.getHours();
  var hh = ((h + 11) % 12) + 1;
  var mm = String(now.getMinutes()).padStart(2, "0");
  $("clock").textContent = hh + ":" + mm;
  $("greeting").textContent =
    h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 22 ? "Good evening" : "Good night";
  $("date").textContent = now.toLocaleDateString(undefined, {
    weekday: "long", day: "numeric", month: "long"
  });
  clearTimeout(clockTimer);
  if (!document.hidden) {
    clockTimer = setTimeout(tickClock, 60000 - (Date.now() % 60000) + 50);
  }
}
document.addEventListener("visibilitychange", function () {
  if (!document.hidden) tickClock();
  else clearTimeout(clockTimer);
  syncVideoPlayback();
});

/* ---------- cursor glow (rAF-throttled transform only) ---------- */
(function glow() {
  if (reducedMotion) return;
  var el = $("glow"), raf = null, x = -600, y = -600;
  document.addEventListener("mousemove", function (e) {
    x = e.clientX; y = e.clientY;
    if (raf || document.hidden) return;
    raf = requestAnimationFrame(function () {
      raf = null;
      el.style.transform = "translate(" + (x - 260) + "px," + (y - 260) + "px)";
    });
  }, { passive: true });
})();

/* ---------- rendering ---------- */
function activePage() {
  return state.pages.find(function (p) { return p.id === state.activePageId; }) || state.pages[0];
}

function faviconUrl(url) {
  return chrome.runtime.getURL("/_favicon/") +
    "?pageUrl=" + encodeURIComponent(url) + "&size=32";
}

function el(tag, cls, text) {
  var node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function renderPages() {
  pagesEl.textContent = "";
  state.pages.forEach(function (page, i) {
    var tab = el("button", "page-tab" + (page.id === state.activePageId ? " active" : ""));
    tab.type = "button";
    tab.appendChild(document.createTextNode(page.name));
    tab.title = "Switch page (" + (i + 1) + ") · double-click to rename";
    tab.addEventListener("click", function () {
      state.activePageId = page.id;
      save(); render();
    });
    tab.addEventListener("dblclick", function () { renamePage(page); });
    if (state.pages.length > 1) {
      var x = el("span", "tab-x", "×");
      x.title = "Delete page";
      x.addEventListener("click", function (e) {
        e.stopPropagation();
        deletePage(page);
      });
      tab.appendChild(x);
    }
    pagesEl.appendChild(tab);
  });
  updatePageArrows();
}
function updatePageArrows() {
  var max = pagesEl.scrollWidth - pagesEl.clientWidth;
  $("pages-prev").disabled = pagesEl.scrollLeft <= 2;
  $("pages-next").disabled = max <= 2 || pagesEl.scrollLeft >= max - 2;
  $("pages-prev").classList.toggle("dim", max <= 2);
  $("pages-next").classList.toggle("dim", max <= 2);
}

function searchOpts() {
  return {
    scope: state.settings.searchScope === "page" ? "page" : "all",
    exact: !!state.settings.searchExact,
    activePageId: state.activePageId
  };
}

function render() {
  renderPages();
  boardsEl.textContent = "";
  var page = activePage();
  var q = searchQuery.trim();
  var opts = searchOpts();
  var anyVisible = false;
  /* Searching all pages shows matching boards from every page (labelled). */
  var searchingAll = !!q && opts.scope === "all";
  var boardSources = searchingAll
    ? state.pages.reduce(function (acc, pg) {
        return acc.concat(pg.boards.map(function (b) { return { page: pg, board: b }; }));
      }, [])
    : page.boards.map(function (b) { return { page: page, board: b }; });

  /* Arrangement zones: boards dealt round-robin into zone containers
     (center-stage = left/right stacks, centre stays empty). */
  var arrangement = C.isArrangement(state.settings.arrangement)
    ? state.settings.arrangement : "center-stage";
  var zoneEls = {};
  C.arrangementById(arrangement).zones.forEach(function (zone) {
    var z = el("div", "zone zone-" + zone);
    z.dataset.zone = zone;
    zoneEls[zone] = z;
    boardsEl.appendChild(z);
  });

  boardSources.forEach(function (source, boardIndex) {
    var board = source.board;
    var boardPage = source.page;
    var card = el("section", "board " + C.boardSpanClass(board.links.length, boardIndex));
    card.dataset.boardId = board.id;

    var head = el("div", "board-head");
    head.draggable = true;
    head.title = "Drag to reorder board";
    head.appendChild(el("span", "board-name", board.name));
    if (searchingAll && boardPage.id !== page.id) {
      head.appendChild(el("span", "board-page-tag", boardPage.name));
    }
    head.appendChild(el("span", "board-count", board.links.length.toLocaleString()));
    var openAll = el("button", "icon-btn", "↗");
    openAll.type = "button"; openAll.title = "Open all links in this board";
    openAll.addEventListener("click", function () { openAllLinks(board); });
    var rename = el("button", "icon-btn", "✎");
    rename.type = "button"; rename.title = "Rename board";
    rename.addEventListener("click", function () { renameBoard(board); });
    var del = el("button", "icon-btn danger-icon", "×");
    del.type = "button"; del.title = "Delete board (links go to trash)";
    del.addEventListener("click", function () { deleteBoard(boardPage, board); });
    var actions = el("span", "board-actions");
    actions.appendChild(openAll); actions.appendChild(rename); actions.appendChild(del);
    head.appendChild(actions);
    card.appendChild(head);
    var linksEl = el("div", "board-links");
    card.appendChild(linksEl);

    /* 10k+ bookmarks: render capped per board, search renders matches only.
       Storage/search scan everything; DOM + favicons stay bounded. */
    var CAP = q ? 100 : 60;
    var visibleLinks = 0, rendered = 0, hiddenCount = 0;
    board.links.forEach(function (link) {
      var match = !q || C.linkMatches(link, board, q, opts.exact);
      if (!match) return;
      visibleLinks++;
      if (!expandedBoards[board.id] && rendered >= CAP) { hiddenCount++; return; }
      rendered++;
      linksEl.appendChild(renderLink(board, link));
    });
    if (hiddenCount) {
      var more = el("button", "add-link", "Show " + hiddenCount + " more");
      more.type = "button";
      more.addEventListener("click", function () { expandedBoards[board.id] = true; render(); });
      linksEl.appendChild(more);
    }

    if (!board.links.length) {
      var emptyBox = el("div", "board-empty");
      var emptyAnim = lottieHost("empty-lottie");
      emptyBox.appendChild(emptyAnim);
      emptyBox.appendChild(el("p", "", "Empty board — add a link, or drag one here."));
      linksEl.appendChild(emptyBox);
      mountLottie(emptyAnim, "empty", true);
    }
    if (q && !visibleLinks) card.classList.add("hidden-by-search");
    else anyVisible = true;

    var addBtn = el("button", "add-link", "+ Add link");
    addBtn.type = "button";
    addBtn.addEventListener("click", function () { editLink(board, null); });
    card.appendChild(addBtn);

    wireBoardDrag(card, head, board);
    zoneEls[C.arrangementZone(arrangement, boardIndex)].appendChild(card);
  });

  var addBoard = el("button", "add-board", "+ New board");
  addBoard.hidden = searchingAll;
  addBoard.type = "button";
  addBoard.title = "New board (b)";
  addBoard.addEventListener("click", addBoardFlow);
  zoneEls[arrangement === "corners" ? "br" : C.arrangementById(arrangement).zones[0]]
    .appendChild(addBoard);

  $("empty-search").hidden = !(q && !anyVisible);
  updateTrashCount();
}

function renderLink(board, link) {
  var row = el("a", "link");
  row.href = link.url;
  row.draggable = true;
  row.dataset.linkId = link.id;

  var letter = el("span", "letter", (link.title || "?").trim().charAt(0).toUpperCase() || "?");
  letter.hidden = true;
  var img = el("img", "fav");
  img.alt = "";
  img.loading = "lazy";
  img.src = faviconUrl(link.url);
  img.addEventListener("error", function () { img.hidden = true; letter.hidden = false; });
  row.appendChild(img);
  row.appendChild(letter);

  var meta = el("span", "meta");
  meta.appendChild(el("div", "title", link.title));
  meta.appendChild(el("div", "domain", C.domainOf(link.url)));
  row.appendChild(meta);

  var acts = el("span", "acts");
  var incog = el("button", "icon-btn", "◐");
  incog.type = "button"; incog.title = "Open in Incognito";
  incog.addEventListener("click", function (e) {
    e.preventDefault(); e.stopPropagation();
    openIncognito(link.url);
  });
  var edit = el("button", "icon-btn", "✎");
  edit.type = "button"; edit.title = "Edit link";
  edit.addEventListener("click", function (e) {
    e.preventDefault(); e.stopPropagation();
    editLink(board, link);
  });
  var del = el("button", "icon-btn danger-icon", "×");
  del.type = "button"; del.title = "Delete link (goes to trash)";
  del.addEventListener("click", function (e) {
    e.preventDefault(); e.stopPropagation();
    deleteLink(board, link);
  });
  acts.appendChild(incog); acts.appendChild(edit); acts.appendChild(del);
  row.appendChild(acts);

  row.addEventListener("dragstart", function (e) {
    drag = { kind: "link", linkId: link.id, fromBoardId: board.id };
    row.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", link.url);
  });
  row.addEventListener("dragend", function () {
    row.classList.remove("dragging");
    clearDropMarks();
  });
  row.addEventListener("dragover", function (e) {
    if (!drag || drag.kind !== "link" || drag.linkId === link.id) return;
    e.preventDefault();
    clearDropMarks();
    row.classList.add("drop-before");
  });
  row.addEventListener("drop", function (e) {
    if (!drag || drag.kind !== "link") return;
    e.preventDefault(); e.stopPropagation();
    moveLink(drag, board.id, link.id);
    drag = null;
  });
  return row;
}

/* ---------- drag & drop ---------- */
var drag = null;
function clearDropMarks() {
  document.querySelectorAll(".drop-target,.drop-before").forEach(function (n) {
    n.classList.remove("drop-target", "drop-before");
  });
}
function wireBoardDrag(card, head, board) {
  head.addEventListener("dragstart", function (e) {
    drag = { kind: "board", boardId: board.id };
    card.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", board.name);
  });
  head.addEventListener("dragend", function () {
    card.classList.remove("dragging");
    clearDropMarks();
  });
  card.addEventListener("dragover", function (e) {
    if (!drag) return;
    if (drag.kind === "board" && drag.boardId === board.id) return;
    e.preventDefault();
    clearDropMarks();
    card.classList.add("drop-target");
  });
  card.addEventListener("drop", function (e) {
    if (!drag) return;
    e.preventDefault();
    if (drag.kind === "link") moveLink(drag, board.id, null);
    else if (drag.kind === "board") moveBoard(drag.boardId, board.id);
    drag = null;
    clearDropMarks();
  });
}
function moveLink(d, toBoardId, beforeLinkId) {
  var from = C.findBoard(state, d.fromBoardId);
  var to = C.findBoard(state, toBoardId);
  if (!from || !to) return;
  var idx = from.board.links.findIndex(function (l) { return l.id === d.linkId; });
  if (idx === -1) return;
  var link = from.board.links.splice(idx, 1)[0];
  var at = beforeLinkId
    ? to.board.links.findIndex(function (l) { return l.id === beforeLinkId; })
    : -1;
  if (at === -1) to.board.links.push(link);
  else to.board.links.splice(at, 0, link);
  save(); render();
}
function moveBoard(boardId, targetBoardId) {
  var page = activePage();
  var from = page.boards.findIndex(function (b) { return b.id === boardId; });
  var to = page.boards.findIndex(function (b) { return b.id === targetBoardId; });
  if (from === -1 || to === -1) return;
  var board = page.boards.splice(from, 1)[0];
  page.boards.splice(to, 0, board);
  save(); render();
}

/* ---------- modal ---------- */
var modalOk = null;
function openModal(title, fields, okLabel, onOk) {
  $("modal-title").textContent = title;
  var body = $("modal-body");
  body.textContent = "";
  var inputs = {};
  fields.forEach(function (f) {
    var label = el("label", null, f.label);
    var input;
    if (f.type === "select") {
      input = el("select");
      var addOpt = function (parent, o) {
        var opt = el("option", null, o.label);
        opt.value = o.value;
        parent.appendChild(opt);
      };
      if (f.groups) {
        f.groups.forEach(function (g) {
          var group = el("optgroup");
          group.label = g.label;
          g.options.forEach(function (o) { addOpt(group, o); });
          input.appendChild(group);
        });
      } else {
        f.options.forEach(function (o) { addOpt(input, o); });
      }
      input.value = f.value;
    } else {
      input = el("input");
      input.type = "text";
      input.value = f.value || "";
      input.placeholder = f.placeholder || "";
      input.autocomplete = "off";
      input.spellcheck = false;
    }
    inputs[f.key] = input;
    label.appendChild(input);
    body.appendChild(label);
  });
  var note = el("p", "modal-note");
  note.hidden = true;
  body.appendChild(note);
  $("modal-ok").textContent = okLabel || "Save";
  $("modal-backdrop").hidden = false;
  var first = body.querySelector("input,select");
  if (first) { first.focus(); first.select && first.select(); }
  modalOk = function () {
    var values = {};
    Object.keys(inputs).forEach(function (k) { values[k] = inputs[k].value.trim(); });
    var err = onOk(values);
    if (err) { note.textContent = err; note.hidden = false; return; }
    closeModal();
  };
}
function closeModal() {
  $("modal-backdrop").hidden = true;
  modalOk = null;
}
$("modal-ok").addEventListener("click", function () { if (modalOk) modalOk(); });
$("modal-cancel").addEventListener("click", closeModal);
$("modal-backdrop").addEventListener("click", function (e) {
  if (e.target === this) closeModal();
});
$("modal").addEventListener("keydown", function (e) {
  if (e.key === "Enter" && modalOk) modalOk();
  if (e.key === "Escape") closeModal();
});

/* ---------- CRUD flows ---------- */
function boardOptionGroups() {
  return state.pages.map(function (p) {
    return {
      label: p.name,
      options: p.boards.map(function (b) { return { value: b.id, label: b.name }; })
    };
  });
}
function editLink(board, link) {
  openModal(link ? "Edit link" : "Add link", [
    { key: "title", label: "Title", value: link ? link.title : "", placeholder: "GitHub" },
    { key: "url", label: "URL", value: link ? link.url : "", placeholder: "github.com" },
    { key: "boardId", label: "Board", type: "select", value: board.id, groups: boardOptionGroups() }
  ], link ? "Save" : "Add", function (v) {
    var url = C.normalizeUrl(v.url);
    if (!url) return "That URL doesn't look right.";
    var target = C.findBoard(state, v.boardId);
    if (!target) return "Pick a board.";
    if (link) {
      var from = C.findBoard(state, board.id);
      from.board.links = from.board.links.filter(function (l) { return l.id !== link.id; });
      link.title = v.title || C.domainOf(url);
      link.url = url;
      target.board.links.push(link);
    } else {
      target.board.links.push(C.makeLink(v.title, url));
    }
    save(); render();
    toast(link ? "Link updated" : "Link added", "success");
    return null;
  });
}
function deleteLink(board, link) {
  board.links = board.links.filter(function (l) { return l.id !== link.id; });
  state.trash.unshift({
    id: link.id, title: link.title, url: link.url,
    boardName: board.name, pageName: activePage().name, deletedAt: Date.now()
  });
  save(); render();
  toast("Moved to trash");
}
function addBoardFlow() {
  openModal("New board", [
    { key: "name", label: "Board name", placeholder: "Projects" }
  ], "Create", function (v) {
    if (!v.name) return "Give it a name.";
    activePage().boards.push({ id: C.uid(), name: v.name, links: [] });
    save(); render();
    return null;
  });
}
function renameBoard(board) {
  openModal("Rename board", [
    { key: "name", label: "Board name", value: board.name }
  ], "Rename", function (v) {
    if (!v.name) return "Give it a name.";
    board.name = v.name;
    save(); render();
    return null;
  });
}
function deleteBoard(page, board) {
  if (board.links.length &&
      !window.confirm("Delete board “" + board.name + "”? Its " + board.links.length +
                      " link(s) go to trash for 30 days.")) return;
  board.links.forEach(function (link) {
    state.trash.unshift({
      id: link.id, title: link.title, url: link.url,
      boardName: board.name, pageName: page.name, deletedAt: Date.now()
    });
  });
  page.boards = page.boards.filter(function (b) { return b.id !== board.id; });
  save(); render();
  toast("Board deleted");
}
function openAllLinks(board) {
  if (!board.links.length) { toast("Board is empty"); return; }
  if (board.links.length > 10 &&
      !window.confirm("Open all " + board.links.length + " links in “" + board.name + "”?")) return;
  board.links.forEach(function (link) {
    chrome.tabs.create({ url: link.url, active: false });
  });
}
/* No extra permission: chrome.windows needs none. It only fails when the
   user hasn't allowed this extension in Incognito (chrome://extensions). */
function openIncognito(url) {
  function attempt() {
    chrome.windows.create({ url: url, incognito: true }, function () {
      if (chrome.runtime.lastError) {
        toast("Incognito blocked — enable “Allow in incognito” for " +
              C.BRAND.name + " at chrome://extensions");
      }
    });
  }
  if (chrome.extension && chrome.extension.isAllowedIncognitoAccess) {
    chrome.extension.isAllowedIncognitoAccess(function (allowed) {
      if (allowed) attempt();
      else toast("Enable “Allow in incognito” for " + C.BRAND.name +
                 " at chrome://extensions, then retry");
    });
  } else {
    attempt();
  }
}
function addPage() {
  openModal("New page", [
    { key: "name", label: "Page name", placeholder: "College" }
  ], "Create", function (v) {
    if (!v.name) return "Give it a name.";
    var page = { id: C.uid(), name: v.name, boards: [{ id: C.uid(), name: "Inbox", links: [] }] };
    state.pages.push(page);
    state.activePageId = page.id;
    save(); render();
    return null;
  });
}
function renamePage(page) {
  openModal("Rename page", [
    { key: "name", label: "Page name", value: page.name }
  ], "Rename", function (v) {
    if (!v.name) return "Give it a name.";
    page.name = v.name;
    save(); render();
    return null;
  });
}
function deletePage(page) {
  var count = page.boards.reduce(function (n, b) { return n + b.links.length; }, 0);
  if (!window.confirm("Delete page “" + page.name + "”? Its " + count +
                      " link(s) go to trash for 30 days.")) return;
  page.boards.forEach(function (board) {
    board.links.forEach(function (link) {
      state.trash.unshift({
        id: link.id, title: link.title, url: link.url,
        boardName: board.name, pageName: page.name, deletedAt: Date.now()
      });
    });
  });
  state.pages = state.pages.filter(function (p) { return p.id !== page.id; });
  if (state.activePageId === page.id) state.activePageId = state.pages[0].id;
  save(); render();
  toast("Page deleted");
}

/* ---------- search (overlay, dock icon or /) ---------- */
function openSearch() {
  $("search-overlay").hidden = false;
  document.body.classList.add("search-open");
  searchEl.focus(); searchEl.select();
}
function closeSearch(clear) {
  if (clear) {
    searchEl.value = ""; searchQuery = "";
    $("search-hint").hidden = true;
    render();
  }
  $("search-overlay").hidden = true;
  document.body.classList.remove("search-open");
}
$("btn-search").addEventListener("click", openSearch);
$("btn-search-top").addEventListener("click", openSearch);
$("search-overlay").addEventListener("click", function (e) {
  if (e.target === this) closeSearch(true);
});
searchEl.addEventListener("input", function () {
  searchQuery = searchEl.value;
  $("search-hint").hidden = !searchQuery;
  render();
});
searchEl.addEventListener("keydown", function (e) {
  if (e.key === "Escape") {
    closeSearch(true);
    searchEl.blur();
  } else if (e.key === "Enter") {
    var q = searchEl.value.trim();
    if (!q) return;
    var matches = C.filterLinks(state, q, searchOpts());
    if (matches.length) window.location.href = matches[0].link.url;
    else window.location.href = "https://www.google.com/search?q=" + encodeURIComponent(q);
  }
});

$("search-scope").addEventListener("change", function () {
  state.settings.searchScope = this.value === "page" ? "page" : "all";
  save(); render();
});
$("search-exact").addEventListener("change", function () {
  state.settings.searchExact = this.checked;
  save(); render();
});

/* ---------- keyboard ---------- */
document.addEventListener("keydown", function (e) {
  var tag = (document.activeElement || {}).tagName;
  var typing = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";
  if (!$("modal-backdrop").hidden) return;
  if (e.key === "/" && !typing) {
    e.preventDefault(); openSearch();
    return;
  }
  if (e.key === "Escape" && !$("search-overlay").hidden) {
    closeSearch(true);
    return;
  }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "n") {
    var page = activePage();
    if (!page.boards.length) { addBoardFlow(); return; }
    editLink(page.boards[0], null);
  } else if (e.key === "b") {
    addBoardFlow();
  } else if (e.key === "p") {
    togglePrivacy();
  } else if (e.key === "l") {
    setLayout(C.nextLayout(state.settings.layout));
  } else if (e.key === "a") {
    setArrangement(C.nextArrangement(state.settings.arrangement));
  } else if (/^[1-9]$/.test(e.key)) {
    var idx = Number(e.key) - 1;
    if (state.pages[idx]) {
      state.activePageId = state.pages[idx].id;
      save(); render();
    }
  }
});

/* ---------- top actions / drawers ---------- */
function togglePrivacy() {
  state.settings.privacy = !state.settings.privacy;
  save(); applySettings();
}
$("btn-privacy").addEventListener("click", togglePrivacy);
function openSettings(anchorId) {
  $("trash").hidden = true;
  $("settings").hidden = false;
  refreshUsage();
  if (anchorId) {
    var target = $(anchorId);
    if (target) target.scrollIntoView({ block: "start" });
  } else {
    $("settings").scrollTop = 0;
  }
}
$("btn-settings").addEventListener("click", function () { openSettings(null); });
$("btn-import").addEventListener("click", function () { openSettings("settings-import-head"); });
$("btn-wallpaper").addEventListener("click", function () { openSettings("settings-wallpaper-head"); });
$("btn-add-page").addEventListener("click", addPage);
$("pages-prev").addEventListener("click", function () {
  pagesEl.scrollBy({ left: -240, behavior: "smooth" });
});
$("pages-next").addEventListener("click", function () {
  pagesEl.scrollBy({ left: 240, behavior: "smooth" });
});
pagesEl.addEventListener("scroll", updatePageArrows, { passive: true });
window.addEventListener("resize", updatePageArrows);
/* href="chrome://..." is blocked from extension pages; tabs.create is the
   route. If Chrome refuses, fall back to the manual steps. */
function openChromeSettings() {
  try {
    chrome.tabs.create({ url: "chrome://settings/appearance" }, function () {
      if (chrome.runtime.lastError) {
        toast("Couldn't open settings — right-click the grey bar → Hide footer on New Tab page");
      }
    });
  } catch (e) {
    toast("Couldn't open settings — right-click the grey bar → Hide footer on New Tab page");
  }
}
$("btn-chrome-settings").addEventListener("click", openChromeSettings);
$("btn-chrome-settings-2").addEventListener("click", openChromeSettings);
$("footer-hint-close").addEventListener("click", function () {
  state.settings.footerHintDismissed = true;
  $("footer-hint").hidden = true;
  save();
});
$("settings-close").addEventListener("click", function () { $("settings").hidden = true; });
$("btn-trash").addEventListener("click", function () {
  $("settings").hidden = true;
  $("trash").hidden = false;
  renderTrash();
});
$("trash-close").addEventListener("click", function () { $("trash").hidden = true; });

function refreshUsage() {
  chrome.storage.local.getBytesInUse(null, function (bytes) {
    var kb = (bytes / 1024).toFixed(1);
    $("usage").textContent =
      C.countLinks(state).toLocaleString() + " links · " + state.pages.length + " page(s) · " +
      kb + " KB in chrome.storage.local" +
      (state.settings.customWallpaper
        ? " · custom " + (state.settings.customWallpaperKind || "image") + " wallpaper in IndexedDB"
        : "");
  });
}

/* ---------- settings wiring ---------- */
/* Gallery is rendered from the WALLPAPERS config in core.js — adding a
   bundled wallpaper is one config entry + the .webp file. */
function renderGallery() {
  var wrap = $("wallpaper-swatches");
  wrap.textContent = "";
  C.WALLPAPERS.forEach(function (w) {
    var btn = el("button", "sw-wrap");
    btn.type = "button";
    btn.dataset.wallpaper = w.id;
    btn.title = w.label;
    var thumb = el("span", "sw" + (w.css ? " " + w.css : ""));
    if (w.file) thumb.style.backgroundImage = "url(" + w.file + ")";
    if (w.file) thumb.style.backgroundSize = "cover";
    if (w.file) thumb.style.backgroundPosition = "center";
    btn.appendChild(thumb);
    btn.appendChild(el("span", "sw-label", w.label));
    btn.addEventListener("click", function () {
      exitRandomKeepingLook();
      state.settings.wallpaper = w.id;
      state.settings.customWallpaper = false;
      state.settings.customWallpaperKind = "image";
      clearCustomWallpaperImage();
      idbSetWallpaper(null, function () {});
      save(); applySettings();
    });
    wrap.appendChild(btn);
  });
  var custom = el("button", "sw-wrap");
  custom.type = "button";
  custom.id = "sw-custom";
  custom.title = "Your uploaded wallpaper";
  custom.hidden = true;
  var cthumb = el("span", "sw sw-custom");
  cthumb.id = "sw-custom-thumb";
  custom.appendChild(cthumb);
  var clabel = el("span", "sw-label", "Custom");
  clabel.id = "sw-custom-label";
  custom.appendChild(clabel);
  custom.addEventListener("click", function () {
    if (state && state.settings.customWallpaper) applyCustomWallpaper();
  });
  wrap.appendChild(custom);

  var sources = $("wallpaper-sources");
  sources.textContent = "";
  C.WALLPAPER_SOURCES.forEach(function (src) {
    var a = el("a", "source-link", src.label + " — " + src.note);
    a.href = src.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    sources.appendChild(a);
  });
}
renderGallery();
/* Arrangement picker rendered from core config (8 arrangements). */
(function renderArrangementPicker() {
  var picker = $("arrangement-picker");
  C.ARRANGEMENTS.forEach(function (a) {
    var btn = el("button", "layout-opt");
    btn.type = "button";
    btn.dataset.arrangement = a.id;
    btn.title = a.hint;
    var preview = el("span", "lp-preview ap-" + a.id);
    preview.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 4; i++) preview.appendChild(el("i", ""));
    btn.appendChild(preview);
    btn.appendChild(el("span", "lp-label", a.label));
    btn.addEventListener("click", function () { setArrangement(a.id); });
    picker.appendChild(btn);
  });
})();

/* ---------- picker "More" (Hick: likely first, rest behind one toggle) ----------
   The active choice is never hidden, even when it sits past the cut, so
   cycling with l/a or Surprise me can't strand the selection off-screen. */
var pickerMoreState = {};
function refreshPickerMore() {
  Object.keys(pickerMoreState).forEach(function (id) {
    var cfg = pickerMoreState[id];
    var items = Array.prototype.slice.call(
      $(id).querySelectorAll(cfg.itemSelector));
    var countable = items.filter(function (i) { return !i.hidden; }).length;
    items.forEach(function (item, idx) {
      var keep = cfg.expanded || idx < cfg.visible ||
        item.classList.contains("active") ||
        (cfg.alwaysShow && item.matches(cfg.alwaysShow));
      item.classList.toggle("picker-overflow", !keep);
    });
    cfg.toggle.hidden = countable <= cfg.visible;
    cfg.toggle.setAttribute("aria-expanded", cfg.expanded ? "true" : "false");
    cfg.toggle.textContent = cfg.expanded
      ? "Show fewer " + cfg.noun
      : "Show all " + countable + " " + cfg.noun;
  });
}
function setupPickerMore(id, itemSelector, visible, noun, alwaysShow) {
  var toggle = el("button", "picker-more");
  toggle.type = "button";
  toggle.setAttribute("aria-controls", id);
  toggle.setAttribute("aria-expanded", "false");
  $(id).insertAdjacentElement("afterend", toggle);
  pickerMoreState[id] = {
    itemSelector: itemSelector, visible: visible, noun: noun,
    alwaysShow: alwaysShow || null, expanded: false, toggle: toggle
  };
  toggle.addEventListener("click", function () {
    pickerMoreState[id].expanded = !pickerMoreState[id].expanded;
    refreshPickerMore();
  });
}
/* Likely-first order for the pickers only; l/a cycling keeps core order. */
function reorderPicker(id, itemSelector, key, preferred) {
  var container = $(id);
  var items = Array.prototype.slice.call(container.querySelectorAll(itemSelector));
  items.sort(function (a, b) {
    var ia = preferred.indexOf(a.dataset[key]);
    var ib = preferred.indexOf(b.dataset[key]);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  items.forEach(function (item) { container.appendChild(item); });
}
reorderPicker("arrangement-picker", ".layout-opt", "arrangement",
  ["center-stage", "full-grid", "split", "bottom-row",
   "left-rail", "right-rail", "corners", "top-shelf"]);
reorderPicker("layout-picker", ".layout-opt", "layout",
  ["sleek", "minimal", "blocks", "pills", "circles", "paper", "neon", "aurora",
   "brutal", "terminal", "mono", "candy", "ocean", "sunset", "retro", "sketch",
   "wireframe", "random"]);
setupPickerMore("arrangement-picker", ".layout-opt", 4, "arrangements");
setupPickerMore("layout-picker", ".layout-opt", 8, "styles");
setupPickerMore("wallpaper-swatches", ".sw-wrap", 6, "wallpapers", "#sw-custom");
refreshPickerMore();
document.querySelectorAll("#layout-picker .layout-opt").forEach(function (b) {
  b.addEventListener("click", function () { setLayout(b.dataset.layout); });
});
$("btn-surprise").addEventListener("click", function () {
  var current = document.body.dataset.layout;
  var combo = C.pickRandomCombo(Math.random, current);
  state.settings.layout = combo.layout;
  state.settings.accent = combo.accent;
  /* Keep a custom wallpaper — surprise shouldn't orphan the user's file. */
  var keptCustom = !!state.settings.customWallpaper;
  if (!keptCustom) state.settings.wallpaper = combo.wallpaper;
  rolledCombo = null;
  save(); applySettings();
  if (keptCustom) applyCustomWallpaper();
  toast("Surprise: " + C.layoutById(combo.layout).label + " + " +
        (keptCustom ? "your wallpaper" : C.wallpaperById(combo.wallpaper).label));
});
document.querySelectorAll("#accent-swatches .sw-dot").forEach(function (b) {
  b.addEventListener("click", function () {
    exitRandomKeepingLook();
    state.settings.accent = b.dataset.accent;
    save(); applySettings();
  });
});
$("pause-animated").addEventListener("change", function () {
  state.settings.pauseAnimated = this.checked;
  save();
  if (state.settings.customWallpaper) applyCustomWallpaper();
  syncVideoPlayback();
  toast(this.checked ? "Animated wallpaper paused (battery saver)"
                     : "Animated wallpaper resumed");
});
$("dim-range").addEventListener("input", function () {
  state.settings.dim = Number(this.value);
  $("dim").style.opacity = String(state.settings.dim);
});
$("dim-range").addEventListener("change", save);

$("wallpaper-file").addEventListener("change", function () {
  var file = this.files[0];
  this.value = "";
  if (!file) return;
  var check = C.validateWallpaperFile(file);
  if (!check.ok) { toast(check.error); return; }
  if (check.kind === "gif" || check.kind === "video") {
    /* Stored byte-for-byte so animation survives. */
    idbSetWallpaper(file, function (ok) {
      if (!ok) { toast("Couldn't store that file"); return; }
      exitRandomKeepingLook();
      state.settings.customWallpaper = true;
      state.settings.customWallpaperKind = check.kind;
      frozenGifUrl = null;
      save(); applySettings(); applyCustomWallpaper();
      toast((check.kind === "gif" ? "GIF" : "Video") + " wallpaper set (" +
            (file.size / (1024 * 1024)).toFixed(1) + " MB stored)" +
            (check.warn ? " — " + check.warn : ""));
    });
    return;
  }
  createImageBitmap(file).then(function (bitmap) {
    var scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    var canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close && bitmap.close();
    canvas.toBlob(function (blob) {
      if (!blob) { toast("Couldn't process that image"); return; }
      idbSetWallpaper(blob, function (ok) {
        if (!ok) { toast("Couldn't store the image"); return; }
        exitRandomKeepingLook();
        state.settings.customWallpaper = true;
        state.settings.customWallpaperKind = "image";
        frozenGifUrl = null;
        save(); applySettings(); applyCustomWallpaper();
        toast("Wallpaper set (" + Math.round(blob.size / 1024) + " KB stored)");
      });
    }, "image/jpeg", 0.82);
  }).catch(function () { toast("Couldn't read that image"); });
});
$("wallpaper-remove").addEventListener("click", function () {
  state.settings.customWallpaper = false;
  state.settings.customWallpaperKind = "image";
  clearCustomWallpaperImage();
  idbSetWallpaper(null, function () {});
  save(); applySettings();
});

/* ---------- import / export ---------- */
function reportImport(result, emptyMsg) {
  if (!result.added) {
    toast(emptyMsg + (result.skipped ? " (" + result.skipped + " duplicates skipped)" : ""));
    return;
  }
  save(); render(); refreshUsage();
  toast("Imported " + result.added + " link(s) into " + result.boardCount + " board(s)" +
        (result.skipped ? " · " + result.skipped + " duplicates skipped" : ""));
}
$("btn-import-bookmarks").addEventListener("click", function () {
  chrome.bookmarks.getTree(function (tree) {
    var imported = C.flattenBookmarks(tree);
    if (!imported.length) { toast("No Chrome bookmarks found"); return; }
    reportImport(C.importBoards(state, imported, "Imported"),
                 "All bookmarks already in " + C.BRAND.name);
  });
});
$("link-file").addEventListener("change", function () {
  var file = this.files[0];
  this.value = "";
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) { toast("That file is over 10 MB — too big for a link list"); return; }
  file.text().then(function (text) {
    var imported = C.parseLinkFile(text, file.name);
    if (!imported.length) {
      toast("No links found — use a Chrome bookmarks .html export or a .txt/.md list of URLs");
      return;
    }
    reportImport(C.importBoards(state, imported, "Imported"),
                 "All links in that file are already saved");
  }).catch(function () { toast("Couldn't read that file"); });
});
$("btn-export").addEventListener("click", function () {
  var blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = C.BRAND.name.toLowerCase() + "-backup.json";
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  toast("Backup exported", "success");
});
$("import-file").addEventListener("change", function () {
  var file = this.files[0];
  this.value = "";
  if (!file) return;
  file.text().then(function (text) {
    var parsed;
    try { parsed = JSON.parse(text); } catch (e) { toast("That file isn't valid JSON"); return; }
    if (!C.isValidState(parsed)) { toast("That doesn't look like a " + C.BRAND.name + " backup"); return; }
    if (!window.confirm("Replace all current boards with this backup? Export first if unsure.")) return;
    state = parsed;
    state.trash = C.purgeTrash(state.trash || []);
    C.ensureSettings(state);
    if (!state.pages.some(function (p) { return p.id === state.activePageId; })) {
      state.activePageId = state.pages[0].id;
    }
    save(); applySettings(); applyCustomWallpaper(); render();
    toast("Backup imported", "success");
  });
});

/* ---------- trash ---------- */
function renderTrash() {
  var list = $("trash-list");
  list.textContent = "";
  state.trash = C.purgeTrash(state.trash);
  if (!state.trash.length) {
    var trashAnim = lottieHost("trash-lottie");
    list.appendChild(trashAnim);
    list.appendChild(el("p", "hint", "Trash is empty. Deleted links land here."));
    mountLottie(trashAnim, "trash", true);
  }
  state.trash.forEach(function (item) {
    var row = el("div", "trash-item");
    var meta = el("div", "meta");
    meta.appendChild(el("div", "title", item.title));
    meta.appendChild(el("div", "domain",
      C.domainOf(item.url) + " · was in " + (item.pageName || "?") + " / " + (item.boardName || "?")));
    row.appendChild(meta);
    var restore = el("button", "ghost", "Restore");
    restore.type = "button";
    restore.addEventListener("click", function () {
      var inbox = C.ensureInbox(state);
      inbox.links.unshift(C.makeLink(item.title, item.url));
      state.trash = state.trash.filter(function (t) { return t !== item; });
      save(); render(); renderTrash();
      toast("Restored to Inbox");
    });
    var forever = el("button", "icon-btn danger-icon", "×");
    forever.type = "button"; forever.title = "Delete forever";
    forever.addEventListener("click", function () {
      state.trash = state.trash.filter(function (t) { return t !== item; });
      save(); renderTrash(); updateTrashCount();
    });
    row.appendChild(restore); row.appendChild(forever);
    list.appendChild(row);
  });
  $("trash-empty").hidden = !state.trash.length;
}
$("trash-empty").addEventListener("click", function () {
  if (!window.confirm("Empty trash forever?")) return;
  state.trash = [];
  save(); renderTrash(); updateTrashCount();
});

/* ---------- boot ---------- */
document.title = "New Tab";
load(function () {
  applySettings();
  applyCustomWallpaper();
  render();
  tickClock();
});
