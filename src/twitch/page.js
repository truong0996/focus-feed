// Focus Feed - Twitch (MAIN world, document_start).
//
// Twitch's video player runs in a Web Worker that fetches the HLS playlists itself. This script wraps
// `window.Worker` so the player worker starts with the code from src/twitch/worker.js in front of Twitch's
// own (see there for how ads are removed). It also keeps the worker supplied with what it needs to open
// backup sessions: the GQL headers the page uses (Client-ID, device id, login token, integrity token), seen
// on the page's own requests to gql.twitch.tv.
//
// Settings come from src/twitch/content.js through the data-focus-tw-ads attribute on <html> (read when a
// player worker is created, and passed on to running workers when it changes).
// `__focusTwitch.log` in the page's console lists what the worker did (ad breaks, sessions, skips).
// Test mode: `localStorage["focus:twSim"] = "120,30"` makes the worker pretend there's a 30 s ad break every
// 120 s (applies to players created afterwards; remove the key to stop).
(function () {
  "use strict";
  if (window.__focusTwPage) return;
  window.__focusTwPage = true;

  var WORKER_SRC = window.__focusTwWorkerSrc;
  try { delete window.__focusTwWorkerSrc; } catch (_) {}
  var root = document.documentElement;
  function adsOn() { return root.hasAttribute("data-focus-tw-ads"); }

  var state = { log: [], headers: {}, workers: [] };
  window.__focusTwitch = { log: state.log };
  function addLog(msg) {
    state.log.push(new Date().toTimeString().slice(0, 8) + " " + msg);
    if (state.log.length > 200) state.log.splice(0, state.log.length - 200);
    if (/[?&]focus_debug=1/.test(location.search)) console.log("[Focus Feed] twitch: " + msg);
  }

  // Other ad blockers built on TwitchAdSolutions (vaft) step aside when this is set high enough. Two
  // worker hooks fighting over the same playlists would undo each other, so this one wins while it's on.
  try {
    Object.defineProperty(window, "twitchAdSolutionsVersion", {
      configurable: true,
      get: function () { return adsOn() ? 1e9 : undefined; },
      set: function () {}
    });
  } catch (_) {}

  // ---------------------------------------------------------------- settings for the worker
  function simulate() {
    var v = "";
    try { v = localStorage.getItem("focus:twSim") || ""; } catch (_) {}
    v = v.split(",");
    return +v[0] > 0 && +v[1] > 0 ? { every: +v[0], length: +v[1] } : null;
  }
  function cfg() { return { enabled: adsOn(), headers: state.headers, simulate: simulate() }; }
  function broadcast() {
    var c = cfg();
    state.workers.forEach(function (w) { try { w.postMessage({ __focusTw: true, type: "cfg", cfg: c }); } catch (_) {} });
  }
  new MutationObserver(broadcast).observe(root, { attributes: true, attributeFilter: ["data-focus-tw-ads"] });

  // ---------------------------------------------------------------- GQL headers
  var WANT = ["authorization", "client-id", "client-integrity", "x-device-id", "device-id", "client-version", "client-session-id"];
  function captureHeaders(h) {
    if (!h) return;
    var changed = false;
    function seen(k, v) {
      k = String(k).toLowerCase();
      if (WANT.indexOf(k) < 0 || typeof v !== "string" || !v || state.headers[k] === v) return;
      state.headers[k] = v;
      changed = true;
    }
    if (typeof h.forEach === "function" && !Array.isArray(h)) h.forEach(function (v, k) { seen(k, v); });
    else if (Array.isArray(h)) h.forEach(function (p) { seen(p[0], p[1]); });
    else Object.keys(h).forEach(function (k) { seen(k, h[k]); });
    if (changed) broadcast();
  }
  var realFetch = window.fetch;
  window.fetch = function (input, init) {
    try {
      var url = typeof input === "string" ? input : input && input.url;
      if (url && url.indexOf("gql.twitch.tv/gql") >= 0) captureHeaders((init && init.headers) || (input && input.headers));
    } catch (_) {}
    return realFetch.apply(this, arguments);
  };

  // ---------------------------------------------------------------- worker hook
  var RealWorker = window.Worker;
  if (!RealWorker || !WORKER_SRC) return;

  function readSync(url) {
    var x = new XMLHttpRequest();
    x.open("GET", url, false);
    x.overrideMimeType("text/javascript");
    x.send();
    return x.status === 200 || x.status === 0 ? x.responseText : null;
  }

  // Blob URL with our code in front of the worker's, or null to leave the worker alone.
  function wrap(url, opts) {
    if (!adsOn() || (opts && opts.type === "module")) return null;
    var abs = new URL(String(url), location.href);
    if (!/(^|\.)twitch\.tv$/.test(new URL(abs.origin).hostname)) return null;
    // A blob: URL may be revoked as soon as the worker is created, so its code is inlined; an https: one is
    // loaded with importScripts (cross-origin is allowed there, and relative URLs inside keep working).
    var body;
    if (abs.protocol === "blob:") {
      body = readSync(abs.href);
      if (body === null) return null;
    } else {
      body = "importScripts(" + JSON.stringify(abs.href) + ");";
    }
    var head = WORKER_SRC + "(" + JSON.stringify(cfg()) + ");\n";
    return URL.createObjectURL(new Blob([head, body], { type: "text/javascript" }));
  }

  function attach(w) {
    w.addEventListener("message", function (e) {
      var d = e.data;
      if (!d || d.__focusTw !== true) return;
      e.stopImmediatePropagation(); // not for Twitch's handlers
      if (d.type === "log") addLog(d.msg);
    });
    state.workers.push(w);
    if (state.workers.length > 8) state.workers.shift();
  }

  function FocusWorker(url, opts) {
    var hooked = null;
    try { hooked = wrap(url, opts); } catch (e) { addLog("worker hook failed: " + (e && e.message)); }
    var w = new RealWorker(hooked || url, opts);
    if (hooked) {
      attach(w);
      addLog("hooked player worker " + String(url).slice(0, 80));
    }
    return w;
  }
  FocusWorker.prototype = RealWorker.prototype;
  try { Object.defineProperty(FocusWorker, "name", { value: "Worker" }); } catch (_) {}
  window.Worker = FocusWorker;
})();
