// Focus Feed - X (MAIN world, document_start).
//
// X builds every timeline (Home, a post's replies, profiles, search) from GraphQL responses whose
// `instructions[].entries[]` each carry an `entryId` naming what they are ("tweet-…", "who-to-follow-…",
// "tweetdetailrelatedtweets-…"). src/common/request-guard.js lets this script drop the unwanted entries
// before X reads the response, so they're never rendered (no flash, no empty gaps, pagination intact).
// Settings are mirrored by src/x/content.js into attributes on <html>.
//
// Promoted posts are deliberately not handled here: uBlock Origin (Lite) already prunes them the same way.
(function () {
  "use strict";
  if (!window.__focusGuard || window.__focusXPage) return;
  window.__focusXPage = true;

  var root = document.documentElement;
  function has(attr) { return root.hasAttribute(attr); }

  function drop(item) {
    var id = item && typeof item === "object" && item.entryId;
    if (typeof id !== "string") return false;
    // "Who to follow" / "Creators for you" modules inside timelines.
    if (has("data-focus-x-wtf") && /^(who-?to-?follow|who-?to-?subscribe|creators?-?(for-?you|to-?follow)|connect-?module)/i.test(id)) return true;
    // "Discover more" under a post's replies.
    if (has("data-focus-x-related") && /^tweetdetailrelatedtweets/i.test(id)) return true;
    // Premium / verification prompts injected into timelines.
    if (has("data-focus-x-premium") && /^(messageprompt|premium|subscribe|verified)/i.test(id)) return true;
    return false;
  }

  window.__focusGuard.filter(
    function (url) { return /\/graphql\//.test(url); },
    function (json) { return window.__focusGuard.prune(json, drop); }
  );
})();
