"use strict";
const assert = require("assert");
const C = require("../core.js");
let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok -", name); }

test("normalizeUrl adds https, rejects junk", () => {
  assert.strictEqual(C.normalizeUrl("github.com/Refrased"), "https://github.com/Refrased");
  assert.strictEqual(C.normalizeUrl("https://refrased.dev/tracker"), "https://refrased.dev/tracker");
  assert.strictEqual(C.normalizeUrl("javascript:alert(1)"), "");
  assert.strictEqual(C.normalizeUrl(""), "");
  assert.strictEqual(C.normalizeUrl("not a url"), "");
});

test("seed has Dev/Watch/Daily with starter links", () => {
  const s = C.seedState();
  assert.deepStrictEqual(s.pages[0].boards.map(b => b.name), ["Dev", "Watch", "Daily"]);
  assert.strictEqual(C.countLinks(s), 6);
  assert.ok(C.isValidState(s));
});

test("dedupeLinks skips existing + internal dupes", () => {
  const r = C.dedupeLinks(
    [{ title: "A", url: "https://a.com" }, { title: "A2", url: "a.com" },
     { title: "B", url: "https://b.com" }, { title: "bad", url: "javascript:x" }],
    ["https://b.com"]
  );
  assert.strictEqual(r.kept.length, 1);
  assert.strictEqual(r.kept[0].url, "https://a.com/");
  assert.strictEqual(r.skipped, 3);
});

test("filterLinks matches title, url, board", () => {
  const s = C.seedState();
  assert.strictEqual(C.filterLinks(s, "github").length, 1);
  assert.strictEqual(C.filterLinks(s, "watch").length, 1);
  assert.strictEqual(C.filterLinks(s, "refrased.dev").length, 2);
  assert.strictEqual(C.filterLinks(s, "zzz").length, 0);
  assert.strictEqual(C.filterLinks(s, "").length, 6);
});

test("purgeTrash drops >30d, keeps fresh", () => {
  const now = Date.now();
  const trash = [
    { title: "old", deletedAt: now - 31 * 864e5 },
    { title: "fresh", deletedAt: now - 1 * 864e5 },
    { title: "edge", deletedAt: now - 29 * 864e5 }
  ];
  assert.deepStrictEqual(C.purgeTrash(trash, now).map(t => t.title), ["fresh", "edge"]);
});

test("flattenBookmarks: top folders become boards, nested flatten, loose -> Imported", () => {
  const tree = [{ children: [
    { id: "1", title: "Bookmarks Bar", children: [
      { title: "Dev", children: [
        { title: "GH", url: "https://github.com" },
        { title: "Nested", children: [{ title: "MDN", url: "https://developer.mozilla.org" }] }
      ]},
      { title: "Loose", url: "https://example.com" }
    ]},
    { id: "2", title: "Other Bookmarks", children: [
      { title: "News", children: [{ title: "HN", url: "https://news.ycombinator.com" }] }
    ]}
  ]}];
  const boards = C.flattenBookmarks(tree);
  const byName = Object.fromEntries(boards.map(b => [b.name, b.links.map(l => l.title)]));
  assert.deepStrictEqual(byName["Dev"], ["GH", "MDN"]);
  assert.deepStrictEqual(byName["News"], ["HN"]);
  assert.deepStrictEqual(byName["Imported"], ["Loose"]);
});

test("ensureInbox creates once, reuses", () => {
  const s = C.seedState();
  const a = C.ensureInbox(s);
  const b = C.ensureInbox(s);
  assert.strictEqual(a, b);
  assert.strictEqual(s.pages[0].boards[0].name, "Inbox");
});

test("isValidState rejects junk", () => {
  assert.strictEqual(C.isValidState(null), false);
  assert.strictEqual(C.isValidState({ pages: "x" }), false);
  assert.strictEqual(C.isValidState({ pages: [{ boards: [{ links: [] }] }] }), true);
});


test("exact match needs whole word, plain search is substring", () => {
  const s = C.seedState();
  assert.strictEqual(C.filterLinks(s, "git").length, 1);                 // substring
  assert.strictEqual(C.filterLinks(s, "git", { exact: true }).length, 0); // not whole word
  assert.strictEqual(C.filterLinks(s, "github", { exact: true }).length, 1);
  assert.strictEqual(C.filterLinks(s, "watch", { exact: true }).length, 1); // board name
  assert.strictEqual(C.textMatches("a+b tools", "a+b", true), true);        // regex escaped
  assert.strictEqual(C.textMatches("xa+b", "a+b", true), false);
});

