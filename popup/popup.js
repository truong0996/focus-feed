(function () {
  var master = document.getElementById("enabled");
  var tabsEl = document.getElementById("tabs");
  var panelsEl = document.getElementById("panels");
  var LAST_TAB = "focus:lastTab";

  function save(key, value) {
    var o = {}; o[key] = value;
    chrome.storage.sync.set(o);
  }

  function switchControl(def, value) {
    var label = document.createElement("label");
    label.className = "switch";
    var input = document.createElement("input");
    input.type = "checkbox";
    input.id = "opt-" + def.key;
    input.checked = !!value;
    input.addEventListener("change", function () { save(def.key, input.checked); });
    label.appendChild(input);
    label.appendChild(document.createElement("span"));
    return label;
  }

  function selectControl(def, value) {
    var sel = document.createElement("select");
    sel.id = "opt-" + def.key;
    def.options.forEach(function (o) {
      var opt = document.createElement("option");
      opt.value = o[0];
      opt.textContent = o[1];
      sel.appendChild(opt);
    });
    sel.value = String(value);
    sel.addEventListener("change", function () { save(def.key, sel.value); });
    return sel;
  }

  function selectTab(id) {
    [].forEach.call(tabsEl.children, function (b) {
      var active = b.dataset.site === id;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", active);
    });
    [].forEach.call(document.querySelectorAll("[data-site]"), function (el) {
      if (el.parentNode !== tabsEl) el.hidden = el.dataset.site !== id;
    });
    localStorage.setItem(LAST_TAB, id);
  }

  function siteForUrl(url) {
    var host = "";
    try { host = new URL(url).hostname; } catch (_) { return null; }
    // Most specific host wins, so music.youtube.com opens "YouTube Music", not "YouTube".
    var best = null, bestLen = 0;
    FOCUS_SITES.forEach(function (s) {
      s.hosts.forEach(function (h) {
        if ((host === h || host.endsWith("." + h)) && h.length > bestLen) { best = s.id; bestLen = h.length; }
      });
    });
    return best;
  }

  chrome.storage.sync.get(focusDefaults(), function (s) {
    master.checked = s.enabled;
    document.body.classList.toggle("off", !s.enabled);
    master.addEventListener("change", function () {
      document.body.classList.toggle("off", !master.checked);
      save("enabled", master.checked);
    });

    FOCUS_SITES.forEach(function (site) {
      var tab = document.createElement("button");
      tab.type = "button";
      tab.role = "tab";
      tab.dataset.site = site.id;
      tab.textContent = site.label;
      tab.addEventListener("click", function () { selectTab(site.id); });
      tabsEl.appendChild(tab);

      var panel = document.createElement("section");
      panel.className = "options";
      panel.dataset.site = site.id;
      site.settings.forEach(function (def) {
        var row = document.createElement("div");
        row.className = "row" + (def.danger ? " danger" : "");
        var text = document.createElement("div");
        text.className = "label";
        var name = document.createElement("span");
        name.textContent = def.label;
        text.appendChild(name);
        if (def.hint) {
          var hint = document.createElement("small");
          hint.textContent = def.hint;
          text.appendChild(hint);
        }
        row.appendChild(text);
        row.appendChild(def.type === "select" ? selectControl(def, s[def.key]) : switchControl(def, s[def.key]));
        panel.appendChild(row);
      });
      panelsEl.appendChild(panel);
    });

    // Open the tab matching the current site, else the last one used.
    var fallback = localStorage.getItem(LAST_TAB) || FOCUS_SITES[0].id;
    selectTab(fallback);
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      var id = tabs && tabs[0] && tabs[0].url && siteForUrl(tabs[0].url);
      if (id) selectTab(id);
    });
  });

  function renderCounts(c) {
    c = c || {};
    var total = 0;
    Object.keys(c).forEach(function (k) { total += c[k]; });
    document.getElementById("total").textContent = total;
    document.getElementById("c-sponsored").textContent = (c.sponsored || 0) + (c.rightAds || 0) + (c.marketAds || 0);
    document.getElementById("c-suggested").textContent = (c.suggested || 0) + (c.pymk || 0) + (c.groups || 0);
    document.getElementById("c-reels").textContent = c.reels || 0;
  }
  chrome.storage.local.get({ counts: {} }, function (r) { renderCounts(r.counts); });
  chrome.storage.onChanged.addListener(function (ch, area) {
    if (area === "local" && ch.counts) renderCounts(ch.counts.newValue);
  });
  document.getElementById("reset").addEventListener("click", function () {
    chrome.storage.local.set({ counts: {} });
  });
})();
