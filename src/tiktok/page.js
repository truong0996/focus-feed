// Focus Feed - TikTok page (MAIN world, document_start).
//
// Anonymous stories: opening a story sends POST /tiktok/story/view/report/v1, which puts you in the
// author's viewer list. src/common/request-guard.js drops it and fakes success, so the story still plays.
//
// Anonymous LIVE: the request that matters is POST webcast/room/enter/ ("<you> joined" + viewer list). It
// can't simply be dropped: the room only starts playing with a real enter response. Instead the
// declarativeNetRequest ruleset src/tiktok/live-anon-rules.json strips the cookies from it (and from the
// room's chat connection), so TikTok sees a logged-out guest, like in a private window. The service worker
// turns that ruleset on and off. This script only drops the watch-time telemetry the room uploads with
// your user id ("epiphron").
//
// Settings are mirrored by src/tiktok/content.js into <html data-focus-tt-story-anon / data-focus-tt-live-anon>.
(function () {
  "use strict";
  if (!window.__focusGuard || window.__focusTtPage) return;
  window.__focusTtPage = true;

  var root = document.documentElement;
  window.__focusGuard.add(function (url) {
    if (root.hasAttribute("data-focus-tt-story-anon") && /\/tiktok\/story\/view\/report\//.test(url)) return true;
    if (root.hasAttribute("data-focus-tt-live-anon") && /\/webcast\/epiphron\/feature\/upload\//.test(url)) return true;
    return false;
  });
})();
