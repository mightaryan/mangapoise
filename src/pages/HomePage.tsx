import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  MessageCircle,
  Send,
  Share2,
  Wand2,
} from 'lucide-react';
import type { HomeFeedResponse, MangaType, SuggestionMatch, UnifiedSeries } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { MangaCard, MangaCardSkeleton } from '../components/MangaCard.tsx';

type TimeRange = 'Today' | 'Week' | 'Month';

function buildFilterQuery(settings: ReturnType<typeof useApp>['settings']) {
  const ratings = Object.entries(settings.contentFilter)
    .filter(([, on]) => on)
    .map(([k]) => k)
    .join(',');
  const types = Object.entries(settings.types)
    .filter(([, on]) => on)
    .map(([k]) => k)
    .join(',');
  const params = new URLSearchParams();
  if (ratings) params.set('ratings', ratings);
  if (types) params.set('types', types);
  if (settings.excluded.genres.length)
    params.set('excludedGenres', settings.excluded.genres.join(','));
  if (settings.excluded.themes.length)
    params.set('excludedThemes', settings.excluded.themes.join(','));
  if (settings.excluded.demographics.length)
    params.set('excludedDemographics', settings.excluded.demographics.join(','));
  return params.toString();
}

export const HomePage: React.FC = () => {
  const { settings, bookmarks, history, showToast } = useApp();
  const [feed, setFeed] = useState<HomeFeedResponse | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionMatch[]>([]);
  const [loading, setLoading] = useState(true);

  const [popRange, setPopRange] = useState<TimeRange>('Today');
  const [popPage, setPopPage] = useState(0);

  const [newRange, setNewRange] = useState<TimeRange>('Today');
  const [newPage, setNewPage] = useState(0);

  const [recPage, setRecPage] = useState(0);

  const [latestTab, setLatestTab] = useState<'Hot' | 'New'>('Hot');
  const [latestType, setLatestType] = useState<'All' | MangaType>('All');
  const [copied, setCopied] = useState(false);

  const filterQs = useMemo(() => buildFilterQuery(settings), [settings]);

  // Seed initial paint from localStorage cache so Home renders immediately while syncing fresh data
  useEffect(() => {
    try {
      const cached = localStorage.getItem(`mp_home_cache_v1:${filterQs}`);
      if (cached) {
        const parsed = JSON.parse(cached) as HomeFeedResponse;
        if (parsed?.popularToday?.length) {
          setFeed(parsed);
          setLoading(false);
        }
      }
    } catch {
      // Ignore cache read error
    }
  }, [filterQs]);

  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const loadHome = () => {
      fetch(`/api/home?${filterQs}`)
        .then((r) => r.json())
        .then((data: HomeFeedResponse) => {
          if (!active) return;
          if (data?.popularToday?.length > 0 || (data?.stats?.totalSeries ?? 0) >= 100) {
            setFeed(data);
            setLoading(false);
            if (data?.popularToday?.length > 0) {
              try {
                localStorage.setItem(`mp_home_cache_v1:${filterQs}`, JSON.stringify(data));
              } catch {
                // Quota exceeded
              }
            }
          } else if (attempt < 15) {
            attempt += 1;
            retryTimer = setTimeout(loadHome, 1200);
          } else {
            setFeed(data);
            setLoading(false);
          }
        })
        .catch(() => {
          if (!active) return;
          if (attempt < 10) {
            attempt += 1;
            retryTimer = setTimeout(loadHome, 1600);
          } else {
            setLoading(false);
          }
        });
    };

    loadHome();
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [filterQs]);

  // Personalized Next Manga Suggestions preview based on user's Library & History
  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    const seedSeriesIds = [...new Set([...Object.keys(bookmarks), ...Object.keys(history)])];
    const allowedRatings = Object.entries(settings.contentFilter)
      .filter(([, on]) => on)
      .map(([k]) => k);

    const loadSuggestions = () => {
      fetch('/api/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seedSeriesIds,
          ratings: allowedRatings,
          popularityMode: 'balanced',
          limit: 12,
        }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (!active) return;
          const items = d.suggestions || [];
          setSuggestions(items);
          if (items.length === 0 && attempt < 8) {
            attempt += 1;
            retryTimer = setTimeout(loadSuggestions, 1800);
          }
        })
        .catch(() => {
          if (active && attempt < 4) {
            attempt += 1;
            retryTimer = setTimeout(loadSuggestions, 2000);
          }
        });
    };

    loadSuggestions();
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [bookmarks, history, settings.contentFilter]);

  // 12 items per page divides evenly into 2, 3, 4, and 6 columns — zero empty black slots at any screen size!
  const sliceTwelve = (list: UnifiedSeries[], page: number) => {
    if (!list.length) return [];
    if (list.length <= 12) return list;
    const maxPages = Math.max(1, Math.ceil(list.length / 12));
    const safePage = ((page % maxPages) + maxPages) % maxPages;
    const slice = list.slice(safePage * 12, safePage * 12 + 12);
    // Pad from start if trailing page has fewer than 12 so rows always stay full
    if (slice.length < 12 && list.length >= 12) {
      return [...slice, ...list.slice(0, 12 - slice.length)];
    }
    return slice;
  };

  const popList =
    popRange === 'Today'
      ? feed?.popularToday || []
      : popRange === 'Week'
        ? feed?.popularWeek || []
        : feed?.popularMonth || [];

  const newFollowList =
    newRange === 'Today'
      ? feed?.newFollowsToday || []
      : newRange === 'Week'
        ? feed?.newFollowsWeek || []
        : feed?.newFollowsMonth || [];

  const recList = feed?.recommended || [];

  const latestPool = latestTab === 'Hot' ? feed?.latestHot || [] : feed?.latestNew || [];
  const latestFiltered = latestPool.filter((s) =>
    latestType === 'All' ? true : s.type === latestType
  );

  const copyShareUrl = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopied(true);
    showToast('MangaPoise link copied to clipboard!');
    setTimeout(() => setCopied(false), 1800);
  };

  const shareTo = (platform: string) => {
    const url = encodeURIComponent(window.location.href);
    const text = encodeURIComponent('Reading manga on MangaPoise — Only for manga fans!');
    const urls: Record<string, string> = {
      x: `https://twitter.com/intent/tweet?url=${url}&text=${text}`,
      reddit: `https://www.reddit.com/submit?url=${url}&title=${text}`,
      whatsapp: `https://wa.me/?text=${text}%20${url}`,
      telegram: `https://t.me/share/url?url=${url}&text=${text}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
    };
    if (urls[platform]) window.open(urls[platform], '_blank', 'noopener,noreferrer');
  };

  const sec = settings.display.homeSections;

  return (
    <main className="mx-auto max-w-[1440px] space-y-9 sm:space-y-11 px-3 py-5 sm:px-6 sm:py-7">
      {/* 1. Most Recent Popular */}
      {sec.popular && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[var(--mp-text)]">
              Most Recent Popular
            </h1>
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative">
                <select
                  value={popRange}
                  onChange={(e) => {
                    setPopRange(e.target.value as TimeRange);
                    setPopPage(0);
                  }}
                  aria-label="Popular timeframe"
                  className="appearance-none rounded-full liquid-glass-pill pl-3.5 pr-8 py-1.5 text-xs font-semibold text-[var(--mp-text)] focus:outline-none cursor-pointer"
                >
                  <option value="Today" className="bg-[#141a26] text-white">Today</option>
                  <option value="Week" className="bg-[#141a26] text-white">Week</option>
                  <option value="Month" className="bg-[#141a26] text-white">Month</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--mp-text-muted)]" />
              </div>
              <button
                type="button"
                onClick={() => setPopPage((p) => p - 1)}
                className="flex h-8 w-8 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)] transition hover:text-[var(--mp-text)]"
                aria-label="Previous popular"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setPopPage((p) => p + 1)}
                className="flex h-8 w-8 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)] transition hover:text-[var(--mp-text)]"
                aria-label="Next popular"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 mp-grid-perf">
            {loading || popList.length === 0
              ? Array.from({ length: 12 }).map((_, i) => <MangaCardSkeleton key={i} />)
              : sliceTwelve(popList, popPage).map((series) => (
                  <MangaCard key={series.id} series={series} />
                ))}
          </div>
        </section>
      )}

      {/* 2. Enjoying MangaPoise Share Banner */}
      {sec.shareBanner && (
        <section className="relative overflow-hidden rounded-2xl liquid-glass px-5 py-5 sm:px-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[var(--mp-accent)]/20 blur-3xl" />
          <div className="relative flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-[var(--mp-text)]">
                Enjoying MangaPoise?
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[var(--mp-text-muted)]">
                Pass it on. Share it with a friend and help more readers find their next favorite
                series.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {[
                { id: 'facebook', label: 'f' },
                { id: 'x', label: '𝕏' },
                { id: 'messenger', label: 'msg', icon: MessageCircle },
                { id: 'reddit', label: 'r/' },
                { id: 'whatsapp', label: 'WA', icon: Share2 },
                { id: 'telegram', label: 'tg', icon: Send },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => shareTo(btn.id)}
                  className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full liquid-glass-pill text-xs font-bold text-[var(--mp-text-muted)] transition hover:scale-105 hover:text-[var(--mp-text)]"
                  title={`Share via ${btn.id}`}
                >
                  {btn.icon ? <btn.icon className="h-4 w-4" /> : btn.label}
                </button>
              ))}
              <button
                type="button"
                onClick={copyShareUrl}
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)] transition hover:scale-105 hover:text-[var(--mp-accent)]"
                title="Copy Link"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 3. Next Manga Suggestion Section (Personalized + Direct Link to /suggester) */}
      {suggestions.length > 0 && (
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg sm:text-2xl font-extrabold tracking-tight text-[var(--mp-text)]">
                <Wand2 className="h-5 w-5 text-[var(--mp-accent)]" /> Next Manga Suggestion
              </h2>
              <p className="text-xs text-[var(--mp-text-muted)]">
                Tailored picks based on your Library taste, genres & community popularity
              </p>
            </div>
            <Link
              to="/suggester"
              className="rounded-full bg-[var(--mp-accent)] px-4 py-1.5 text-xs font-bold text-white shadow-md shadow-[var(--mp-accent)]/25 transition hover:brightness-110 active:scale-95"
            >
              Open Suggester Studio →
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 mp-grid-perf">
            {suggestions.slice(0, 12).map(({ series, matchScore }) => (
              <div key={series.id} className="relative">
                <MangaCard series={series} />
                <span className="pointer-events-none absolute right-2 top-2 z-10 rounded-md bg-[var(--mp-accent)]/90 px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow">
                  {matchScore}%
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. Most Follows · New Comics */}
      {sec.newFollows && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[var(--mp-text)]">
              Most Follows · New Comics
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative">
                <select
                  value={newRange}
                  onChange={(e) => {
                    setNewRange(e.target.value as TimeRange);
                    setNewPage(0);
                  }}
                  aria-label="New comics timeframe"
                  className="appearance-none rounded-full liquid-glass-pill pl-3.5 pr-8 py-1.5 text-xs font-semibold text-[var(--mp-text)] focus:outline-none cursor-pointer"
                >
                  <option value="Today" className="bg-[#141a26] text-white">Today</option>
                  <option value="Week" className="bg-[#141a26] text-white">Week</option>
                  <option value="Month" className="bg-[#141a26] text-white">Month</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--mp-text-muted)]" />
              </div>
              <button
                type="button"
                onClick={() => setNewPage((p) => p - 1)}
                className="flex h-8 w-8 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)] transition hover:text-[var(--mp-text)]"
                aria-label="Previous new comics"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setNewPage((p) => p + 1)}
                className="flex h-8 w-8 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)] transition hover:text-[var(--mp-text)]"
                aria-label="Next new comics"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 mp-grid-perf">
            {loading || newFollowList.length === 0
              ? Array.from({ length: 12 }).map((_, i) => <MangaCardSkeleton key={i} />)
              : sliceTwelve(newFollowList, newPage).map((series) => (
                  <MangaCard key={series.id} series={series} />
                ))}
          </div>
        </section>
      )}

      {/* 5. Recommended for You */}
      {sec.recommended && (
        <section>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[var(--mp-text)]">
              Recommended for You
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setRecPage((p) => p - 1)}
                className="flex h-8 w-8 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)] transition hover:text-[var(--mp-text)]"
                aria-label="Previous recommended"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setRecPage((p) => p + 1)}
                className="flex h-8 w-8 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)] transition hover:text-[var(--mp-text)]"
                aria-label="Next recommended"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 mp-grid-perf">
            {loading || recList.length === 0
              ? Array.from({ length: 12 }).map((_, i) => <MangaCardSkeleton key={i} />)
              : sliceTwelve(recList, recPage).map((series) => (
                  <MangaCard key={series.id} series={series} />
                ))}
          </div>
        </section>
      )}

      {/* 6. Latest Updates */}
      {sec.latestUpdates && (
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[var(--mp-text)]">
              Latest Updates
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex rounded-full liquid-glass-pill p-0.5">
                {(['Hot', 'New'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setLatestTab(tab)}
                    className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                      latestTab === tab
                        ? 'bg-[var(--mp-accent)] text-white shadow'
                        : 'text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <div className="relative">
                <select
                  value={latestType}
                  onChange={(e) => setLatestType(e.target.value as 'All' | MangaType)}
                  aria-label="Filter updates by manga type"
                  className="appearance-none rounded-full liquid-glass-pill pl-3.5 pr-8 py-1.5 text-xs font-semibold text-[var(--mp-text)] focus:outline-none cursor-pointer"
                >
                  <option value="All" className="bg-[#141a26] text-white">Type: All</option>
                  <option value="Manga" className="bg-[#141a26] text-white">Type: Manga</option>
                  <option value="Manhwa" className="bg-[#141a26] text-white">Type: Manhwa</option>
                  <option value="Manhua" className="bg-[#141a26] text-white">Type: Manhua</option>
                  <option value="Other" className="bg-[#141a26] text-white">Type: Other</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--mp-text-muted)]" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 mp-grid-perf">
            {loading
              ? Array.from({ length: 24 }).map((_, i) => <MangaCardSkeleton key={i} />)
              : latestFiltered.slice(0, 24).map((series) => (
                  <MangaCard key={series.id} series={series} />
                ))}
          </div>

          <div className="mt-8 flex justify-center">
            <Link
              to="/browse?sort=latest"
              className="rounded-full liquid-glass-pill px-6 py-2.5 text-xs font-bold text-[var(--mp-text)] transition hover:border-[var(--mp-accent)] hover:text-[var(--mp-accent)]"
            >
              Browse Latest Updates →
            </Link>
          </div>
        </section>
      )}
    </main>
  );
};
