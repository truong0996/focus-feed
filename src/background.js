// Focus Feed - service worker.
// 1. Turns the TikTok anonymous LIVE ruleset (src/tiktok/live-anon-rules.json) on and off with its setting.
// 2. Keeps Facebook tabs from being discarded by Chrome's Memory Saver while "Prevent auto-refresh" is on;
// a discarded tab reloads (and loses your place in the feed) when you come back to it.
// Only tabs we protected are tracked and released again, so manual chrome://discards choices on other
// tabs are left alone.
importScripts("settings.js");

var FB_URLS = ["https://www.facebook.com/*", "https://web.facebook.com/*"];
var FB_RE = /^https:\/\/(www|web)\.facebook\.com\//;
var KEY = "protectedTabs";

function wanted(cb) {
  chrome.storage.sync.get(focusDefaults(), function (s) { cb(!!(s.enabled && s.fbKeepAlive)); });
}

function tracked(cb) {
  chrome.storage.session.get({ [KEY]: [] }, function (r) { cb(r[KEY]); });
}

function setTracked(ids) {
  chrome.storage.session.set({ [KEY]: ids });
}

function setDiscardable(tabId, discardable) {
  chrome.tabs.update(tabId, { autoDiscardable: discardable }, function () { void chrome.runtime.lastError; });
}

function protect(tabId) {
  setDiscardable(tabId, false);
  tracked(function (ids) { if (ids.indexOf(tabId) < 0) setTracked(ids.concat(tabId)); });
}

function release(tabId) {
  setDiscardable(tabId, true);
  tracked(function (ids) { setTracked(ids.filter(function (id) { return id !== tabId; })); });
}

// Bring every open tab in line with the current setting.
function syncAll() {
  wanted(function (on) {
    if (on) {
      chrome.tabs.query({ url: FB_URLS }, function (tabs) { tabs.forEach(function (t) { protect(t.id); }); });
    } else {
      tracked(function (ids) { ids.forEach(function (id) { setDiscardable(id, true); }); setTracked([]); });
    }
  });
}

chrome.tabs.onUpdated.addListener(function (tabId, info, tab) {
  if (info.status !== "complete") return;
  // Without the "tabs" permission tab.url is only visible on sites we have host access to,
  // so an empty URL means the tab left Facebook.
  if (tab.url && FB_RE.test(tab.url)) {
    wanted(function (on) { if (on) protect(tabId); });
  } else {
    // A protected tab that navigated away from Facebook goes back to normal.
    tracked(function (ids) { if (ids.indexOf(tabId) >= 0) release(tabId); });
  }
});

chrome.tabs.onRemoved.addListener(function (tabId) {
  tracked(function (ids) { if (ids.indexOf(tabId) >= 0) setTracked(ids.filter(function (id) { return id !== tabId; })); });
});

// ---------------------------------------------------------------- TikTok anonymous LIVE
// Enabled rulesets survive browser restarts but are reset to the manifest default on reload/update.
function syncTiktokRules() {
  chrome.storage.sync.get(focusDefaults(), function (s) {
    var ids = ["tiktokLiveAnon"];
    var on = !!(s.enabled && s.ttLiveAnon);
    chrome.declarativeNetRequest.updateEnabledRulesets(on ? { enableRulesetIds: ids } : { disableRulesetIds: ids });
  });
}

chrome.runtime.onInstalled.addListener(function () { syncAll(); syncTiktokRules(); });
chrome.runtime.onStartup.addListener(function () { syncAll(); syncTiktokRules(); });
chrome.storage.onChanged.addListener(function (changes, area) {
  if (area !== "sync") return;
  if (changes.enabled || changes.fbKeepAlive) syncAll();
  if (changes.enabled || changes.ttLiveAnon) syncTiktokRules();
});
