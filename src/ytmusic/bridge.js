// Focus Feed - YouTube Music (isolated world). Merged from the standalone "YTM Premium UX" extension.
// Relays settings to the page-world script (src/ytmusic/page.js). The page script can't read
// chrome.storage, so settings are also cached in the site's localStorage, letting page.js apply
// them synchronously on the next load. Focus Feed's keys are mapped to the names page.js expects.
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
