// Focus Feed - TikTok (isolated-world content script, document_start).
//
// Everything visual is CSS keyed on TikTok's data-e2e hooks, its few hand-written class names
// (user-avatar-container, user-profile-header, skylight-*) and the structure around them. The generated
// class names (`css-<hash> <hash><n>`) are useless as hooks: since December 2026 they no longer contain
// component names. The current page kind is mirrored into
// <html data-focus-tt="foryou|following|explore|live|room|other"> for the per-page rules.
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
  function svgUrl(svg) { return "url(\"data:image/svg+xml," + encodeURIComponent(svg) + "\")"; }
  // The Following tab's own icon, copied from the page whenever it's on screen (see captureFollowIcon) and
  // kept in TikTok's localStorage, so it always matches TikTok's current design. Until it has been seen
  // once, a hand-drawn look-alike stands in. Both are used as a mask so they take the nav's text color.
  var FOLLOW_KEY = "focus:ttFollowIcon";
  var followIcon = null; // { url, size }
  try { followIcon = JSON.parse(localStorage.getItem(FOLLOW_KEY)); } catch (_) {}
  // The page can write that storage too, so only accept what svgUrl() produces before putting it in CSS.
  if (!followIcon || !/^url\("data:image\/svg\+xml,[^"\\]*"\)$/.test(followIcon.url) ||
      !(followIcon.size > 0 && followIcon.size < 100)) followIcon = null;
  var FALLBACK_ICON = svgUrl(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48' fill='none' stroke='#000' stroke-width='4' " +
    "stroke-linecap='round' stroke-linejoin='round'><circle cx='20' cy='15' r='7'/>" +
    "<path d='M7 41c0-7.7 5.8-13 13-13 3.4 0 6.3 1 8.5 2.8'/><path d='M43 34H30m5-5-5 5 5 5'/></svg>");
  // Each side-nav entry sits in its own wrapper, which keeps its height when only the link is hidden. The
  // wrapper is an h2 on For You and Explore but a plain div on other pages (profile, Following, Messages,
  // search), so it's recognized by the "More" entry that follows it in the same list. The link itself is
  // hidden too, in case that structure changes (it only leaves a gap).
  function navItem(e2e) {
    var link = "a[data-e2e=" + e2e + "]";
    return ":has(" + link + "):has(~ * [data-e2e=nav-more-menu])," + link;
  }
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
      // The Stories bar above the Following feed ("Skylight"), with its "N Stories" chip. The bar only has a
      // skylight-* class while it loads; after that it's just the block before the first video.
      css += hide(["[class*='skylight-']", "#column-list-container > div:first-child:has(+ article)"]);
    }
    if (on("ttSideFollowing")) {
      // Left sidebar: the "Following accounts" heading and list (with "See all") share one container. When
      // the sidebar is collapsed (narrow windows or the collapse button) it's a stack of bare avatars instead.
      css += hide([
        "div:has(> [data-e2e=following-accounts])",
        "div:has(> [data-e2e=collapsed-following-avatar-stack])",
        "[data-e2e=collapsed-following-avatar-stack]"
      ]);
      // A new story swaps the Following tab's icon for the author's avatar. Hide the avatar and draw a plain
      // follow icon in its place.
      var icon = "[data-e2e=nav-following] div";
      css += hide([icon + " > .user-avatar-container"]);
      var url = followIcon ? followIcon.url : FALLBACK_ICON, size = followIcon ? followIcon.size + "px" : "1em";
      css += icon + ":has(> .user-avatar-container)::before{content:\"\";display:block;width:" + size + ";height:" + size +
        ";background:currentColor;-webkit-mask:" + url + " center/contain no-repeat;mask:" + url + " center/contain no-repeat}";
    }
    if (on("ttSuggested")) {
      // Profile pages: the "Suggested accounts" carousel (its wrapper is always there, right below the header,
      // and has no height until opened) and the button that opens it.
      css += hide(["[data-e2e=show-suggested-accounts]", ".user-profile-header + div"]);
    }
    if (on("ttUpsells")) {
      css += hide([
        "[data-e2e=side-nav-utilities]", // Get Coins / Get App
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

  // The plain Following icon, when it's showing instead of an avatar. On /following it's the "active" variant.
  var followIconChecked = false; // once per page load
  function captureFollowIcon() {
    if (followIconChecked || !on("ttSideFollowing") || kindOf(location.pathname) === "following") return;
    var svg = document.querySelector("a[data-e2e=nav-following] svg");
    if (!svg) return;
    followIconChecked = true;
    var copy = svg.cloneNode(true);
    copy.removeAttribute("class");
    copy.setAttribute("width", "48");
    copy.setAttribute("height", "48");
    var next = { url: svgUrl(new XMLSerializer().serializeToString(copy)), size: Math.round(svg.getBoundingClientRect().width) || 24 };
    if (followIcon && followIcon.url === next.url && followIcon.size === next.size) return;
    followIcon = next;
    try { localStorage.setItem(FOLLOW_KEY, JSON.stringify(next)); } catch (_) {}
    updateCss();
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
  setInterval(function () { onNavigate(); captureFollowIcon(); }, 1000);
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
