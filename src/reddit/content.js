// Focus Feed - Reddit (isolated-world content script, document_start).
//
// Promoted posts: `.promotedlink` is the class Reddit puts on ads in both the new (shreddit) and the old UI.
// This is what the "Reddit Promoted Ad Blocker" extension did, so it replaces it. (uBlock Origin also hides
// Reddit ads; nothing else ad-related is done here.)
//
// Everything else is CSS rebuilt from the settings. The current page kind is mirrored into
// <html data-focus-rd="home|blocked|other">. A few parts of the new UI live in open shadow roots
// (left nav top section, search dropdown), which page CSS can't reach, so a small <style> is put into
// those shadow roots too.
(function () {
  "use strict";
  if (window.__focusReddit) return;
  window.__focusReddit = true;

  var settings = focusDefaults();
  var loaded = false; // don't switch tabs on defaults before the stored settings are known
  function on(key) { return settings.enabled && !!settings[key]; }
  var root = document.documentElement;
  var OLD = location.hostname === "old.reddit.com";

  // ---------------------------------------------------------------- page kind
  function pageKind(path) {
    if (path === "/") return "home";
    if (on("rdPopular") && /^\/(r\/(popular|all)|news|explore)(\/|$)/.test(path)) return "blocked";
    return "other";
  }

  // ---------------------------------------------------------------- css
  function hide(list) { return list.join(",") + "{display:none!important}"; }

  function buildCss() {
    var css = "";
    if (on("rdPromoted")) css += hide([".promotedlink"]);
    if (OLD) return css;
    if (on("rdFollowing")) {
      css += hide(["html[data-focus-rd=home] shreddit-feed-tabs button[data-feed-token=for-you]"]);
    }
    if (on("rdPopular")) {
      css += "html[data-focus-rd=blocked] #main-content>*{display:none!important}" +
             "html[data-focus-rd=blocked] #main-content::before{content:\"Hidden by Focus Feed\";display:block;" +
             "padding:64px 16px;text-align:center;opacity:.6;font-size:15px}";
    }
    if (on("rdRecent")) css += hide(["#right-sidebar-contents aside:has(> recent-posts)", "recent-posts"]);
    if (on("rdRelated")) {
      // "Related answers" under the comments and "Related posts" in the right rail of a post page.
      css += hide(["div:has(> [id^=answers-suggested-queries])", "[data-slug=pdp_right_rail_related]"]);
    }
    return css;
  }

  // CSS for the shadow roots: host selector -> css text.
  function shadowCss() {
    if (OLD) return {};
    return {
      "left-nav-top-section": on("rdPopular") ? hide(["#popular-posts", "#news-posts", "#explore-communities"]) : "",
      "reddit-search-large": on("rdTrending") ? hide(["[id$=_trending_query]", "[id$=_trending_query] ~ *"]) : ""
    };
  }

  var styleEl = null;
  function updateCss() {
    if (!styleEl) { styleEl = document.createElement("style"); styleEl.id = "focus-rd-style"; }
    var parent = document.head || root;
    if (!styleEl.isConnected) parent.appendChild(styleEl);
    styleEl.textContent = buildCss();
    updateShadowCss();
  }

  function updateShadowCss() {
    var map = shadowCss();
    Object.keys(map).forEach(function (sel) {
      var host = document.querySelector(sel);
      var sr = host && host.shadowRoot;
      if (!sr) return;
      var el = sr.getElementById("focus-rd-shadow-style");
      if (!el) {
        if (!map[sel]) return;
        el = document.createElement("style");
        el.id = "focus-rd-shadow-style";
        sr.appendChild(el);
      }
      if (el.textContent !== map[sel]) el.textContent = map[sel];
    });
  }

  // ---------------------------------------------------------------- Following tab
  // Reddit remembers the selected home tab, so this normally clicks once and never again.
  var tabObserver = null, tabTimer = 0;
  function stopTabWatch() {
    if (tabObserver) { tabObserver.disconnect(); tabObserver = null; }
    clearTimeout(tabTimer);
  }
  function trySelectFollowing() {
    var tabs = document.querySelector("shreddit-feed-tabs");
    var btn = tabs && tabs.querySelector("button[data-feed-token=following]");
    if (!btn) return false;
    if (tabs.getAttribute("current-feed") !== "following") btn.click();
    return true;
  }
  function selectFollowing() {
    stopTabWatch();
    if (OLD || !loaded || !on("rdFollowing") || pageKind(location.pathname) !== "home") return;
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
    root.setAttribute("data-focus-rd", pageKind(lastPath));
    selectFollowing();
  }
  // The new UI navigates in-page; the Navigation API reports it (see src/instagram/content.js).
  if (window.navigation && navigation.addEventListener) navigation.addEventListener("currententrychange", onNavigate);
  window.addEventListener("popstate", onNavigate);
  // Also re-attaches the shadow-root styles when Reddit re-creates the nav or the search box.
  setInterval(function () { onNavigate(); updateShadowCss(); }, 1000);
  document.addEventListener("DOMContentLoaded", updateCss);

  // ---------------------------------------------------------------- wiring
  function apply() {
    updateCss();
    lastPath = "";
    onNavigate();
  }
  function load() { chrome.storage.sync.get(focusDefaults(), function (s) { settings = s; loaded = true; apply(); }); }
  onNavigate();
  updateCss();
  load();
  chrome.storage.onChanged.addListener(function (changes, area) { if (area === "sync") load(); });
})();
