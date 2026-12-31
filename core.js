/* Frameboard core — pure logic, shared by new tab, popup, service worker, and node tests.
   Rename note: BRAND below is the single source of truth for the product name in
   code/UI. Static strings that cannot read it (manifest.json name/title,
   newtab.html/popup.html initial paint, README) are listed in docs/RENAME.md. */
(function (root) {
  "use strict";

  var BRAND = {
    name: "Frameboard",
    fullName: "Frameboard by Refrased",
    tagline: "your bookmarks, framed as boards",
    author: "Refrased",
    site: "https://refrased.dev",
    storageKey: "frameboardState",
    legacyStorageKey: "reframeState", /* pre-rename installs; read as fallback */
    idbName: "reframe" /* legacy name kept so existing custom wallpapers survive */
  };

  /* Bundled wallpaper library — the gallery renders from this list.
     Add a wallpaper: drop the .webp next to newtab.html, add one entry
     { id, label, file } here. Gradient themes use { id, label, css }
     with a matching body[data-wallpaper="<id>"] rule in newtab.css.
     No third-party wallpapers are bundled or hotlinked. */
  var WALLPAPERS = [
    { id: "crimson-knight", label: "Crimson Knight", file: "wallpaper-crimson-knight.webp" },
    { id: "solar-dunes",    label: "Solar Dunes",    file: "wallpaper-solar-dunes.webp" },
    { id: "violet-city",    label: "Violet City",    file: "wallpaper-violet-city.webp" },
    { id: "teal-abyss",     label: "Teal Abyss",     file: "wallpaper-teal-abyss.webp" },
    { id: "neon-rain",    label: "Neon Rain",    file: "wallpaper-neon-rain.webp" },
    { id: "aurora-cabin", label: "Aurora Cabin", file: "wallpaper-aurora-cabin.webp" },
    { id: "nebula-drift", label: "Nebula Drift", file: "wallpaper-nebula-drift.webp" },
    { id: "crimson-silk", label: "Crimson Silk", file: "wallpaper-crimson-silk.webp" },
    { id: "knight",  label: "Knight Mask",  file: "wallpaper-knight.webp" },
    { id: "crimson", label: "Crimson", css: "sw-crimson" },
    { id: "golden",  label: "Golden",  css: "sw-golden" },
    { id: "violet",  label: "Violet",  css: "sw-violet" },
    { id: "teal",    label: "Teal",    css: "sw-teal" }
  ];

  /* Free wallpaper sources for the settings "Get wallpapers" links.
     Plain outbound links only — the extension fetches nothing; users
     download a file themselves, then upload it as a custom wallpaper. */
  var WALLPAPER_SOURCES = [
    { label: "Wallhaven", url: "https://wallhaven.cc", note: "anime / dark / minimal, huge library" },
    { label: "Unsplash", url: "https://unsplash.com", note: "photography, free to use" },
    { label: "Pexels", url: "https://www.pexels.com", note: "photos + free stock video loops" }
  ];

  /* Layouts — CSS-driven via body[data-layout]; same DOM/features for all.
     "random" is a setting, not a look: it re-rolls a concrete layout +
     bundled wallpaper + accent on every new tab (see pickRandomCombo). */
  var LAYOUTS = [
    { id: "sleek",   label: "Sleek",   hint: "bento blob boards" },
    { id: "minimal", label: "Minimal", hint: "plain text, no cards" },
    { id: "brutal",  label: "Brutal",  hint: "hard borders, mono, no blur" },
    { id: "circles", label: "Circles", hint: "oval boards, round tiles" },
    { id: "pills",   label: "Pills",   hint: "capsule boards + chips" },
    { id: "blocks",  label: "Blocks",  hint: "rectangle bento tiles" },
    { id: "neon",    label: "Neon",    hint: "glow outlines, cyber" },
    { id: "paper",   label: "Paper",   hint: "light cards, dark text" },
    { id: "terminal",label: "Terminal",hint: "mono green-on-black" },
    { id: "aurora",  label: "Aurora",  hint: "iridescent gradient glass" },
    { id: "mono",    label: "Mono",    hint: "black and white only" },
    { id: "candy",   label: "Candy",   hint: "pastel boards, dark text" },
    { id: "ocean",   label: "Ocean",   hint: "deep teal wave glass" },
    { id: "sunset",  label: "Sunset",  hint: "warm gradient boards" },
    { id: "retro",   label: "Retro",   hint: "70s cream, brown, orange" },
    { id: "sketch",  label: "Sketch",  hint: "hand-drawn notebook" },
    { id: "wireframe",label: "Wireframe",hint: "blueprint outlines" },
    { id: "random",  label: "Random",  hint: "re-rolls every new tab" }
  ];
  var CONCRETE_LAYOUTS = LAYOUTS.filter(function (l) { return l.id !== "random"; });

  /* Arrangements — WHERE boards sit on screen, separate from layout
     (the colour/shape style). center-stage is the default: page bar on
     top, boards in left + right stacks, centre left empty so the
     wallpaper subject stays fully visible. zones = board containers;
     boards are dealt into zones round-robin by arrangementZone(). */
  var ARRANGEMENTS = [
    { id: "center-stage", label: "Center Stage", hint: "boards left + right, wallpaper centre", zones: ["left", "right"] },
    { id: "corners",      label: "Corners",      hint: "boards in four corners", zones: ["tl", "tr", "bl", "br"] },
    { id: "bottom-row",   label: "Bottom Row",   hint: "boards along the bottom", zones: ["row"] },
    { id: "left-rail",    label: "Left Rail",    hint: "all boards stacked left", zones: ["rail"] },
    { id: "right-rail",   label: "Right Rail",   hint: "all boards stacked right", zones: ["rail"] },
    { id: "top-shelf",    label: "Top Shelf",    hint: "boards row under the page bar", zones: ["row"] },
    { id: "split",        label: "Split",        hint: "boards left half, wallpaper right", zones: ["grid"] },
    { id: "full-grid",    label: "Full Grid",    hint: "bento fills the screen", zones: ["grid"] }
  ];

  function isArrangement(id) {
    return ARRANGEMENTS.some(function (a) { return a.id === id; });
  }
  function arrangementById(id) {
    for (var i = 0; i < ARRANGEMENTS.length; i++) {
      if (ARRANGEMENTS[i].id === id) return ARRANGEMENTS[i];
    }
    return ARRANGEMENTS[0];
  }
  function nextArrangement(id) {
    var idx = ARRANGEMENTS.findIndex(function (a) { return a.id === id; });
    return ARRANGEMENTS[(idx + 1) % ARRANGEMENTS.length].id;
  }
  /* Which zone board #index lands in (round-robin deal). */
  function arrangementZone(id, index) {
    var zones = arrangementById(id).zones;
    return zones[Math.abs(index | 0) % zones.length];
  }

  /* Curated accents — all readable on the dark wallpapers. Random only
     ever picks from here, so a roll can never break readability. */
  var ACCENTS = ["#ff4655", "#e8b04b", "#9b7bff", "#2dd4bf", "#f5f2ec"];

  function isLayout(id) {
    return LAYOUTS.some(function (l) { return l.id === id; });
  }

  function layoutById(id) {
    for (var i = 0; i < LAYOUTS.length; i++) {
      if (LAYOUTS[i].id === id) return LAYOUTS[i];
    }
    return LAYOUTS[0];
  }

  /* Next layout in picker order (wraps; includes "random"). */
  function nextLayout(id) {
    var idx = LAYOUTS.findIndex(function (l) { return l.id === id; });
    return LAYOUTS[(idx + 1) % LAYOUTS.length].id;
  }

  /* One random look: concrete layout + bundled wallpaper + curated accent.
     rand is injectable for tests; avoidLayout (optional) guarantees the
     roll differs from the layout already on screen. */
  function pickRandomCombo(rand, avoidLayout) {
    var r = typeof rand === "function" ? rand : Math.random;
    function pick(list) { return list[Math.min(list.length - 1, Math.floor(r() * list.length))]; }
    var pool = CONCRETE_LAYOUTS.filter(function (l) { return l.id !== avoidLayout; });
    return {
      layout: pick(pool.length ? pool : CONCRETE_LAYOUTS).id,
      wallpaper: pick(WALLPAPERS).id,
      accent: pick(ACCENTS)
    };
  }

  /* Bento span by link count — shapes/sizes vary like a composed grid,
     not uniform columns. index alternates big boards wide vs tall so
     neighbours differ. Classes map to grid spans in newtab.css. */
  function boardSpanClass(count, index) {
    var n = Math.max(0, count | 0);
    if (n <= 2) return "span-small";            /* 1x2 */
    if (n <= 5) return "span-med";              /* 1x3 */
    if (n <= 8) return "span-tall";             /* 1x4 */
    if (n <= 12) return (index % 2 === 0) ? "span-wide" : "span-tall-xl"; /* 2x3 / 1x5 */
    return "span-big";                          /* 2x4 */
  }

  var TRASH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }

  function normalizeUrl(raw) {
    var s = String(raw || "").trim();
    if (!s) return "";
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && !/^about:/i.test(s)) s = "https://" + s;
    try {
      var u = new URL(s);
      if (u.protocol !== "http:" && u.protocol !== "https:") return "";
      return u.href;
    } catch (e) {
      return "";
    }
  }

  function domainOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return ""; }
  }

  function makeLink(title, url) {
    var clean = normalizeUrl(url);
    return {
      id: uid(),
      title: String(title || "").trim() || domainOf(clean) || clean,
      url: clean,
      addedAt: Date.now()
    };
  }

  function seedState() {
    function board(name, links) {
      return { id: uid(), name: name, links: links.map(function (l) { return makeLink(l[0], l[1]); }) };
    }
    var page = {
      id: uid(),
      name: "Home",
      boards: [
        board("Dev", [
          ["refrased.dev", "https://refrased.dev"],
          ["GitHub — Refrased", "https://github.com/Refrased"],
          ["Valorant Tracker", "https://refrased.dev/tracker"]
        ]),
        board("Watch", [
          ["YouTube", "https://www.youtube.com"]
        ]),
        board("Daily", [
          ["Gmail", "https://mail.google.com"],
          ["ChatGPT", "https://chatgpt.com"]
        ])
      ]
    };
    return {
      version: 1,
      pages: [page],
      activePageId: page.id,
      trash: [],
      settings: defaultSettings()
    };
  }

  function wallpaperById(id) {
    for (var i = 0; i < WALLPAPERS.length; i++) {
      if (WALLPAPERS[i].id === id) return WALLPAPERS[i];
    }
    return WALLPAPERS[0];
  }

  function defaultSettings() {
    return {
      wallpaper: "crimson-knight", /* bundled default so first install isn't bare */
      accent: "#ff4655",
      dim: 0.18,
      privacy: false,
      customWallpaper: false,
      customWallpaperKind: "image", /* image | gif | video */
      pauseAnimated: false,         /* battery saver: freeze GIF / pause video */
      searchScope: "all",           /* all | page */
      searchExact: false,
      layout: "sleek",              /* colour/shape style, see LAYOUTS */
      arrangement: "center-stage",  /* where boards sit, see ARRANGEMENTS */
      footerHintDismissed: false    /* Chrome grey-footer hint card shown once */
    };
  }

  /* Fill in settings added by newer versions without clobbering user choices. */
  function ensureSettings(state) {
    var defaults = defaultSettings();
    if (!state.settings || typeof state.settings !== "object") state.settings = {};
    Object.keys(defaults).forEach(function (k) {
      if (state.settings[k] === undefined) state.settings[k] = defaults[k];
    });
    if (!isLayout(state.settings.layout)) state.settings.layout = defaults.layout;
    if (!isArrangement(state.settings.arrangement)) {
      state.settings.arrangement = defaults.arrangement;
    }
    if (typeof state.settings.footerHintDismissed !== "boolean") {
      state.settings.footerHintDismissed = false;
    }
    return state.settings;
  }

  function allLinks(state) {
    var out = [];
    (state.pages || []).forEach(function (p) {
      (p.boards || []).forEach(function (b) {
        (b.links || []).forEach(function (l) {
          out.push({ link: l, board: b, page: p });
        });
      });
    });
    return out;
  }

  function countLinks(state) { return allLinks(state).length; }

  function dedupeLinks(links, existingUrls) {
    var seen = {};
    (existingUrls || []).forEach(function (u) { seen[normalizeUrl(u)] = true; });
    var kept = [], skipped = 0;
    (links || []).forEach(function (l) {
      var url = normalizeUrl(l.url);
      if (!url || seen[url]) { skipped++; return; }
      seen[url] = true;
      kept.push({ id: l.id || uid(), title: l.title || domainOf(url), url: url, addedAt: l.addedAt || Date.now() });
    });
    return { kept: kept, skipped: skipped };
  }

  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  /* Exact match = the query appears as a whole word/phrase (word boundaries),
     so "git" does not match "GitHub" but "github" does. */
  function textMatches(text, query, exact) {
    var hay = String(text || "").toLowerCase();
    var q = String(query || "").trim().toLowerCase();
    if (!q) return true;
    if (!exact) return hay.indexOf(q) !== -1;
    return new RegExp("(^|[^a-z0-9])" + escapeRegExp(q) + "([^a-z0-9]|$)").test(hay);
  }

  function linkMatches(link, board, query, exact) {
    return textMatches(link.title, query, exact) ||
           textMatches(link.url, query, exact) ||
           textMatches(board && board.name, query, exact);
  }

  /* opts: { scope: "all"|"page", exact: bool, activePageId } — all optional. */
  function filterLinks(state, query, opts) {
    opts = opts || {};
    var entries = allLinks(state);
    if (opts.scope === "page" && opts.activePageId) {
      entries = entries.filter(function (e) { return e.page.id === opts.activePageId; });
    }
    var q = String(query || "").trim();
    if (!q) return entries;
    return entries.filter(function (entry) {
      return linkMatches(entry.link, entry.board, q, !!opts.exact);
    });
  }

  function purgeTrash(trash, now) {
    var cutoff = (now || Date.now()) - TRASH_TTL_MS;
    return (trash || []).filter(function (t) { return (t.deletedAt || 0) > cutoff; });
  }

  /* Chrome bookmark tree -> [{name, links:[{title,url}]}]
     Top folders become boards; nested folders flatten into their top folder.
     Loose links at the root level go to an "Imported" board. */
  function flattenBookmarks(tree) {
    var boards = [];
    var loose = [];
    function collect(node, bucket) {
      (node.children || []).forEach(function (child) {
        if (child.url) bucket.push({ title: child.title || domainOf(child.url), url: child.url });
        else if (child.children) collect(child, bucket);
      });
    }
    function walkRoot(node) {
      (node.children || []).forEach(function (child) {
        if (child.url) {
          loose.push({ title: child.title || domainOf(child.url), url: child.url });
        } else if (child.children) {
          /* Container nodes (Bookmarks Bar / Other / Mobile) hold the real top folders. */
          var isContainer = ["1", "2", "3"].indexOf(String(child.id)) !== -1 ||
            /^(bookmarks bar|other bookmarks|mobile bookmarks)$/i.test(child.title || "");
          if (isContainer) {
            walkRoot(child);
          } else {
            var bucket = [];
            collect(child, bucket);
            if (bucket.length) boards.push({ name: child.title || "Imported", links: bucket });
          }
        }
      });
    }
    (tree || []).forEach(walkRoot);
    if (loose.length) boards.unshift({ name: "Imported", links: loose });
    return boards;
  }

  function decodeEntities(s) {
    return String(s || "")
      .replace(/&#x([0-9a-f]+);/gi, function (_, h) { return String.fromCodePoint(parseInt(h, 16)); })
      .replace(/&#(\d+);/g, function (_, d) { return String.fromCodePoint(Number(d)); })
      .replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
      .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&");
  }

  function stripTags(s) {
    return decodeEntities(String(s || "").replace(/<[^>]*>/g, "")).trim();
  }

  /* Merge [{name, links}] into boards, same-named boards combined, order kept. */
  function mergeBoardList(list) {
    var byName = {}, order = [];
    (list || []).forEach(function (b) {
      var name = String(b.name || "Imported").trim() || "Imported";
      var key = name.toLowerCase();
      if (!byName[key]) { byName[key] = { name: name, links: [] }; order.push(byName[key]); }
      byName[key].links = byName[key].links.concat(b.links || []);
    });
    return order.filter(function (b) { return b.links.length; });
  }

  /* Netscape bookmark file (Chrome/Firefox "Export bookmarks" HTML).
     Top-level folders become boards; nested folders flatten into their
     top folder (same rule as flattenBookmarks); loose links -> "Imported".
     Container folders (Bookmarks Bar / Other / Mobile) are transparent. */
  function parseNetscapeBookmarks(html) {
    var boards = [], loose = [];
    var stack = [];        /* folder names currently open */
    var pendingFolder = null;
    var tokenRe = /<DL\b[^>]*>|<\/DL\s*>|<H3\b[^>]*>([\s\S]*?)<\/H3\s*>|<A\b[^>]*?HREF\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/A\s*>/gi;
    var m;
    while ((m = tokenRe.exec(String(html || ""))) !== null) {
      var token = m[0];
      if (/^<DL/i.test(token)) {
        stack.push(pendingFolder);
        pendingFolder = null;
      } else if (/^<\/DL/i.test(token)) {
        stack.pop();
      } else if (m[1] !== undefined) {
        pendingFolder = stripTags(m[1]) || "Imported";
      } else {
        var url = normalizeUrl(decodeEntities(m[2] || m[3] || m[4] || ""));
        if (!url) continue; /* skips place:, javascript:, data:, separators */
        var title = stripTags(m[5]) || domainOf(url);
        var folders = stack.filter(function (f) {
          return f && !/^(bookmarks bar|other bookmarks|mobile bookmarks|bookmarks toolbar|bookmarks menu)$/i.test(f);
        });
        if (!folders.length) loose.push({ title: title, url: url });
        else boards.push({ name: folders[0], links: [{ title: title, url: url }] });
      }
    }
    var merged = mergeBoardList(boards);
    if (loose.length) merged.unshift({ name: "Imported", links: loose });
    return merged;
  }

  /* Plain .txt / .md URL list. Markdown [title](url) keeps its title,
     # headings become board names, bare URLs use their domain as title. */
  function parseUrlList(text) {
    var boards = [], current = "Imported";
    String(text || "").split(/\r?\n/).forEach(function (line) {
      var heading = line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/);
      if (heading) { current = stripTags(heading[1]) || "Imported"; return; }
      var md = line.match(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/i);
      if (md) {
        var mdUrl = normalizeUrl(md[2]);
        if (mdUrl) boards.push({ name: current, links: [{ title: stripTags(md[1]) || domainOf(mdUrl), url: mdUrl }] });
        return;
      }
      var urls = line.match(/https?:\/\/[^\s<>"')\]]+/gi) || [];
      urls.forEach(function (raw) {
        var url = normalizeUrl(raw.replace(/[.,;:]+$/, ""));
        if (url) boards.push({ name: current, links: [{ title: domainOf(url), url: url }] });
      });
    });
    return mergeBoardList(boards);
  }

  /* Dispatch by extension, falling back to content sniffing. */
  function parseLinkFile(text, filename) {
    var name = String(filename || "").toLowerCase();
    if (/\.(html?|xhtml)$/.test(name)) return parseNetscapeBookmarks(text);
    if (/\.(txt|md|markdown)$/.test(name)) return parseUrlList(text);
    return /<(!DOCTYPE\s+NETSCAPE|DL\b|A\b[^>]*HREF)/i.test(String(text || ""))
      ? parseNetscapeBookmarks(text)
      : parseUrlList(text);
  }

  /* Import [{name, links}] as a new page, deduping against everything saved.
     Returns { added, skipped, boardCount, page } (page null when nothing added). */
  function importBoards(state, imported, pageName) {
    var existing = allLinks(state).map(function (e) { return e.link.url; });
    var boards = [], added = 0, skipped = 0;
    mergeBoardList(imported).forEach(function (b) {
      var result = dedupeLinks(b.links, existing);
      existing = existing.concat(result.kept.map(function (l) { return l.url; }));
      skipped += result.skipped;
      if (result.kept.length) {
        boards.push({ id: uid(), name: b.name, links: result.kept });
        added += result.kept.length;
      }
    });
    var page = null;
    if (added) {
      page = { id: uid(), name: pageName || "Imported", boards: boards };
      state.pages.push(page);
      state.activePageId = page.id;
    }
    return { added: added, skipped: skipped, boardCount: boards.length, page: page };
  }

  /* ---------- custom wallpaper files ---------- */
  var WALLPAPER_CAPS = {
    gifWarnBytes: 8 * 1024 * 1024,
    gifMaxBytes: 25 * 1024 * 1024,
    videoMaxBytes: 50 * 1024 * 1024,
    imageMaxBytes: 25 * 1024 * 1024
  };

  function wallpaperKind(type, name) {
    var t = String(type || "").toLowerCase();
    var n = String(name || "").toLowerCase();
    if (t === "image/gif" || /\.gif$/.test(n)) return "gif";
    if (t === "video/mp4" || t === "video/webm" || /\.(mp4|webm)$/.test(n)) return "video";
    if (t.indexOf("image/") === 0 || /\.(png|jpe?g|webp|avif|bmp)$/.test(n)) return "image";
    return "";
  }

  function fmtMB(bytes) { return (bytes / (1024 * 1024)).toFixed(1) + " MB"; }

  /* -> { ok, kind, warn, error } ; warn = accepted but heavy. */
  function validateWallpaperFile(file) {
    var kind = wallpaperKind(file && file.type, file && file.name);
    var size = (file && file.size) || 0;
    if (!kind) {
      return { ok: false, kind: "", error: "Use an image, GIF, MP4 or WebM file." };
    }
    if (kind === "gif" && size > WALLPAPER_CAPS.gifMaxBytes) {
      return { ok: false, kind: kind, error: "GIF is " + fmtMB(size) + " — cap is 25 MB. A WebM loop is usually 10x smaller." };
    }
    if (kind === "video" && size > WALLPAPER_CAPS.videoMaxBytes) {
      return { ok: false, kind: kind, error: "Video is " + fmtMB(size) + " — cap is 50 MB." };
    }
    if (kind === "image" && size > WALLPAPER_CAPS.imageMaxBytes) {
      return { ok: false, kind: kind, error: "Image is " + fmtMB(size) + " — cap is 25 MB." };
    }
    var warn = "";
    if (kind === "gif" && size > WALLPAPER_CAPS.gifWarnBytes) {
      warn = "Heads up: a " + fmtMB(size) + " GIF can eat RAM/CPU. Battery-saver pause is in Settings.";
    }
    return { ok: true, kind: kind, warn: warn };
  }

  function findBoard(state, boardId) {
    for (var i = 0; i < (state.pages || []).length; i++) {
      var boards = state.pages[i].boards || [];
      for (var j = 0; j < boards.length; j++) {
        if (boards[j].id === boardId) return { page: state.pages[i], board: boards[j] };
      }
    }
    return null;
  }

  function ensureInbox(state) {
    for (var i = 0; i < state.pages.length; i++) {
      for (var j = 0; j < state.pages[i].boards.length; j++) {
        if (state.pages[i].boards[j].name.toLowerCase() === "inbox") return state.pages[i].boards[j];
      }
    }
    var inbox = { id: uid(), name: "Inbox", links: [] };
    if (!state.pages.length) state.pages.push({ id: uid(), name: "Home", boards: [] });
    state.pages[0].boards.unshift(inbox);
    return inbox;
  }

  function isValidState(s) {
    return !!s && Array.isArray(s.pages) && s.pages.every(function (p) {
      return p && Array.isArray(p.boards) && p.boards.every(function (b) {
        return b && Array.isArray(b.links);
      });
    });
  }

  var api = {
    BRAND: BRAND,
    WALLPAPERS: WALLPAPERS,
    WALLPAPER_SOURCES: WALLPAPER_SOURCES,
    WALLPAPER_CAPS: WALLPAPER_CAPS,
    LAYOUTS: LAYOUTS,
    ARRANGEMENTS: ARRANGEMENTS,
    isArrangement: isArrangement,
    arrangementById: arrangementById,
    nextArrangement: nextArrangement,
    arrangementZone: arrangementZone,
    CONCRETE_LAYOUTS: CONCRETE_LAYOUTS,
    ACCENTS: ACCENTS,
    isLayout: isLayout,
    layoutById: layoutById,
    nextLayout: nextLayout,
    pickRandomCombo: pickRandomCombo,
    boardSpanClass: boardSpanClass,
    TRASH_TTL_MS: TRASH_TTL_MS,
    uid: uid,
    normalizeUrl: normalizeUrl,
    domainOf: domainOf,
    makeLink: makeLink,
    seedState: seedState,
    wallpaperById: wallpaperById,
    defaultSettings: defaultSettings,
    ensureSettings: ensureSettings,
    allLinks: allLinks,
    countLinks: countLinks,
    dedupeLinks: dedupeLinks,
    textMatches: textMatches,
    linkMatches: linkMatches,
    filterLinks: filterLinks,
    purgeTrash: purgeTrash,
    flattenBookmarks: flattenBookmarks,
    parseNetscapeBookmarks: parseNetscapeBookmarks,
    parseUrlList: parseUrlList,
    parseLinkFile: parseLinkFile,
    importBoards: importBoards,
    wallpaperKind: wallpaperKind,
    validateWallpaperFile: validateWallpaperFile,
    findBoard: findBoard,
    ensureInbox: ensureInbox,
    isValidState: isValidState
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.FRAMEBOARD_CORE = api;
})(typeof self !== "undefined" ? self : this);
