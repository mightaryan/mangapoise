import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  BookOpen,
  Compass,
  Flame,
  RefreshCw,
  SkipForward,
  Sparkles,
  Star,
  Wand2,
} from 'lucide-react';
import type { MangaType, SuggestionMatch } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { StarRatingRow } from '../components/MangaCard.tsx';

const MOOD_GENRES = [
  'Action',
  'Fantasy',
  'Isekai',
  'Romance',
  'Comedy',
  'Drama',
  'Adventure',
  'Mystery',
  'Psychological',
  'Horror',
  'Sci-Fi',
  'Slice of Life',
  'Supernatural',
  'Sports',
  'Martial Arts',
];

export const SuggesterPage: React.FC = () => {
  const { settings, bookmarks, history, toggleBookmark, showToast } = useApp();

  const [selectedGenres, setSelectedGenres] = useState<string[]>(['Action', 'Fantasy']);
  const [selectedTypes, setSelectedTypes] = useState<MangaType[]>([]);
  const [pacing, setPacing] = useState<'any' | 'short' | 'medium' | 'long'>('any');
  const [status, setStatus] = useState<'any' | 'Releasing' | 'Completed'>('any');
  const [popularityMode, setPopularityMode] = useState<'trending' | 'balanced' | 'hidden_gem'>(
    'balanced'
  );
  const [minRating, setMinRating] = useState<number>(8.0);
  const [useLibraryTaste, setUseLibraryTaste] = useState<boolean>(true);
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [spotlightOffset, setSpotlightOffset] = useState<number>(0);

  const [suggestions, setSuggestions] = useState<SuggestionMatch[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const seedSeriesIds = useMemo(() => {
    if (!useLibraryTaste) return [];
    return [...new Set([...Object.keys(bookmarks), ...Object.keys(history)])];
  }, [useLibraryTaste, bookmarks, history]);

  const allowedRatings = useMemo(
    () =>
      Object.entries(settings.contentFilter)
        .filter(([, on]) => on)
        .map(([k]) => k),
    [settings.contentFilter]
  );

  const fetchSuggestions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          genres: selectedGenres,
          types: selectedTypes,
          pacing,
          status,
          popularityMode,
          minRating,
          seedSeriesIds,
          excludeIds: skippedIds,
          ratings: allowedRatings,
          limit: 16,
        }),
      });
      const json = await res.json();
      setSuggestions(json.suggestions || []);
      setSpotlightOffset(0);
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, [
    selectedGenres,
    selectedTypes,
    pacing,
    status,
    popularityMode,
    minRating,
    seedSeriesIds,
    skippedIds,
    allowedRatings,
  ]);

  useEffect(() => {
    void fetchSuggestions();
  }, [fetchSuggestions]);

  const toggleGenre = (g: string) => {
    setSelectedGenres((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g].slice(0, 5)
    );
  };

  const toggleType = (t: MangaType) => {
    setSelectedTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const spotlight = suggestions[spotlightOffset % Math.max(1, suggestions.length)];
  const rest = suggestions.filter((s) => s.series.id !== spotlight?.series.id).slice(0, 12);

  const rollNext = () => {
    if (suggestions.length <= 1) return;
    setSpotlightOffset((o) => (o + 1) % suggestions.length);
  };

  const skipCurrent = () => {
    if (!spotlight) return;
    setSkippedIds((prev) => [...prev, spotlight.series.id]);
    showToast(`Skipped "${spotlight.series.title}" — finding next match`);
  };

  return (
    <main className="mx-auto max-w-[1440px] space-y-6 px-3 py-5 sm:px-6 sm:py-7">
      {/* Header & Taste Controls */}
      <section className="rounded-3xl liquid-glass p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--mp-accent-soft)] text-[var(--mp-accent)] border border-[var(--mp-accent)]/30">
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--mp-text)]">
                Next Manga Suggester
              </h1>
              <p className="text-xs text-[var(--mp-text-muted)]">
                Personalized English recommendations tuned to your genre taste, pacing, rating &
                Library DNA
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setUseLibraryTaste((v) => !v)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                useLibraryTaste
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                  : 'liquid-glass-pill text-[var(--mp-text-muted)]'
              }`}
            >
              {useLibraryTaste ? '✓ Library Taste Active' : 'Use Library Taste'}
            </button>
            <button
              type="button"
              onClick={rollNext}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--mp-accent)] px-4 py-1.5 text-xs font-bold text-white shadow-lg shadow-[var(--mp-accent)]/25 transition hover:brightness-110 active:scale-95"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Surprise Me
            </button>
          </div>
        </div>

        {/* Genre Mood Picker */}
        <div>
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
            Choose Your Genres / Moods (up to 5)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MOOD_GENRES.map((g) => {
              const active = selectedGenres.includes(g);
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => toggleGenre(g)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition active:scale-95 ${
                    active
                      ? 'bg-[var(--mp-accent)] text-white shadow'
                      : 'liquid-glass-pill text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]'
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>
        </div>

        {/* Format, Pacing, Popularity Vibe, Rating */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Format */}
          <div className="rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
              Format
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['Manga', 'Manhwa', 'Manhua'] as MangaType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleType(t)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    selectedTypes.includes(t)
                      ? 'bg-[var(--mp-accent)] text-white'
                      : 'bg-white/[0.06] text-[var(--mp-text-muted)]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Pacing */}
          <div className="rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
              Length / Pacing
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['any', 'Any'],
                  ['short', '< 60 Ch'],
                  ['medium', '60–160 Ch'],
                  ['long', '160+ Ch'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPacing(id)}
                  className={`rounded-lg py-1 text-xs font-semibold transition ${
                    pacing === id
                      ? 'bg-[var(--mp-accent)] text-white'
                      : 'bg-white/[0.06] text-[var(--mp-text-muted)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Popularity Vibe */}
          <div className="rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
              Discovery Mode
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['trending', 'Hits'],
                  ['balanced', 'Balanced'],
                  ['hidden_gem', 'Gems'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPopularityMode(id)}
                  className={`rounded-lg py-1 text-xs font-semibold transition ${
                    popularityMode === id
                      ? 'bg-[var(--mp-accent)] text-white'
                      : 'bg-white/[0.06] text-[var(--mp-text-muted)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Status & Min Rating */}
          <div className="rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-[10px] text-[var(--mp-text-muted)]">
                Status
              </span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                className="rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold text-[var(--mp-text)] focus:outline-none"
              >
                <option value="any" className="bg-[#141a26] text-white">Any Status</option>
                <option value="Releasing" className="bg-[#141a26] text-white">Releasing</option>
                <option value="Completed" className="bg-[#141a26] text-white">Completed</option>
              </select>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-[10px] text-[var(--mp-text-muted)]">
                Min Rating
              </span>
              <select
                value={minRating}
                onChange={(e) => setMinRating(Number(e.target.value))}
                className="rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold text-[var(--mp-text)] focus:outline-none"
              >
                <option value={0} className="bg-[#141a26] text-white">Any Rating</option>
                <option value={7.5} className="bg-[#141a26] text-white">7.5★+</option>
                <option value={8.0} className="bg-[#141a26] text-white">8.0★+</option>
                <option value={8.5} className="bg-[#141a26] text-white">8.5★+</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* #1 Top Spotlight Pick */}
      {loading ? (
        <div className="h-72 rounded-3xl mp-skeleton" />
      ) : spotlight ? (
        <section className="relative overflow-hidden rounded-3xl liquid-glass p-5 sm:p-7">
          <div className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-[var(--mp-accent)]/20 blur-3xl" />
          <div className="relative flex flex-col gap-6 md:flex-row">
            <Link
              to={`/series/${encodeURIComponent(spotlight.series.id)}`}
              className="mx-auto w-44 shrink-0 md:mx-0 md:w-52"
            >
              <div className="liquid-glass-card overflow-hidden rounded-2xl aspect-[2/3]">
                <img
                  src={spotlight.series.coverUrl}
                  alt={spotlight.series.title}
                  className="h-full w-full object-cover"
                />
                <div className="mp-card-sheen" />
                <span className="absolute left-2.5 top-2.5 rounded-full bg-[var(--mp-accent)] px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow">
                  {spotlight.matchScore}% Match
                </span>
              </div>
            </Link>

            <div className="min-w-0 flex-1 space-y-3.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--mp-accent-soft)] px-3 py-0.5 font-bold text-[var(--mp-accent)]">
                  <Sparkles className="h-3.5 w-3.5" /> Top Next Pick
                </span>
                <span className="rounded-md liquid-glass-pill px-2.5 py-0.5 font-semibold">
                  {spotlight.series.type}
                </span>
                <span className="rounded-md liquid-glass-pill px-2.5 py-0.5 font-semibold text-emerald-400">
                  {spotlight.series.status}
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-amber-400">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {spotlight.series.rating.toFixed(1)}
                </span>
                {spotlight.series.latestChapter && (
                  <span className="font-bold text-[var(--mp-accent)]">
                    {spotlight.series.latestChapter}
                  </span>
                )}
              </div>

              <Link
                to={`/series/${encodeURIComponent(spotlight.series.id)}`}
                className="block text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--mp-text)] hover:text-[var(--mp-accent)]"
              >
                {spotlight.series.title}
              </Link>

              {/* Match Reasons */}
              <div className="flex flex-wrap gap-1.5">
                {spotlight.reasons.map((r) => (
                  <span
                    key={r}
                    className="rounded-full border border-[var(--mp-accent)]/35 bg-[var(--mp-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--mp-text)]"
                  >
                    {r}
                  </span>
                ))}
              </div>

              <p className="line-clamp-3 text-sm leading-relaxed text-[var(--mp-text-muted)]">
                {spotlight.series.synopsis}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Link
                  to={`/series/${encodeURIComponent(spotlight.series.id)}`}
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--mp-accent)] px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-[var(--mp-accent)]/25 transition hover:brightness-110"
                >
                  <BookOpen className="h-4 w-4" /> Start Reading
                </Link>
                <button
                  type="button"
                  onClick={() =>
                    toggleBookmark({
                      seriesId: spotlight.series.id,
                      title: spotlight.series.title,
                      coverUrl: spotlight.series.coverUrl,
                      type: spotlight.series.type,
                      latestChapter: spotlight.series.latestChapter,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-full liquid-glass-pill px-4 py-2.5 text-xs font-bold text-[var(--mp-text)]"
                >
                  <Bookmark
                    className={`h-4 w-4 ${
                      bookmarks[spotlight.series.id] ? 'fill-current text-[var(--mp-accent)]' : ''
                    }`}
                  />
                  {bookmarks[spotlight.series.id] ? 'Bookmarked' : 'Bookmark'}
                </button>
                <button
                  type="button"
                  onClick={rollNext}
                  className="inline-flex items-center gap-1.5 rounded-full liquid-glass-pill px-4 py-2.5 text-xs font-bold text-[var(--mp-text)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Next Suggestion
                </button>
                <button
                  type="button"
                  onClick={skipCurrent}
                  className="inline-flex items-center gap-1.5 rounded-full liquid-glass-pill px-4 py-2.5 text-xs font-semibold text-[var(--mp-text-muted)] hover:text-rose-400"
                >
                  <SkipForward className="h-3.5 w-3.5" /> Skip
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="rounded-3xl liquid-glass p-10 text-center">
          <Compass className="mx-auto h-8 w-8 text-[var(--mp-accent)]" />
          <p className="mt-3 text-sm text-[var(--mp-text-muted)]">
            No exact matches for that combination. Try broadening your rating or genre filters!
          </p>
        </div>
      )}

      {/* More Matches Grid (Divisible by 2, 3, 4, 6 -> 12 cards) */}
      {rest.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg sm:text-xl font-extrabold text-[var(--mp-text)]">
              <Flame className="h-5 w-5 text-[var(--mp-accent)]" /> More Tailored Picks For You
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 mp-grid-perf">
            {rest.map(({ series, matchScore, reasons }) => (
              <Link
                key={series.id}
                to={`/series/${encodeURIComponent(series.id)}`}
                className="group block focus:outline-none"
              >
                <div className="liquid-glass-card overflow-hidden rounded-xl aspect-[2/3]">
                  <img
                    src={series.coverUrl}
                    alt={series.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                  <div className="mp-card-sheen" />
                  <span className="absolute left-2 top-2 rounded-md bg-[var(--mp-accent)]/90 px-2 py-0.5 text-[10px] font-extrabold text-white shadow backdrop-blur-md">
                    {matchScore}% Match
                  </span>
                  <span className="absolute right-2 top-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white border border-white/15">
                    {series.type}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--mp-accent)]">
                    {series.latestChapter || 'Ch.1+'}
                  </span>
                  <span className="text-[11px] text-amber-400">★ {series.rating.toFixed(1)}</span>
                </div>
                <h3 className="mt-0.5 line-clamp-2 text-[13px] font-bold leading-snug text-[var(--mp-text)] group-hover:text-[var(--mp-accent)]">
                  {series.title}
                </h3>
                <StarRatingRow rating={series.rating} />
                <p className="mt-0.5 truncate text-[11px] text-[var(--mp-text-muted)]">
                  {reasons[0]}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
};
