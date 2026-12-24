# Focus Feed: notes for Claude

Personal Chrome MV3 extension (unpacked) that cleans up Facebook, Instagram, Threads, X, Reddit, TikTok, Twitch, YouTube and YouTube Music.
No build step, no dependencies, no tests: plain ES5-style JS loaded straight from this folder.
`README.md` is a short user-facing overview. How each site works is in the header comment of its scripts
(e.g. `src/twitch/worker.js`, `src/facebook/page.js`); read those before changing a site.

## Layout

| Path | What |
|---|---|
| `manifest.json` | Content script wiring per site and world. Bump `version` for user-visible changes. Never change or remove `key` (see below). |
| `src/settings.js` | Single source of truth for settings: `FOCUS_SITES` (popup tabs + settings), `FOCUS_SETTINGS`, `focusDefaults()`. Shared by content scripts, popup and service worker. |
| `src/common/request-guard.js` | MAIN world: wraps `fetch`/XHR so page scripts can veto requests (anonymous stories) and edit JSON responses (`filter` + `prune`, used by Threads and X). |
| `src/facebook/` | `page.js` (MAIN, hooks Facebook's `__d` module loader), `bridge.js` (isolated, settings → page), `keepalive.js` (anti auto-refresh). |
| `src/instagram/` | `content.js` (isolated, CSS keyed on `<html data-focus-ig>`), `page.js` (MAIN, story seen blocking). |
| `src/threads/` | `content.js` (isolated, Following redirect + Trending CSS), `page.js` (MAIN, drops sponsored/suggested feed edges from GraphQL and the server-rendered first page). |
| `src/x/` | `content.js` (isolated, CSS keyed on `data-testid` + `<html data-focus-x>`, Following tab), `page.js` (MAIN, drops timeline entries by `entryId`). |
| `src/tiktok/` | `content.js` (isolated, CSS keyed on `data-e2e` + structure, since class names are only hashes; Following redirect), `page.js` (MAIN, story seen blocking), `live-anon-rules.json` (DNR ruleset: strips cookies from LIVE room enter + chat so you join as a guest). |
| `src/twitch/` | `worker.js` (source injected into Twitch's player worker: splices ad segments out of the HLS playlist using a backup session), `page.js` (MAIN, wraps `window.Worker`, passes GQL headers), `content.js` (isolated, CSS, Following redirect, points claim). |
| `src/reddit/` | `content.js` (isolated, CSS + styles injected into the nav/search shadow roots, Following tab, Popular/News/Explore page block). |
| `src/youtube/` | `content.js` (isolated, CSS + redirects + PiP), `page.js` (MAIN, strips Mixes from `yt-navigate`). |
| `src/ytmusic/` | `page.js` (MAIN, original YTM Premium UX code, keep as is), `bridge.js` (settings → localStorage), `lyrics.js` (isolated, Traditional → Simplified Chinese lyrics in the Lyrics tab and Better Lyrics). |
| `src/vendor/` | Third-party code: `opencc-t2cn.js` (OpenCC JS, MIT, Traditional → Simplified; license next to it). |
| `src/background.js` | Service worker (`importScripts("settings.js")`), Facebook tab keepalive, TikTok LIVE ruleset on/off. |
| `popup/` | Vertical site tabs, built from `FOCUS_SITES`. |

## Conventions

- **Adding a setting:** add it to `FOCUS_SITES` in `src/settings.js` (`key`, `label`, `def`, optional `hint`,
  `type: "select"` + `options`). The popup picks it up automatically. Mention it in the site's line in README only if it's a notable feature.
- **Hide with CSS, not DOM scans.** Inject a `<style>` at `document_start` so nothing flashes, keyed on stable
  attributes/hooks (`page-subtype`, `data-pagelet`, `content-id-*` classes, …). Rebuild the CSS on settings change.
- **Settings in MAIN-world scripts:** MAIN world has no `chrome.*`. The isolated script mirrors a setting into an
  attribute on `<html>` (e.g. `data-focus-ig-anon`, `data-focus-yt-nomix`) or sends a CustomEvent (Facebook
  `focus:settings`), and the MAIN script reads that.
- **SPA navigation:** YouTube → `yt-navigate-start/finish` events; Instagram → Navigation API `currententrychange`
  (timers are throttled in background tabs); Facebook → module hooks, no URL logic.
- **CSS pitfalls:** never nest `:has()` inside `:has()` (it invalidates the whole selector list, silently).
  Sites keep the old page on screen for a few hundred ms after the URL changes, so URL-keyed hiding can flash.
- **Identifiers** use the `focus` prefix (`__focus*` globals, `focus-*` ids/attributes, `[Focus Feed]` logs).
- **Don't duplicate uBlock Origin Lite.** The user runs it (ublock-filters, easylist, easyprivacy lists); it
  already removes X promoted posts. Check its rulesets before adding ad blocking for a site.
- Third-party code: other extensions the user owns are reference only; don't copy code from non-MIT sources.

## Debugging

- Facebook: add `?focus_debug=1` to the URL and look for the `patched …` lines. Facebook renames modules; list
  the current names with `Object.keys(require('__debug').modulesMap)`.
- Request guard (Facebook, Instagram, Threads, X, TikTok): `__focusGuard.blocked` and `__focusGuard.filtered` in the
  page console list recent vetoes and response edits.
- TikTok: anonymous LIVE can't be seen from the page (it's a DNR ruleset). Check the request headers of
  `webcast/room/enter/`, `webcast/im/fetch/` and the `webcast-ws` websocket with CDP
  `Network.requestWillBeSentExtraInfo` / `webSocketWillSendHandshakeRequest`: they must carry no cookie, while
  other `webcast/` requests (e.g. `webcast/setting/`) still do.
- Twitch: `__focusTwitch.log` lists ad breaks and backup sessions (`?focus_debug=1` logs them live). Real ads
  are hard to get on demand; `localStorage["focus:twSim"] = "60,20"` fakes a 20 s break every 60 s with bogus
  segment URLs the player must never request (route-abort `focus-feed.invalid` to catch leaks).
- YouTube Music: logs are prefixed `[YTM Premium UX]` (Verbose level).

## Line endings

The repo is LF (`.gitattributes`: `* text=auto eol=lf`). The Edit/Write tools are fine. Python on Windows writes
CRLF in text mode, so use `newline=""` or binary mode. Check with `git ls-files --eol <file>`.

## Testing in the user's real Chrome (playwright-cli)

The user's everyday Chrome profile is logged in to Facebook, Instagram and YouTube, and the extension is loaded
unpacked from this folder. Test there, not in a fresh browser.

- Extension ID is pinned by the manifest `key`: **`ojpeeinphbjmjmmlbjfkmfkpdbilfjjm`**.
- Attach: `playwright-cli attach --cdp=chrome`. Chrome shows an "Allow remote debugging" prompt that the user
  must click, so tell them before attaching. If Chrome's remote debugging is off, ask them to tick
  "Allow remote debugging for this browser instance" at `chrome://inspect/#remote-debugging`. Edge works the
  same way with `--cdp=msedge` (`edge://inspect/#remote-debugging`).
- The user keeps using Chrome while you test. Work in a separate window (`Target.createTarget` with
  `newWindow: true, background: true`), never call `bringToFront()`, keep screenshots to a minimum (they can raise
  the window), and close the window and detach as soon as testing is done. Headless isn't an option: the
  logged-in profile is locked by the running Chrome.
- Run scripts: write an `async page => { ... }` file to the scratchpad and run
  `playwright-cli -s=chrome --raw run-code --filename=<path>`. Open new pages with `page.context().newPage()`,
  close them at the end, and don't touch the user's existing tabs.
- Reload the extension after edits (from a `chrome://extensions/` page):
  `chrome.developerPrivate.reload(ID, { failQuietly: true }, cb)`, then check
  `chrome.developerPrivate.getExtensionInfo(ID, cb)` for state and errors.
- Read/write settings: open `chrome-extension://<ID>/popup/popup.html` and use `chrome.storage.sync`. If a test
  needs a temporary value, restore the original in a `finally` block.
- Enable/disable other extensions from `chrome://extensions/` with `chrome.management.setEnabled(id, bool, cb)`.
  Use it when another installed extension interferes with a test, and re-enable anything you disabled.
- To catch flashes, record state every animation frame (`requestAnimationFrame` loop) around a real
  `page.mouse.click`, not just before/after.
- For request blocking, add a `page.route(...)` safety net that aborts and logs anything that leaks.
- Prefer real mouse clicks over `element.click()` when testing navigation.
- When done: `playwright-cli -s=chrome detach` and delete `.playwright-cli/` in the repo (it's gitignored).

## Git

- **Identity:** commit as `Quang Truong <truong0996@gmail.com>`. It is set in this repo's local git config
  (`git config user.email`); verify before committing. The machine's global identity is a work account and
  must never end up in this repo's history.
- Commit and push only when the user asks. History is linear on `main`; push directly to `main`.
- Write the commit message to a file in the scratchpad and use `git commit -F <file>` (PowerShell 5.1 mangles
  quotes in multi-line `-m` strings). Short imperative subject, body explaining why, ending with
  `Co-Authored-By: Claude <noreply@anthropic.com>`.
- Remote: `https://github.com/truong0996/focus-feed` (private). Pushing needs that account's credentials. If
  none are stored on this machine, commit locally and tell the user.

## Talking to the user

The user writes in Vietnamese; reply in Vietnamese. Code, comments, commit messages and docs are in English.
