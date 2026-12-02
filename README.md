# FB Cleaner - AD Blocker for Facebook

A Chrome extension (Manifest V3) that cleans up Facebook. Inspired by "ESUIT | AD Blocker for Facebook™", which has been removed from the Chrome Web Store.

## Features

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

The popup has a master switch, counters for hidden items, and every change applies instantly without reloading the page.

## Installation

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and select this folder
4. Reload your Facebook tab

> If you also have ESUIT installed, disable it so the two extensions don't patch the same components.

## How it works

Facebook registers every JS module through a global `__d(name, deps, factory)` function.
`src/page.js` runs in the MAIN world at `document_start` and installs a setter on `window.__d`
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

Marketplace entry points (the top tab and the left menu item) are hidden with CSS.

`src/bridge.js` runs in the isolated world. It passes settings from `chrome.storage.sync` into the page and collects the counters.

Debugging: add `?fbc_debug=1` to a Facebook URL to see logs in the console.

Facebook renames modules regularly. If a feature stops working, open the console with
`?fbc_debug=1` and look for the `patched …` lines. To find the new module name, run
`Object.keys(require('__debug').modulesMap)`.
