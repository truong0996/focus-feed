# Focus Feed - Facebook, YouTube & YouTube Music

*Formerly "FB Cleaner".* A Chrome extension (Manifest V3) that cleans up Facebook and YouTube, and makes YouTube Music on a free account play songs instead of music videos. The Facebook part was inspired by
"ESUIT | AD Blocker for Facebook™" (removed from the Chrome Web Store); the YouTube part replaces a handful of
small single-purpose extensions (feed/Shorts hiding, column count, Picture-in-Picture). The YouTube Music part is
the former standalone "YTM Premium UX" extension.

## Features

### Facebook

| Option | Default |
|---|---|
| Sponsored posts in feed | on |
| Right-column ads | on |
| Reels & short videos in feed | on |
| Suggested posts (pages you don't follow, groups you haven't joined, "Suggested for you") | on |
| People You May Know | on |
| Suggested groups | on |
| Stories | on |
| Birthday reminders | off |
| Marketplace ads | on |
| Hide Marketplace entirely (tab & menu) | on |
| Clean mode (no "Hidden…" placeholder text) | on |

### YouTube

| Option | Default |
|---|---|
| Block YouTube entirely | off |
| Open Subscriptions instead of Home | off |
| Hide Home feed recommendations | off |
| Hide Shorts (shelves, grid items, search results, sidebar entry, chips) | on |
| Hide Breaking News & other Home shelves | on |
| Hide Up Next / related videos | off |
| Hide end-screen video suggestions | on |
| Hide comments | off |
| Hide sidebar extras (Explore, More from YouTube…) | off |
| Thumbnails: show / blur / hide | show |
| Videos per row on Home (Default, 2–8) | 4 |
| Grayscale | off |
| Picture-in-Picture button in the player + `Alt+P` | on |
| Auto Picture-in-Picture when switching tabs | on |

### YouTube Music (free account)

| Option | Default |
|---|---|
| Pair music videos with songs (rebuild queues like Premium; reload after changing) | on |
| Play songs, not videos | on |
| Audio-only look (hide the video, show artwork; the video stream still downloads) | off |

It only changes which public tracks the page plays: no subscription or entitlement flags are touched, ads still
play, and ad removal, downloads, 256 kbps audio and real audio-only streaming are out of scope.

The popup has a master switch, a vertical tab per site (it opens on the site you're on), counters for hidden Facebook items, and every change applies instantly without reloading the page.

## Installation

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and select this folder
4. Reload your Facebook / YouTube / YouTube Music tabs

> If you also have ESUIT, UnDistracted, YouTube Columns Adjuster or YTM Premium UX installed, disable them so they don't
> fight over the same elements.

## How it works

### YouTube

`src/youtube/content.js` runs in the isolated world at `document_start`. Almost everything is a CSS rule
rebuilt from the settings and keyed on attributes YouTube already sets (`page-subtype="home"`, `is-shorts`,
`a[href^="/shorts/"]`, …), so it keeps working across YouTube's SPA navigation without scanning the page.
Blocking, the Subscriptions redirect (`yt-navigate-finish`) and Picture-in-Picture (a button injected into
`.ytp-right-controls`, `Alt+P`, and a `mediaSession` `enterpictureinpicture` handler for auto PiP) are done in JS.

### YouTube Music

`src/ytmusic/page.js` (MAIN world) is the YTM Premium UX page script, unchanged. Free accounts get a flat queue of
music-video (OMV) IDs, and each OMV item's `watchEndpoint.params` (protobuf field 52) already holds the ID of its
song (ATV) version. The script rebuilds those items into the `playlistPanelVideoWrapperRenderer` song/video pairs
Premium receives, keeps `queue.playbackContentMode` on `ATV_PREFERRED`, fixes the song titles/artwork/lengths with
one batched `music/get_queue` call (cached in localStorage), and swaps the ID in `player` requests for single-track
clicks. `src/ytmusic/bridge.js` maps Focus Feed's `ytm*` settings to the `{ enabled, preferSong, audioOnly }`
object the page script reads from `localStorage['ytmpux-settings']` and the `ytmpux-settings` event.
Console logs are prefixed `[YTM Premium UX]` (Verbose level).

### Facebook

Facebook registers every JS module through a global `__d(name, deps, factory)` function.
`src/facebook/page.js` runs in the MAIN world at `document_start` and installs a setter on `window.__d`
before any Facebook script runs. It then wraps the factories of a few known React components:

- `CometFeedUnitErrorBoundary.react` wraps each feed item. The gate reads the item's data from the Relay store
  (`CometRelayEnvironment`) to classify it:
  - ads: `sponsored_data` is not null
  - Reels: `ShowcaseFeedUnit` / `showcase_story_type = SHOWCASE_SHORT_VIDEO`
  - People You May Know: `PaginatedPeopleYouMayKnowFeedUnit`
  - suggested posts (home feed only): the author is a page with `subscribe_status = CAN_SUBSCRIBE`,
    the post is in a group with `viewer_forum_join_state = CAN_JOIN`, or the post has a `story_header`
  - Hidden items stay mounted but invisible, so the feed's pagination logic doesn't stall.
- `CometAdsSideFeedUnit.react` and `CometHomeRightRailUnit.react` handle right-column ads
- `StoriesTrayRectangularRoot.react` handles the Stories tray
- `CometMarketplaceAdCard.react` and `CometMarketplaceAdUpsellCard.react` handle Marketplace ads
- `FriendingCometFeedPYMKHScroll.react`, `CometReelsFeedUnitStrategy.react` and a few others

Marketplace entry points (the top tab and the left menu item) and the server-rendered Stories tray are hidden with CSS.

`src/facebook/bridge.js` runs in the isolated world. It passes settings from `chrome.storage.sync` into the page and collects the counters.

Debugging: add `?focus_debug=1` to a Facebook URL to see logs in the console.

Facebook renames modules regularly. If a feature stops working, open the console with
`?focus_debug=1` and look for the `patched …` lines. To find the new module name, run
`Object.keys(require('__debug').modulesMap)`.
