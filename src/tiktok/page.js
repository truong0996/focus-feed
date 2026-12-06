// Focus Feed - TikTok page (MAIN world, document_start).
//
// Anonymous stories: opening a story sends POST /tiktok/story/view/report/v1, which puts you in the
// author's viewer list. src/common/request-guard.js drops it and fakes success, so the story still plays.
//
// Anonymous LIVE: the request that matters is POST webcast/room/enter/ ("<you> joined" + viewer list). It
// can't simply be dropped: the room only starts playing with a real enter response. Instead the
// declarativeNetRequest ruleset src/tiktok/live-anon-rules.json strips the cookies from it, from the room's
// secondary endpoints (check_alive, in_room_banner, quick_chat_list, audience_room_enter_backup), and from
// the chat connection (im/fetch + websocket), so TikTok sees a logged-out guest, like in a private window.
// The service worker turns that ruleset on and off.
//
// Two UI quirks remain because the rest of the page is still logged in:
//   - TikTok's React app fabricates a local-only "<you> joined" chat line client-side; other viewers only
//     see an anonymous guest.
//   - webcast/ranklist/online_audience/ requires cookies (returns 20003 without them), so TikTok attaches
//     data.self_info (`rank_str: "-"`, `<you>`) to render a sticky footer row in the Viewers panel even
//     though you're absent from data.ranks. We strip data.self_info from that response.
// This script also drops the watch-time telemetry the room uploads with your user id ("epiphron").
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

  window.__focusGuard.filter(
    function (url) {
      return root.hasAttribute("data-focus-tt-live-anon") && /\/webcast\/ranklist\/online_audience\//.test(url);
    },
    function (json) {
      if (json && json.data && json.data.self_info) {
        delete json.data.self_info;
        return 1;
      }
      return 0;
    }
  );
})();
