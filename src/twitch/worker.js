// Focus Feed - Twitch player worker code (MAIN world, document_start).
//
// Nothing here runs in the page. src/twitch/page.js prepends the source of this function to the code of
// Twitch's video player worker, where all playlist and segment requests are made, and hooks `fetch` there.
//
// How the ad blocking works, and why it doesn't flash black or stutter:
// Twitch stitches ads into the HLS media playlist on the server (SSAI). Every viewer session gets its own
// playlist, but the *content* segments are the same CDN files for everybody: two sessions of one channel list
// the same segment URLs with the same EXT-X-PROGRAM-DATE-TIME. So when the player's playlist (the "main"
// session) contains ad segments, this code opens a second, fresh session (a "backup" access token with
// another player type, which normally gets no ad) and rebuilds the playlist from content segments only,
// lined up by program date-time. The player keeps receiving one continuous run of the very same segments
// it would have played without the ad: same rendition, same init segment, continuous timestamps. No
// discontinuity, no MediaSource flush, no player reload, which is what causes the black frame in other
// blockers (they swap the whole playlist, then reload the player to resync it).
//
// Once a playlist has contained an ad it is rebuilt for the rest of its life, with its own media sequence
// numbers (they then follow the content, not the session's ad-inflated numbering). If no session can provide
// the content for some stretch (every backup is in an ad too), that stretch is skipped with an
// EXT-X-DISCONTINUITY: the picture holds for a moment instead of showing the ad.
window.__focusTwWorkerSrc = "(" + function focusTwitchWorker(cfg) {
  "use strict";
  if (self.__focusTw) return;
  self.__focusTw = true;

  var realFetch = self.fetch;
  var DEFAULT_CLIENT_ID = "kimne78kx3ncx6brgo4mv6wki5h1ko";
  // Fresh sessions of these player types usually come without ads; "autoplay" is capped at 360p, so last.
  var BACKUP_TYPES = ["embed", "popout", "site", "mobile_web", "autoplay"];
  var TOL = 250;             // ms; segment boundaries of the same stream line up exactly, this is slack
  var WAIT_MS = 6000;        // how long to wait for missing content before skipping over it
  var MAX_OPEN = 2;          // new backup sessions per playlist request, so the player never waits long
  var AD_TEXT = /stitched-ad|twitch-stitched|twitch-maf-ad|EXT-X-CUE-OUT|X-TV-TWITCH-AD-/;
  var AD_URL = /\/adsquared\/|\/_404\/|\/processing/;

  var streams = {};    // channel login -> { login, usher, backups: {type: session}, pinned, inBreak, breakStart }
  var variants = {};   // media playlist URL -> { stream, info }
  var splices = {};    // media playlist URL -> splice state
  var sawLiveTitle = false;

  // ------------------------------------------------------------ messaging
  function log(msg) {
    try { self.postMessage({ __focusTw: true, type: "log", msg: msg }); } catch (_) {}
  }
  self.addEventListener("message", function (e) {
    var d = e.data;
    if (!d || d.__focusTw !== true) return;
    e.stopImmediatePropagation(); // not for the player
    if (d.type === "cfg") for (var k in d.cfg) cfg[k] = d.cfg[k];
  });

  // ------------------------------------------------------------ parsing
  function starts(s, p) { return s.lastIndexOf(p, 0) === 0; }

  function attrs(line) {
    var o = {}, re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g, m;
    var s = line.slice(line.indexOf(":") + 1);
    while ((m = re.exec(s))) o[m[1]] = m[2].charAt(0) === "\"" ? m[2].slice(1, -1) : m[2];
    return o;
  }

  function parseMaster(text) {
    var lines = text.split(/\r?\n/), out = [];
    for (var i = 0; i < lines.length - 1; i++) {
      if (!starts(lines[i], "#EXT-X-STREAM-INF:")) continue;
      var url = lines[i + 1].trim();
      if (!url || url.charAt(0) === "#") continue;
      var a = attrs(lines[i]);
      out.push({ url: url, group: a.VIDEO || "", resolution: a.RESOLUTION || "", frameRate: a["FRAME-RATE"] || "",
        codecs: a.CODECS || "", bandwidth: +a.BANDWIDTH || 0 });
    }
    return out;
  }

  // Media playlist -> { header, dateranges, segs, prefetch, ad, edge }. Segment: { seq, uri, dur, title,
  // pdt (ms), map, disc (a real discontinuity between content segments), ad }.
  function parseMedia(text) {
    var lines = text.split(/\r?\n/);
    var pl = { header: [], dateranges: [], segs: [], prefetch: [], seq: 0, ad: AD_TEXT.test(text), edge: null };
    var seq = 0, map = null, cur = null, disc = false, pdt = null, prev = null;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i].trim();
      if (!l) continue;
      if (l.charAt(0) !== "#") {
        if (!cur) continue;
        cur.uri = l;
        cur.seq = seq++;
        cur.map = map;
        if (cur.pdt === null && prev && prev.pdt !== null) cur.pdt = prev.pdt + prev.dur * 1000;
        if (cur.title === "live") sawLiveTitle = true;
        cur.ad = AD_URL.test(l) || (sawLiveTitle && cur.title !== "live");
        cur.disc = cur.disc && !!prev && !prev.ad;
        if (cur.ad) pl.ad = true;
        pl.segs.push(cur);
        prev = cur;
        cur = null;
      } else if (starts(l, "#EXTINF:")) {
        var comma = l.indexOf(",");
        cur = { dur: parseFloat(l.slice(8)), title: comma < 0 ? "" : l.slice(comma + 1).trim(), pdt: pdt, disc: disc };
        disc = false;
        pdt = null;
      } else if (starts(l, "#EXT-X-PROGRAM-DATE-TIME:")) {
        pdt = Date.parse(l.slice(25));
        if (isNaN(pdt)) pdt = null;
      } else if (l === "#EXT-X-DISCONTINUITY") {
        disc = true;
      } else if (starts(l, "#EXT-X-MAP:")) {
        map = l;
      } else if (starts(l, "#EXT-X-MEDIA-SEQUENCE:")) {
        seq = pl.seq = parseInt(l.slice(22), 10) || 0;
      } else if (starts(l, "#EXT-X-TWITCH-PREFETCH:")) {
        pl.prefetch.push(l);
      } else if (starts(l, "#EXT-X-DATERANGE:")) {
        pl.dateranges.push(l);
      } else if (!pl.segs.length && !cur && l !== "#EXTM3U" && !starts(l, "#EXT-X-DISCONTINUITY-SEQUENCE:") &&
                 !/^#EXT-X-(PART|PART-INF|PRELOAD-HINT|SERVER-CONTROL|RENDITION-REPORT|SKIP)\b/.test(l)) {
        pl.header.push(l); // EXT-X-VERSION, EXT-X-TARGETDURATION, EXT-X-TWITCH-*
      }
    }
    var last = pl.segs[pl.segs.length - 1];
    if (last && last.pdt !== null) pl.edge = last.pdt + last.dur * 1000;
    return pl;
  }

  function isAdDaterange(l) {
    return AD_TEXT.test(l) || /CLASS="twitch-(ad|trigger)[^"]*"/.test(l) && /^#EXT-X-DATERANGE:CLASS=/.test(l) ||
      /quartile/i.test(l);
  }

  // ------------------------------------------------------------ backup sessions
  function gqlHeaders(withAuth) {
    var h = cfg.headers || {}, out = { "Client-ID": h["client-id"] || DEFAULT_CLIENT_ID, "Content-Type": "text/plain;charset=UTF-8" };
    var dev = h["x-device-id"] || h["device-id"];
    if (dev) out["X-Device-Id"] = dev;
    if (h["client-version"]) out["Client-Version"] = h["client-version"];
    if (h["client-session-id"]) out["Client-Session-Id"] = h["client-session-id"];
    if (withAuth && h.authorization) {
      out.Authorization = h.authorization;
      if (h["client-integrity"]) out["Client-Integrity"] = h["client-integrity"];
    }
    return out;
  }

  var TOKEN_QUERY = "query PlaybackAccessToken($login: String!, $playerType: String!, $platform: String!) {" +
    " streamPlaybackAccessToken(channelName: $login, params: {platform: $platform, playerBackend: \"mediaplayer\"," +
    " playerType: $playerType}) { value signature } }";

  function fetchToken(login, type, withAuth) {
    var body = JSON.stringify({ query: TOKEN_QUERY, variables: { login: login, playerType: type,
      platform: type === "autoplay" ? "android" : "web" } });
    return realFetch("https://gql.twitch.tv/gql", { method: "POST", headers: gqlHeaders(withAuth), body: body })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var t = j && j.data && j.data.streamPlaybackAccessToken;
        if (t && t.value && t.signature) return t;
        if (withAuth && cfg.headers && cfg.headers.authorization) return fetchToken(login, type, false);
        throw new Error("no token for " + type);
      });
  }

  // A fresh session for one player type: its variant list. Sessions are made when an ad break starts (a
  // session that already exists when the break starts is usually in the same break).
  function openSession(stream, type) {
    return fetchToken(stream.login, type, true).then(function (tok) {
      var u = new URL(stream.usher);
      u.searchParams.set("sig", tok.signature);
      u.searchParams.set("token", tok.value);
      u.searchParams.set("p", String(Math.floor(Math.random() * 1e7)));
      u.searchParams.delete("parent_domains");
      var expires = 0;
      try { expires = JSON.parse(tok.value).expires * 1000; } catch (_) {}
      return realFetch(u.href).then(function (r) {
        if (r.status !== 200) throw new Error("usher " + r.status + " for " + type);
        return r.text();
      }).then(function (text) {
        var s = { type: type, variants: parseMaster(text), created: Date.now(), expires: expires || Date.now() + 600000 };
        if (!s.variants.length) throw new Error("empty master for " + type);
        return s;
      });
    });
  }

  function codecFamily(c) { return (c || "").slice(0, 4); }
  function pixels(r) { var p = (r || "0x0").split("x"); return (+p[0] || 0) * (+p[1] || 0); }

  // The backup rendition that matches what the player is showing, so its segments are the very same files.
  function matchVariant(list, info) {
    var fam = codecFamily(info.codecs), best = null, bestScore = -1;
    list.forEach(function (v) {
      var score = 0;
      if (codecFamily(v.codecs) === fam) score += 1000000;
      if (v.group && v.group === info.group) score += 100000;
      if (v.resolution === info.resolution) score += 10000;
      if (v.frameRate === info.frameRate) score += 1000;
      score -= Math.min(999, Math.abs(pixels(v.resolution) - pixels(info.resolution)) / 10000);
      if (score > bestScore) { best = v; bestScore = score; }
    });
    return best;
  }

  // The backup media playlist for `type`, or null. Uses the cached session unless it predates the break.
  function backupPlaylist(stream, type, info) {
    var s = stream.backups[type];
    var p = sessionOk(stream, type) ? Promise.resolve(s) : openSession(stream, type).then(function (ns) {
      stream.backups[type] = ns;
      log("opened " + type + " session for " + stream.login);
      return ns;
    });
    return p.then(function (sess) {
      var v = matchVariant(sess.variants, info);
      return realFetch(v.url).then(function (r) {
        if (r.status !== 200) { delete stream.backups[type]; return null; }
        return r.text().then(function (t) { return { type: type, pl: parseMedia(t), sameRendition: v.group === info.group }; });
      });
    }).catch(function (e) { log("backup " + type + " failed: " + (e && e.message)); return null; });
  }

  function sessionOk(stream, type) {
    var s = stream.backups[type];
    return !!s && s.created >= stream.breakStart && Date.now() < s.expires - 30000;
  }

  // Backup playlists for the content after `from` (ms, or null at the start). The type that worked last
  // goes first and ends the search when it's clean; otherwise every session already open for this break is
  // polled (cheap: one request each) and up to MAX_OPEN new ones are opened. All of them go into the pool:
  // when every session is in an ad, the first one to come out of it is used.
  function getBackups(stream, info, from) {
    var order = BACKUP_TYPES.slice();
    if (stream.pinned) { order.splice(order.indexOf(stream.pinned), 1); order.unshift(stream.pinned); }
    var found = [], opened = 0;
    function clean(b) {
      return !b.pl.segs.some(function (s) { return s.ad && (from === null || s.pdt === null || s.pdt + s.dur * 1000 > from + TOL); });
    }
    function attempt(i) {
      if (i >= order.length) return Promise.resolve(found);
      var t = order[i];
      if (!sessionOk(stream, t)) {
        if (opened >= MAX_OPEN || stream.tried[t] === stream.breakStart) return attempt(i + 1);
        opened++;
        stream.tried[t] = stream.breakStart;
      }
      return backupPlaylist(stream, t, info).then(function (b) {
        if (!b) return attempt(i + 1);
        found.push(b);
        if (clean(b)) {
          if (stream.pinned !== t) log("using " + t + " for " + stream.login + (b.sameRendition ? "" : " (other rendition)"));
          stream.pinned = t;
          return found;
        }
        if (stream.adIn[t] !== stream.breakStart) {
          stream.adIn[t] = stream.breakStart;
          log(t + " session has an ad too");
        }
        return attempt(i + 1);
      });
    }
    return attempt(0);
  }

  // ------------------------------------------------------------ splicing
  function newSplice() {
    return { active: false, out: [], nextSeq: 0, discSeq: 0, end: null, last: null, waitSince: 0, chain: Promise.resolve() };
  }

  function activate(st, pl) {
    st.active = true;
    var base = st.last;
    if (base && base.segs.length && base.edge !== null) {
      // Continue exactly where the player is: the segments it got last time, with their numbers.
      st.out = base.segs.map(function (s) { return { seq: s.seq, uri: s.uri, dur: s.dur, pdt: s.pdt, map: s.map, disc: s.disc }; });
      st.nextSeq = base.segs[base.segs.length - 1].seq + 1;
      st.end = base.edge;
    } else {
      st.nextSeq = pl.seq;
    }
  }

  function push(st, s, disc) {
    var prev = st.out[st.out.length - 1];
    st.out.push({ seq: st.nextSeq++, uri: s.uri, dur: s.dur, pdt: s.pdt, map: s.map,
      disc: !!(disc || s.disc || (prev && prev.map !== s.map)) });
    st.end = s.pdt + s.dur * 1000;
  }

  function contentOf(pl, src) {
    return pl.segs.filter(function (s) { return !s.ad && s.pdt !== null; }).map(function (s) {
      return { uri: s.uri, dur: s.dur, pdt: s.pdt, map: s.map, disc: s.disc, src: src };
    });
  }

  // Append the content that follows st.end, from whichever playlist has it.
  function advance(st, pools, edges, numbering) {
    var pool = [];
    pools.forEach(function (p) { pool = pool.concat(p); });
    pool.sort(function (a, b) { return a.pdt - b.pdt || (a.src === "main" ? -1 : 1); });
    if (st.end === null) {
      // Nothing played yet (an ad right at the start, or a quality switch during a break): take the newest
      // unbroken run, numbered like the main playlist numbers that time, so renditions stay in step.
      var run = [];
      for (var i = pool.length - 1; i >= 0; i--) {
        var s = pool[i], next = run[0];
        if (next && Math.abs(s.pdt + s.dur * 1000 - next.pdt) > TOL) {
          if (s.pdt + s.dur * 1000 > next.pdt) continue; // duplicate of `next` from the other playlist
          break;
        }
        run.unshift(s);
      }
      if (run.length && numbering) {
        numbering.segs.forEach(function (m) { if (m.pdt !== null && Math.abs(m.pdt - run[0].pdt) <= TOL) st.nextSeq = m.seq; });
      }
      run.forEach(function (s) { push(st, s, false); });
      return run.length;
    }
    var added = 0;
    for (var j = 0; j < pool.length; j++) {
      var seg = pool[j];
      if (seg.pdt + seg.dur * 1000 <= st.end + TOL) continue; // already played
      if (seg.pdt < st.end - TOL) continue;                    // straddles the end: different boundaries
      if (seg.pdt > st.end + TOL) {
        // A hole. Wait while some playlist may still fill it; skip it once none can (or after WAIT_MS).
        var canFill = edges.some(function (e) { return e !== null && e <= st.end + TOL; });
        if (canFill && (!st.waitSince || Date.now() - st.waitSince < WAIT_MS)) {
          if (!st.waitSince) st.waitSince = Date.now();
          break;
        }
        log("skipped " + ((seg.pdt - st.end) / 1000).toFixed(1) + "s that no session had without an ad");
        push(st, seg, true);
      } else {
        push(st, seg, false);
      }
      st.waitSince = 0;
      added++;
    }
    return added;
  }

  function build(st, main, backups, size) {
    while (st.out.length > size) { if (st.out.shift().disc) st.discSeq++; }
    if (st.out.length && st.out[0].disc) { st.out[0].disc = false; st.discSeq++; }
    var first = st.out.length ? st.out[0].seq : st.nextSeq;
    var lines = ["#EXTM3U"];
    main.header.forEach(function (h) {
      if (starts(h, "#EXT-X-TWITCH-LIVE-SEQUENCE:")) h = "#EXT-X-TWITCH-LIVE-SEQUENCE:" + first;
      lines.push(h);
    });
    lines.push("#EXT-X-MEDIA-SEQUENCE:" + first);
    if (st.discSeq) lines.push("#EXT-X-DISCONTINUITY-SEQUENCE:" + st.discSeq);
    main.dateranges.forEach(function (d) { if (!isAdDaterange(d)) lines.push(d); });
    var map = null;
    st.out.forEach(function (s) {
      if (s.disc) lines.push("#EXT-X-DISCONTINUITY");
      if (s.map && (s.map !== map || s.disc)) { lines.push(s.map); map = s.map; }
      lines.push("#EXT-X-PROGRAM-DATE-TIME:" + new Date(s.pdt).toISOString());
      lines.push("#EXTINF:" + s.dur.toFixed(3) + ",live");
      lines.push(s.uri);
    });
    // Low-latency prefetch hints (the next segments, before they're listed) are passed on from a playlist
    // whose newest segment is our newest one and that isn't in or near an ad.
    var lastUri = st.out.length ? st.out[st.out.length - 1].uri : null;
    var hinted = false;
    [main].concat(backups).forEach(function (pl) {
      if (hinted || !lastUri || !pl.segs.length || pl.segs[pl.segs.length - 1].uri !== lastUri) return;
      if (pl.segs.slice(-3).some(function (s) { return s.ad; }) || /EXT-X-CUE-OUT/.test(pl.dateranges.join())) return;
      pl.prefetch.forEach(function (p) { lines.push(p); });
      hinted = true;
    });
    return lines.join("\n") + "\n";
  }

  function handleMedia(url, text) {
    var v = variants[url];
    if (!v) return Promise.resolve(text);
    var st = splices[url] || (splices[url] = newSplice());
    var main = parseMedia(text);
    if (cfg.simulate) main = simulate(main);
    var stream = v.stream;
    if (!st.active) {
      if (!main.ad || !cfg.enabled || main.edge === null) { st.last = main; return Promise.resolve(text); }
      activate(st, main);
    }
    // An ad where the content we still need is (old ad segments stay listed for a while after the break).
    var adAhead = main.segs.some(function (s) {
      return s.ad && (st.end === null || s.pdt === null || s.pdt + s.dur * 1000 > st.end + TOL);
    });
    if (adAhead && !stream.inBreak) {
      stream.inBreak = true;
      stream.breakStart = Date.now();
      log("ad break on " + stream.login);
    } else if (!adAhead && stream.inBreak) {
      stream.inBreak = false;
      log("ad break over on " + stream.login + " (" + ((Date.now() - stream.breakStart) / 1000).toFixed(0) + "s)");
    }
    var mainPool = contentOf(main, "main");
    var next = null, mainEnd = null;
    mainPool.forEach(function (s) {
      if (!next && (st.end === null || s.pdt + s.dur * 1000 > st.end + TOL)) next = s;
      mainEnd = s.pdt + s.dur * 1000;
    });
    // The main playlist alone is enough when its next segment continues right where we are, or it simply
    // has nothing new yet. A backup is needed for an ad, a hole, or a main playlist that fell behind (ads
    // inserted rather than replacing content leave the session's content late for good).
    var needBackup = st.end === null || adAhead ||
      (next ? next.pdt > st.end + TOL : mainEnd !== null && mainEnd < st.end - TOL);
    var p = needBackup ? getBackups(stream, v.info, st.end) : Promise.resolve([]);
    return p.then(function (bks) {
      var pools = [mainPool], edges = [main.edge];
      bks.forEach(function (b) { pools.push(contentOf(b.pl, "backup")); edges.push(b.pl.edge); });
      advance(st, pools, edges, main);
      return build(st, main, bks.map(function (b) { return b.pl; }), Math.max(main.segs.length, 6));
    });
  }

  // Test mode (cfg.simulate = { every: s, length: s }): pretend the main session has an ad break for `length`
  // seconds every `every` seconds of program time, replacing those segments with bogus ad segments. If the
  // splicing works, the player never requests them.
  function simulate(pl) {
    var sim = cfg.simulate, ad = false;
    pl.segs.forEach(function (s, i) {
      if (s.pdt === null) return;
      var t = (s.pdt / 1000) % sim.every;
      if (t < sim.length) {
        s.ad = ad = true;
        s.title = "Simulated ad";
        s.uri = "https://focus-feed.invalid/ad/" + s.seq + ".mp4";
      }
    });
    if (ad) {
      pl.ad = true;
      pl.prefetch = [];
      pl.dateranges.push("#EXT-X-DATERANGE:ID=\"stitched-ad-simulated\",CLASS=\"twitch-stitched-ad\",START-DATE=\"" +
        new Date().toISOString() + "\",DURATION=" + sim.length);
    }
    return pl;
  }

  // ------------------------------------------------------------ fetch hook
  function textResponse(text, resp) {
    var h = new Headers(resp.headers);
    h.delete("content-length");
    h.delete("content-encoding");
    return new Response(text, { status: resp.status, statusText: resp.statusText, headers: h });
  }

  function handleMaster(url, resp) {
    return resp.text().then(function (text) {
      var m = /\/channel\/hls\/([^/.?]+)\.m3u8/.exec(url);
      if (m) {
        var login = m[1].toLowerCase();
        var stream = streams[login] ||
          (streams[login] = { login: login, backups: {}, tried: {}, adIn: {}, pinned: null, breakStart: 0, inBreak: false });
        stream.usher = url;
        parseMaster(text).forEach(function (info) { variants[info.url] = { stream: stream, info: info }; });
      }
      return textResponse(text, resp);
    });
  }

  self.fetch = function (input, init) {
    var url = typeof input === "string" ? input : input && typeof input.url === "string" ? input.url : String(input);
    url = url.trim();
    try {
      if (/^https:\/\/usher\.ttvnw\.net\/api\/(v2\/)?channel\/hls\//.test(url) && url.indexOf("picture-by-picture") < 0) {
        return realFetch.apply(this, arguments).then(function (resp) {
          return resp.status === 200 ? handleMaster(url, resp) : resp;
        });
      }
      if (variants[url]) {
        return realFetch.apply(this, arguments).then(function (resp) {
          if (resp.status !== 200) return resp;
          return resp.text().then(function (text) {
            var st = splices[url] || (splices[url] = newSplice());
            // One request at a time per playlist, so the splice state advances in order.
            var job = st.chain.then(function () { return handleMedia(url, text); }).catch(function (e) {
              log("error: " + (e && e.stack || e));
              return text;
            });
            st.chain = job;
            return job.then(function (out) { return textResponse(out, resp); });
          });
        });
      }
    } catch (e) {
      log("hook error: " + (e && e.message));
    }
    return realFetch.apply(this, arguments);
  };
} + ")";
