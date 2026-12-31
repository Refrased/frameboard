/* Frameboard service worker — event-driven only. Sleeps when idle; no polling, no alarms. */
importScripts("core.js");
var C = self.FRAMEBOARD_CORE;
var KEY = C.BRAND.storageKey;

function loadState(cb) {
  chrome.storage.local.get([KEY, C.BRAND.legacyStorageKey], function (data) {
    var state = C.isValidState(data[KEY]) ? data[KEY] : data[C.BRAND.legacyStorageKey];
    if (!C.isValidState(state)) state = C.seedState();
    C.ensureSettings(state);
    cb(state);
  });
}

function saveToInbox(title, url) {
  var clean = C.normalizeUrl(url);
  if (!clean) return;
  loadState(function (state) {
    var inbox = C.ensureInbox(state);
    var exists = C.allLinks(state).some(function (e) { return e.link.url === clean; });
    if (!exists) inbox.links.unshift(C.makeLink(title, clean));
    var patch = {};
    patch[KEY] = state;
    chrome.storage.local.set(patch, function () {
      chrome.action.setBadgeBackgroundColor({ color: "#ff4655" });
      chrome.action.setBadgeText({ text: exists ? "=" : "✓" });
      setTimeout(function () { chrome.action.setBadgeText({ text: "" }); }, 1600);
    });
  });
}

chrome.runtime.onInstalled.addListener(function () {
  loadState(function (state) {
    var patch = {};
    patch[KEY] = state;
    chrome.storage.local.set(patch);
  });
  chrome.contextMenus.removeAll(function () {
    chrome.contextMenus.create({
      id: "reframe-save-page",
      title: "Save page to " + C.BRAND.name + " Inbox",
      contexts: ["page"]
    });
    chrome.contextMenus.create({
      id: "reframe-save-link",
      title: "Save link to " + C.BRAND.name + " Inbox",
      contexts: ["link"]
    });
  });
});

chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (info.menuItemId === "reframe-save-link" && info.linkUrl) {
    saveToInbox(info.selectionText || C.domainOf(info.linkUrl), info.linkUrl);
  } else if (info.menuItemId === "reframe-save-page") {
    saveToInbox((tab && tab.title) || info.pageUrl, info.pageUrl);
  }
});

chrome.commands.onCommand.addListener(function (command) {
  if (command !== "quick-save") return;
  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    var tab = tabs && tabs[0];
    if (tab && tab.url) saveToInbox(tab.title, tab.url);
  });
});
