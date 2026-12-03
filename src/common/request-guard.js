// Focus Feed - request guard (MAIN world, document_start). Shared by the Facebook and Instagram page scripts.
//
// Lets a page script veto outgoing fetch/XHR requests, e.g. the "story seen" mutations, so stories can be
// watched without being added to the viewer list. A vetoed request never reaches the network; the page gets
// a fake empty 200 JSON response instead, so its UI carries on as if the call had succeeded.
//
//   window.__focusGuard.add(function (url, body) { return true to block; });
//
// `body` is the request body flattened to a URL-encoded string (FormData / URLSearchParams / string),
// which is how Facebook and Instagram send GraphQL calls (`fb_api_req_friendly_name=...`).
(function () {
  "use strict";
  if (window.__focusGuard) return;

  var rules = [];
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

  var log = []; // last few blocked requests, for debugging: window.__focusGuard.blocked
  function blocked(url, body) {
    if (!rules.length) return false;
    var text = bodyText(body);
    for (var i = 0; i < rules.length; i++) {
      try {
        if (rules[i](String(url || ""), text)) {
          var m = /(?:^|&)fb_api_req_friendly_name=([^&]*)/.exec(text);
          log.push(new Date().toISOString().slice(11, 19) + " " + (m ? decodeURIComponent(m[1]) : String(url).replace(/\?.*/, "")));
          if (log.length > 30) log.shift();
          return true;
        }
      } catch (_) {}
    }
    return false;
  }

  // ---- fetch
  var nativeFetch = window.fetch;
  if (typeof nativeFetch === "function") {
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      if (blocked(url, init && init.body)) {
        return Promise.resolve(new Response(FAKE, { status: 200, headers: { "content-type": "application/json" } }));
      }
      return nativeFetch.apply(this, arguments);
    };
  }

  // ---- XMLHttpRequest
  var XHR = XMLHttpRequest.prototype;
  var nativeOpen = XHR.open;
  var nativeSend = XHR.send;
  XHR.open = function (method, url) {
    this.__focusUrl = url;
    return nativeOpen.apply(this, arguments);
  };
  XHR.send = function (body) {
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
    blocked: log,
    // Pull the GraphQL operation name out of a URL-encoded body.
    friendlyName: function (body) {
      var m = /(?:^|&)fb_api_req_friendly_name=([^&]*)/.exec(body);
      return m ? decodeURIComponent(m[1]) : "";
    }
  };
})();
