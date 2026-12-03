# Focus Feed - Facebook, Instagram, Threads, X, Reddit, Twitch, YouTube & YouTube Music

*Formerly "FB Cleaner".* A Chrome extension (Manifest V3) that cleans up Facebook, Instagram, Threads, X, Reddit, Twitch and YouTube, blocks Twitch video ads without the
black screen other Twitch ad blockers show, and makes YouTube Music on a free account play songs instead of music videos. The Facebook part was inspired by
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
| View stories anonymously (you don't show up in the viewer list) | on |
| Birthday reminders | off |
| Marketplace ads | on |
| Hide Marketplace entirely (tab & menu) | on |
| Clean mode (no "Hidden…" placeholder text) | on |
| Prevent auto-refresh when idle (from "Disable FB Auto-Refresh") | on |
| Simulate activity every 5 / 10 / 30 / 60 s | 10 s |

### Instagram

Same feature set as [Antigram](https://github.com/aymyo/antigram) (MIT), reimplemented with CSS injected at
`document_start` so nothing flashes before it's hidden.

| Option | Default |
|---|---|
| Hide Reels (nav tab, profile tab, and the Reels page) | off |
| Hide Explore (nav tab and the Explore page) | off |
| Hide Stories (home tray and story pages) | off |
| View stories anonymously (you don't show up in the viewer list; DM read receipts unchanged) | on |
| Hide posts on the Home feed | off |
| Hide Suggested for you | on |
| Hide Threads links | on |
| Open the Following feed instead of For you | off |

### Threads

| Option | Default |
|---|---|
| Hide sponsored posts | on |
| Hide Suggested for you (account carousel in the feed) | on |
| Open the Following feed instead of For you | on |
| Hide Trending, topics & follow suggestions (right sidebar and Search page; search still works) | on |

### X

Promoted posts aren't handled: uBlock Origin (Lite) already removes them from X's API responses.

| Option | Default |
|---|---|
| Following only (switches Home to Following once, hides the For you tab) | on |
| Hide Trending & Today's News (sidebar) | on |
| Hide the Explore feed (the search box stays, search results are untouched) | on |
| Hide Who to follow (sidebar, timeline modules, Follow nav item) | on |
| Hide Discover more under posts | on |
| Hide Premium upsells | on |
| Hide Grok (nav item, drawer, Grok button on posts) | on |
| Hide like / repost / view counts | off |

### Reddit

Ads are left to uBlock Origin, except the `.promotedlink` rule, which replaces the "Reddit Promoted Ad Blocker"
extension.

| Option | Default |
|---|---|
| Hide promoted posts (`.promotedlink`, new and old Reddit) | on |
| Following only (switches Home to Following once, hides the For You tab) | on |
| Hide Popular, News & Explore (left menu, and those pages plus r/all show a placeholder) | on |
| Hide Trending searches (search dropdown) | on |
| Hide Recent posts (right sidebar) | on |
| Hide related posts & answers on post pages | on |

### Twitch

| Option | Default |
|---|---|
| Block video ads (pre-rolls and mid-rolls, without the black screen or player reload; also hides squeezeback display ads) | on |
| Auto-claim the channel points bonus | on |
| Hide recommended channels in the sidebar (Live / Recommended Channels, Viewers Also Watch; Followed stays) | on |
| Hide the featured stream on Home (and keep it from playing) | on |
| Hide Bits, Prime & Turbo buttons in the top bar | on |
| Open Following instead of Home | off |

Ad blocking replaces the "Twitch Adblock" extension (a TwitchAdSolutions/vaft build); while it's on, vaft-based
blockers stand aside on their own. Changing it applies to streams opened afterwards.

### YouTube

| Option | Default |
|---|---|
| Block YouTube entirely | off |
| Open Subscriptions instead of Home | off |
| Hide Home feed recommendations | off |
| Hide Shorts (shelves, grid items, search results, sidebar entry, chips) | on |
| Hide Mixes (Mix cards, and clicking a music video opens just that video instead of a Mix) | on |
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
4. Reload your Facebook / Instagram / Threads / X / Reddit / Twitch / YouTube / YouTube Music tabs

### Same settings on every computer

`manifest.json` has a fixed `key`, so the extension ID is always `ojpeeinphbjmjmmlbjfkmfkpdbilfjjm`, no matter
which folder it's loaded from. Settings live in `chrome.storage.sync`, which Chrome Sync carries between
computers for extensions with the same ID, unpacked ones included. On a new computer:

1. Sign in to the same Chrome profile and make sure **Extensions** is on in
   `chrome://settings/syncSetup/advanced` (Chrome syncs extension data under that toggle).
2. `git clone` this repo anywhere and **Load unpacked** it as above.
3. Settings arrive from sync within a minute; reopen the popup to see them. Hidden-item counters are per
   computer and don't sync.

To update later: `git pull`, then click the reload icon on the extension in `chrome://extensions`.

> If you also have ESUIT, Reddit Promoted Ad Blocker, Disable FB Auto-Refresh, Antigram, UnDistracted, YouTube Columns Adjuster, YTM Premium UX or Twitch Adblock installed, disable them so they don't
> fight over the same elements.

## How it works

### Instagram

`src/instagram/content.js` runs in the isolated world at `document_start`. It mirrors the current page kind
(`home`, `reels`, `explore`, `stories`, `other`) into `<html data-focus-ig>` and keeps it in sync with Instagram's
`pushState` navigation through the Navigation API's `currententrychange` event (a 500 ms URL check is the
fallback). All hiding is CSS keyed on that attribute plus stable hooks: `a[href="/reels/"]`, `a[href="/explore/"]`,
`[data-pagelet=story_tray]`, `[role=main] article`, `a[href^="/explore/people/"]`. The Following feed is
`/?variant=following`.

### Threads

Feeds (For you, Following, custom feeds) are lists of `XDTFeedItem` edges. `src/threads/page.js` (MAIN world)
drops two kinds of edge: sponsored posts (the post's `injected` field holds the ad metadata; it's `null` on
organic posts) and the "Suggested for you" carousel (an edge with `suggested_users` and no post). Later pages
come from GraphQL `…Feed…` queries and are edited through the response filter in
`src/common/request-guard.js`; the first page is server-rendered into `<script type="application/json">` tags,
which a `MutationObserver` edits as the parser inserts them, before Threads' own scripts read them.

`src/threads/content.js` (isolated world) redirects `/` to `/following` (a full load is replaced before anything
renders; clicks on Home links are turned into a click on the Following link so they stay in-app), and hides the
Trending lists with CSS keyed on their `serp_type=trends` links (the sidebar list also holds "Follow
suggestions").

### X

X builds every timeline from GraphQL responses whose `instructions[].entries[]` carry an `entryId` naming what
they are (`tweet-…`, `who-to-follow-…`, `tweetdetailrelatedtweets-…`). `src/x/page.js` (MAIN world) drops the
unwanted entries through the response filter, so they're never rendered. Everything else is CSS in
`src/x/content.js` keyed on X's `data-testid` hooks (`sidebarColumn`, `trend`, `news_sidebar`, `UserCell`, …) and
on `<html data-focus-x="home|explore|other">`. X remembers the selected Home tab, so "Following only" clicks the
Following tab once and hides For you.

### Reddit

`src/reddit/content.js` (isolated world) is CSS keyed on Reddit's custom elements (`shreddit-feed-tabs`,
`recent-posts`, …) and on `<html data-focus-rd="home|blocked|other">`, kept in sync through the Navigation API.
The left menu's top section (`left-nav-top-section`) and the search dropdown (`reddit-search-large`) render in
open shadow roots that page CSS can't reach, so a `<style>` is added inside those roots (and re-added if Reddit
re-creates them). Reddit remembers the selected Home tab, so "Following only" clicks the Following tab once. On
old.reddit.com only the promoted-post rule applies.

### Twitch

Twitch's video player runs in a Web Worker that fetches the HLS playlists itself. `src/twitch/page.js` (MAIN
world) wraps `window.Worker`, so the player worker starts with the code in `src/twitch/worker.js` in front of
Twitch's own, which hooks `fetch` inside the worker.

