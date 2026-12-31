"use strict";
var C = window.FRAMEBOARD_CORE;
var KEY = C.BRAND.storageKey;
var titleEl = document.getElementById("title");
var urlEl = document.getElementById("url");
var boardEl = document.getElementById("board");
var noteEl = document.getElementById("note");
document.title = "Save to " + C.BRAND.name;
document.getElementById("brand-name").textContent = C.BRAND.name;
var state = null;

function note(msg) {
  noteEl.textContent = msg;
  noteEl.hidden = !msg;
}

chrome.storage.local.get([KEY, C.BRAND.legacyStorageKey], function (data) {
  var stored = C.isValidState(data[KEY]) ? data[KEY] : data[C.BRAND.legacyStorageKey];
  state = C.isValidState(stored) ? stored : C.seedState();
  C.ensureSettings(state);
  state.pages.forEach(function (page) {
    var group = document.createElement("optgroup");
    group.label = page.name;
    page.boards.forEach(function (board) {
      var opt = document.createElement("option");
      opt.value = board.id;
      opt.textContent = board.name;
      group.appendChild(opt);
    });
    boardEl.appendChild(group);
  });
  var inbox = C.ensureInbox(state);
  boardEl.value = inbox.id;
});

/* activeTab grant from clicking the toolbar icon exposes title/url — no tabs permission. */
chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
  var tab = tabs && tabs[0];
  if (tab) {
    titleEl.value = tab.title || "";
    urlEl.value = tab.url || "";
    if (!C.normalizeUrl(tab.url)) note("This page can't be saved (browser-internal page).");
  }
});

document.getElementById("save").addEventListener("click", function () {
  var url = C.normalizeUrl(urlEl.value);
  if (!url) { note("That URL doesn't look saveable."); return; }
  if (!state) return;
  var found = C.findBoard(state, boardEl.value);
  var board = found ? found.board : C.ensureInbox(state);
  var dupe = C.allLinks(state).some(function (e) { return e.link.url === url; });
  if (dupe) { note("Already saved somewhere in " + C.BRAND.name + "."); return; }
  board.links.unshift(C.makeLink(titleEl.value, url));
  var patch = {};
  patch[KEY] = state;
  chrome.storage.local.set(patch, function () { window.close(); });
});

document.getElementById("open").addEventListener("click", function () {
  chrome.tabs.create({ url: "chrome://newtab" });
  window.close();
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Enter") document.getElementById("save").click();
});
