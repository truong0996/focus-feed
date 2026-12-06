// Focus Feed - YouTube (isolated-world content script, document_start).
//
// Everything visual is plain CSS rebuilt from settings, so YouTube's SPA navigation needs no
// re-scan: rules key off attributes YouTube already sets (page-subtype, is-shorts, ...).
// Behaviour (block, redirect, Picture-in-Picture) is handled in JS below.
(function () {
  "use strict";
  if (window.__focusYouTube) return;
  window.__focusYouTube = true;

  var settings = focusDefaults();
  function on(key) { return settings.enabled && !!settings[key]; }

  // ---------------------------------------------------------------- css
  var THUMBS = [
    "ytd-thumbnail img", "ytd-playlist-thumbnail img", "yt-thumbnail-view-model img",
    "ytm-shorts-lockup-view-model img", "yt-collection-thumbnail-view-model img",
    "#thumbnail img", ".ytp-videowall-still-image", ".ytp-ce-covering-image", "ytd-moving-thumbnail-renderer",
    "#mouseover-overlay", "ytd-video-preview", "#inline-preview-player"
  ].join(",");

  function buildCss() {
    var css = "";
    if (on("ytHomeFeed")) {
      css += "ytd-browse[page-subtype=home] #primary,ytd-browse[page-subtype=home] #header{display:none!important}";
    }
    if (on("ytShorts")) {
      css += [
        // Home / subscriptions shelves and grid items
        "ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts])",
        "ytd-rich-shelf-renderer[is-shorts]", "ytd-reel-shelf-renderer",
        "ytd-rich-item-renderer:has(ytm-shorts-lockup-view-model)",
        "grid-shelf-view-model:has(ytm-shorts-lockup-view-model)",
        // Search results / watch sidebar items that link to a Short
        "ytd-video-renderer:has(a#thumbnail[href^='/shorts/'])",
        "ytd-compact-video-renderer:has(a[href^='/shorts/'])",
        "yt-lockup-view-model:has(a[href^='/shorts/'])",
        // Left guide and mini guide
        "ytd-guide-entry-renderer:has(a[href='/shorts/'])", "ytd-guide-entry-renderer:has(a[title=Shorts])",
        "ytd-mini-guide-entry-renderer:has(a[href='/shorts/'])", "ytd-mini-guide-entry-renderer[aria-label=Shorts]",
        // "Shorts" filter chip and channel tab
        "yt-chip-cloud-chip-renderer:has(a[href*='shorts'])", "yt-tab-shape[tab-title=Shorts]"
      ].join(",") + "{display:none!important}";
    }
    if (on("ytMix")) {
      // Plain music videos link into a Mix too, so links can't tell a Mix card apart. A Mix card is a
      // collection lockup (stacked thumbnail) whose content id is an RD list; RDCLAK lists are curated
      // playlists, not Mixes. (No nested :has() here: that makes the whole selector list invalid.)
      var mix = ":has(yt-collection-thumbnail-view-model):has([class*='content-id-RD']:not([class*='content-id-RDCLAK']))";
      css += [
        "ytd-rich-item-renderer" + mix, "yt-lockup-view-model" + mix,
        "ytd-radio-renderer", "ytd-compact-radio-renderer"
      ].join(",") + "{display:none!important}";
    }
    if (on("ytShelves")) css += "ytd-browse[page-subtype=home] ytd-rich-section-renderer{display:none!important}";
    if (on("ytRelated")) {
      css += "ytd-watch-flexy #related,ytd-watch-next-secondary-results-renderer{display:none!important}";
    }
    if (on("ytEndCards")) {
      css += ".ytp-ce-element,.ytp-endscreen-content,.ytp-fullscreen-grid,.ytp-autonav-endscreen-upnext-container{display:none!important}";
    }
    if (on("ytComments")) css += "ytd-watch-flexy ytd-comments#comments,ytd-comments{display:none!important}";
    if (on("ytInterruptToast")) {
      // Not display:none: the snackbar must keep running its own close timer and transitions,
      // or the next snackbar ("Saved to Watch later", ...) could queue up behind it.
      css += "snackbar-container:has(snackbar-view-model[data-focus-yt-interrupt]){opacity:0!important;pointer-events:none!important}";
    }
    if (on("ytSidebar")) {
      // Guide sections: 1 Home/Shorts, 2 Subscriptions, 3 You, 4 Explore, 5 More from YouTube, 6 Report history.
      // Keep the first three, drop the rest and the footer links.
      css += "ytd-guide-renderer #sections>ytd-guide-section-renderer:nth-child(n+4),ytd-guide-renderer #footer{display:none!important}";
    }
    if (settings.enabled && settings.ytThumbs === "blur") css += THUMBS + "{filter:blur(16px) saturate(.4)!important}";
    if (settings.enabled && settings.ytThumbs === "hide") css += THUMBS + "{visibility:hidden!important}";
    var cols = parseInt(settings.ytColumns, 10);
    if (settings.enabled && cols > 0) {
      css += "ytd-rich-grid-renderer{--ytd-rich-grid-items-per-row:" + cols + "!important}";
    }
    if (on("ytGray")) css += "html{filter:grayscale(1)!important}";
    if (on("ytPipButton")) {
      css += ".focus-pip-btn{display:inline-flex!important;align-items:center;justify-content:center}" +
             ".focus-pip-btn svg{width:24px;height:24px;fill:#fff}";
    } else {
      css += ".focus-pip-btn{display:none!important}";
    }
    return css;
  }

  var styleEl = null;
  function updateCss() {
    if (!styleEl) { styleEl = document.createElement("style"); styleEl.id = "focus-yt-style"; }
    var parent = document.head || document.documentElement;
    if (!styleEl.isConnected) parent.appendChild(styleEl);
    styleEl.textContent = buildCss();
  }

  // ---------------------------------------------------------------- block / redirect
  function applyBlock() {
    if (!on("ytBlock")) return false;
    try { window.stop(); } catch (_) {}
    var html = document.documentElement;
    html.innerHTML = "<head><title>YouTube blocked</title></head><body></body>";
    html.style.cssText = "background:#0f0f0f;color:#f1f1f1;font:16px system-ui,sans-serif";
    var b = document.body;
    b.style.cssText = "margin:0;height:100vh;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:8px";
    var h = document.createElement("div");
    h.style.cssText = "font-size:22px;font-weight:600";
    h.textContent = "YouTube is blocked";
    var p = document.createElement("div");
    p.style.cssText = "opacity:.6;font-size:13px";
    p.textContent = "Turn off \"Block YouTube entirely\" in Focus Feed to use it again.";
    b.appendChild(h); b.appendChild(p);
    return true;
  }

  function isHome() { return location.pathname === "/"; }
  function maybeRedirectHome() {
    if (on("ytRedirectSubs") && isHome()) location.replace("/feed/subscriptions");
  }

  // ---------------------------------------------------------------- mixes
  // A Mix is a watch URL whose list starts with RD (RDCLAK5uy... are curated playlists, not Mixes).
  // In-page clicks are rewritten before navigating by src/youtube/page.js (MAIN world), which reads
  // <html data-focus-yt-nomix>. Whatever still lands on a Mix URL (a link opened in a new tab, a pasted
  // URL) is reloaded here as the plain video: same v and t, no list.
  function mixFreeUrl(href) {
    var u;
    try { u = new URL(href, location.href); } catch (_) { return null; }
    if (u.hostname !== location.hostname || u.pathname !== "/watch") return null;
    var list = u.searchParams.get("list") || "";
    var isMix = (/^RD/.test(list) && !/^RDCLAK/.test(list)) || u.searchParams.get("start_radio") === "1";
    if (!isMix) return null;
    ["list", "index", "start_radio", "pp", "playnext"].forEach(function (k) { u.searchParams.delete(k); });
    return u.href;
  }
  function leaveMix() {
    document.documentElement.toggleAttribute("data-focus-yt-nomix", on("ytMix"));
    if (!on("ytMix")) return false;
    var clean = mixFreeUrl(location.href);
    if (clean) location.replace(clean);
    return !!clean;
  }

  // ---------------------------------------------------------------- "Experiencing interruptions?" toast
  // When YouTube's server throttles playback (its anti-adblock delay) it sends a "snackbar message" in
  // the media stream, and the player turns that into this toast while it's buffering. The text is
  // baked into the player's localised base.js and the rendered snackbar carries no link or other
  // marker, so the text is the only thing to key on. Only the snackbar container is observed; the CSS
  // in buildCss() does the hiding.
  var INTERRUPT_TEXTS = ["Experiencing interruptions?", "Bạn đang gặp sự cố gây gián đoạn?"];
  var snackbarHost = null, snackbarObserver = null, snackbarFinder = null;

  function markInterruptToasts() {
    var bars = snackbarHost.querySelectorAll("snackbar-view-model");
    for (var i = 0; i < bars.length; i++) {
      var text = bars[i].textContent;
      var hit = INTERRUPT_TEXTS.some(function (t) { return text.indexOf(t) !== -1; });
      bars[i].toggleAttribute("data-focus-yt-interrupt", hit);
    }
  }

  function watchSnackbars() {
    if (snackbarHost && snackbarHost.isConnected) return true;
    var host = document.querySelector("snackbar-container");
    if (!host) return false;
    snackbarHost = host;
    if (snackbarObserver) snackbarObserver.disconnect();
    snackbarObserver = new MutationObserver(markInterruptToasts);
    snackbarObserver.observe(host, { childList: true, subtree: true, characterData: true });
    markInterruptToasts();
    return true;
  }

  // The container is created by the app shell after document_start: watch the document only until
  // it shows up, then hand over to the narrow observer above.
  function findSnackbarHost() {
    if (watchSnackbars() || snackbarFinder) return;
    snackbarFinder = new MutationObserver(function () {
      if (!watchSnackbars()) return;
      snackbarFinder.disconnect();
      snackbarFinder = null;
    });
    snackbarFinder.observe(document.documentElement, { childList: true, subtree: true });
  }

  // ---------------------------------------------------------------- picture-in-picture
  function mainVideo() {
    var vids = [].slice.call(document.querySelectorAll("video")).filter(function (v) {
      return v.readyState > 0 && !v.disablePictureInPicture;
    });
    vids.sort(function (a, b) {
      var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return rb.width * rb.height - ra.width * ra.height;
    });
    return vids[0] || null;
  }

  function togglePip() {
    if (document.pictureInPictureElement) { document.exitPictureInPicture().catch(function () {}); return; }
    var v = mainVideo();
    if (v) v.requestPictureInPicture().catch(function (e) { console.warn("[Focus Feed] PiP failed", e); });
  }

  var PIP_ICON = "M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z";
  function ensurePipButton() {
    if (!on("ytPipButton")) return;
    var players = document.querySelectorAll(".html5-video-player");
    for (var i = 0; i < players.length; i++) {
      var bar = players[i].querySelector(".ytp-right-controls");
      if (!bar || bar.querySelector(".focus-pip-btn")) continue;
      var btn = document.createElement("button");
      btn.className = "ytp-button focus-pip-btn";
      btn.title = "Picture-in-picture (Alt+P)";
      btn.setAttribute("aria-label", "Picture-in-picture");
      var ns = "http://www.w3.org/2000/svg";
      var svg = document.createElementNS(ns, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      var path = document.createElementNS(ns, "path");
      path.setAttribute("d", PIP_ICON);
      svg.appendChild(path);
      btn.appendChild(svg);
      btn.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); togglePip(); });
      // Put it before the settings (gear) button when we can find it.
      var gear = bar.querySelector(".ytp-settings-button");
      if (gear && gear.parentNode) gear.parentNode.insertBefore(btn, gear);
      else bar.insertBefore(btn, bar.firstChild);
    }
  }

  document.addEventListener("keydown", function (e) {
    if (!on("ytPipButton") || !e.altKey || e.ctrlKey || e.metaKey || e.code !== "KeyP") return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault();
    e.stopPropagation();
    togglePip();
  }, true);

  // Chrome enters PiP automatically on tab switch when the page registers this handler.
  function updateAutoPip() {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler("enterpictureinpicture", on("ytAutoPip") ? function () {
        var v = mainVideo();
        if (v && !v.paused) v.requestPictureInPicture().catch(function () {});
      } : null);
    } catch (_) { /* action not supported by this Chrome version */ }
  }

  // ---------------------------------------------------------------- wiring
  var blocked = false;
  function apply() {
    if (blocked) return;
    if (applyBlock()) { blocked = true; return; }
    updateCss();
    if (leaveMix()) return;
    maybeRedirectHome();
    findSnackbarHost();
    ensurePipButton();
    updateAutoPip();
  }

  function load() {
    chrome.storage.sync.get(focusDefaults(), function (s) { settings = s; apply(); });
  }
  document.documentElement.toggleAttribute("data-focus-yt-nomix", on("ytMix")); // defaults until storage loads
  updateCss();
  load();
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== "sync") return;
    if (!blocked) { load(); return; }
    // The page was replaced by the block screen; bring YouTube back once blocking is turned off.
    chrome.storage.sync.get(focusDefaults(), function (s) {
      settings = s;
      if (!on("ytBlock")) location.reload();
    });
  });

  // YouTube SPA navigation.
  document.addEventListener("yt-navigate-finish", function () {
    if (blocked) return;
    // Mixes YouTube enters without a link click (e.g. from a playlist panel or a script) end up here.
    if (leaveMix()) return;
    maybeRedirectHome();
    findSnackbarHost();
    ensurePipButton();
    updateAutoPip();
  });
  // The player (and its control bar) is created lazily; keep the PiP button in place cheaply.
  setInterval(function () { if (!blocked && !document.hidden) ensurePipButton(); }, 1500);
})();
