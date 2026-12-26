import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Filter, Search, Sparkles } from 'lucide-react';
import type { UnifiedSeries } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { MangaCard, MangaCardSkeleton } from '../components/MangaCard.tsx';

const GENRE_OPTIONS = [
  'All',
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Horror',
  'Isekai',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
];

const SOURCE_OPTIONS = [
  ['All', 'All Sites'],
  ['mangadex', 'MangaDex'],
  ['weebcentral', 'WeebCentral'],
  ['asurascans', 'AsuraScans'],
  ['mangapill', 'MangaPill'],
  ['anilist', 'AniList'],
  ['kitsu', 'Kitsu'],
  ['mangaupdates', 'MangaUpdates'],
] as const;

export const BrowsePage: React.FC = () => {
  const { settings } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [type, setType] = useState(searchParams.get('type') || 'All');
  const [genre, setGenre] = useState(searchParams.get('genre') || 'All');
  const [source, setSource] = useState(searchParams.get('source') || 'All');
  const [status, setStatus] = useState(searchParams.get('status') || 'All');
  const [sort, setSort] = useState(searchParams.get('sort') || 'popular');
  const [page, setPage] = useState(Number(searchParams.get('page') || 1));

  const [items, setItems] = useState<UnifiedSeries[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setQuery(searchParams.get('q') || '');
    setType(searchParams.get('type') || 'All');
    setGenre(searchParams.get('genre') || 'All');
    setSource(searchParams.get('source') || 'All');
    setSort(searchParams.get('sort') || 'popular');
    setPage(Math.max(1, Number(searchParams.get('page') || 1)));
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (type !== 'All') params.set('type', type);
    if (genre !== 'All') params.set('genre', genre);
    if (source !== 'All') params.set('source', source);
    if (status !== 'All') params.set('status', status);
    params.set('sort', sort);
    params.set('page', String(page));
    params.set('limit', '36');

    const ratings = Object.entries(settings.contentFilter)
      .filter(([, on]) => on)
      .map(([k]) => k)
      .join(',');
    const types = Object.entries(settings.types)
      .filter(([, on]) => on)
      .map(([k]) => k)
      .join(',');
    if (ratings) params.set('ratings', ratings);
    if (types) params.set('types', types);

    const timer = setTimeout(() => {
      fetch(`/api/browse?${params.toString()}`)
        .then((r) => r.json())
        .then((data) => {
          if (active) {
            setItems(data.items || []);
            setTotal(Number(data.total || 0));
            setTotalPages(Math.max(1, Number(data.totalPages || 1)));
            setLoading(false);
          }
        })
        .catch(() => {
          if (active) setLoading(false);
        });
    }, query ? 240 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, type, genre, source, status, sort, page, settings.contentFilter, settings.types]);

  const syncParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    if (!val || val === 'All' || (key === 'page' && val === '1')) next.delete(key);
    else next.set(key, val);
    if (key !== 'page') next.delete('page');
    setSearchParams(next, { replace: true });
  };

  const changePage = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setPage(clamped);
    syncParam('page', String(clamped));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <main className="mx-auto max-w-[1440px] space-y-6 px-3 py-5 sm:px-6 sm:py-7">
      {/* Filter Header */}
      <section className="rounded-3xl liquid-glass p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-lg sm:text-2xl font-extrabold text-[var(--mp-text)]">
              <Filter className="h-5 w-5 text-[var(--mp-accent)]" />
              Browse English Manga Library
            </h1>
            <p className="mt-1 text-xs text-[var(--mp-text-muted)]">
              Aggregated across MangaDex, WeebCentral, AsuraScans, MangaPill, AniList, Kitsu & MangaUpdates
            </p>
          </div>
          <span className="rounded-full liquid-glass-pill px-3.5 py-1 text-xs font-bold text-[var(--mp-accent)]">
            {loading ? 'Crawling...' : `${total.toLocaleString()} English titles`}
          </span>
        </div>

        {/* Search + Dropdowns */}
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mp-text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
                syncParam('q', e.target.value);
              }}
              placeholder="Live search across all 7 manga sites..."
              className="w-full rounded-xl border border-[var(--mp-border)] bg-white/[0.04] py-2.5 pl-10 pr-4 text-sm text-[var(--mp-text)] placeholder-[var(--mp-text-dim)] focus:border-[var(--mp-accent)] focus:outline-none"
            />
          </div>

          <select
            value={genre}
            onChange={(e) => {
              setGenre(e.target.value);
              setPage(1);
              syncParam('genre', e.target.value);
            }}
            className="rounded-xl border border-[var(--mp-border)] bg-white/[0.04] px-3.5 py-2.5 text-sm text-[var(--mp-text)] focus:outline-none"
          >
            {GENRE_OPTIONS.map((g) => (
              <option key={g} value={g} className="bg-[#141a26] text-white">
                Genre: {g}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
              syncParam('sort', e.target.value);
            }}
            className="rounded-xl border border-[var(--mp-border)] bg-white/[0.04] px-3.5 py-2.5 text-sm text-[var(--mp-text)] focus:outline-none"
          >
            <option value="popular" className="bg-[#141a26] text-white">Sort: Most Popular</option>
            <option value="latest" className="bg-[#141a26] text-white">Sort: Latest Updates</option>
            <option value="rating" className="bg-[#141a26] text-white">Sort: Highest Rated</option>
            <option value="newest" className="bg-[#141a26] text-white">Sort: Release Year</option>
          </select>
        </div>

        {/* Type + Source + Status Pills */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)] mr-1">
            Type:
          </span>
          {['All', 'Manga', 'Manhwa', 'Manhua', 'Other'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setType(t);
                setPage(1);
                syncParam('type', t);
              }}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                type === t
                  ? 'bg-[var(--mp-accent)] text-white shadow'
                  : 'bg-white/[0.05] text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]'
              }`}
            >
              {t}
            </button>
          ))}

          <span className="mx-1 hidden h-4 w-px bg-[var(--mp-border)] sm:inline-block" />

          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)] mr-1">
            Site:
          </span>
          {SOURCE_OPTIONS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSource(id);
                setPage(1);
                syncParam('source', id);
              }}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                source === id
                  ? 'bg-white/20 text-[var(--mp-text)] border border-white/25'
                  : 'bg-white/[0.04] text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]'
              }`}
            >
              {label}
            </button>
          ))}

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="ml-auto rounded-full liquid-glass-pill px-3.5 py-1 text-xs font-semibold text-[var(--mp-text)] focus:outline-none"
          >
            <option value="All" className="bg-[#141a26] text-white">Status: All</option>
            <option value="Releasing" className="bg-[#141a26] text-white">Releasing</option>
            <option value="Completed" className="bg-[#141a26] text-white">Completed</option>
            <option value="Hiatus" className="bg-[#141a26] text-white">Hiatus</option>
          </select>
        </div>
      </section>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 18 }).map((_, i) => (
            <MangaCardSkeleton key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl liquid-glass p-12 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[var(--mp-accent)]" />
          <h2 className="mt-3 text-lg font-bold">No matching English titles found</h2>
          <p className="mt-1 text-sm text-[var(--mp-text-muted)]">
            Try clearing a filter or enabling additional Types / Content Ratings in Settings.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 mp-grid-perf">
            {items.map((series) => (
              <MangaCard key={series.id} series={series} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => changePage(page - 1)}
                className="flex items-center gap-1 rounded-full liquid-glass-pill px-4 py-2 text-xs font-bold disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" /> Prev
              </button>
              <span className="text-xs font-semibold text-[var(--mp-text-muted)]">
                Page <strong className="text-[var(--mp-text)]">{page}</strong> of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => changePage(page + 1)}
                className="flex items-center gap-1 rounded-full liquid-glass-pill px-4 py-2 text-xs font-bold disabled:opacity-35"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
};
