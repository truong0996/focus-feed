// Focus Feed - YouTube Music lyrics (isolated world). Merged from the standalone
// "Better Lyrics Simplified Chinese Companion" extension.
//
// Rewrites Traditional Chinese lyric text to Simplified Chinese (OpenCC t -> cn, vendored in
// src/vendor/opencc-t2cn.js, MIT). It works on two DOMs:
//  - Better Lyrics (another extension): every lyric line is a `.blyrics--line`; translated and romanized
//    lines and the footer are skipped. Rich-synced words also carry their text in `data-content` (used for
//    the karaoke fill), which is kept in sync with the converted text.
//  - YouTube Music's own Lyrics tab: the plain-text lyrics in its description shelf.
// Text containing kana or Hangul is left alone (Japanese/Korean lyrics share Han characters).
// A MutationObserver queues changed lines and converts them on the next animation frame. Converted text
// nodes remember their original text, so turning the setting off puts the Traditional text back.
(function () {
  "use strict";
  if (window.__focusYtmLyrics) return;
  window.__focusYtmLyrics = true;

  var LINE_SELECTOR = ".blyrics--line," +
    "#tab-renderer[page-type=MUSIC_PAGE_TYPE_TRACK_LYRICS] ytmusic-description-shelf-renderer .description";
  var EXCLUDED_SELECTOR = ".blyrics--translated, .blyrics--romanized, .blyrics-footer";
  var KANA_RE = /[぀-ヿ]/;
  var HANGUL_RE = /[ᄀ-ᇿ㄰-㆏가-힯]/;
  var HAN_RE = /\p{Script=Han}/u;

  var active = false;
  var converter = null; // built on first use: loading the dictionaries takes a moment
  var originals = new WeakMap(); // text node -> { from: Traditional text, to: converted text }
  var pending = new Set();
  var flushScheduled = false;

  function getConverter() {
    if (converter) return converter;
    var opencc = globalThis.OpenCC;
    if (!opencc || typeof opencc.Converter !== "function") {
      console.warn("[Focus Feed] OpenCC failed to load; lyrics stay Traditional.");
      converter = function (text) { return text; };
    } else {
      converter = opencc.Converter({ from: "t", to: "cn" });
    }
    return converter;
  }

  function shouldConvert(text) {
    return !!text && HAN_RE.test(text) && !KANA_RE.test(text) && !HANGUL_RE.test(text);
  }

  function isExcluded(node) {
    return !!(node.closest && node.closest(EXCLUDED_SELECTOR));
  }

  function textNodes(line, accept) {
    var walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        var parent = node.parentElement;
        if (!parent || isExcluded(parent) || !accept(node)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var out = [];
    var node;
    while ((node = walker.nextNode())) out.push(node);
    return out;
  }

  // Better Lyrics paints the karaoke fill from data-content, so it has to match the text.
  function syncDataContent(line) {
    var els = line.querySelectorAll("[data-content]");
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (isExcluded(el)) continue;
      var text = el.textContent || "";
      if (text && el.dataset.content !== text) el.dataset.content = text;
    }
  }

  function convertLine(line) {
    var nodes = textNodes(line, function (node) { return shouldConvert(node.nodeValue); });
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var from = node.nodeValue;
      var to = getConverter()(from) || from;
      if (to === from) continue;
      originals.set(node, { from: from, to: to });
      node.nodeValue = to;
    }
    syncDataContent(line);
  }

  function restoreLine(line) {
    var nodes = textNodes(line, function (node) { return originals.has(node); });
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var saved = originals.get(node);
      originals.delete(node);
      if (node.nodeValue === saved.to) node.nodeValue = saved.from;
    }
    syncDataContent(line);
  }

  function flush() {
    flushScheduled = false;
    if (active) {
      pending.forEach(function (line) {
        if (line.isConnected && !isExcluded(line)) convertLine(line);
      });
    }
    pending.clear();
  }

  function queue(node) {
    if (!active) return;
    var el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (!el) return;
    var line = el.closest(LINE_SELECTOR);
    if (line) {
      pending.add(line);
    } else if (el.querySelectorAll) {
      var lines = el.querySelectorAll(LINE_SELECTOR);
      for (var i = 0; i < lines.length; i++) pending.add(lines[i]);
    }
    if (pending.size && !flushScheduled) {
      flushScheduled = true;
      requestAnimationFrame(flush);
    }
  }

  var observer = new MutationObserver(function (mutations) {
    for (var i = 0; i < mutations.length; i++) {
      var m = mutations[i];
      if (m.type === "childList") {
        for (var j = 0; j < m.addedNodes.length; j++) queue(m.addedNodes[j]);
      } else {
        // characterData, or the tab renderer switching to the Lyrics page with its content already there
        queue(m.target);
      }
    }
  });

  function setActive(on) {
    if (on === active) return;
    active = on;
    if (on) {
      observer.observe(document.documentElement, {
        childList: true, subtree: true, characterData: true,
        attributes: true, attributeFilter: ["page-type"]
      });
      queue(document.documentElement);
    } else {
      observer.disconnect();
      pending.clear();
      var lines = document.querySelectorAll(LINE_SELECTOR);
      for (var i = 0; i < lines.length; i++) restoreLine(lines[i]);
    }
  }

  function load() {
    chrome.storage.sync.get(focusDefaults(), function (s) {
      setActive(!!(s.enabled && s.ytmLyricsSimplified));
    });
  }
  load();
  chrome.storage.onChanged.addListener(function (changes, area) { if (area === "sync") load(); });
})();
