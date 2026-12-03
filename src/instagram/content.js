// Focus Feed - Instagram (isolated-world content script, document_start).
// Feature set follows Antigram (MIT, github.com/aymyo/antigram), reimplemented with CSS injected at
// document_start so nothing flashes before it is hidden. The current page kind is mirrored into
// <html data-focus-ig="..."> so per-page rules keep working across Instagram's SPA navigation.
(function () {
  "use strict";
  if (window.__focusInstagram) return;
  window.__focusInstagram = true;

  var settings = focusDefaults();
  function on(key) { return settings.enabled && !!settings[key]; }

  // ---------------------------------------------------------------- page kind
  function pageKind(path) {
    if (path === "/") return "home";
    if (/^\/reels(\/|$)/.test(path) || /^\/[^/]+\/reels\/?$/.test(path)) return "reels";
    if (/^\/explore(\/|$)/.test(path)) return "explore";
    if (/^\/stories(\/|$)/.test(path)) return "stories";
    return "other";
  }

  // ---------------------------------------------------------------- css
  function blockPage(kind, text) {
    var root = "html[data-focus-ig=" + kind + "] [role=main]";
    return root + ">*{display:none!important}" +
      root + "::before{content:\"" + text + "\";display:block;padding:64px 16px;text-align:center;opacity:.6;font-size:15px}";
  }

  function buildCss() {
    var css = "";
    if (on("igReels")) {
      css += "a[href='/reels/'],a[href$='/reels/'][role=tab]{display:none!important}";
      css += blockPage("reels", "Reels are hidden by Focus Feed");
    }
    if (on("igExplore")) {
      css += "a[href='/explore/']{display:none!important}";
      css += blockPage("explore", "Explore is hidden by Focus Feed");
    }
    if (on("igStories")) {
      css += "[data-pagelet=story_tray]{display:none!important}";
      css += "html[data-focus-ig=stories] body>*{display:none!important}" +
             "html[data-focus-ig=stories] body::before{content:\"Stories are hidden by Focus Feed\";display:block;padding:64px 16px;text-align:center;color:#a8a8a8;font:15px system-ui,sans-serif}";
    }
    // Home rules key on data-focus-ig-home rather than data-focus-ig=home: see markHome().
    if (on("igPosts")) {
      css += "html[data-focus-ig-home] [role=main] article," +
             "html[data-focus-ig-home] [role=main] [data-visualcompletion=loading-state]{display:none!important}";
    }
    if (on("igSuggested")) {
      // Right-hand "Suggested for you" block on the home page: its header links to /explore/people/.
      css += "html[data-focus-ig-home] div:has(> div > div > a[href^='/explore/people/'])," +
             "html[data-focus-ig-home] div:has(> div > a[href^='/explore/people/'])+div{display:none!important}";
      css += "html[data-focus-ig-home] a[href^='/explore/people/']{display:none!important}";
    }
    if (on("igThreads")) {
      css += "a[href*='threads.net'],a[href*='threads.com']{display:none!important}";
    }
    return css;
  }

  var styleEl = null;
  function updateCss() {
    if (!styleEl) { styleEl = document.createElement("style"); styleEl.id = "focus-ig-style"; }
    var parent = document.head || document.documentElement;
    if (!styleEl.isConnected) parent.appendChild(styleEl);
    styleEl.textContent = buildCss();
  }

  // ---------------------------------------------------------------- navigation
  // The URL changes the moment you click a link, but Instagram keeps the home page on screen for a few
  // hundred ms until the next page has loaded. If the home rules followed the URL, the hidden home items
  // would flash back in that gap, so data-focus-ig-home stays on until the home content is unmounted.
  var leaveObserver = null, leaveTimer = 0;
  function stopLeaving() {
    if (leaveObserver) { leaveObserver.disconnect(); leaveObserver = null; }
    clearTimeout(leaveTimer);
  }
  function markHome(isHome) {
    var root = document.documentElement;
    if (isHome) { stopLeaving(); root.setAttribute("data-focus-ig-home", ""); return; }
    if (!root.hasAttribute("data-focus-ig-home") || leaveObserver) return;
    function done() { stopLeaving(); root.removeAttribute("data-focus-ig-home"); }
    // The stories tray is only rendered on home (hidden or not), so it marks the home page being on screen.
    function homeGone() { return !document.querySelector("[data-pagelet=story_tray]"); }
    if (homeGone()) { done(); return; }
    leaveObserver = new MutationObserver(function () { if (homeGone()) done(); });
    leaveObserver.observe(document.documentElement, { childList: true, subtree: true });
    leaveTimer = setTimeout(done, 5000);
  }

  var lastHref = "";
  function onNavigate() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    var kind = pageKind(location.pathname);
    document.documentElement.setAttribute("data-focus-ig", kind);
    markHome(kind === "home");
    if (kind === "home" && on("igFollowing")) {
      var q = new URLSearchParams(location.search);
      var v = q.get("variant");
      if (v === null || v === "home") {
        q.set("variant", "following");
        location.replace("/?" + q.toString());
      }
    }
  }

  // Instagram navigates with history.pushState. The Navigation API reports those (and back/forward)
  // to content scripts too; the interval is only a fallback for browsers without it, since Chrome
  // throttles timers hard in hidden or occluded tabs.
  if (window.navigation && navigation.addEventListener) navigation.addEventListener("currententrychange", onNavigate);
  window.addEventListener("popstate", onNavigate);
  setInterval(onNavigate, 500);
  // Re-attach the style if Instagram rebuilds <head>.
  document.addEventListener("DOMContentLoaded", updateCss);

  function apply() {
    // Read synchronously by src/instagram/page.js when a request goes out.
    document.documentElement.toggleAttribute("data-focus-ig-anon", on("igStorySeen"));
    updateCss();
    lastHref = "";
    onNavigate();
  }
  function load() { chrome.storage.sync.get(focusDefaults(), function (s) { settings = s; apply(); }); }
  document.documentElement.toggleAttribute("data-focus-ig-anon", on("igStorySeen")); // defaults until storage loads
  onNavigate();
  updateCss();
  load();
  chrome.storage.onChanged.addListener(function (changes, area) { if (area === "sync") load(); });
})();
