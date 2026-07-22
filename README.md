# GraphiCal – Daily Graphic History

A Chrome new-tab extension that surfaces a daily historical graphic every time you open a new tab — sourced live from a Google Sheet, with a swipeable image carousel, a date strip for browsing recent days, and a full calendar picker for going further back.

**Live on the Chrome Web Store** (published build).

## What it does
- Replaces the new-tab page with a daily graphic/image set (up to 8 images per day)
- Pulls content from a public Google Sheet (published as CSV), so content updates without shipping a new extension version
- Lets you navigate between days via a horizontal date strip (last 7 days) or a full month calendar
- Applies a rotating wallpaper + photo credit per day
- Falls back gracefully (bundled local wallpaper, empty-state messaging) if the sheet is unreachable

## Stack & tooling choices
- **Manifest V3**, vanilla JS — no framework, no build step. For a new-tab override with this scope (one screen, no routing, no complex state), a framework would add build tooling and bundle size for no real benefit. Vanilla keeps the extension small and fast to load, which matters a lot for something that runs on *every new tab*.
- **Google Sheets as a CMS**: content (which images show on which day) is data, not code. Publishing the sheet as CSV means the content owner can update it without touching the codebase or shipping a new Chrome Web Store review cycle.
- **Chrome's `storage` permission + background service worker for fetch**: some managed/work Chrome profiles block direct `fetch()` calls from a new-tab page context; routing the request through the background service worker avoids that and is why `background.js` exists as a thin message-passing layer rather than doing everything in `newtab.js`.
- **No external image hosting**: images live on Google Drive, referenced by a URL-rewriting helper (`driveToDirectUrl`) that converts share links into direct-loadable image URLs — avoids needing separate image CDN infrastructure for a personal/small-scale project.

## What I'd hand to engineering vs. own end-to-end
- **Own end-to-end**: UI/UX changes, carousel behavior, date/calendar navigation, accessibility fixes, content-source logic.
- **Would loop in engineering for**: moving off the Google Sheets/CSV approach if this needed to scale past a single-user/small-team use case (rate limits, no real auth, no caching layer), and any changes to the `host_permissions` / manifest security surface before a Web Store re-submission.

## Local development
1. Clone this repo.
2. Go to `chrome://extensions` in Chrome.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select this folder.
5. Open a new tab to see it running.

## Project structure
```
manifest.json     — extension config (Manifest V3)
newtab.html/.js    — the new-tab page: carousel, date nav, calendar
background.js      — service worker; proxies the CSV fetch for managed devices
icons/              — extension icons
bg.png              — fallback wallpaper shown before the sheet loads
```