Ads are stitched into the media playlist on the server, per viewer session. The content segments, though, are
the same CDN files for every session of a channel: two sessions list identical segment URLs with identical
`EXT-X-PROGRAM-DATE-TIME`s. So when the player's playlist has ad segments (an `EXTINF` title other than `live`,
`stitched-ad` date ranges), the worker opens a fresh backup session (a `PlaybackAccessToken` for another player
type: `embed`, then `popout`, `site`, `mobile_web`, `autoplay`), picks the same rendition from its master
playlist, and rebuilds the player's playlist from content segments only, lined up by program date-time. The
player gets the same run of segments it would have played without the ad (same files, same init segment,
continuous timestamps), so there's no discontinuity, no MediaSource flush and no player reload. Other blockers
swap in the whole backup playlist (often at 360p) and reload the player afterwards to resync it, which is the
black frame and stutter.

Details: once a playlist has contained an ad it's rebuilt for the rest of its life with its own media sequence
numbers (ads inserted rather than replacing content leave the session's numbering, and its content, late for
good; the backup then keeps supplying the live edge). Backup sessions are opened when a break starts (a session
that already exists is usually in the same break), at most two new ones per playlist request, and all open ones
are pooled, so when every session has an ad the first one out of it is used. Content no session has without an
ad is skipped with an `EXT-X-DISCONTINUITY` (the picture holds, the ad never shows). Low-latency prefetch hints
are only passed on from a playlist whose newest segment is ours and that isn't near an ad. The backup token
request reuses the headers the page sends to `gql.twitch.tv` (seen by a `fetch` wrapper), and falls back to an
anonymous request.

