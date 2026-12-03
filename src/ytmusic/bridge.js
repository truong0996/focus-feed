// Focus Feed - YouTube Music (isolated world). Merged from the standalone "YTM Premium UX" extension.
// Relays settings to the page-world script (src/ytmusic/page.js). The page script can't read
// chrome.storage, so settings are also cached in the site's localStorage, letting page.js apply
// them synchronously on the next load. Focus Feed's keys are mapped to the names page.js expects.
//
// What page.js does: free accounts get a flat queue of music-video (OMV) IDs, and each OMV item's
// watchEndpoint.params (protobuf field 52) already holds the ID of its song (ATV) version. It rebuilds those
// items into the playlistPanelVideoWrapperRenderer song/video pairs Premium receives, keeps
// queue.playbackContentMode on ATV_PREFERRED, fixes song titles/artwork/lengths with one batched
// music/get_queue call (cached in localStorage), and swaps the ID in `player` requests for single-track clicks.
// No subscription or entitlement flags are touched.
(() => {
  'use strict';
  const KEY = 'ytmpux-settings';

  function push(s) {
    const json = JSON.stringify({
      enabled: !!(s.enabled && s.ytmEnabled),
      preferSong: !!s.ytmPreferSong,
      audioOnly: !!s.ytmAudioOnly
    });
    try { localStorage.setItem(KEY, json); } catch { /* storage may be blocked */ }
    document.dispatchEvent(new CustomEvent('ytmpux-settings', { detail: json }));
  }

  const load = () => chrome.storage.sync.get(focusDefaults(), push);
  load();
  chrome.storage.onChanged.addListener((changes, area) => { if (area === 'sync') load(); });
})();
