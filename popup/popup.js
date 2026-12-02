(function () {
  var box = document.getElementById("options");
  var master = document.getElementById("enabled");

  function toggle(id, checked, onChange) {
    var label = document.createElement("label");
    label.className = "switch";
    var input = document.createElement("input");
    input.type = "checkbox";
    input.id = id;
    input.checked = checked;
    input.addEventListener("change", function () { onChange(input.checked); });
    label.appendChild(input);
    label.appendChild(document.createElement("span"));
    return label;
  }

  function save(key, value) {
    var o = {}; o[key] = value;
    chrome.storage.sync.set(o);
  }

  chrome.storage.sync.get(fbcDefaults(), function (s) {
    master.checked = s.enabled;
    document.body.classList.toggle("off", !s.enabled);
    master.addEventListener("change", function () {
      document.body.classList.toggle("off", !master.checked);
      save("enabled", master.checked);
    });

    FBC_SETTINGS.forEach(function (def) {
      var row = document.createElement("div");
      row.className = "row";
      var text = document.createElement("span");
      text.textContent = def.label;
      row.appendChild(text);
      row.appendChild(toggle("opt-" + def.key, !!s[def.key], function (v) { save(def.key, v); }));
      box.appendChild(row);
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