`__focusTwitch.log` in the page's console lists what happened (ad breaks, sessions opened, skips); add
`?focus_debug=1` to the URL to also log it live. To test without waiting for a real ad, run
`localStorage["focus:twSim"] = "60,20"` on twitch.tv and open a stream: the worker then pretends there's a 20 s
ad break every 60 s of stream time, with bogus segment URLs the player must never request (remove the key to
stop).

`src/twitch/content.js` (isolated world) mirrors the ad setting into `<html data-focus-tw-ads>` and does the
rest: CSS keyed on `data-test-selector` / `data-a-target` hooks (`recommended-channel` and `similarity-channel`
cards for the sidebar sections, whose labels are localized; `front-page-carousel`; `top-nav-get-bits-button`;
`sda-wrapper`), a capture-phase `play` listener that pauses the hidden Home carousel, a 5 s check for the
`.claimable-bonus__icon` button, and the Following redirect (`/` → `/directory/following`, in-app clicks on
Home become a click on the top bar's Following link).

### Response filter

`src/common/request-guard.js` also lets a page script edit JSON responses before the page reads them:
`__focusGuard.filter(match(url, body), edit(json))`. It hooks `fetch` and the XHR `responseText` / `response`
getters (only once a filter is registered, so Facebook and Instagram keep the native getters), understands
Meta's `for (;;);` prefix and one-object-per-line streamed payloads, and only re-serializes a response when an
edit changed something. `__focusGuard.filtered` in the page's console lists recent edits.

### Anonymous stories (Facebook and Instagram)

`src/common/request-guard.js` runs in the MAIN world at `document_start`, before the site's own scripts, and
wraps `fetch` and `XMLHttpRequest`. The site page scripts register rules that match the "story seen" call by its
GraphQL operation name (`fb_api_req_friendly_name`): `storiesUpdateSeenStateMutation` on Facebook,
`PolarisStoriesV3SeenMutation` (and the older `/api/v1/stories/reel/seen` endpoint) on Instagram. A matched request
never reaches the network; the page gets a fake empty `200` JSON response, so the story viewer carries on normally.
Stories you watch stay "unseen" in the tray because the server never learned about them. Run
`__focusGuard.blocked` in the page's DevTools console to list what was blocked.

### YouTube

`src/youtube/content.js` runs in the isolated world at `document_start`. Almost everything is a CSS rule
rebuilt from the settings and keyed on attributes YouTube already sets (`page-subtype="home"`, `is-shorts`,
`a[href^="/shorts/"]`, …), so it keeps working across YouTube's SPA navigation without scanning the page.
Blocking, the Subscriptions redirect (`yt-navigate-finish`) and Picture-in-Picture (a button injected into
`.ytp-right-controls`, `Alt+P`, and a `mediaSession` `enterpictureinpicture` handler for auto PiP) are done in JS.

Hide Mixes: YouTube links most music videos straight into a Mix (`watch?v=X&list=RDX&start_radio=1`), even plain
search results, so links can't be used to spot Mix cards. Mix cards are collection lockups whose content id is an
`RD…` list (`RDCLAK…` curated playlists are left alone) and are hidden with CSS. `src/youtube/page.js` (MAIN world)
listens for YouTube's `yt-navigate` event in the capture phase and removes the Mix (`playlistId`, `index`,
`params`, and the `list`/`start_radio`/`pp` URL parameters) from the endpoint before the router loads it, so the
click stays a fast in-page navigation to the plain video. A Mix URL opened directly (new tab, pasted link) is
reloaded without the Mix by `src/youtube/content.js`. YouTube Music isn't affected.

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

Prevent auto-refresh: `src/background.js` (service worker) sets `autoDiscardable: false` on Facebook tabs so
Chrome's Memory Saver doesn't discard them (a discarded tab reloads when you return), and releases only the tabs
it protected. `src/facebook/keepalive.js` dispatches `focus`/`click` events on an interval so Facebook doesn't
treat the tab as idle, and after your first real click or keypress plays a silent looping sound so Chrome
doesn't freeze the background tab's timers.

`src/facebook/bridge.js` runs in the isolated world. It passes settings from `chrome.storage.sync` into the page and collects the counters.

Debugging: add `?focus_debug=1` to a Facebook URL to see logs in the console.

Facebook renames modules regularly. If a feature stops working, open the console with
`?focus_debug=1` and look for the `patched …` lines. To find the new module name, run
`Object.keys(require('__debug').modulesMap)`.
