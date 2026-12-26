# MangaPoise — Only for Manga Fans

> Non-commercial experimental prototype evaluating automated multi-source metadata crawling, title deduplication, and multi-provider failover in a Liquid Glass UI. Built solely for technical testing; does not host copyrighted files or promote piracy.

A Liquid Glass, mobile-responsive, zero-sign-in English manga, manhwa, and manhua aggregator & reader powered by an automatic 7-site crawler.

## Features

- **Autopilot Multi-Site Crawler (2,300+ English Titles)**: Automatically aggregates and deduplicates Manga, Manhwa, Manhua, and other comics across **MangaDex**, **WeebCentral**, **AsuraScans**, **AniList**, **MangaPill**, **MangaUpdates**, and **Kitsu**.
- **English-Only Home & Real Chapter Counts**: Filters out untranslated or romanized-only entries on Home and displays real chapter counts (`Ch.XXX`).
- **Automatic Content-Provider Failover**: If a chapter mirror is unavailable on one site, the reader automatically fails over to an alternative content provider (`WeebCentral` ↔ `MangaDex` ↔ `MangaPill`).
- **Next Manga Suggester (`/suggester`)**: Interactive recommendation engine scoring series by selected genres/moods, format, pacing, completion status, rating, popularity mode (`Hits`, `Balanced`, `Hidden Gems`), and learned Library taste DNA.
- **Liquid Glass UI & 9 Themes**: Full-app translucent Liquid Glass styling with Dark/Light modes, 9 color presets (`Default`, `Dusk`, `Slate`, `Fog`, `Sage`, `Sand`, `Mocha`, `Rosewood`, `Lavender`), custom color pickers, and adjustable glass refraction.
- **No Sign-In Required + Triple Persistence**: Bookmarks, reading queue, continue-reading progress, star ratings, and emoji reactions sync automatically across `localStorage`, browser Cookies, and the Cache Storage API.
- **Pro Manga Reader**: Supports **Long Strip**, **Single Page**, and **2-Page Spread** modes, LTR/RTL reading direction, Fast Load vs. Original HD scans, page prefetching, and keyboard shortcuts.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router, Lucide Icons
- **Backend**: Node.js, Express 5, Cheerio, Server-Sent Events (SSE), LRU Image Proxy Cache

## Getting Started

```bash
npm install
npm run dev
```

### Production Build & Start

```bash
npm run build
npm start
```

The app runs on `http://localhost:4173` in production mode (or `http://localhost:5173` in Vite dev mode proxied to `:4173`).
