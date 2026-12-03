/*
 * YTM Premium UX - page-world script (runs in music.youtube.com's MAIN world).
 *
 * What it does (all client-side, no entitlement flags are touched):
 *  1. Free accounts get a flat play queue where tracks that have a music video
 *     are listed as the OMV (music video). Each OMV entry already carries the ID of
 *     its audio-only "Song" (ATV) version in watchEndpoint.params, protobuf field 52.
 *     We rebuild those entries into the same `playlistPanelVideoWrapperRenderer`
 *     (primary = ATV song, counterpart = OMV video) structure Premium receives.
 *  2. We keep the app's own `queue.playbackContentMode` on the user's choice
 *     (ATV_PREFERRED = "Song" by default), so YouTube Music's native queue logic
 *     plays the song version, and the native Song/Video toggle works.
 *  3. Optional "audio-only look": hides the video surface and shows the artwork.
 *     (The video stream itself still downloads; true audio-only streaming is a
 *     server-side entitlement and is intentionally not touched.)
 */
(() => {
  'use strict';
  if (location.hostname !== 'music.youtube.com' || window.__ytmPremiumUx) return;
  window.__ytmPremiumUx = true;

  const TAG = '[YTM Premium UX]';
  const ATV = 'MUSIC_VIDEO_TYPE_ATV';
  const MODE_SONG = 'ATV_PREFERRED';
  const SETTINGS_KEY = 'ytmpux-settings';
  const DEFAULTS = { enabled: true, preferSong: true, audioOnly: false };

  let settings = { ...DEFAULTS };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch { /* ignore */ }

  const log = (...a) => console.debug(TAG, ...a);

  // ---------------------------------------------------------------- protobuf

  function b64ToBytes(s) {
    s = decodeURIComponent(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function bytesToB64(bytes) {
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return encodeURIComponent(btoa(bin));
  }

  /** Minimal protobuf walker: returns top-level fields with their byte ranges. */
  function parseFields(buf) {
    const out = [];
    let i = 0;
    const varint = () => {
      let r = 0, shift = 0, b;
      do {
        if (i >= buf.length) throw new Error('truncated');
        b = buf[i++];
        r += (b & 0x7f) * 2 ** shift;
        shift += 7;
      } while (b & 0x80);
      return r;
    };
    while (i < buf.length) {
      const start = i;
      const tag = varint();
      const field = Math.floor(tag / 8), wire = tag & 7;
      let value = null;
      if (wire === 0) varint();
      else if (wire === 1) i += 8;
      else if (wire === 5) i += 4;
      else if (wire === 2) { const len = varint(); value = buf.subarray(i, i + len); i += len; }
      else throw new Error('unsupported wire type ' + wire);
      if (i > buf.length) throw new Error('truncated');
      out.push({ field, wire, start, end: i, value });
    }
    return out;
  }

  /** watchEndpoint.params field 52 = video ID of the counterpart (song) version. */
  function counterpartIdFromParams(params) {
    if (!params) return null;
    try {
      const f = parseFields(b64ToBytes(params)).find(x => x.field === 52 && x.wire === 2);
      if (!f) return null;
      const id = String.fromCharCode(...f.value);
      return /^[\w-]{11}$/.test(id) ? id : null;
    } catch {
      return null;
    }
  }

  /** Premium's song (primary) entries have the same params minus the counterpart pointer. */
  function stripCounterpartField(params) {
    try {
      const buf = b64ToBytes(params);
      const keep = parseFields(buf).filter(x => x.field !== 52);
      const out = new Uint8Array(keep.reduce((n, x) => n + (x.end - x.start), 0));
      let o = 0;
      for (const x of keep) { out.set(buf.subarray(x.start, x.end), o); o += x.end - x.start; }
      return bytesToB64(out);
    } catch {
      return params;
    }
  }

  // ---------------------------------------------------------------- queue rewrite

  function lengthToMs(lengthText) {
    const t = lengthText?.runs?.[0]?.text;
    if (!t || !/^\d+(:\d+)+$/.test(t)) return null;
    return t.split(':').reduce((acc, n) => acc * 60 + Number(n), 0) * 1000;
  }

  function replaceVideoIdDeep(node, fromId, toId) {
    if (!node || typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      if (k === 'videoId' && v === fromId) node[k] = toId;
      else if (typeof v === 'object') replaceVideoIdDeep(v, fromId, toId);
    }
  }

  function makeWrapper(omv, atvId) {
    const song = structuredClone(omv);
    song.videoId = atvId;

    const we = song.navigationEndpoint?.watchEndpoint;
    if (we) {
      we.videoId = atvId;
      if (we.params) we.params = stripCounterpartField(we.params);
      const cfg = we.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig;
      if (cfg) cfg.musicVideoType = ATV;
    }
    // Menu actions (add to playlist, queue, share...) should act on the song.
    replaceVideoIdDeep(song.menu, omv.videoId, atvId);
    replaceVideoIdDeep(song.queueNavigationEndpoint, omv.videoId, atvId);
    // Placeholder art until the song's real metadata is applied (see applySongMeta).
    song.thumbnail = {
      thumbnails: [{ url: `https://i.ytimg.com/vi/${atvId}/hqdefault.jpg`, width: 480, height: 360 }],
    };

    const counterpart = { counterpartRenderer: { playlistPanelVideoRenderer: omv } };
    const wrapper = { primaryRenderer: { playlistPanelVideoRenderer: song }, counterpart: [counterpart] };
    const pair = { song, omv, counterpart, atvId };
    applySongMeta(pair);
    return { wrapper, pair };
  }

  // ---------------------------------------------------------------- song metadata
  // The song entries above are cloned from the music video, so their artwork, byline
  // ("1.2M views") and length are the video's. Real song metadata (square album art,
  // "Artist • Album • Year", song length) comes from music/get_queue for the song IDs,
  // the same call the app makes for "Add to queue". Cached so replays need no call.

  // Title matters too: the paired video's title can differ from the song's
  // (e.g. a song linked to a "making of" video, or "Artist - Song (Official Audio)").
  const META_FIELDS = ['title', 'thumbnail', 'longBylineText', 'shortBylineText', 'lengthText'];
  const META_KEY = 'ytmpux-song-meta-v2';
  const META_MAX = 300;
  const songMeta = new Map(); // ATV id -> { title, thumbnail, longBylineText, shortBylineText, lengthText }
  try {
    localStorage.removeItem('ytmpux-song-meta'); // v1 cache had no titles
    for (const [id, meta] of JSON.parse(localStorage.getItem(META_KEY) || '[]')) songMeta.set(id, meta);
  } catch { /* ignore */ }

  function persistSongMeta() {
    try {
      localStorage.setItem(META_KEY, JSON.stringify([...songMeta].slice(-META_MAX)));
    } catch { /* quota or blocked */ }
  }

  function stripTracking(node) {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(stripTracking);
    const out = {};
    for (const [k, v] of Object.entries(node)) if (k !== 'clickTrackingParams' && k !== 'trackingParams') out[k] = stripTracking(v);
    return out;
  }

  function applySongMeta(pair) {
    const meta = songMeta.get(pair.atvId);
    if (meta) for (const f of META_FIELDS) if (meta[f]) pair.song[f] = structuredClone(meta[f]);
    // Premium sends an exact song<->video timing map. We don't have it, so map 1:1
    // over the shorter of the two (switching keeps roughly the same position).
    const ms = [lengthToMs(pair.song.lengthText), lengthToMs(pair.omv.lengthText)].filter(Boolean);
    if (ms.length) {
      pair.counterpart.segmentMap = {
        segment: [{ primaryVideoStartTimeMilliseconds: '0', counterpartVideoStartTimeMilliseconds: '0', durationMilliseconds: String(Math.min(...ms)) }],
      };
    }
  }

  /** Fetches metadata for uncached song IDs, reusing the original request's auth headers. */
  async function fetchSongMeta(ids, reqInfo) {
    if (!ids.length || !reqInfo || !reqInfo.json || !reqInfo.json.context) return;
    const headers = new Headers(reqInfo.headers);
    headers.delete('content-encoding');
    headers.delete('content-length');
    headers.set('content-type', 'application/json');
    const chunks = [];
    for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
    await Promise.all(chunks.map(async videoIds => {
      const res = await nativeFetch('/youtubei/v1/music/get_queue?prettyPrint=false', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ context: reqInfo.json.context, videoIds }),
      });
      if (!res.ok) throw new Error('get_queue HTTP ' + res.status);
      const data = await res.json();
      for (const q of data.queueDatas || []) {
        const c = q.content || {};
        const r = c.playlistPanelVideoRenderer || c.playlistPanelVideoWrapperRenderer?.primaryRenderer?.playlistPanelVideoRenderer;
        if (!r || !videoIds.includes(r.videoId)) continue;
        const meta = {};
        for (const f of META_FIELDS) if (r[f]) meta[f] = stripTracking(r[f]);
        songMeta.delete(r.videoId); // re-insert as most recent
        songMeta.set(r.videoId, meta);
      }
    }));
    while (songMeta.size > META_MAX) songMeta.delete(songMeta.keys().next().value);
    persistSongMeta();
  }

  /** OMV video ID -> ATV song ID, learned from queue responses. */
  const omvToAtv = new Map();

  /** Converts eligible flat queue items into Premium-style song/video pairs. Returns the pairs. */
  function transformQueue(root) {
    const pairs = [];
    (function walk(node, parentKey) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (const x of node) walk(x, parentKey); return; }
      const r = node.playlistPanelVideoRenderer;
      if (r && parentKey !== 'primaryRenderer' && parentKey !== 'counterpartRenderer' && !node.playlistPanelVideoWrapperRenderer) {
        const atvId = counterpartIdFromParams(r.navigationEndpoint?.watchEndpoint?.params);
        if (atvId && atvId !== r.videoId) {
          omvToAtv.set(r.videoId, atvId);
          const { wrapper, pair } = makeWrapper(r, atvId);
          node.playlistPanelVideoWrapperRenderer = wrapper;
          delete node.playlistPanelVideoRenderer;
          pairs.push(pair);
          return;
        }
      }
      for (const [k, v] of Object.entries(node)) {
        if (k !== 'playlistPanelVideoWrapperRenderer') walk(v, k);
      }
    })(root, '');
    return pairs;
  }

  // ---------------------------------------------------------------- network hooks

  const QUEUE_URL = /\/youtubei\/v1\/(next|music\/get_queue)(\?|$)/;
  const PLAYER_URL = /\/youtubei\/v1\/player(\?|$)/;

  const nativeFetch = window.fetch;
  const pendingQueue = new Set(); // in-flight queue responses being rewritten

  const urlOf = input => (typeof input === 'string' ? input : (input && input.url) || String(input));

  async function rewriteQueueResponse(res, url, reqInfoPromise) {
    if (!res.ok) return res;
    const data = await res.clone().json();
    const pairs = transformQueue(data);
    if (!pairs.length) return res;
    log(`paired ${pairs.length} queue item(s) with their song versions`, url.split('?')[0]);

    const missing = [...new Set(pairs.filter(p => !songMeta.has(p.atvId)).map(p => p.atvId))];
    if (missing.length) {
      const metaJob = reqInfoPromise.then(reqInfo => fetchSongMeta(missing, reqInfo));
      try {
        // Don't hold up playback for long if the extra call is slow.
        await Promise.race([metaJob, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500))]);
        pairs.forEach(applySongMeta);
        log(`loaded song artwork/details for ${missing.length} track(s)`);
      } catch (e) {
        log('song details not ready yet; will apply them when they arrive', e);
        metaJob.then(scheduleQueueRefresh, err => log('song details failed', err));
      }
    }

    const headers = new Headers(res.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    const out = new Response(JSON.stringify(data), { status: res.status, statusText: res.statusText, headers });
    Object.defineProperty(out, 'url', { value: res.url });
    return out;
  }

  /** Reads a (possibly gzip-compressed) JSON request body. */
  async function readJsonBody(input, init) {
    let body, headers;
    if (input instanceof Request) {
      body = await input.clone().arrayBuffer();
      headers = new Headers(input.headers);
    } else {
      body = init && init.body;
      headers = new Headers((init && init.headers) || {});
    }
    if (body == null) return null;
    let bytes;
    if (typeof body === 'string') bytes = new TextEncoder().encode(body);
    else if (body instanceof ArrayBuffer) bytes = new Uint8Array(body);
    else if (ArrayBuffer.isView(body)) bytes = new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
    else if (body instanceof Blob) bytes = new Uint8Array(await body.arrayBuffer());
    else return null;
    if (/gzip/i.test(headers.get('content-encoding') || '')) {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    }
    return { json: JSON.parse(new TextDecoder().decode(bytes)), headers };
  }

  /**
   * Clicking a single track fires `player` and `next` in parallel with the music
   * video's ID. If Song mode is wanted, wait briefly for the parallel queue response
   * (which carries the song ID) and ask the player for the song instead.
   */
  async function maybeRedirectPlayer(input, init) {
    if (wantedMode() !== MODE_SONG) return null;
    const req = await readJsonBody(input, init);
    const vid = req && req.json && req.json.videoId;
    if (!vid) return null;
    if (!omvToAtv.has(vid) && pendingQueue.size) {
      await Promise.race([Promise.allSettled([...pendingQueue]), new Promise(r => setTimeout(r, 2000))]);
    }
    const atv = omvToAtv.get(vid);
    if (!atv) return null;
    req.json.videoId = atv;
    req.headers.delete('content-encoding');
    req.headers.delete('content-length');
    const body = JSON.stringify(req.json);
    log(`player: ${vid} (video) -> ${atv} (song)`);
    if (input instanceof Request) return [new Request(input, { body, headers: req.headers }), undefined];
    return [input, { ...init, body, headers: req.headers }];
  }

  window.fetch = async function (input, init) {
    if (!settings.enabled) return nativeFetch.apply(this, arguments);
    const url = urlOf(input);

    if (PLAYER_URL.test(url)) {
      try {
        const redirected = await maybeRedirectPlayer(input, init);
        if (redirected) return nativeFetch.call(this, redirected[0], redirected[1]);
      } catch (e) {
        log('player hook skipped', e);
      }
      return nativeFetch.apply(this, arguments);
    }

    if (QUEUE_URL.test(url)) {
      // Read the request (auth headers + client context) for the follow-up metadata call.
      const reqInfo = readJsonBody(input, init).catch(() => null);
      const job = nativeFetch.apply(this, arguments).then(res =>
        rewriteQueueResponse(res, url, reqInfo).catch(e => { log('queue hook skipped', e); return res; }));
      pendingQueue.add(job);
      job.finally(() => pendingQueue.delete(job)).catch(() => {});
      return job;
    }

    return nativeFetch.apply(this, arguments);
  };

  // Responses embedded in the HTML on a full page load (e.g. opening a /watch URL directly).
  function patchInitialEntry(entry) {
    if (!settings.enabled || !entry || !/\/next$|music\/get_queue/.test(entry.path || '')) return;
    try {
      const isString = typeof entry.data === 'string';
      const data = isString ? JSON.parse(entry.data) : entry.data;
      // Synchronous path: cached song details are applied now; the rest are
      // fetched afterwards and pushed into the app's queue (scheduleQueueRefresh).
      const pairs = transformQueue(data);
      if (pairs.length) {
        entry.data = isString ? JSON.stringify(data) : data;
        log(`paired ${pairs.length} queue item(s) in initial page data`);
        const missing = [...new Set(pairs.filter(p => !songMeta.has(p.atvId)).map(p => p.atvId))];
        if (missing.length) loadSongMetaLater(missing, pageRequestInfo());
      }
    } catch (e) {
      log('initialData hook skipped', e);
    }
  }
  function patchInitialArray(arr) {
    if (!Array.isArray(arr) || arr.__ytmpux) return arr;
    arr.forEach(patchInitialEntry);
    const push = arr.push;
    arr.push = function (...items) { items.forEach(patchInitialEntry); return push.apply(this, items); };
    Object.defineProperty(arr, '__ytmpux', { value: true });
    return arr;
  }
  let initialData = patchInitialArray(window.initialData);
  try {
    Object.defineProperty(window, 'initialData', {
      configurable: true,
      get: () => initialData,
      set: v => { initialData = patchInitialArray(v); },
    });
  } catch (e) {
    log('could not hook initialData', e);
  }

  // ---------------------------------------------------------------- playback mode

  let store = null;
  let enforcing = false;

  const wantedMode = () => (settings.preferSong ? MODE_SONG : null);

  function enforceMode() {
    if (!store || !settings.enabled || enforcing) return;
    const want = wantedMode();
    if (!want) return;
    const cur = store.getState()?.queue?.playbackContentMode;
    if (!cur || cur === 'NONE' || cur === want) return;
    enforcing = true;
    try {
      store.dispatch({ type: 'SET_PLAYBACK_CONTENT_MODE', payload: want });
    } finally {
      enforcing = false;
    }
  }

  function attachStore() {
    const s = document.querySelector('ytmusic-app')?.inst?.store;
    if (!s || typeof s.subscribe !== 'function' || typeof s.dispatch !== 'function') return false;
    store = s;
    let raf = 0;
    store.subscribe(() => {
      enforceMode();
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; updateArtwork(); });
    });
    enforceMode();
    log('attached to app store');
    return true;
  }
  const storeTimer = setInterval(() => { if (attachStore()) clearInterval(storeTimer); }, 250);
  setTimeout(() => clearInterval(storeTimer), 60000);

  // ---------------------------------------------------------------- late metadata refresh
  // Used when song details arrive after the queue was already handed to the app
  // (page-embedded queue data, or a slow details call). The app's own reducers do
  // the update: REFRESH_ITEMS replaces queue items but keeps the playing item as-is,
  // so the playing item is then updated with UPDATE_CURRENT_ITEM_METADATA, which
  // is what the big player artwork and the player bar read from.

  const thumbUrl = r => r && r.thumbnail && r.thumbnail.thumbnails && r.thumbnail.thumbnails[0] && r.thumbnail.thumbnails[0].url;
  const titleText = r => r && r.title && r.title.runs && r.title.runs.map(x => x.text).join('');
  const metaApplied = (song, meta) => thumbUrl(song) === thumbUrl(meta) && (!meta.title || titleText(song) === titleText(meta));

  /** Returns true when there is nothing (left) to do. */
  function refreshQueueFromCache() {
    if (!store) return false;
    const items = store.getState()?.queue?.items;
    if (!items || !items.length) return false;
    let current = null;
    let changed = false;
    const next = items.map(item => {
      const w = item && item.playlistPanelVideoWrapperRenderer;
      const song = w && w.primaryRenderer && w.primaryRenderer.playlistPanelVideoRenderer;
      const meta = song && songMeta.get(song.videoId);
      if (!meta || metaApplied(song, meta)) return item;
      changed = true;
      if (song.selected) current = { song, meta };
      const updated = { ...song };
      for (const f of META_FIELDS) if (meta[f]) updated[f] = structuredClone(meta[f]);
      return { ...item, playlistPanelVideoWrapperRenderer: { ...w, primaryRenderer: { ...w.primaryRenderer, playlistPanelVideoRenderer: updated } } };
    });
    if (!changed) return true;
    store.dispatch({ type: 'REFRESH_ITEMS', payload: next });
    if (current) {
      // UPDATE_CURRENT_ITEM_METADATA copies title/bylines/thumbnail onto a new object
      // built from the existing entry, so set the length on that entry first.
      if (current.meta.lengthText) current.song.lengthText = structuredClone(current.meta.lengthText);
      store.dispatch({
        type: 'UPDATE_CURRENT_ITEM_METADATA',
        payload: { playlistPanelVideoRenderer: {
          title: current.meta.title && structuredClone(current.meta.title),
          thumbnail: structuredClone(current.meta.thumbnail),
          longBylineText: structuredClone(current.meta.longBylineText),
          shortBylineText: structuredClone(current.meta.shortBylineText),
        } },
      });
    }
    log('applied late song details to the queue');
    return true;
  }

  let refreshTimer = 0;
  function scheduleQueueRefresh() {
    let tries = 0;
    clearInterval(refreshTimer);
    refreshTimer = setInterval(() => {
      if (refreshQueueFromCache() || ++tries > 80) clearInterval(refreshTimer);
    }, 250);
  }

  /** InnerTube auth for calls that have no original request to copy (same scheme as the web client). */
  async function pageRequestInfo() {
    for (let i = 0; i < 40 && !(window.ytcfg && window.ytcfg.get && window.ytcfg.get('INNERTUBE_CONTEXT')); i++) {
      await new Promise(r => setTimeout(r, 250));
    }
    const cfg = window.ytcfg;
    const context = cfg && cfg.get && cfg.get('INNERTUBE_CONTEXT');
    if (!context) return null;
    const headers = new Headers({ 'content-type': 'application/json', 'x-origin': location.origin });
    const sessionIndex = cfg.get('SESSION_INDEX');
    if (sessionIndex != null) headers.set('x-goog-authuser', String(sessionIndex));
    const visitor = cfg.get('VISITOR_DATA');
    if (visitor) headers.set('x-goog-visitor-id', visitor);
    const cookie = name => (document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]+)')) || [])[1];
    const sapisid = cookie('SAPISID') || cookie('__Secure-3PAPISID');
    if (sapisid) {
      const ts = Math.floor(Date.now() / 1000);
      const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(`${ts} ${sapisid} ${location.origin}`));
      const hex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
      headers.set('authorization', `SAPISIDHASH ${ts}_${hex}`);
    }
    return { json: { context }, headers };
  }

  function loadSongMetaLater(ids, reqInfoPromise) {
    Promise.resolve(reqInfoPromise)
      .then(info => fetchSongMeta(ids, info))
      .then(() => { log(`loaded song artwork/details for ${ids.length} track(s) (late)`); scheduleQueueRefresh(); })
      .catch(e => log('late song details failed', e));
  }

  /** Audio-only look: the artwork slot is empty while a video plays, so paint the track's artwork. */
  let artFor = null;
  function updateArtwork() {
    if (!settings.audioOnly) return;
    const pr = document.querySelector('#movie_player')?.getPlayerResponse?.();
    const vd = pr && pr.videoDetails;
    if (!vd || vd.videoId === artFor) return;
    artFor = vd.videoId;
    // Prefer the song's (square album) artwork when this video has a song counterpart.
    const songId = omvToAtv.get(vd.videoId);
    const songThumbs = songId && songMeta.get(songId)?.thumbnail?.thumbnails;
    const thumbs = songThumbs || (vd.thumbnail && vd.thumbnail.thumbnails) || [];
    const best = thumbs.reduce((a, t) => (!a || (t.width || 0) > (a.width || 0) ? t : a), null);
    const url = best && best.url;
    if (url) document.documentElement.style.setProperty('--ytmpux-art', `url("${url.replace(/"/g, '%22')}")`);
  }

  // ---------------------------------------------------------------- styles

  const style = document.createElement('style');
  style.id = 'ytmpux-style';
  style.textContent = `
    html[ytmpux-audio-only] ytmusic-player #song-video { visibility: hidden !important; }
    html[ytmpux-audio-only] ytmusic-player #song-image { display: block !important; visibility: visible !important; opacity: 1 !important;
      background: var(--ytmpux-art) center / contain no-repeat; }
  `;
  // At document_start there is no <head> yet and nodes added to <html> get dropped
  // by the parser, so (re)attach once the DOM exists.
  function ensureStyle() {
    if (document.head && !style.isConnected) document.head.appendChild(style);
  }
  document.addEventListener('DOMContentLoaded', () => {
    ensureStyle();
    document.documentElement.toggleAttribute('ytmpux-audio-only', settings.enabled && settings.audioOnly);
  });
  ensureStyle();

  // ---------------------------------------------------------------- settings bridge

  function applySettings(next) {
    settings = { ...DEFAULTS, ...next };
    document.documentElement?.toggleAttribute('ytmpux-audio-only', settings.enabled && settings.audioOnly);
    enforceMode();
    updateArtwork();
  }
  document.addEventListener('ytmpux-settings', e => {
    try { applySettings(JSON.parse(e.detail)); } catch { /* ignore */ }
  });
  applySettings(settings);
})();
