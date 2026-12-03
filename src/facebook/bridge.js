// Isolated-world content script: relays settings into the page script (MAIN world)
// and collects "removed" counters back into chrome.storage.
(function () {
  var TO_PAGE = "focus:settings";
  var FROM_PAGE = "focus:removed";

  function push(settings) {
    document.dispatchEvent(new CustomEvent(TO_PAGE, { detail: JSON.stringify(settings) }));
  }

  function load() {
    chrome.storage.sync.get(focusDefaults(), push);
  }

  // Page script asks for settings once it is ready (it may load after us or before us).
  document.addEventListener("focus:ready", load);
  load();

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === "sync") load();
  });

  // Batch counter writes.
  var pending = {};
  var timer = null;
  document.addEventListener(FROM_PAGE, function (e) {
    var type = e.detail;
    pending[type] = (pending[type] || 0) + 1;
    if (timer) return;
    timer = setTimeout(function () {
      timer = null;
      var batch = pending;
      pending = {};
      chrome.storage.local.get({ counts: {} }, function (r) {
        var c = r.counts || {};
        Object.keys(batch).forEach(function (k) { c[k] = (c[k] || 0) + batch[k]; });
        chrome.storage.local.set({ counts: c });
      });
    }, 1500);
  });
})();
