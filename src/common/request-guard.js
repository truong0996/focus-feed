// Focus Feed - request guard (MAIN world, document_start). Shared by the Facebook, Instagram, Threads and X
// page scripts.
//
// 1. Veto: lets a page script block outgoing fetch/XHR requests, e.g. the "story seen" mutations, so stories
//    can be watched without being added to the viewer list. A vetoed request never reaches the network; the
//    page gets a fake empty 200 JSON response instead, so its UI carries on as if the call had succeeded.
//
//      window.__focusGuard.add(function (url, body) { return true to block; });
//
// 2. Filter: lets a page script edit JSON responses before the page reads them, e.g. to drop "Who to follow"
//    modules or sponsored posts from a feed page. The response hooks are only installed once a filter is
//    added, so sites that don't use filters keep the native XHR getters.
//
//      window.__focusGuard.filter(function (url, body) { return true to edit; },
//                                 function (json) { edit json in place; return number of changes; });
//
// `body` is the request body flattened to a URL-encoded string (FormData / URLSearchParams / string),
// which is how Facebook, Instagram and Threads send GraphQL calls (`fb_api_req_friendly_name=...`).
(function () {
  "use strict";
  if (window.__focusGuard) return;

  var rules = [];
  var filters = [];
  var FAKE = '{"data":{},"status":"ok"}';

  function bodyText(body) {
    try {
      if (body == null) return "";
      if (typeof body === "string") return body;
      if (body instanceof URLSearchParams) return body.toString();
      if (body instanceof FormData) {
        var parts = [];
        body.forEach(function (v, k) { if (typeof v === "string") parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(v)); });
        return parts.join("&");
      }
    } catch (_) {}
    return "";
  }

  function friendlyName(body) {
    var m = /(?:^|&)fb_api_req_friendly_name=([^&]*)/.exec(body);
    return m ? decodeURIComponent(m[1]) : "";
  }

  var log = []; // last few blocked requests, for debugging: window.__focusGuard.blocked
  function blocked(url, body) {
    if (!rules.length) return false;
    var text = bodyText(body);
    for (var i = 0; i < rules.length; i++) {
      try {
        if (rules[i](String(url || ""), text)) {
          var name = friendlyName(text);
          log.push(new Date().toISOString().slice(11, 19) + " " + (name || String(url).replace(/\?.*/, "")));
          if (log.length > 30) log.shift();
          return true;
        }
      } catch (_) {}
    }
    return false;
  }

  // ---------------------------------------------------------------- response filters
  var filtered = []; // last few edited responses, for debugging: window.__focusGuard.filtered

  // The edit functions of the filters that want this request (empty array if none).
  function editsFor(url, body) {
    var out = [];
    if (!filters.length) return out;
    var text = bodyText(body);
    filters.forEach(function (f) {
      try { if (f.match(String(url || ""), text)) out.push(f.edit); } catch (_) {}
    });
    return out;
  }

  function runEdits(edits, json, url) {
    var n = 0;
    edits.forEach(function (edit) { try { n += edit(json) || 0; } catch (_) {} });
    if (n) {
      filtered.push(new Date().toISOString().slice(11, 19) + " -" + n + " " + String(url || "").replace(/\?.*/, "").slice(-60));
      if (filtered.length > 30) filtered.shift();
    }
    return n;
  }

  // Returns the edited text, or the original string itself when nothing changed (or it isn't JSON).
  function editText(edits, text, url) {
    if (!edits.length || typeof text !== "string" || !text) return text;
    var prefix = /^for \(;;\);/.test(text) ? "for (;;);" : "";
    var src = text.slice(prefix.length);
    var chunks, multi = false;
    try { chunks = [JSON.parse(src)]; } catch (_) {
      // Meta sends @defer/@stream payloads as one JSON object per line.
      try {
        chunks = src.split("\n").map(function (line) { return line.trim() ? JSON.parse(line) : null; });
        multi = true;
      } catch (_) { return text; }
    }
    var n = 0;
    chunks.forEach(function (c) { if (c && typeof c === "object") n += runEdits(edits, c, url); });
    if (!n) return text;
    return prefix + (multi ? chunks.map(function (c) { return c ? JSON.stringify(c) : ""; }).join("\n") : JSON.stringify(chunks[0]));
  }

  // Remove, anywhere in `root`, the array items for which test(item) is true. Returns how many were removed.
  function prune(root, test) {
    var n = 0;
    (function walk(o) {
      if (!o || typeof o !== "object") return;
      if (Array.isArray(o)) {
        for (var i = o.length - 1; i >= 0; i--) {
          var drop = false;
          try { drop = !!test(o[i]); } catch (_) {}
          if (drop) { o.splice(i, 1); n++; } else walk(o[i]);
        }
        return;
      }
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) walk(o[k]);
    })(root);
    return n;
  }

  var hooked = false;
  function hookResponses() {
    if (hooked) return;
    hooked = true;
    var textDesc = Object.getOwnPropertyDescriptor(XHR, "responseText");
    var respDesc = Object.getOwnPropertyDescriptor(XHR, "response");
    if (!textDesc || !respDesc) return;

    function filteredText(xhr, raw) {
      if (xhr.readyState !== 4 || typeof raw !== "string") return raw;
      var c = xhr.__focusResp;
      if (c && c.raw === raw) return c.out;
      var out = editText(editsFor(xhr.__focusUrl, xhr.__focusBody), raw, xhr.__focusUrl);
      xhr.__focusResp = { raw: raw, out: out };
      return out;
    }

    Object.defineProperty(XHR, "responseText", {
      configurable: true, enumerable: true,
      get: function () { return filteredText(this, textDesc.get.call(this)); }
    });
    Object.defineProperty(XHR, "response", {
      configurable: true, enumerable: true,
      get: function () {
        var raw = respDesc.get.call(this);
        var type = this.responseType;
        if (type === "" || type === "text") return filteredText(this, raw);
        // responseType "json": the parsed object is cached by the XHR, so editing it once in place is enough.
        if (type === "json" && raw && typeof raw === "object" && this.readyState === 4 && !this.__focusJsonDone) {
          this.__focusJsonDone = true;
          runEdits(editsFor(this.__focusUrl, this.__focusBody), raw, this.__focusUrl);
        }
        return raw;
      }
    });
  }

  // ---- fetch
  var nativeFetch = window.fetch;
  if (typeof nativeFetch === "function") {
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var body = init && init.body;
      if (blocked(url, body)) {
        return Promise.resolve(new Response(FAKE, { status: 200, headers: { "content-type": "application/json" } }));
      }
      var edits = editsFor(url, body);
      var res = nativeFetch.apply(this, arguments);
      if (!edits.length) return res;
      return res.then(function (r) {
        if (!r.ok) return r;
        return r.clone().text().then(function (text) {
          var out = editText(edits, text, url);
          if (out === text) return r;
          var copy = new Response(out, { status: r.status, statusText: r.statusText, headers: r.headers });
          try { Object.defineProperty(copy, "url", { value: r.url }); } catch (_) {}
          return copy;
        }, function () { return r; });
      });
    };
  }

  // ---- XMLHttpRequest
  var XHR = XMLHttpRequest.prototype;
  var nativeOpen = XHR.open;
  var nativeSend = XHR.send;
  XHR.open = function (method, url) {
    this.__focusUrl = url;
    this.__focusResp = null;
    this.__focusJsonDone = false;
    return nativeOpen.apply(this, arguments);
  };
  XHR.send = function (body) {
    this.__focusBody = body;
    if (!blocked(this.__focusUrl, body)) return nativeSend.apply(this, arguments);
    var xhr = this;
    var props = { readyState: 4, status: 200, statusText: "OK", responseText: FAKE, response: FAKE, responseURL: String(xhr.__focusUrl || "") };
    Object.keys(props).forEach(function (k) {
      try { Object.defineProperty(xhr, k, { configurable: true, get: function () { return props[k]; } }); } catch (_) {}
    });
    setTimeout(function () {
      // dispatchEvent also runs the on<type> handler properties, so no separate call is needed.
      ["readystatechange", "load", "loadend"].forEach(function (type) { xhr.dispatchEvent(new ProgressEvent(type)); });
    }, 0);
  };

  window.__focusGuard = {
    add: function (rule) { rules.push(rule); },
    filter: function (match, edit) { filters.push({ match: match, edit: edit }); hookResponses(); },
    prune: prune,
    blocked: log,
    filtered: filtered,
    // Pull the GraphQL operation name out of a URL-encoded body.
    friendlyName: friendlyName
  };
})();
