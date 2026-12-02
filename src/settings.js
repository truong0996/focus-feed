// Shared by bridge.js (content script) and popup.
globalThis.FBC_SETTINGS = [
  { key: "sponsored",   label: "Quảng cáo (Sponsored) trên feed", def: true },
  { key: "rightAds",    label: "Quảng cáo cột phải",                def: true },
  { key: "reels",       label: "Reels & video ngắn",                def: true },
  { key: "suggested",   label: "Bài gợi ý (Suggested for you / Theo dõi / Tham gia)", def: true },
  { key: "pymk",        label: "Những người bạn có thể biết",       def: true },
  { key: "groups",      label: "Nhóm gợi ý",                         def: true },
  { key: "stories",     label: "Stories",                            def: true },
  { key: "birthdays",   label: "Nhắc sinh nhật",                     def: false },
  { key: "marketAds",   label: "Quảng cáo Marketplace",              def: true },
  { key: "marketplace", label: "Ẩn hẳn Marketplace (tab & menu)",   def: true },
  { key: "clean",       label: "Clean mode (ẩn hẳn, không hiện dòng “Đã ẩn…”)", def: true }
];

globalThis.fbcDefaults = function () {
  var o = { enabled: true };
  FBC_SETTINGS.forEach(function (s) { o[s.key] = s.def; });
  return o;
};
