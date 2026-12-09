// Shared by the content scripts and the popup.
// Every setting lives as a flat key in chrome.storage.sync; `site` only groups them in the popup.
// Setting types: "switch" (default) or "select" (with `options: [[value, label], ...]`).
// Optional: `hint` (small text under the label), `danger` (red label).
// `hosts` picks the popup tab for the current site; the most specific match wins.
globalThis.FOCUS_SITES = [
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
      { key: "fbStorySeen", label: "View stories anonymously", def: true,
        hint: "People won't see you in their story viewer list." },
      { key: "birthdays",   label: "Birthday reminders",              def: false },
      { key: "marketAds",   label: "Marketplace ads",                 def: true },
      { key: "marketplace", label: "Hide Marketplace entirely (tab & menu)", def: true },
      { key: "clean",       label: "Clean mode (no \"Hidden…\" placeholder text)", def: true },
      { key: "fbKeepAlive", label: "Prevent auto-refresh when idle", def: true,
        hint: "Stops Chrome from discarding Facebook tabs and simulates activity so the feed doesn't reload." },
      { key: "fbKeepAliveSec", label: "Simulate activity every", type: "select", def: "10",
        options: [["5", "5 s"], ["10", "10 s"], ["30", "30 s"], ["60", "60 s"]] }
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
      { key: "ytMix",          label: "Hide Mixes",                             def: true,
        hint: "Hides Mix playlists and opens links into a Mix as a single video. YouTube Music is unchanged." },
      { key: "ytShelves",      label: "Hide Breaking News & other Home shelves", def: true },
      { key: "ytRelated",      label: "Hide Up Next / related videos",          def: false },
      { key: "ytEndCards",     label: "Hide end-screen video suggestions",      def: true },
      { key: "ytComments",     label: "Hide comments",                          def: false },
      { key: "ytInterruptToast", label: "Hide \"Experiencing interruptions?\" pop-up", def: true,
        hint: "YouTube shows it when it slows playback down for ad-block users. Hiding it doesn't remove the delay." },
      { key: "ytSidebar",      label: "Hide sidebar extras (Explore, More from YouTube…)", def: false },
      { key: "ytThumbs",       label: "Thumbnails", type: "select", def: "show",
        options: [["show", "Show"], ["blur", "Blur"], ["hide", "Hide"]] },
      { key: "ytColumns",      label: "Videos per row (Home)", type: "select", def: "4",
        options: [["0", "Default"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"], ["6", "6"], ["7", "7"], ["8", "8"]] },
      { key: "ytGray",         label: "Grayscale (remove colors)",              def: false },
      { key: "ytPipButton",    label: "Picture-in-Picture button & Alt+P",      def: true },
      { key: "ytAutoPip",      label: "Auto Picture-in-Picture when switching tabs", def: true }
    ]
  },
  {
    id: "instagram",
    label: "Instagram",
    hosts: ["instagram.com"],
    settings: [
      { key: "igReels",     label: "Hide Reels (tab & page)",          def: false },
      { key: "igExplore",   label: "Hide Explore (tab & page)",        def: false },
      { key: "igStories",   label: "Hide Stories",                     def: false },
      { key: "igStorySeen", label: "View stories anonymously",         def: true,
        hint: "People won't see you in their story viewer list. Message read receipts are unchanged." },
      { key: "igPosts",     label: "Hide posts on the Home feed",      def: false },
      { key: "igSuggested", label: "Hide Suggested for you",           def: true },
      { key: "igThreads",   label: "Hide Threads links",               def: true },
      { key: "igFollowing", label: "Open the Following feed instead of For you", def: false }
    ]
  },
  {
    id: "threads",
    label: "Threads",
    hosts: ["threads.com", "threads.net"],
    settings: [
      { key: "thAds",       label: "Hide sponsored posts",                  def: true },
      { key: "thSuggested", label: "Hide Suggested for you (accounts)",     def: true },
      { key: "thFollowing", label: "Open the Following feed instead of For you", def: true },
      { key: "thTrends",    label: "Hide Trending, topics & follow suggestions", def: true,
        hint: "Right sidebar (home, posts, profiles) and Search page. Search itself still works." }
    ]
  },
  {
    id: "x",
    label: "X",
    hosts: ["x.com", "twitter.com"],
    settings: [
      { key: "xFollowing",   label: "Following only (hide For you)",        def: true,
        hint: "Switches Home to Following once; X remembers it." },
      { key: "xTrends",      label: "Hide Trending & Today's News",         def: true },
      { key: "xExplore",     label: "Hide Explore feed (search still works)", def: true },
      { key: "xWhoToFollow", label: "Hide Who to follow",                   def: true },
      { key: "xDiscover",    label: "Hide Discover more under posts",       def: true },
      { key: "xPremium",     label: "Hide Premium upsells",                 def: true },
      { key: "xGrok",        label: "Hide Grok",                            def: true },
      { key: "xMetrics",     label: "Hide like / repost / view counts",     def: false }
    ]
  },
  {
    id: "reddit",
    label: "Reddit",
    hosts: ["reddit.com"],
    settings: [
      { key: "rdPromoted",  label: "Hide promoted posts",                       def: true,
        hint: "Replaces the Reddit Promoted Ad Blocker extension (old.reddit.com too)." },
      { key: "rdFollowing", label: "Following only (hide For You)",             def: true,
        hint: "Switches Home to Following once; Reddit remembers it." },
      { key: "rdPopular",   label: "Hide Popular, News & Explore (menu & pages, r/all too)", def: true },
      { key: "rdTrending",  label: "Hide Trending searches",                    def: true },
      { key: "rdRecent",    label: "Hide Recent posts (right sidebar)",         def: true },
      { key: "rdRelated",   label: "Hide related posts & answers on post pages", def: true }
    ]
  },
  {
    id: "tiktok",
    label: "TikTok",
    hosts: ["tiktok.com"],
    settings: [
      { key: "ttStorySeen", label: "View stories anonymously", def: true,
        hint: "People won't see you in their story viewer list." },
      { key: "ttLiveAnon",  label: "Watch LIVE anonymously", def: true,
        hint: "Enters LIVE rooms as a guest: others only see an anonymous guest and you're not in the viewer list (TikTok still prints a local \"joined\" line on your own screen). Turn it off to chat, like or send gifts." },
      { key: "ttFollowing", label: "Open the Following feed instead of For You", def: false },
      { key: "ttExplore",   label: "Hide Explore (tab & page)",             def: true },
      { key: "ttLive",      label: "Hide LIVE (tab & page)",                def: false,
        hint: "LIVE rooms you open from a profile or link still work." },
      { key: "ttStories",   label: "Hide Stories",                          def: false },
      { key: "ttSuggested", label: "Hide Suggested accounts",               def: true },
      { key: "ttSideFollowing", label: "Hide Following accounts & story avatars (left sidebar)", def: false,
        hint: "When someone posts a story, the Following tab keeps its icon instead of their avatar." },
      { key: "ttUpsells",   label: "Hide Get Coins, Get App & Shop",        def: true }
    ]
  },
  {
    id: "twitch",
    label: "Twitch",
    hosts: ["twitch.tv"],
    settings: [
      { key: "twAds",         label: "Block video ads (no black screen)",       def: true,
        hint: "During an ad break the player gets the stream from an ad-free session, segment by segment, without reloading. Applies to streams opened after changing." },
      { key: "twPoints",      label: "Auto-claim channel points bonus",         def: true },
      { key: "twRecommended", label: "Hide recommended channels in the sidebar", def: true,
        hint: "Followed channels stay." },
      { key: "twCarousel",    label: "Hide the featured stream on Home",        def: true,
        hint: "And keeps it from playing in the background." },
      { key: "twUpsells",     label: "Hide Bits, Prime & Turbo buttons",        def: true },
      { key: "twFollowing",   label: "Open Following instead of Home",          def: false }
    ]
  },
  {
    id: "ytmusic",
    label: "YouTube Music",
    hosts: ["music.youtube.com"],
    settings: [
      { key: "ytmEnabled",    label: "Pair music videos with songs", def: true,
        hint: "Rebuild free-account queues like Premium. Reload YouTube Music after changing." },
      { key: "ytmPreferSong", label: "Play songs, not videos", def: true,
        hint: "Play the song version of tracks that have a music video. Turn off to play the videos." },
      { key: "ytmAudioOnly",  label: "Audio-only look", def: false,
        hint: "Hide the video and show artwork. The video stream still downloads." },
      { key: "ytmLyricsSimplified", label: "Simplified Chinese lyrics", def: true,
        hint: "Converts Traditional Chinese lyrics to Simplified in the Lyrics tab, Better Lyrics included. Japanese and Korean lines are left alone." }
    ]
  }
];

// Flat list, kept for code that doesn't care about sites.
globalThis.FOCUS_SETTINGS = FOCUS_SITES.reduce(function (all, site) { return all.concat(site.settings); }, []);

globalThis.focusDefaults = function () {
  var o = { enabled: true };
  FOCUS_SETTINGS.forEach(function (s) { o[s.key] = s.def; });
  return o;
};