test("search scope: all pages vs this page", () => {
  const s = C.seedState();
  s.pages.push({ id: "p2", name: "College", boards: [
    { id: "b2", name: "Study", links: [C.makeLink("GitHub Classroom", "https://classroom.github.com")] }
  ]});
  assert.strictEqual(C.filterLinks(s, "github").length, 2);
  assert.strictEqual(C.filterLinks(s, "github", { scope: "all", activePageId: s.pages[0].id }).length, 2);
  assert.strictEqual(C.filterLinks(s, "github", { scope: "page", activePageId: s.pages[0].id }).length, 1);
  assert.strictEqual(C.filterLinks(s, "github", { scope: "page", activePageId: "p2" }).length, 1);
  assert.strictEqual(C.filterLinks(s, "", { scope: "page", activePageId: "p2" }).length, 1);
});

test("parseNetscapeBookmarks: folders, nesting, entities, junk schemes", () => {
  const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE><H1>Bookmarks</H1>
<DL><p>
  <DT><H3 ADD_DATE="1">Bookmarks Bar</H3>
  <DL><p>
    <DT><H3>Dev &amp; Tools</H3>
    <DL><p>
      <DT><A HREF="https://github.com" ADD_DATE="2">GitHub</A>
      <DT><H3>Nested</H3>
      <DL><p><DT><A HREF="https://developer.mozilla.org">MDN</A></DL><p>
      <DT><A HREF="javascript:alert(1)">evil</A>
      <DT><A HREF="place:folder=1">place</A>
    </DL><p>
    <DT><A HREF="https://example.com/?a=1&amp;b=2">Loose &lt;One&gt;</A>
  </DL><p>
  <DT><H3>Other Bookmarks</H3>
  <DL><p>
    <DT><H3>News</H3>
    <DL><p><DT><A HREF='https://news.ycombinator.com'>HN</A></DL><p>
  </DL><p>
</DL>`;
  const boards = C.parseNetscapeBookmarks(html);
  const byName = Object.fromEntries(boards.map(b => [b.name, b.links]));
  assert.deepStrictEqual(byName["Dev & Tools"].map(l => l.title), ["GitHub", "MDN"]);
  assert.deepStrictEqual(byName["News"].map(l => l.title), ["HN"]);
  assert.strictEqual(byName["Imported"][0].title, "Loose <One>");
  assert.strictEqual(byName["Imported"][0].url, "https://example.com/?a=1&b=2");
  assert.strictEqual(boards.reduce((n, b) => n + b.links.length, 0), 4);
  assert.deepStrictEqual(C.parseNetscapeBookmarks("<html>no links</html>"), []);
});

test("parseUrlList: markdown titles, headings as boards, bare urls", () => {
  const text = [
    "https://example.com",
    "# Dev",
    "- [GitHub](https://github.com) docs",
    "see https://developer.mozilla.org/en-US, and https://refrased.dev.",
    "## Watch",
    "https://www.youtube.com/watch?v=abc"
  ].join("\n");
  const boards = C.parseUrlList(text);
  const byName = Object.fromEntries(boards.map(b => [b.name, b.links]));
  assert.strictEqual(byName["Imported"][0].title, "example.com");
  assert.deepStrictEqual(byName["Dev"].map(l => l.title),
    ["GitHub", "developer.mozilla.org", "refrased.dev"]);
  assert.strictEqual(byName["Watch"].length, 1);
  // dispatch by filename + sniffing
  assert.strictEqual(C.parseLinkFile(text, "links.md").length, 3);
  assert.strictEqual(C.parseLinkFile("<DL><DT><A HREF=\"https://a.com\">A</A></DL>", "x.html")[0].links.length, 1);
  assert.strictEqual(C.parseLinkFile("<DL><DT><A HREF=\"https://a.com\">A</A></DL>", "mystery")[0].links.length, 1);
});

test("importBoards dedupes against saved + within file, reports counts", () => {
  const s = C.seedState(); // already has github.com/Refrased etc.
  const r = C.importBoards(s, [
    { name: "Dev", links: [
      { title: "GH profile dupe", url: "https://github.com/Refrased" },
      { title: "New", url: "https://example.org" },
      { title: "New again", url: "example.org" }
    ]},
    { name: "dev", links: [{ title: "Second", url: "https://example.net" }] }
  ], "Imported");
  assert.strictEqual(r.added, 2);
  assert.strictEqual(r.skipped, 2);
  assert.strictEqual(r.boardCount, 1); // Dev/dev merged
  assert.strictEqual(s.activePageId, r.page.id);
  const again = C.importBoards(s, [{ name: "X", links: [{ title: "N", url: "https://example.org" }] }]);
  assert.strictEqual(again.added, 0);
  assert.strictEqual(again.page, null);
});

test("wallpaper validation: kinds, caps, gif warning", () => {
  const MB = 1024 * 1024;
  assert.strictEqual(C.validateWallpaperFile({ type: "image/gif", name: "a.gif", size: 2 * MB }).kind, "gif");
  const warn = C.validateWallpaperFile({ type: "image/gif", name: "a.gif", size: 10 * MB });
  assert.ok(warn.ok && warn.warn);
  assert.strictEqual(C.validateWallpaperFile({ type: "image/gif", name: "a.gif", size: 26 * MB }).ok, false);
  assert.strictEqual(C.validateWallpaperFile({ type: "video/webm", name: "a.webm", size: 49 * MB }).ok, true);
  assert.strictEqual(C.validateWallpaperFile({ type: "video/mp4", name: "a.mp4", size: 51 * MB }).ok, false);
  assert.strictEqual(C.validateWallpaperFile({ type: "image/png", name: "a.png", size: 3 * MB }).kind, "image");
  assert.strictEqual(C.validateWallpaperFile({ type: "application/pdf", name: "a.pdf", size: 1 }).ok, false);
  assert.strictEqual(C.wallpaperKind("", "loop.WEBM"), "video");
});

test("ensureSettings fills new keys, keeps user choices", () => {
  const s = C.seedState();
  delete s.settings.searchScope;
  s.settings.dim = 0.5;
  C.ensureSettings(s);
  assert.strictEqual(s.settings.searchScope, "all");
  assert.strictEqual(s.settings.searchExact, false);
  assert.strictEqual(s.settings.dim, 0.5);
});

test("wallpaper library config: bundled defaults + sources, no hotlinks", () => {
  assert.ok(C.WALLPAPERS.length >= 5);
  assert.strictEqual(C.WALLPAPERS[0].id, "crimson-knight");
  assert.ok(C.WALLPAPERS[0].file.endsWith(".webp"));
  C.WALLPAPERS.forEach(w => {
    assert.ok(w.id && w.label);
    assert.ok(w.file || w.css, w.id + " needs file or css");
    if (w.file) assert.ok(!/^https?:/.test(w.file), "bundled only, no hotlinking");
  });
  assert.strictEqual(C.wallpaperById("teal").label, "Teal");
  assert.strictEqual(C.wallpaperById("nope").id, "crimson-knight");
  assert.deepStrictEqual(C.WALLPAPER_SOURCES.map(x => x.label),
    ["Wallhaven", "Unsplash", "Pexels"]);
});

test("bento span by link count: varied shapes, big alternates wide/tall", () => {
  assert.strictEqual(C.boardSpanClass(0, 0), "span-small");
  assert.strictEqual(C.boardSpanClass(2, 1), "span-small");
  assert.strictEqual(C.boardSpanClass(3, 0), "span-med");
  assert.strictEqual(C.boardSpanClass(5, 0), "span-med");
  assert.strictEqual(C.boardSpanClass(6, 0), "span-tall");
  assert.strictEqual(C.boardSpanClass(8, 0), "span-tall");
  assert.strictEqual(C.boardSpanClass(9, 0), "span-wide");
  assert.strictEqual(C.boardSpanClass(12, 1), "span-tall-xl");
  assert.strictEqual(C.boardSpanClass(13, 0), "span-big");
  assert.strictEqual(C.boardSpanClass(500, 3), "span-big");
});

test("layout setting: default sleek, migration fills, junk sanitized", () => {
  assert.strictEqual(C.defaultSettings().layout, "sleek");
  assert.strictEqual(C.seedState().settings.layout, "sleek");
  const old = C.seedState();
  delete old.settings.layout;               // pre-layout install
  old.settings.accent = "#2dd4bf";
  C.ensureSettings(old);
  assert.strictEqual(old.settings.layout, "sleek");
  assert.strictEqual(old.settings.accent, "#2dd4bf"); // choices kept
  const junk = C.seedState();
  junk.settings.layout = "diagonal";
  C.ensureSettings(junk);
  assert.strictEqual(junk.settings.layout, "sleek");
  const kept = C.seedState();
  kept.settings.layout = "random";
  C.ensureSettings(kept);
  assert.strictEqual(kept.settings.layout, "random");
  assert.deepStrictEqual(C.LAYOUTS.map(l => l.id),
    ["sleek", "minimal", "brutal", "circles", "pills", "blocks", "neon", "paper", "terminal", "aurora", "mono", "candy", "ocean", "sunset", "retro", "sketch", "wireframe", "random"]);
  assert.strictEqual(C.layoutById("nope").id, "sleek");
  assert.strictEqual(C.nextLayout("sleek"), "minimal");
  assert.strictEqual(C.nextLayout("random"), "sleek"); // wraps
  assert.strictEqual(C.nextLayout("junk"), "sleek");
  assert.strictEqual(C.CONCRETE_LAYOUTS.length, 17);
  for (const id of ["neon", "paper", "terminal", "aurora", "mono", "candy", "ocean", "sunset", "retro", "sketch", "wireframe"]) assert.ok(C.isLayout(id), id);
  assert.strictEqual(C.nextLayout("terminal"), "aurora");
  assert.strictEqual(C.nextLayout("wireframe"), "random");
  const keptNew = C.seedState(); keptNew.settings.layout = "sketch";
  C.ensureSettings(keptNew);
  assert.strictEqual(keptNew.settings.layout, "sketch"); // new styles survive migration
  // footer hint: defaults undismissed, migration fills, junk sanitized, kept
  assert.strictEqual(C.defaultSettings().footerHintDismissed, false);
  const fh = C.seedState(); delete fh.settings.footerHintDismissed;
  C.ensureSettings(fh);
  assert.strictEqual(fh.settings.footerHintDismissed, false);
  fh.settings.footerHintDismissed = "yes"; C.ensureSettings(fh);
  assert.strictEqual(fh.settings.footerHintDismissed, false);
  fh.settings.footerHintDismissed = true; C.ensureSettings(fh);
  assert.strictEqual(fh.settings.footerHintDismissed, true);
});

test("pickRandomCombo: curated lists only, avoidLayout honored", () => {
  const seq = [0, 0, 0];
  let i = 0;
  const combo = C.pickRandomCombo(() => seq[i++ % seq.length]);
  assert.strictEqual(combo.layout, "sleek");
  assert.strictEqual(combo.wallpaper, C.WALLPAPERS[0].id);
  assert.strictEqual(combo.accent, C.ACCENTS[0]);
  // every roll lands in the curated lists, never "random" itself
  for (let n = 0; n < 200; n++) {
    const c = C.pickRandomCombo(Math.random, "brutal");
    assert.ok(C.CONCRETE_LAYOUTS.some(l => l.id === c.layout));
    assert.notStrictEqual(c.layout, "brutal");
    assert.ok(C.WALLPAPERS.some(w => w.id === c.wallpaper));
    assert.ok(C.ACCENTS.includes(c.accent));
  }
  // rand() === 1 edge (stub) clamps instead of indexing past the end
  const edge = C.pickRandomCombo(() => 1);
  assert.ok(C.isLayout(edge.layout) && edge.wallpaper && edge.accent);
});

test("arrangements: center-stage default, zones dealt round-robin, junk sanitized", () => {
  assert.strictEqual(C.ARRANGEMENTS.length, 8);
  assert.strictEqual(C.defaultSettings().arrangement, "center-stage");
  assert.strictEqual(C.seedState().settings.arrangement, "center-stage");
  const old = C.seedState(); delete old.settings.arrangement; // pre-arrangement install
  C.ensureSettings(old);
  assert.strictEqual(old.settings.arrangement, "center-stage");
  const junk = C.seedState(); junk.settings.arrangement = "diagonal";
  C.ensureSettings(junk);
  assert.strictEqual(junk.settings.arrangement, "center-stage");
  const kept = C.seedState(); kept.settings.arrangement = "corners";
  C.ensureSettings(kept);
  assert.strictEqual(kept.settings.arrangement, "corners");
  // center-stage alternates left/right stacks, centre stays empty
  assert.deepStrictEqual([0,1,2,3,4,5].map(i => C.arrangementZone("center-stage", i)),
    ["left","right","left","right","left","right"]);
  assert.deepStrictEqual([0,1,2,3,4].map(i => C.arrangementZone("corners", i)),
    ["tl","tr","bl","br","tl"]);
  for (const id of ["bottom-row","left-rail","right-rail","top-shelf","split","full-grid"])
    assert.ok(C.isArrangement(id), id);
  assert.strictEqual(C.nextArrangement("center-stage"), "corners");
  assert.strictEqual(C.nextArrangement("full-grid"), "center-stage");
  assert.strictEqual(C.arrangementById("nope").id, "center-stage");
});

console.log(`\n${passed} tests passed`);
