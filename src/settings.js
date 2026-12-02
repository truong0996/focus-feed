// Shared by bridge.js (content script) and popup.
globalThis.FBC_SETTINGS = [
  { key: "sponsored",   label: "Sponsored posts in feed",        def: true },
  { key: "rightAds",    label: "Right-column ads",                def: true },
  { key: "reels",       label: "Reels & short videos",            def: true },
  { key: "suggested",   label: "Suggested posts (Suggested for you / Follow / Join)", def: true },
  { key: "pymk",        label: "People You May Know",             def: true },
  { key: "groups",      label: "Suggested groups",                 def: true },
  { key: "stories",     label: "Stories",                            def: true },
  { key: "birthdays",   label: "Birthday reminders",               def: false },
  { key: "marketAds",   label: "Marketplace ads",                  def: true },
  { key: "marketplace", label: "Hide Marketplace entirely (tab & menu)", def: true },
  { key: "clean",       label: "Clean mode (no \"Hidden…\" placeholder text)", def: true }
];

globalThis.fbcDefaults = function () {
  var o = { enabled: true };
  FBC_SETTINGS.forEach(function (s) { o[s.key] = s.def; });
  return o;
};
