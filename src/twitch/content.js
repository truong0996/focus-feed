// Focus Feed - Twitch (isolated-world content script, document_start).
//
// Video ads are removed inside the player worker (src/twitch/worker.js, installed by src/twitch/page.js);
// this script mirrors that setting into <html data-focus-tw-ads> for it. Everything else is CSS keyed on
// Twitch's data-a-target / data-test-selector hooks, plus three small bits of JS: the Following redirect,
// pausing the Home page's featured stream, and claiming the channel points bonus.
(function () {
  "use strict";
  if (window.__focusTwContent) return;
  window.__focusTwContent = true;

  var settings = focusDefaults();
  var loaded = false; // don't redirect on defaults before the stored settings are known
  function on(key) { return settings.enabled && !!settings[key]; }
  var root = document.documentElement;

  // ---------------------------------------------------------------- css
  function hide(list) { return list.join(",") + "{display:none!important}"; }

  function buildCss() {
    var css = "";
    if (on("twAds")) {
      // "Squeezeback" display ads: a frame around the player that the stream shrinks into.
      css += hide(["[data-test-selector=sda-wrapper]", ".stream-display-ad__wrapper"]);
    }
    if (on("twCarousel")) {
      css += hide(["[data-a-target=front-page-carousel]", ".front-page-carousel"]);
    }
    if (on("twRecommended")) {
      // Sidebar sections are labelled in the UI language; their channel cards aren't.
      css += hide([
        ".side-nav-section:has([data-test-selector=recommended-channel])",
        ".side-nav-section:has([data-test-selector=similarity-channel])"
      ]);
    }
    if (on("twUpsells")) {
      css += hide([
        "[data-a-target=top-nav-get-bits-button]",
        "[data-test-selector=test_selector_prime_tracking_button_wrapper]",
        "[data-a-target=prime-offers-icon]",
        "[data-a-target=top-nav-container] a[href$='/turbo']"
      ]);
    }
    return css;
  }

  var styleEl = null;
  function updateCss() {
    if (!styleEl) { styleEl = document.createElement("style"); styleEl.id = "focus-tw-style"; }
    var parent = document.head || root;
    if (!styleEl.isConnected) parent.appendChild(styleEl);
    styleEl.textContent = buildCss();
  }

  // ---------------------------------------------------------------- Following instead of Home
  // A full load of "/" is replaced before anything renders; in-app clicks on Home links become a click on the
  // top bar's Following link, so the switch stays a fast in-app navigation.
  var FOLLOWING = "a[data-a-target=following-link]";
  function goFollowing() {
    var link = document.querySelector(FOLLOWING);
    if (link) link.click(); else location.replace("/directory/following" + location.search);
  }
  document.addEventListener("click", function (e) {
    if (!on("twFollowing") || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest && e.target.closest("a[href='/'], a[href='https://www.twitch.tv/']");
    if (!a || !document.querySelector(FOLLOWING)) return;
    e.preventDefault();
    e.stopPropagation();
    goFollowing();
  }, true);

  // ---------------------------------------------------------------- featured stream on Home
  // Hiding the carousel doesn't stop its player, which would keep playing (and downloading) out of sight.
  document.addEventListener("play", function (e) {
    var v = e.target;
    if (!on("twCarousel") || !v || v.tagName !== "VIDEO" || !v.closest) return;
    if (v.closest("[data-a-target=front-page-carousel], .front-page-carousel")) v.pause();
  }, true);

  // ---------------------------------------------------------------- channel points
  var POINTS = "[data-test-selector=community-points-summary]";
  setInterval(function () {
    if (!on("twPoints") || document.hidden && !document.pictureInPictureElement) return;
    var icon = document.querySelector(POINTS + " .claimable-bonus__icon");
    var btn = icon ? icon.closest("button") : document.querySelector(POINTS + " button[aria-label='Claim Bonus']");
    if (btn) btn.click();
  }, 5000);

  // ---------------------------------------------------------------- navigation
  var lastPath = "";
  function onNavigate() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    root.setAttribute("data-focus-tw", lastPath === "/" ? "home" : "other");
    if (lastPath === "/" && loaded && on("twFollowing")) goFollowing();
  }
  // Twitch navigates with history.pushState; the Navigation API reports it (see src/instagram/content.js).
  if (window.navigation && navigation.addEventListener) navigation.addEventListener("currententrychange", onNavigate);
  window.addEventListener("popstate", onNavigate);
  setInterval(onNavigate, 1000);
  document.addEventListener("DOMContentLoaded", updateCss);

  // ---------------------------------------------------------------- wiring
  function mirror() {
    // Read by src/twitch/page.js when Twitch creates a player worker.
    root.toggleAttribute("data-focus-tw-ads", on("twAds"));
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
