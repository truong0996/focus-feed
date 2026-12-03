// Focus Feed - X (isolated-world content script, document_start).
//
// X's markup has stable `data-testid` hooks (primaryColumn, sidebarColumn, trend, UserCell, …), so
// everything visual is CSS rebuilt from the settings. The current page kind is mirrored into
// <html data-focus-x="home|explore|other"> for the per-page rules. Timeline modules (Who to follow,
// Discover more) are dropped from the API responses by src/x/page.js, which reads the
// data-focus-x-* attributes set here.
(function () {
  "use strict";
  if (window.__focusX) return;
  window.__focusX = true;

  var settings = focusDefaults();
  var loaded = false; // don't switch tabs on defaults before the stored settings are known
  function on(key) { return settings.enabled && !!settings[key]; }
  var root = document.documentElement;

  // ---------------------------------------------------------------- page kind
  function pageKind(path) {
    if (path === "/home") return "home";
    if (/^\/explore(\/|$)/.test(path)) return "explore";
    return "other";
  }

  // ---------------------------------------------------------------- css
  var SIDE = "[data-testid=sidebarColumn] ";
  function hide(list) { return list.join(",") + "{display:none!important}"; }

  function buildCss() {
    var css = "";
    if (on("xFollowing")) {
      // The first home tab is "For you" (then Following, then pinned lists).
      css += hide(["html[data-focus-x=home] [data-testid=primaryColumn] [role=tablist]>[role=presentation]:first-child"]);
    }
    if (on("xTrends")) {
      // Sidebar boxes: "What's happening" (trends) and "Today's News". The wrapper div draws the box border.
      css += hide([SIDE + "div:has(> section [data-testid=trend])", SIDE + "div:has(> [data-testid=news_sidebar])"]);
    }
    if (on("xExplore")) {
      // Keep the search box at the top; hide the Explore tabs and their feed. Search results (/search) stay.
      css += hide([
        "html[data-focus-x=explore] [data-testid=primaryColumn] nav[role=navigation]",
        "html[data-focus-x=explore] [data-testid=primaryColumn] section"
      ]);
    }
    if (on("xWhoToFollow")) {
      css += hide([SIDE + "div:has(> aside [data-testid=UserCell])", "header nav a[href='/i/connect_people']"]);
    }
    if (on("xPremium")) {
      css += hide([
        SIDE + "div:has(> aside a[href^='/i/premium'])",
        "header nav a[href^='/i/premium']", "header nav a[href^='/i/verified-orgs']",
        "[role=menu] a[href^='/i/premium']", "[role=menu] a[href^='/i/verified-orgs']",
        "[data-testid=verified_profile_upsell]", "[data-testid=profileAnalyticsUpsell]"
      ]);
    }
    if (on("xGrok")) {
      // viewBox 0 0 33 32 is the Grok logo; aria-labels are localized, so they're only a fallback.
      css += hide([
        "header nav a[href='/i/grok']", "[role=menu] a[href='/i/grok']", "[data-testid=GrokDrawer]",
        "[data-testid=tweet] button:has(svg[viewBox='0 0 33 32'])", "button[aria-label='Grok actions']"
      ]);
    }
    if (on("xMetrics")) {
      css += hide([
        "[data-testid=tweet] [role=group] [data-testid=app-text-transition-container]",
        "[data-testid=tweet] [role=group] a[href$='/analytics']"
      ]);
    }
    return css;
  }

  var styleEl = null;
  function updateCss() {
    if (!styleEl) { styleEl = document.createElement("style"); styleEl.id = "focus-x-style"; }
    var parent = document.head || root;
    if (!styleEl.isConnected) parent.appendChild(styleEl);
    styleEl.textContent = buildCss();
  }

  // ---------------------------------------------------------------- Following tab
  // X remembers the selected home tab, so this normally clicks once and never again.
  var tabObserver = null, tabTimer = 0;
  function stopTabWatch() {
    if (tabObserver) { tabObserver.disconnect(); tabObserver = null; }
    clearTimeout(tabTimer);
  }
  function trySelectFollowing() {
    var tabs = document.querySelectorAll("[data-testid=primaryColumn] [role=tablist] [role=tab]");
    if (tabs.length < 2) return false;
    if (tabs[0].getAttribute("aria-selected") === "true") tabs[1].click();
    return true;
  }
  function selectFollowing() {
    stopTabWatch();
    if (!loaded || !on("xFollowing") || pageKind(location.pathname) !== "home") return;
    if (trySelectFollowing()) return;
    tabObserver = new MutationObserver(function () { if (trySelectFollowing()) stopTabWatch(); });
    tabObserver.observe(root, { childList: true, subtree: true });
    tabTimer = setTimeout(stopTabWatch, 15000);
  }

  // ---------------------------------------------------------------- navigation
  var lastPath = "";
  function onNavigate() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    root.setAttribute("data-focus-x", pageKind(lastPath));
    selectFollowing();
  }
  // X navigates with history.pushState; the Navigation API reports it (see src/instagram/content.js).
  if (window.navigation && navigation.addEventListener) navigation.addEventListener("currententrychange", onNavigate);
  window.addEventListener("popstate", onNavigate);
  setInterval(onNavigate, 1000);
  document.addEventListener("DOMContentLoaded", updateCss);

  // ---------------------------------------------------------------- wiring
  function mirror() {
    // Read synchronously by src/x/page.js whenever a response comes in.
    root.toggleAttribute("data-focus-x-wtf", on("xWhoToFollow"));
    root.toggleAttribute("data-focus-x-related", on("xDiscover"));
    root.toggleAttribute("data-focus-x-premium", on("xPremium"));
  }
  function apply() {
    mirror();
    updateCss();
    lastPath = "";
    onNavigate();
  }
  function load() { chrome.storage.sync.get(focusDefaults(), function (s) { settings = s; loaded = true; apply(); }); }
  mirror(); // defaults until storage loads
  onNavigate();
  updateCss();
  load();
  chrome.storage.onChanged.addListener(function (changes, area) { if (area === "sync") load(); });
})();
