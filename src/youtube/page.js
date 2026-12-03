// Focus Feed - YouTube (MAIN world, document_start).
//
// YouTube links most music videos straight into a Mix (watch?v=X&list=RDX&start_radio=1), even from
// plain search results. Every in-page navigation goes through a `yt-navigate` event whose
// detail.endpoint is what the router then loads, so with "Hide Mixes" on this strips the Mix out of
// that endpoint before the router sees it: the click stays a fast SPA navigation, to the plain video.
// The setting is mirrored by src/youtube/content.js into <html data-focus-yt-nomix>.
(function () {
  "use strict";
  if (window.__focusYtPage) return;
  window.__focusYtPage = true;

  function isMixList(id) { return /^RD/.test(id || "") && !/^RDCLAK/.test(id); }

  function cleanUrl(url) {
    try {
      var u = new URL(url, location.origin);
      ["list", "index", "start_radio", "pp", "playnext"].forEach(function (k) { u.searchParams.delete(k); });
      return u.pathname + u.search + u.hash;
    } catch (_) { return url; }
  }

  window.addEventListener("yt-navigate", function (e) {
    if (!document.documentElement.hasAttribute("data-focus-yt-nomix")) return;
    var ep = e.detail && e.detail.endpoint;
    var w = ep && ep.watchEndpoint;
    if (!w) return;
    var meta = ep.commandMetadata && ep.commandMetadata.webCommandMetadata;
    var url = (meta && meta.url) || "";
    if (!isMixList(w.playlistId) && !/[?&]start_radio=1/.test(url)) return;
    // params carries the Mix seed (start radio, related IDs); a plain watch endpoint doesn't need it.
    delete w.playlistId; delete w.index; delete w.params;
    if (meta && meta.url) meta.url = cleanUrl(meta.url);
  }, true);
})();
