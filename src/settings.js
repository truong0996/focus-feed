// Shared by the content scripts and the popup.
// Every setting lives as a flat key in chrome.storage.sync; `site` only groups them in the popup.
// Setting types: "switch" (default) or "select" (with `options: [[value, label], ...]`).
globalThis.FBC_SITES = [
  {
    id: "facebook",
    label: "Facebook",
    hosts: ["facebook.com"],
    settings: [
      { key: "sponsored",   label: "Sponsored posts in feed",        def: true },
      { key: "rightAds",    label: "Right-column ads",                def: true },
      { key: "reels",       label: "Reels & short videos",            def: true },
      { key: "suggested",   label: "Suggested posts (Suggested for you / Follow / Join)", def: true },
      { key: "pymk",        label: "People You May Know",             def: true },
      { key: "groups",      label: "Suggested groups",                def: true },
      { key: "stories",     label: "Stories",                         def: true },
      { key: "birthdays",   label: "Birthday reminders",              def: false },
      { key: "marketAds",   label: "Marketplace ads",                 def: true },
      { key: "marketplace", label: "Hide Marketplace entirely (tab & menu)", def: true },
      { key: "clean",       label: "Clean mode (no \"Hidden…\" placeholder text)", def: true }
    ]
  },
  {
    id: "youtube",
    label: "YouTube",
    hosts: ["youtube.com"],
    settings: [
      { key: "ytBlock",        label: "Block YouTube entirely",                 def: false, danger: true },
      { key: "ytRedirectSubs", label: "Open Subscriptions instead of Home",     def: false },
      { key: "ytHomeFeed",     label: "Hide Home feed recommendations",         def: false },
      { key: "ytShorts",       label: "Hide Shorts",                            def: true },
      { key: "ytShelves",      label: "Hide Breaking News & other Home shelves", def: true },
      { key: "ytRelated",      label: "Hide Up Next / related videos",          def: false },
      { key: "ytEndCards",     label: "Hide end-screen video suggestions",      def: true },
      { key: "ytComments",     label: "Hide comments",                          def: false },
      { key: "ytSidebar",      label: "Hide sidebar extras (Explore, More from YouTube…)", def: false },
      { key: "ytThumbs",       label: "Thumbnails", type: "select", def: "show",
        options: [["show", "Show"], ["blur", "Blur"], ["hide", "Hide"]] },
      { key: "ytColumns",      label: "Videos per row (Home)", type: "select", def: "4",
        options: [["0", "Default"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"], ["6", "6"], ["7", "7"], ["8", "8"]] },
      { key: "ytGray",         label: "Grayscale (remove colors)",              def: false },
      { key: "ytPipButton",    label: "Picture-in-Picture button & Alt+P",      def: true },
      { key: "ytAutoPip",      label: "Auto Picture-in-Picture when switching tabs", def: true }
    ]
  }
];

// Flat list, kept for code that doesn't care about sites.
globalThis.FBC_SETTINGS = FBC_SITES.reduce(function (all, site) { return all.concat(site.settings); }, []);

globalThis.fbcDefaults = function () {
  var o = { enabled: true };
  FBC_SETTINGS.forEach(function (s) { o[s.key] = s.def; });
  return o;
};
