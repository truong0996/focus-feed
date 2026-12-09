# Focus Feed

A personal Chrome extension (Manifest V3) that strips ads, recommendations and other distractions from
Facebook, Instagram, Threads, X, Reddit, TikTok, Twitch and YouTube, and makes YouTube Music on a free account play songs
instead of music videos. Everything is a switch in the popup, which opens on the tab for the site you're on;
changes apply without reloading the page.

## What it does

- **Facebook**: sponsored posts, right-column ads, Reels, suggested posts, People You May Know, suggested groups,
  Stories, birthdays, Marketplace; anonymous story viewing; keeps the feed from auto-refreshing when idle.
- **Instagram**: Reels, Explore, Stories, Home posts, Suggested for you, Threads links; anonymous story viewing;
  Following feed instead of For you.
- **Threads**: sponsored posts, suggested accounts, Trending; Following feed instead of For you.
- **X**: For you (Following only), trends, Explore, Who to follow, Discover more, Premium upsells, Grok, metrics.
- **Reddit**: promoted posts, For You (Following only), Popular / News / Explore, trending searches, recent and
  related posts.
- **TikTok**: Explore, LIVE, Stories, suggested accounts, Get Coins / Get App / Shop; anonymous story and LIVE
  viewing; optional Following instead of For You.
- **Twitch**: video ads without the black screen or player reload other blockers cause, recommended channels,
  the Home featured stream, Bits / Prime / Turbo buttons; auto-claims the channel points bonus; optional
  Following instead of Home.
- **YouTube**: Shorts, Mixes, Home feed and shelves, related videos, end screens, comments, sidebar extras;
  thumbnail blur, videos per row, grayscale, Picture-in-Picture button and auto PiP; optional block or
  Subscriptions instead of Home.
- **YouTube Music** (free account): pairs music videos with their song versions like Premium, and plays the
  songs; shows Traditional Chinese lyrics in Simplified (also in Better Lyrics). Ads, downloads and background
  play are out of scope.

It replaces ESUIT, Disable FB Auto-Refresh, Antigram, Reddit Promoted Ad Blocker, Twitch Adblock, YTM Premium UX,
Better Lyrics Simplified Chinese Companion and a few small YouTube extensions; disable those if you have them, so they don't fight over the same page.
Ads that uBlock Origin already handles (X promoted posts, most of Reddit, TikTok feed ads) are left to it.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this folder.
3. Reload the tabs of the sites you use.

To update: `git pull`, then click the reload icon on the extension in `chrome://extensions`.

The manifest's fixed `key` keeps the extension ID the same (`ojpeeinphbjmjmmlbjfkmfkpdbilfjjm`) wherever it's
loaded from, so Chrome Sync carries the settings to other computers signed in to the same profile (with
**Extensions** on in `chrome://settings/syncSetup/advanced`).
