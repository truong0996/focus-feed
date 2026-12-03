// Focus Feed - keep Facebook from refreshing itself after you've been away (isolated world).
// Merged from "Disable FB Auto-Refresh": Facebook reloads the feed when it decides the tab was idle,
// and Chrome reloads tabs it discarded to save memory. The service worker (src/background.js) stops
// the discarding; this script periodically fires focus/click events so Facebook sees activity, and
// plays a silent looping sound (started on your first click/keypress, as Chrome requires) so Chrome
// doesn't freeze the tab's timers while it's in the background.
(function () {
  "use strict";
  if (window.__focusKeepAlive) return;
  window.__focusKeepAlive = true;

  var settings = focusDefaults();
  var timer = null;
  var audio = null;
  var SILENT_WAV = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

  function on() { return settings.enabled && !!settings.fbKeepAlive; }

  function ping() {
    window.dispatchEvent(new Event("focus"));
    if (document.body) document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }

  function startAudio() {
    if (!on() || audio) return;
    try {
      audio = new Audio(SILENT_WAV);
      audio.loop = true;
      audio.volume = 0;
      audio.play().catch(function () { audio = null; }); // retried on the next interaction
    } catch (_) { audio = null; }
  }

  function stopAudio() {
    if (!audio) return;
    try { audio.pause(); } catch (_) {}
    audio = null;
  }

  function apply() {
    if (timer) { clearInterval(timer); timer = null; }
    if (!on()) { stopAudio(); return; }
    var sec = Math.max(5, parseInt(settings.fbKeepAliveSec, 10) || 10);
    timer = setInterval(ping, sec * 1000);
  }

  document.addEventListener("click", function (e) { if (e.isTrusted) startAudio(); }, true);
  document.addEventListener("keydown", function (e) { if (e.isTrusted) startAudio(); }, true);

  function load() { chrome.storage.sync.get(focusDefaults(), function (s) { settings = s; apply(); }); }
  load();
  chrome.storage.onChanged.addListener(function (changes, area) { if (area === "sync") load(); });
})();
