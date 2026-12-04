// Focus Feed - Threads (isolated-world content script, document_start).
//
// Sponsored posts and suggested accounts are removed from the feed data by src/threads/page.js, which
// reads the data-focus-th-* attributes set here. This script handles the Following redirect and the
// Trending/suggestion CSS; the current page kind is mirrored into <html data-focus-th="home|search|other">.
(function () {
  "use strict";
  if (window.__focusThreads) return;
  window.__focusThreads = true;

  var settings = focusDefaults();
  var loaded = false; // don't redirect on defaults before the stored settings are known
  function on(key) { return settings.enabled && !!settings[key]; }
  var root = document.documentElement;

  // ---------------------------------------------------------------- page kind
  function pageKind() {
    if (location.pathname === "/") return "home";
    // The Search page without a query shows trends and suggested accounts; results (?q=…) are left alone.
    if (location.pathname === "/search" && !new URLSearchParams(location.search).get("q")) return "search";
    return "other";
  }

  // ---------------------------------------------------------------- css
  function buildCss() {
    var css = "";
    if (on("thTrends")) {
      var trend = "a[href*='serp_type=trends']";
      var rightCol = "div:has(> div > footer)";
      css += [
        // "Trending now" lists: the right sidebar (wide windows; the same list holds "Follow suggestions")
        // and the Search page. Rows link to /search?…&serp_type=trends; the list is three divs above.
        "div:has(> div > div > div > " + trend + ")", "div:has(> div > div > " + trend + ")",
        // Post and profile pages: the right column (the one with the footer) has its own "Follow suggestions"
        // box, outside the Trending list. Loaded, it's one div (h2 + account rows); while loading, the h2 and
        // a skeleton list are separate siblings. The author card and Quotes above it have no h2.
        rightCol + " > div > div:has(> div > h2)",
        rightCol + " > div > div:has(> h2)", rightCol + " > div > div:has(> h2) ~ div",
        // Search page: suggested accounts, and the "Topics picked for you" box (a heading + /search?q= chips).
        "html[data-focus-th=search] [data-pagelet^=threads_search_recommended_users]",
        "html[data-focus-th=search] div:has(> div > h2):has(a[href^='/search?q='])"
      ].join(",") + "{display:none!important}";
    }
    return css;
  }

  var styleEl = null;
  function updateCss() {
    if (!styleEl) { styleEl = document.createElement("style"); styleEl.id = "focus-th-style"; }
    var parent = document.head || root;
    if (!styleEl.isConnected) parent.appendChild(styleEl);
    styleEl.textContent = buildCss();
  }

  // ---------------------------------------------------------------- Following feed
  // Threads always opens "/" on the For you feed. A full page load is redirected before anything renders;
  // in-app clicks on Home/logo links are turned into a click on the (menu) Following link so the switch
  // stays a fast in-app navigation.
  function goFollowing() {
    var link = document.querySelector("a[href='/following']");
    if (link) link.click(); else location.replace("/following" + location.search);
  }
  document.addEventListener("click", function (e) {
    if (!on("thFollowing") || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest && e.target.closest("a[href='/']");
    if (!a || !document.querySelector("a[href='/following']")) return;
    e.preventDefault();
    e.stopPropagation();
    goFollowing();
  }, true);

  // ---------------------------------------------------------------- navigation
  var lastHref = "";
  function onNavigate() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    var kind = pageKind();
    root.setAttribute("data-focus-th", kind);
    if (kind === "home" && loaded && on("thFollowing")) goFollowing();
  }
  // Threads navigates with history.pushState; the Navigation API reports it (see src/instagram/content.js).
  if (window.navigation && navigation.addEventListener) navigation.addEventListener("currententrychange", onNavigate);
  window.addEventListener("popstate", onNavigate);
  setInterval(onNavigate, 1000);
  document.addEventListener("DOMContentLoaded", updateCss);

  // ---------------------------------------------------------------- wiring
  function mirror() {
    // Read synchronously by src/threads/page.js whenever feed data comes in.
    root.toggleAttribute("data-focus-th-ads", on("thAds"));
    root.toggleAttribute("data-focus-th-sugg", on("thSuggested"));
  }
  function apply() {
    mirror();
    updateCss();
    lastHref = "";
    onNavigate();
  }
  function load() { chrome.storage.sync.get(focusDefaults(), function (s) { settings = s; loaded = true; apply(); }); }
  mirror(); // defaults until storage loads
  onNavigate();
  updateCss();
  load();
  chrome.storage.onChanged.addListener(function (changes, area) { if (area === "sync") load(); });
})();
