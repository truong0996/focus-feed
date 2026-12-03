// Focus Feed - Instagram page (MAIN world, document_start): anonymous story viewing.
// Watching a story sends a GraphQL "...Seen...Mutation" (older builds: POST /api/v1/stories/reel/seen),
// which adds you to the author's viewer list. src/common/request-guard.js drops it and fakes success.
// The isolated-world content script mirrors the setting into <html data-focus-ig-anon>, so the check
// here is synchronous and needs no messaging. Direct-message read receipts are deliberately left alone.
(function () {
  "use strict";
  if (!window.__focusGuard || window.__focusIgPage) return;
  window.__focusIgPage = true;

  window.__focusGuard.add(function (url, body) {
    if (!document.documentElement.hasAttribute("data-focus-ig-anon")) return false;
    if (/\/api\/v1\/stories\/reel\/seen/.test(url)) return true;
    var name = window.__focusGuard.friendlyName(body);
    return /Seen/.test(name) && /Stor(y|ies)|Reel/i.test(name) && !/Direct|Thread/i.test(name);
  });
})();
