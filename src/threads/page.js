// Focus Feed - Threads (MAIN world, document_start).
//
// Every feed (For you, Following, custom feeds) is a list of `XDTFeedItem` edges. Sponsored posts are edges
// whose post carries an `injected` object (the ad metadata; organic posts have `injected: null`), and the
// "Suggested for you" account carousel is an edge with `suggested_users` and no post. They're dropped:
//   - from later pages (GraphQL "…Feed…" queries) through src/common/request-guard.js, and
//   - from the first page, which is server-rendered into <script type="application/json"> tags, by editing
//     those tags as the parser inserts them (the observer runs at the script's end tag, before Threads'
//     own scripts read it).
// Settings are mirrored by src/threads/content.js into <html data-focus-th-ads / data-focus-th-sugg>.
(function () {
  "use strict";
  if (!window.__focusGuard || window.__focusThPage) return;
  window.__focusThPage = true;

  var guard = window.__focusGuard;
  var root = document.documentElement;
  function has(attr) { return root.hasAttribute(attr); }

  function isAd(node) {
    if (node.ad_id || node.ad_metadata) return true;
    var t = node.text_post_app_thread;
    var items = (t && t.thread_items) || [];
    for (var i = 0; i < items.length; i++) {
      var p = items[i] && items[i].post;
      if (p && (p.injected || p.ad_id)) return true;
    }
    return false;
  }

  function drop(edge) {
    var node = edge && typeof edge === "object" && edge.node;
    if (!node || node.__typename !== "XDTFeedItem") return false;
    if (has("data-focus-th-ads") && isAd(node)) return true;
    if (has("data-focus-th-sugg") && node.suggested_users && !node.text_post_app_thread) return true;
    return false;
  }

  function edit(json) { return guard.prune(json, drop); }

  guard.filter(function (url, body) {
    return /\/(api\/graphql|graphql\/query)/.test(url) && /Feed/.test(guard.friendlyName(body));
  }, edit);

  // ---- server-rendered first page
  function fixScript(s) {
    if (s.type !== "application/json") return;
    var text = s.textContent;
    if (text.indexOf('"XDTFeedItem"') < 0) return;
    var json;
    try { json = JSON.parse(text); } catch (_) { return; }
    if (!edit(json)) return;
    var out = JSON.stringify(json);
    s.textContent = out;
    if (s.hasAttribute("data-content-len")) s.setAttribute("data-content-len", String(out.length));
  }
  var observer = new MutationObserver(function (records) {
    records.forEach(function (r) {
      r.addedNodes.forEach(function (n) { if (n.nodeName === "SCRIPT") fixScript(n); });
    });
  });
  observer.observe(document, { childList: true, subtree: true });
  // Server-rendered payloads are all part of the initial HTML.
  window.addEventListener("load", function () { observer.disconnect(); });
})();
