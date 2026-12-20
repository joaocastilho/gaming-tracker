# <img src="static/favicon-32x32.png" alt="Gaming Tracker" width="32" height="32"> Gaming Tracker

A personal project for tracking my own video game collection. Includes tier lists, ratings, search, filters, stats, and works offline.

[![SolidJS](https://img.shields.io/badge/SolidJS-2C4F7C?logo=solid&logoColor=white)](https://www.solidjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Bun](https://img.shields.io/badge/Bun-000000?logo=bun&logoColor=white)](https://bun.sh/)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare_Pages-F38020?logo=cloudflare&logoColor=white)](https://pages.cloudflare.com/)
[![PageSpeed Insights](https://img.shields.io/badge/PageSpeed_Insights-4285F4?logo=pagespeedinsights&logoColor=white)](https://pagespeed.web.dev/analysis?url=https%3A%2F%2Fgaming-tracker.pages.dev)

<a href="https://pagespeed.web.dev/analysis?url=https%3A%2F%2Fgaming-tracker.pages.dev">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/joaocastilho/gaming-tracker/badges/pagespeed-dark.svg?v=2" />
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/joaocastilho/gaming-tracker/badges/pagespeed-light.svg?v=2" />
    <img alt="Google PageSpeed Insights scores (Mobile and Desktop)" src="https://raw.githubusercontent.com/joaocastilho/gaming-tracker/badges/pagespeed-dark.svg?v=2" />
  </picture>
</a>

## Features

### 🎯 Game Tracking

Games are organized into three statuses:

- **Planned** — Games in the backlog waiting to be played
- **Playing** — Games currently in progress
- **Completed** — Finished games with full rating data

### ⭐ Rating System

Completed games are rated across three dimensions (0-10 scale):

- **Presentation** — Visuals, art style, sound design, and music. How the game looks, feels, and immerses the player.
- **Story** — Narrative, characters, and world-building. How the plot, dialogue, and themes create a compelling story.
- **Gameplay** — Mechanics, progression systems, and interactivity. How engaging the game's systems and challenges are.

The total score is automatically calculated using the formula: `(Presentation + Story + Gameplay) / 3 × 2` resulting in a **0-20 score**.

### 🏆 Tier Lists

Manually assigned tiers to games based on overall assessment:

| Tier     | Meaning     |
| :------- | :---------- |
| 🏅 **S** | Masterpiece |
| 🥇 **A** | Amazing     |
| 🥈 **B** | Great       |
| 🥉 **C** | Good        |
| 🎖️ **D** | Decent      |
| ❌ **E** | Bad         |

### 🔍 Search & Filter

- Real-time title search with a precomputed lowercase index (no re-lowercasing per keystroke)
- Browse by status tab (Library, Completed, Planned) and filter by platform, genre, tier, co-op, or DLC
- Click platform, genre, co-op, or DLC badges directly on game cards or inside the detail modal to filter the library
- Sort by score, ratings, finished date, playtime, or title — all persisted in the URL

### 🎨 UI

- **6 color palettes (3 Dark + 3 Light)** with an interactive Appearance picker (desktop popover & mobile settings sheet) that remembers your chosen palette independently for Dark (`Obsidian`, `Verdant Noir`, `Crimson Dusk`) and Light (`Warm Paper`, `Nordic Mist`, `Sage Linen`) modes
- Subtle status-tinted card surfaces for Completed, Playing, and Planned games across every palette
- Selectable text in game grid cards and detail modal cards, paired with continuum swipe/drag navigation on the cover image, card background, and modal backdrop
- Glassmorphism header & filter rail, responsive desktop and mobile layouts, and a bottom navigation bar on small screens
- Smooth animations and transitions that respect `prefers-reduced-motion`
- Smoothly scaled card typography and variable-height cards with pre-computed text measurements for optimal scrolling

### ✏️ Editing

- Authenticated in-app editor that commits changes back to `static/games.json` in the GitHub repository
- Integrated **SteamGridDB** cover picker (pre-filled with the game title, matched game switcher, style filters, and `600×900` vertical grid via a server-side `STEAMGRIDDB_API_KEY` proxy) alongside direct URL paste and local file upload
- Offline saves queue in IndexedDB and retry when the editor is back online

### 📊 Stats & Backlog Journey

- **Home** — Collection masthead with live totals, Now Playing poster showcase, and recent completions
- **Timeline** — Interactive pan/zoom completion timeline with tier filtering and minimap on the Completed tab
- **Backlog Journey** — Unified segmented progress bar showing Completed, Playing, and Planned hours and game counts, tracing conversion from backlog to fully played
- Tier, genre, playtime, score and year-over-year charts plus top-rated lists and a monthly completion heatmap

### 📦 Offline

- Data cached locally in the browser via IndexedDB (Dexie), seeded from `games.json` and refreshed in the background
- Works without internet after initial load

### 🌐 PWA Service Worker

The worker source is `src/service-worker.source.ts`; the build transpiles and minifies it to `/service-worker.js`. Registration is production-only.

| Resource                | Strategy                           | Rationale                                                                                                                    |
| ----------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| HTML navigations        | **Network-first**                  | Built HTML references hashed `/assets/` chunks that change on every deployment; serving stale HTML would reference old files |
| `/assets/*` bundles     | Cache-first                        | Content-hashed filenames are safe to cache indefinitely                                                                      |
| Cover images            | Cache-first                        | Immutable (`max-age=1y`), never revalidated                                                                                  |
| `games.json`            | **Network-first** + cache fallback | Keeps edits fresh while online, with offline fallback                                                                        |
| Manifest & static icons | Cache-first + background refresh   | Fresh metadata arrives on the next request                                                                                   |
| Other same-origin GETs  | Network-first + cache fallback     | Keeps non-versioned responses usable offline                                                                                 |

Updates apply on the next natural page load — no forced reloads mid-session. In dev the worker is never registered, and any stale dev registration is removed automatically.

## 🛠️ Tech Stack

| Category             | Technology                                     | Version   |
| -------------------- | ---------------------------------------------- | --------- |
| **UI Library**       | [SolidJS](https://www.solidjs.com/)            | `v2.0.6`  |
| **Router**           | [Solid Router](https://docs.solidjs.com/)      | `v2.0.1`  |
| **Styling**          | [Tailwind CSS](https://tailwindcss.com/)       | `v4.3.5`  |
| **Linter / Format**  | [Bun](https://bun.com/)                        | `v1.5`    |
| **Build Tool**       | [Vite](https://vite.dev/)                      | `v8.4.4`  |
| **TypeScript**       | [TypeScript](https://www.typescriptlang.org/)  | `v7.1.2`  |
| **Test Runner**      | [Vitest](https://vitest.dev/)                  | `v5.1.0`  |
| **Text Measurement** | [Pretext](https://github.com/chenglou/pretext) | `v1.0.0`  |
| **Icons**            | [Lucide Solid](https://lucide.dev/)            | `v1.94.0` |
| **Runtime**          | [Bun](https://bun.com/)                        | `v1.5+`   |
| **Charts**           | [Chart.js](https://www.chartjs.org/)           | `v4.6.3`  |
| **IndexedDB**        | [Dexie](https://dexie.org/)                    | `v4.4.7`  |
| **Validation**       | [Zod](https://zod.dev/)                        | `v4.6.7`  |
