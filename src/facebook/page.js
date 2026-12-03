// Focus Feed - page (MAIN world) script.
//
// How it works:
// Facebook ships its UI as thousands of small modules registered through a global
// `__d(name, deps, factory, flags)` function. We install a setter on `window.__d`
// before any Facebook script runs, so every module definition passes through us.
// For a handful of known React components (feed unit, right-rail ad, stories tray...)
// we wrap the module factory and swap the component it exports for a "gate"
// component that decides, using the Relay store data behind the feed unit,
// whether to render the original component or hide it.
(function () {
  "use strict";
  if (window.__focusInstalled) return;
  window.__focusInstalled = true;

  var DEBUG = /[?&]focus_debug\b/.test(location.search);
  function log() { if (DEBUG) console.log.apply(console, ["[Focus Feed]"].concat([].slice.call(arguments))); }

  // ---------------------------------------------------------------- settings
  var settings = {
    enabled: true, sponsored: true, rightAds: true, reels: true, suggested: true,
    pymk: true, groups: true, stories: true, birthdays: false, marketAds: true, marketplace: true, clean: true,
    fbStorySeen: true
  };
  var version = 0;
  var listeners = new Set();
  function subscribe(fn) { listeners.add(fn); return function () { listeners.delete(fn); }; }
  function getVersion() { return version; }

  document.addEventListener("focus:settings", function (e) {
    try { Object.assign(settings, JSON.parse(e.detail)); } catch (_) { return; }
    version++;
    updateCss();
    listeners.forEach(function (fn) { fn(); });
    log("settings", settings);
  });
  document.dispatchEvent(new CustomEvent("focus:ready"));

  function on(key) { return settings.enabled && !!settings[key]; }

  // ---------------------------------------------------------------- anonymous stories
  // Opening a story sends this mutation so the author sees you in the viewer list. Dropping it (with a
  // fake success response, see src/common/request-guard.js) keeps the story viewer working normally.
  if (window.__focusGuard) {
    window.__focusGuard.add(function (url, body) {
      return on("fbStorySeen") && /\/api\/graphql/.test(url) &&
        window.__focusGuard.friendlyName(body) === "storiesUpdateSeenStateMutation";
    });
  }

  // ---------------------------------------------------------------- counters
  var counted = new Set();
  function report(type, id) {
    var k = type + ":" + id;
    if (counted.has(k)) return;
    counted.add(k);
    document.dispatchEvent(new CustomEvent("focus:removed", { detail: type }));
  }

  // ---------------------------------------------------------------- css
  var styleEl = null;
  function updateCss() {
    var parent = document.head || document.documentElement;
    if (!parent) { document.addEventListener("DOMContentLoaded", updateCss, { once: true }); return; }
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "focus-style";
    }
    if (!styleEl.isConnected) parent.appendChild(styleEl);
    var css = "";
    // Right-rail unit that contains a hidden ad -> hide the whole unit incl. its "Sponsored" header.
    css += ".focus-rail:has(.focus-adhidden){display:none!important}";
    // Marketplace grid cell whose ad card was removed -> drop the cell so the grid reflows.
    css += "div:has(> .focus-mphidden){display:none!important}";
    // Marketplace entry points: top tab bar ("?ref=app_tab") and left shortcuts ("?ref=bookmark").
    if (on("marketplace")) css += "[role=navigation] li:has(a[href*='/marketplace/']){display:none!important}";
    if (on("birthdays")) css +=".focus-rail:has(a[href*='/events/birthdays']){display:none!important}";
    // Facebook server-renders the stories tray into the initial HTML, so it paints before React
    // hydrates and our component gate gets a chance to drop it. Hide it with CSS from document_start.
    // `data-focus-target` is locale-independent (unlike aria-label="Stories").
    // The "Stories" unit Facebook drops between posts has no `data-focus-target` and none of our patched
    // components render it; it is a feed item whose horizontal scroller holds `/stories/` links.
    if (on("stories")) css += "[data-focus-target='stories_tray'],[data-virtualized]:has(> div > [data-focus-target='stories_tray'])," +
      "[data-virtualized]:has([data-type='hscroll-child'] a[href^='/stories/']){display:none!important}";
    styleEl.textContent = css;
  }
  updateCss();

  // ---------------------------------------------------------------- relay store helpers
  var source = null;
  function store() {
    if (source) return source;
    try { source = window.require("CometRelayEnvironment").getStore().getSource(); } catch (_) {}
    return source;
  }
  function rec(id) { var s = store(); return s && id ? s.get(id) : undefined; }
  function link(r, v) { return v && v.__ref ? rec(v.__ref) : v && v.__refs ? v.__refs.map(rec) : v; }
  // Field lookup tolerant to Relay storage keys with arguments, e.g. `story_header(location:"homepage_stream")`.
  function fields(r, name) {
    if (!r) return [];
    var out = [];
    for (var k in r) if (k === name || k.indexOf(name + "(") === 0) out.push(link(r, r[k]));
    return out;
  }
  function field(r, name) { return fields(r, name).filter(function (x) { return x != null; })[0]; }

  // Find a Relay fragment reference (object with __id) in props, a few levels deep.
  function findRef(props, depth) {
    if (!props || typeof props !== "object" || depth > 4) return null;
    if (props.feedUnit && props.feedUnit.__id) return props.feedUnit;
    if (typeof props.__id === "string" && props.__fragments) return props;
    for (var k in props) {
      if (k === "children" && depth > 2) continue;
      var v = props[k];
      if (v && typeof v === "object" && !(v instanceof Node)) {
        var r = findRef(k === "props" ? v : (v.props || v), depth + 1);
        if (r) return r;
      }
    }
    return null;
  }

  function isHome() {
    var p = location.pathname;
    return p === "/" || p === "/home.php";
  }
  function isGroupsFeed() { return location.pathname.indexOf("/groups/feed") === 0; }

  // ---------------------------------------------------------------- classification
  // Returns [type, id] when the feed unit should be hidden, otherwise null.
  function classifyFeedUnit(props) {
    var ref = findRef(props, 0);
    var id = ref && ref.__id;
    var node = rec(id);
    var typename = (node && node.__typename) || props.unitTypename || "";
    if (!node && !typename) return null;

    if (/PeopleYouMayKnow|PYMK/i.test(typename)) return on("pymk") ? ["pymk", id] : null;
    if (/GroupsYouShouldJoin|GroupSuggestion|GroupsYouMightLike/i.test(typename)) return on("groups") ? ["groups", id] : null;
    if (/Showcase|Reels|ShortVideo|FBShorts/i.test(typename)) {
      if (on("reels") && (!node || /SHORT_VIDEO|REEL/i.test(String(node.showcase_story_type || typename)))) return ["reels", id];
    }
    if (!node) return null;

    var spons = field(node, "sponsored_data");
    if (spons && on("sponsored")) return ["sponsored", id];

    if (on("reels") && /SHORT_VIDEO/i.test(String(node.showcase_story_type || ""))) return ["reels", id];

    if (on("suggested")) {
      if (isHome()) {
        var actors = [].concat.apply([], fields(node, "actors")).filter(Boolean);
        if (actors[0] && actors[0].subscribe_status === "CAN_SUBSCRIBE") return ["suggested", id];
        var hdr = fields(node, "story_header").filter(Boolean);
        for (var i = 0; i < hdr.length; i++) {
          var t = field(hdr[i], "title");
          if (t && t.text) return ["suggested", id];
        }
      }
      if (isHome() || isGroupsFeed()) {
        var to = field(node, "to");
        if (to && to.viewer_forum_join_state === "CAN_JOIN") return ["suggested", id];
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- react helpers
  function R() { return window.require("react"); }
  var LABELS = {
    sponsored: "sponsored post", reels: "Reels", suggested: "suggested post", pymk: "People You May Know",
    groups: "suggested groups", stories: "Stories", birthdays: "birthdays", marketAds: "Marketplace ad", rightAds: "ad"
  };
  var HIDDEN_BOX = { position: "absolute", left: 0, top: 0, width: 1, height: 1, maxWidth: 1, maxHeight: 1,
    overflow: "hidden", opacity: 0, pointerEvents: "none", userSelect: "none", zIndex: -1 };

  // Keep the original mounted but invisible: Facebook's feed tracks unit render status,
  // and unmounting units outright can stall pagination.
  function hiddenFeedUnit(type, original) {
    var h = R().createElement;
    return h(R().Fragment, null,
      settings.clean ? null : h("div", { style: { padding: "10px 16px", color: "var(--secondary-text)", opacity: 0.6, fontSize: 13 } }, "Focus Feed: hidden " + LABELS[type]),
      h("div", { style: { position: "relative" } }, h("div", { style: HIDDEN_BOX, "aria-hidden": true }, original)));
  }

  function useSettings() {
    var React = R();
    if (React.useSyncExternalStore) React.useSyncExternalStore(subscribe, getVersion);
  }

  // ---------------------------------------------------------------- component patches
  // Each entry: module name -> function(Original) returning a replacement component.
  var PATCHES = {
    "CometFeedUnitErrorBoundary.react": function (Orig) {
      return function FocusFeedUnit(props) {
        useSettings();
        var el = R().createElement(Orig, props);
        var hit = null;
        try { hit = classifyFeedUnit(props); } catch (e) { log("classify error", e); }
        if (DEBUG) (window.__focusSeen = window.__focusSeen || []).push({ props: props, hit: hit });
        if (!hit) return el;
        report(hit[0], hit[1]);
        return hiddenFeedUnit(hit[0], el);
      };
    },
    // Right rail: wrap every rail unit so CSS can hide the whole unit (with its header).
    "CometHomeRightRailUnit.react": function (Orig) {
      return function FocusRailUnit(props) {
        return R().createElement("div", { className: "focus-rail" }, R().createElement(Orig, props));
      };
    },
    "CometAdsSideFeedUnit.react": simpleHide("rightAds", "focus-adhidden"),
    "CometAdsSideFeedUnitItem.react": simpleHide("rightAds", "focus-adhidden"),
    "FriendingCometFeedPYMKHScroll.react": simpleHide("pymk"),
    "StoriesTrayRectangularRoot.react": simpleHide("stories"),
    "CometHomeRightSideBirthdayReminders.react": simpleHide("birthdays"),
    "CometMarketplaceAdCard.react": simpleHide("marketAds", "focus-mphidden"),
    "CometMarketplaceAdUpsellCard.react": simpleHide("marketAds", "focus-mphidden"),
    "SearchCometResultsAd.react": simpleHide("sponsored"),
    "FBReelsTopOfFeedTrayTile.react": simpleHide("reels"),
    "CometReelsFeedUnitStrategy.react": simpleHide("reels")
  };

  function simpleHide(key, marker) {
    return function (Orig) {
      return function FocusGate(props) {
        useSettings();
        var hide = on(key);
        var React = R();
        React.useEffect(function () {
          if (hide) document.dispatchEvent(new CustomEvent("focus:removed", { detail: key }));
        }, [hide]);
        if (!hide) return React.createElement(Orig, props);
        return marker ? React.createElement("div", { className: marker }) : null;
      };
    };
  }

  // ---------------------------------------------------------------- module hook
  var proxied = new WeakSet();

  function patchExports(name, mod, exp) {
    var make = PATCHES[name];
    try {
      if (exp && isComponent(exp.default)) {
        exp.default = make(exp.default);
      } else if (mod && isComponent(mod.exports)) {
        mod.exports = make(mod.exports);
      } else {
        log("unexpected export shape", name, exp, mod && mod.exports);
        return;
      }
      log("patched", name);
    } catch (e) { console.error("[Focus Feed] patch failed", name, e); }
  }

  // Plain function components, or React.memo / forwardRef objects.
  function isComponent(c) {
    return typeof c === "function" || (c && typeof c === "object" && typeof c.$$typeof === "symbol");
  }

  function wrapFactory(name, factory) {
    if (typeof factory !== "function" || proxied.has(factory)) return factory;
    var p = new Proxy(factory, {
      apply: function (target, self, args) {
        var ret = Reflect.apply(target, self, args);
        // factory(global, require, requireDynamic, importDefault/Namespace, requireLazy, module, exports, ...)
        patchExports(name, args[5], args[6]);
        return ret;
      }
    });
    proxied.add(p);
    return p;
  }

  function wrapDefine(define) {
    if (typeof define !== "function" || proxied.has(define)) return define;
    var p = new Proxy(define, {
      apply: function (target, self, args) {
        var name = args[0];
        if (typeof name === "string" && Object.prototype.hasOwnProperty.call(PATCHES, name)) {
          args[2] = wrapFactory(name, args[2]);
        }
        return Reflect.apply(target, self, args);
      }
    });
    proxied.add(p);
    return p;
  }

  var current = window.__d ? wrapDefine(window.__d) : undefined;
  try {
    Object.defineProperty(window, "__d", {
      configurable: true,
      enumerable: true,
      get: function () { return current; },
      set: function (v) { current = wrapDefine(v); }
    });
  } catch (e) {
    console.error("[Focus Feed] cannot hook module system", e);
  }
  log("installed");
})();
