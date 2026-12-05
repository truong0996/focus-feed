// Focus Feed - TikTok (isolated-world content script, document_start).
//
// Everything visual is CSS keyed on TikTok's data-e2e hooks, plus the component names inside its generated
// class names (`css-<hash>-<build>--DivUserSkylightContainer`): the hash and build id change, the
// `--Name` part doesn't, so those are matched with [class*='--Name']. The current page kind is mirrored
// into <html data-focus-tt="foryou|following|explore|live|room|other"> for the per-page rules.
// Ads in the For You feed are already removed by uBlock Origin (Lite).
//
// Anonymous stories and LIVE are handled by src/tiktok/page.js and the service worker (see there); this
// script mirrors those settings into <html data-focus-tt-story-anon / data-focus-tt-live-anon>.
(function () {
  "use strict";
  if (window.__focusTiktok) return;
  window.__focusTiktok = true;

  var settings = focusDefaults();
  var loaded = false; // don't redirect on defaults before the stored settings are known
  function on(key) { return settings.enabled && !!settings[key]; }
  var root = document.documentElement;

  // ---------------------------------------------------------------- page kind
  function kindOf(path) {
    if (path === "/" || path === "/foryou") return "foryou";
    if (path === "/following") return "following";
    if (/^\/explore(\/|$)/.test(path)) return "explore";
    if (/^\/live(\/|$)/.test(path)) return "live"; // LIVE discovery; rooms are /@user/live
    if (/^\/@[^/]+\/live\/?$/.test(path)) return "room";
    return "other";
  }

  // ---------------------------------------------------------------- css
  function hide(list) { return list.join(",") + "{display:none!important}"; }
  // Side-nav entries sit in a wrapper (a div or an h2) under the nav container.
  function navItem(e2e) { return "[class*='--DivMainNavContainer'] > :has(a[data-e2e=" + e2e + "])"; }
  // The page body is <main> on most pages (LIVE: #tiktok-live-main-container-id) but a div on Explore;
  // both kinds carry a main-content-* id on the feed pages.
  function blockPage(kind, text) {
    var main = "html[data-focus-tt=" + kind + "] :is(main,[id^=main-content-])";
    return main + ">*{display:none!important}" +
      main + "::before{content:\"" + text + "\";display:block;padding:64px 16px;text-align:center;opacity:.6;font-size:15px}";
  }
  function blocked(kind) { return (kind === "explore" && on("ttExplore")) || (kind === "live" && on("ttLive")); }

  function buildCss() {
    var css = "";
    if (on("ttFollowing")) css += hide([navItem("nav-foryou")]);
    if (on("ttExplore")) {
      css += hide([navItem("nav-explore")]);
      css += blockPage("explore", "Explore is hidden by Focus Feed");
    }
    if (on("ttLive")) {
      css += hide([navItem("nav-live")]);
      css += blockPage("live", "LIVE is hidden by Focus Feed");
    }
    if (on("ttStories")) {
      // The Stories bar above the Following feed ("Skylight"), with its "N Stories" chip.
      css += hide(["[class*='--DivUserSkylightContainer']"]);
    }
    if (on("ttSuggested")) {
      // Profile pages: the "Suggested accounts" carousel and the button that opens it.
      css += hide(["[data-e2e=show-suggested-accounts]", "[class*='--DivUserCardListContainer']"]);
    }
    if (on("ttUpsells")) {
      css += hide([
        "[class*='--DivSideNavUtilitiesSlot']", "[data-e2e=side-nav-utilities]", // Get Coins / Get App
        "[data-e2e=LivePage-GetCoin]", navItem("nav-shop")
      ]);
    }
    return css;
  }

  var styleEl = null;
  function updateCss() {
    if (!styleEl) { styleEl = document.createElement("style"); styleEl.id = "focus-tt-style"; }
    var parent = document.head || root;
    if (!styleEl.isConnected) parent.appendChild(styleEl);
    styleEl.textContent = buildCss();
  }

  // Hidden pages still autoplay their previews (the LIVE one with sound), so keep them paused.
  function pauseAll() { [].forEach.call(document.querySelectorAll("video"), function (v) { v.pause(); }); }
  document.addEventListener("play", function (e) {
    if (blocked(root.getAttribute("data-focus-tt")) && e.target.pause) e.target.pause();
  }, true);

  // ---------------------------------------------------------------- Following feed
  // A full page load of For You is redirected before anything renders. In-app clicks on links to it
  // (logo, For You tab) become a click on the Following tab, so the switch stays an in-app navigation.
  function followingLink() { return document.querySelector("a[data-e2e=nav-following]"); }
  function goFollowing() {
    var link = followingLink();
    if (link) link.click(); else location.replace("/following");
  }
  document.addEventListener("click", function (e) {
    if (!on("ttFollowing") || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest && e.target.closest("a[href]");
    if (!a || a.origin !== location.origin || kindOf(a.pathname) !== "foryou" || !followingLink()) return;
    e.preventDefault();
    e.stopPropagation();
    goFollowing();
  }, true);

  // ---------------------------------------------------------------- navigation
  var lastPath = "";
  function onNavigate() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    var kind = kindOf(lastPath);
    root.setAttribute("data-focus-tt", kind);
    if (blocked(kind)) pauseAll();
    if (kind === "foryou" && loaded && on("ttFollowing")) goFollowing();
  }
  // TikTok navigates with history.pushState; the Navigation API reports it (see src/instagram/content.js).
  if (window.navigation && navigation.addEventListener) navigation.addEventListener("currententrychange", onNavigate);
  window.addEventListener("popstate", onNavigate);
  setInterval(onNavigate, 1000);
  document.addEventListener("DOMContentLoaded", updateCss);

  // ---------------------------------------------------------------- wiring
  function mirror() {
    // Read synchronously by src/tiktok/page.js when a request goes out.
    root.toggleAttribute("data-focus-tt-story-anon", on("ttStorySeen"));
    root.toggleAttribute("data-focus-tt-live-anon", on("ttLiveAnon"));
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
