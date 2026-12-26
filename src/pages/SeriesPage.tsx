import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDownUp,
  BookOpen,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  Globe,
  ListPlus,
  MessageSquare,
  RefreshCw,
  Search,
  Star,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type { CollectionItem, UnifiedChapter, UnifiedSeries } from '../../shared/types.ts';
import { useApp, type ReactionId } from '../context/AppContext.tsx';
import { formatCompactCount, formatRelativeTime, getLangFlag } from '../lib/time.ts';
import { StarRatingRow } from '../components/MangaCard.tsx';

const REACTION_OPTIONS: Array<{ id: ReactionId; emoji: string; label: string; weight: number }> = [
  { id: 'upvote', emoji: '👍', label: 'Upvote', weight: 0.14 },
  { id: 'funny', emoji: '😂', label: 'Funny', weight: 0.06 },
  { id: 'love', emoji: '❤️', label: 'Love', weight: 0.68 },
  { id: 'surprised', emoji: '😮', label: 'Surprised', weight: 0.04 },
  { id: 'angry', emoji: '😠', label: 'Angry', weight: 0.03 },
  { id: 'sad', emoji: '😢', label: 'Sad', weight: 0.05 },
];

interface SeriesDetailPayload {
  series: UnifiedSeries;
  chapters: UnifiedChapter[];
  recommended: UnifiedSeries[];
  collections: CollectionItem[];
}

const DEFAULT_COMMUNITY_COMMENTS = [
  {
    id: 'seed-1',
    author: 'kairo_reads',
    avatarColor: '#3b82f6',
    text: 'The pacing and art glow-up in the newer chapters are unreal. Multi-site sync fetched the new drop right away!',
    createdAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
    likes: 18,
    dislikes: 1,
    replies: [
      {
        id: 'seed-1-r1',
        author: 'manhwa_enjoyer',
        avatarColor: '#8b5cf6',
        text: 'Facts! Long strip mode in the reader makes these panels hit so hard.',
        createdAt: new Date(Date.now() - 95 * 60_000).toISOString(),
        likes: 6,
        dislikes: 0,
      },
    ],
  },
  {
    id: 'seed-2',
    author: 'arcanist_99',
    avatarColor: '#10b981',
    text: 'Solid 9/10 read so far — glad MangaPulse keeps both MangaDex and mirror chapters ready in one place.',
    createdAt: new Date(Date.now() - 26 * 3600_000).toISOString(),
    likes: 9,
    dislikes: 0,
    replies: [],
  },
];

export const SeriesPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    settings,
    bookmarks,
    toggleBookmark,
    readingQueue,
    toggleQueue,
    history,
    readChapters,
    markChapterRead,
    ratings,
    setSeriesRating,
    reactionsBySeries,
    toggleReaction,
    commentsBySeries,
    postComment,
    voteComment,
    nickname,
    setNickname,
    showToast,
  } = useApp();

  const [data, setData] = useState<SeriesDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [showAltTitles, setShowAltTitles] = useState(false);
  const [showFullDesc, setShowFullDesc] = useState(false);
  const [showAllTags, setShowAllTags] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);

  // Chapter filters & pagination
  const [langFilter, setLangFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [chQuery, setChQuery] = useState('');
  const [sortDesc, setSortDesc] = useState(true);
  const [chPage, setChPage] = useState(1);
  const CHAPTERS_PER_PAGE = 20;

  // Recommendations pagination
  const [recOffset, setRecOffset] = useState(0);

  // Comments
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [commentSort, setCommentSort] = useState<'Newest' | 'Top'>('Newest');

  const fetchDetail = async (isRefresh = false) => {
    if (!id) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch(
        `/api/series/${encodeURIComponent(id)}${isRefresh ? '?refresh=true' : ''}`
      );
      if (!res.ok) {
        setData(null);
      } else {
        const json: SeriesDetailPayload = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setChPage(1);
    setLangFilter('All');
    setSourceFilter('All');
    setChQuery('');
    void fetchDetail(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [id]);

  const series = data?.series;
  const chapters = data?.chapters || [];

  const availableLangs = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of chapters) map.set(c.lang, c.langName);
    return [...map.entries()];
  }, [chapters]);

  const availableSources = useMemo(() => {
    const set = new Set<string>();
    for (const c of chapters) set.add(c.sourceName);
    return [...set];
  }, [chapters]);

  const filteredChapters = useMemo(() => {
    const q = chQuery.trim().toLowerCase();
    const list = chapters.filter((c) => {
      if (langFilter !== 'All' && c.lang !== langFilter) return false;
      if (sourceFilter !== 'All' && c.sourceName !== sourceFilter) return false;
      if (q && !c.chapter.toLowerCase().includes(q) && !(c.title || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return sortDesc ? list : [...list].reverse();
  }, [chapters, langFilter, sourceFilter, chQuery, sortDesc]);

  const totalChPages = Math.max(1, Math.ceil(filteredChapters.length / CHAPTERS_PER_PAGE));
  const pagedChapters = filteredChapters.slice(
    (chPage - 1) * CHAPTERS_PER_PAGE,
    chPage * CHAPTERS_PER_PAGE
  );

  if (loading) {
    return (
      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
        <div className="h-80 rounded-3xl mp-skeleton" />
      </main>
    );
  }

  if (!series) {
    return (
      <main className="mx-auto max-w-[1440px] px-4 py-16 text-center sm:px-6">
        <div className="mx-auto max-w-md rounded-3xl liquid-glass p-8">
          <h1 className="text-xl font-bold">Series not found</h1>
          <p className="mt-2 text-sm text-[var(--mp-text-muted)]">
            Try searching across all 6 connected manga sites on the Browse page.
          </p>
          <Link
            to="/browse"
            className="mt-5 inline-block rounded-full bg-[var(--mp-accent)] px-6 py-2 text-sm font-bold text-white"
          >
            Browse Manga
          </Link>
        </div>
      </main>
    );
  }

  const isBookmarked = Boolean(bookmarks[series.id]);
  const isQueued = Boolean(readingQueue[series.id]);
  const progress = history[series.id];
  const readSet = new Set(readChapters[series.id] || []);

  // Determine first chapter to read / continue (prefer English Ch.1 over Ch.0 extras)
  const englishChapters = chapters.filter((c) => c.lang === 'en');
  const pool = englishChapters.length ? englishChapters : chapters;
  const firstChapter = pool.length
    ? [...pool].sort((a, b) => a.chapterNum - b.chapterNum).find((c) => c.chapterNum >= 1) ||
      pool[pool.length - 1]
    : null;
  const primaryChapter = progress
    ? chapters.find((c) => c.id === progress.chapterId) || firstChapter
    : firstChapter;

  const userComments = commentsBySeries[series.id] || [];
  const allComments = [...userComments, ...DEFAULT_COMMUNITY_COMMENTS].sort((a, b) =>
    commentSort === 'Top'
      ? b.likes - a.likes
      : Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );

  const visibleTags = showAllTags ? series.tags : series.tags.slice(0, 8);
  const hiddenTagCount = Math.max(0, series.tags.length - 8);

  const recList = data?.recommended || [];
  const visibleRecs = recList.slice(recOffset, recOffset + 6);

  return (
    <div className="relative">
      {/* Ambient Hero Cover Backdrop */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] overflow-hidden opacity-30">
        <img
          src={series.bannerUrl || series.coverUrl}
          alt=""
          className="h-full w-full object-cover blur-3xl scale-110"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-[var(--mp-bg)]/70 to-[var(--mp-bg)]" />
      </div>

      <main className="relative mx-auto max-w-[1440px] space-y-8 px-3 py-5 sm:px-6 sm:py-6 overflow-x-clip">
        {/* Breadcrumb */}
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--mp-text-muted)] transition hover:text-[var(--mp-text)]"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Home
          </Link>
          <button
            type="button"
            onClick={() => fetchDetail(true)}
            className="inline-flex items-center gap-1.5 rounded-full liquid-glass-pill px-3 py-1 text-xs font-semibold text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin text-[var(--mp-accent)]' : ''}`} />
            Sync Mirrors
          </button>
        </div>

        {/* Hero Section (Matching Screenshot 8) */}
        <section className="grid gap-6 lg:gap-8 lg:grid-cols-12">
          {/* Left Hero Main */}
          <div className="min-w-0 lg:col-span-8 space-y-5">
            <div className="flex flex-col gap-5 sm:gap-6 sm:flex-row min-w-0">
              {/* Cover */}
              <div className="mx-auto w-44 shrink-0 sm:mx-0 sm:w-52">
                <div className="liquid-glass-card overflow-hidden rounded-2xl aspect-[2/3]">
                  <img
                    src={series.coverUrl}
                    alt={series.title}
                    className="h-full w-full object-cover"
                  />
                  <div className="mp-card-sheen" />
                </div>
              </div>

              {/* Metadata + Actions */}
              <div className="min-w-0 flex-1 space-y-3">
                {/* Pill Badges */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md liquid-glass-pill px-2.5 py-0.5 font-semibold">
                    {series.type}
                  </span>
                  {series.year && (
                    <span className="rounded-md liquid-glass-pill px-2.5 py-0.5 font-semibold text-[var(--mp-text-muted)]">
                      {series.year}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 rounded-md liquid-glass-pill px-2.5 py-0.5 font-semibold text-emerald-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {series.status}
                  </span>
                  <span className="rounded-md liquid-glass-pill px-2.5 py-0.5 font-semibold text-[var(--mp-text-muted)]">
                    {series.contentRating}
                  </span>
                </div>

                {/* Title */}
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--mp-text)]">
                  {series.title}
                </h1>

                {/* Authors & Artists */}
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--mp-text-muted)]">
                  <span>
                    Story{' '}
                    <strong className="text-[var(--mp-text)]">
                      {series.authors.slice(0, 2).join(', ')}
                    </strong>
                  </span>
                  <span>
                    Art{' '}
                    <strong className="text-[var(--mp-text)]">
                      {series.artists.slice(0, 2).join(', ')}
                    </strong>
                  </span>
                </div>

                {/* Alt Titles */}
                {series.altTitles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAltTitles((s) => !s)}
                    className="flex w-full min-w-0 items-start gap-2 overflow-hidden text-left text-xs text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]"
                  >
                    <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span
                      className={
                        showAltTitles
                          ? 'min-w-0 flex-1 break-words whitespace-normal leading-relaxed'
                          : 'min-w-0 flex-1 truncate'
                      }
                    >
                      {series.altTitles.join(' / ')}
                    </span>
                    {showAltTitles ? (
                      <ChevronUp className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                  </button>
                )}

                {/* Rating / Follows / Rank */}
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <span className="inline-flex items-center gap-1 font-bold text-[var(--mp-text)]">
                    <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                    {series.rating.toFixed(1)}
                    <span className="text-xs font-normal text-[var(--mp-text-muted)]">
                      ({series.ratingCount})
                    </span>
                  </span>
                  <span className="text-xs text-[var(--mp-text-muted)]">
                    <strong className="text-[var(--mp-text)]">
                      {formatCompactCount(series.follows)}
                    </strong>{' '}
                    follows
                  </span>
                  {series.rank && (
                    <span className="text-xs text-[var(--mp-text-muted)]">
                      <strong className="text-[var(--mp-text)]">#{series.rank}</strong> ranked
                    </span>
                  )}
                </div>

                {/* Primary Actions */}
                <div className="relative flex flex-wrap items-center gap-2.5 pt-1">
                  {primaryChapter ? (
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/read/${encodeURIComponent(series.id)}/${encodeURIComponent(primaryChapter.id)}`
                        )
                      }
                      className="inline-flex items-center gap-2.5 rounded-full bg-[var(--mp-accent)] px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-[var(--mp-accent)]/30 transition hover:brightness-110"
                    >
                      <BookOpen className="h-4 w-4" />
                      <span>{progress ? 'Continue' : 'Read'}</span>
                      <span className="rounded-full bg-black/20 px-2 py-0.5 text-xs">
                        Ch. {primaryChapter.chapter}
                      </span>
                    </button>
                  ) : (
                    <span className="rounded-full liquid-glass-pill px-5 py-2.5 text-xs font-semibold text-[var(--mp-text-muted)]">
                      Metadata Indexed · No Public Chapters
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      toggleBookmark({
                        seriesId: series.id,
                        title: series.title,
                        coverUrl: series.coverUrl,
                        type: series.type,
                        latestChapter: series.latestChapter,
                      })
                    }
                    className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition ${
                      isBookmarked
                        ? 'bg-[var(--mp-accent-soft)] text-[var(--mp-accent)] border border-[var(--mp-accent)]/40'
                        : 'liquid-glass-pill text-[var(--mp-text)] hover:bg-[var(--mp-surface-hover)]'
                    }`}
                  >
                    <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
                    {isBookmarked ? 'Bookmarked' : 'Bookmark'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      toggleQueue({
                        seriesId: series.id,
                        title: series.title,
                        coverUrl: series.coverUrl,
                        type: series.type,
                        latestChapter: series.latestChapter,
                      })
                    }
                    className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
                      isQueued
                        ? 'bg-[var(--mp-accent-soft)] text-[var(--mp-accent)] border border-[var(--mp-accent)]/40'
                        : 'liquid-glass-pill text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]'
                    }`}
                    title={isQueued ? 'In Reading Queue' : 'Add to Reading Queue'}
                  >
                    <ListPlus className="h-4 w-4" />
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setRateOpen((o) => !o)}
                      className="flex h-10 w-10 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)] hover:text-amber-400"
                      title="Rate series"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          ratings[series.id] ? 'fill-amber-400 text-amber-400' : ''
                        }`}
                      />
                    </button>
                    {rateOpen && (
                      <div className="absolute left-0 top-full z-20 mt-2 flex gap-1 rounded-2xl liquid-glass-strong p-2 shadow-xl">
                        {[6, 7, 8, 9, 10].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => {
                              setSeriesRating(series.id, val);
                              setRateOpen(false);
                            }}
                            className="rounded-lg px-2.5 py-1 text-xs font-bold hover:bg-[var(--mp-accent)] hover:text-white"
                          >
                            {val}★
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Share strip */}
                <div className="flex items-center gap-2 pt-1 text-xs text-[var(--mp-text-muted)]">
                  <span className="mr-1 font-medium">Share</span>
                  {['𝕏', 'r/', 'tg'].map((lbl) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(window.location.href).catch(() => {});
                        showToast('Series link copied to share!');
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded-full liquid-glass-pill text-[11px] font-bold hover:text-[var(--mp-text)]"
                    >
                      {lbl}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(window.location.href).catch(() => {});
                      showToast('Series link copied!');
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-full liquid-glass-pill hover:text-[var(--mp-accent)]"
                    title="Copy URL"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Synopsis */}
            <div className="min-w-0 overflow-hidden rounded-2xl liquid-glass p-4 sm:p-5">
              <p
                className={`text-sm leading-relaxed text-[var(--mp-text-muted)] whitespace-pre-line break-words ${
                  showFullDesc ? '' : 'line-clamp-3'
                }`}
              >
                {series.synopsis
                  .replace(/<br\s*\/?>/gi, '\n')
                  .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
                  .replace(/<[^>]+>/g, '')
                  .trim()}
              </p>
              {series.synopsis.length > 180 && (
                <button
                  type="button"
                  onClick={() => setShowFullDesc((v) => !v)}
                  className="mt-2 text-xs font-bold text-[var(--mp-accent)] hover:underline"
                >
                  {showFullDesc ? 'Show less' : 'Show more'}
                </button>
              )}
            </div>
          </div>

          {/* Right Sidebar Metadata (Genres, Themes, Tags, Trackers & Sources) */}
          <aside className="min-w-0 lg:col-span-4 space-y-5 rounded-3xl liquid-glass p-5 h-fit">
            {series.genres.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
                  Genres
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {series.genres.map((g) => (
                    <Link
                      key={g}
                      to={`/browse?genre=${encodeURIComponent(g)}`}
                      className="rounded-lg bg-white/[0.06] px-2.5 py-1 text-xs font-semibold text-[var(--mp-text)] transition hover:bg-[var(--mp-accent-soft)] hover:text-[var(--mp-accent)]"
                    >
                      {g}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {series.themes.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
                  Themes
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {series.themes.map((t) => (
                    <Link
                      key={t}
                      to={`/browse?genre=${encodeURIComponent(t)}`}
                      className="rounded-lg bg-white/[0.06] px-2.5 py-1 text-xs font-semibold text-[var(--mp-text)] transition hover:bg-[var(--mp-accent-soft)] hover:text-[var(--mp-accent)]"
                    >
                      {t}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {series.tags.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
                  Tags
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {visibleTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg bg-white/[0.05] px-2.5 py-1 text-xs text-[var(--mp-text-muted)]"
                    >
                      {tag}
                    </span>
                  ))}
                  {hiddenTagCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAllTags((v) => !v)}
                      className="rounded-lg bg-white/[0.08] px-2.5 py-1 text-xs font-semibold text-[var(--mp-accent)]"
                    >
                      {showAllTags ? 'Less' : `+${hiddenTagCount} more`}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Trackers & Crawled Sites */}
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
                Crawled Sites & Trackers
              </h3>
              <div className="flex flex-wrap gap-2">
                {Object.entries(series.trackerUrls).map(([label, url]) => (
                  <a
                    key={label}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.07] px-3 py-1.5 text-xs font-bold text-[var(--mp-text)] transition hover:bg-[var(--mp-accent-soft)] hover:text-[var(--mp-accent)]"
                  >
                    <span>{label}</span>
                    <ExternalLink className="h-3 w-3 opacity-70" />
                  </a>
                ))}
              </div>
            </div>
          </aside>
        </section>

        {/* Lower Split: Chapters + Comments (Left) | Recommended + Collections (Right) */}
        <section className="grid gap-6 lg:gap-8 lg:grid-cols-12">
          {/* Left Column */}
          <div className="min-w-0 lg:col-span-8 space-y-8">
            {/* Chapters Section */}
            <div className="rounded-3xl liquid-glass p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-extrabold text-[var(--mp-text)]">
                  Chapters{' '}
                  <span className="ml-1 text-sm font-semibold text-[var(--mp-text-muted)]">
                    ({filteredChapters.length})
                  </span>
                </h2>
              </div>

              {/* Filters Row matching Screenshot 8 */}
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <select
                  value={langFilter}
                  onChange={(e) => {
                    setLangFilter(e.target.value);
                    setChPage(1);
                  }}
                  className="rounded-full liquid-glass-pill px-3.5 py-1.5 text-xs font-semibold text-[var(--mp-text)] focus:outline-none"
                >
                  <option value="All" className="bg-[#141a26] text-white">All languages</option>
                  {availableLangs.map(([code, name]) => (
                    <option key={code} value={code} className="bg-[#141a26] text-white">
                      {getLangFlag(code)} {name}
                    </option>
                  ))}
                </select>

                <select
                  value={sourceFilter}
                  onChange={(e) => {
                    setSourceFilter(e.target.value);
                    setChPage(1);
                  }}
                  className="rounded-full liquid-glass-pill px-3.5 py-1.5 text-xs font-semibold text-[var(--mp-text)] focus:outline-none"
                >
                  <option value="All" className="bg-[#141a26] text-white">All sources</option>
                  {availableSources.map((src) => (
                    <option key={src} value={src} className="bg-[#141a26] text-white">
                      {src}
                    </option>
                  ))}
                </select>

                <div className="relative ml-auto flex-1 max-w-[200px]">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--mp-text-muted)]" />
                  <input
                    type="text"
                    value={chQuery}
                    onChange={(e) => {
                      setChQuery(e.target.value);
                      setChPage(1);
                    }}
                    placeholder="Chapter no."
                    className="w-full rounded-full liquid-glass-pill py-1.5 pl-8 pr-3 text-xs text-[var(--mp-text)] placeholder-[var(--mp-text-dim)] focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setSortDesc((s) => !s)}
                  className="flex h-8 w-8 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]"
                  title={sortDesc ? 'Newest first' : 'Oldest first'}
                >
                  <ArrowDownUp className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Chapter Rows */}
              <div className="mt-4 space-y-2">
                {pagedChapters.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--mp-border)] bg-white/[0.02] p-8 text-center text-sm text-[var(--mp-text-muted)]">
                    No chapters found for these filters. Try switching source/language or click Sync Mirrors above.
                  </div>
                ) : (
                  pagedChapters.map((ch) => {
                    const isRead = readSet.has(ch.id);
                    return (
                      <div
                        key={ch.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 transition ${
                          isRead
                            ? 'border-white/5 bg-white/[0.02] opacity-60'
                            : 'border-[var(--mp-border)] bg-white/[0.04] hover:border-[var(--mp-accent)]/50 hover:bg-[var(--mp-surface-hover)]'
                        }`}
                      >
                        <Link
                          to={`/read/${encodeURIComponent(series.id)}/${encodeURIComponent(ch.id)}`}
                          className="flex min-w-0 flex-1 items-center gap-3"
                        >
                          <span className="text-base" title={ch.langName}>
                            {getLangFlag(ch.lang)}
                          </span>
                          <span className="font-bold text-sm text-[var(--mp-text)]">
                            Ch. {ch.chapter}
                          </span>
                          {ch.title && (
                            <span className="hidden truncate text-xs text-[var(--mp-text-muted)] sm:inline">
                              — {ch.title}
                            </span>
                          )}
                          <span className="rounded-md bg-[var(--mp-accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--mp-accent)]">
                            {ch.sourceName}
                          </span>
                        </Link>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="text-xs text-[var(--mp-text-muted)]">
                            {formatRelativeTime(ch.publishedAt)}
                          </span>
                          <button
                            type="button"
                            onClick={() => markChapterRead(series.id, ch.id)}
                            title={isRead ? 'Mark unread' : 'Mark read'}
                            className={`text-[var(--mp-text-muted)] hover:text-[var(--mp-accent)] ${
                              isRead ? 'text-[var(--mp-accent)]' : ''
                            }`}
                          >
                            <Bookmark className={`h-3.5 w-3.5 ${isRead ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Pagination */}
              {totalChPages > 1 && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5">
                  {Array.from({ length: Math.min(7, totalChPages) }).map((_, i) => {
                    const p = i + 1;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setChPage(p)}
                        className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition ${
                          chPage === p
                            ? 'bg-[var(--mp-accent)] text-white shadow'
                            : 'liquid-glass-pill text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                  {chPage < totalChPages && (
                    <button
                      type="button"
                      onClick={() => setChPage((p) => Math.min(totalChPages, p + 1))}
                      className="flex h-8 w-8 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)]"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Reaction Section (Matching Reference Reaction Widget) */}
            {(() => {
              const userReaction = reactionsBySeries[series.id];
              const basePool = Math.max(48, Math.min(850, Math.round(series.ratingCount * 0.45) + 32));
              const counts = REACTION_OPTIONS.map((opt) => ({
                ...opt,
                count: Math.max(1, Math.round(basePool * opt.weight)) + (userReaction === opt.id ? 1 : 0),
              }));
              const totalReactions = counts.reduce((sum, item) => sum + item.count, 0);

              return (
                <div className="rounded-3xl liquid-glass p-5 sm:p-7 text-center">
                  <h2 className="text-base sm:text-lg font-extrabold text-[var(--mp-text)]">
                    What did you think of this series?
                  </h2>
                  <p className="mt-1 text-xs font-medium text-[var(--mp-text-muted)]">
                    {totalReactions.toLocaleString()} reactions
                  </p>

                  <div className="mt-5 grid grid-cols-3 gap-2.5 sm:grid-cols-6 sm:gap-3">
                    {counts.map((r) => {
                      const active = userReaction === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => toggleReaction(series.id, r.id)}
                          className={`group flex flex-col items-center justify-center rounded-2xl px-2 py-3 transition active:scale-95 ${
                            active
                              ? 'border border-[var(--mp-accent)] bg-[var(--mp-accent-soft)] shadow-lg shadow-[var(--mp-accent)]/20'
                              : 'border border-[var(--mp-border)] bg-white/[0.03] hover:border-white/25 hover:bg-[var(--mp-surface-hover)]'
                          }`}
                        >
                          <span className="text-2xl sm:text-3xl transition-transform group-hover:scale-110">
                            {r.emoji}
                          </span>
                          <span className="mt-1.5 text-sm font-extrabold text-[var(--mp-text)]">
                            {r.count}
                          </span>
                          <span className="text-[11px] font-medium text-[var(--mp-text-muted)]">
                            {r.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Comments Section matching Screenshot 9 */}
            {settings.showComments && (
              <div className="rounded-3xl liquid-glass p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-xl font-extrabold text-[var(--mp-text)]">
                    <MessageSquare className="h-5 w-5 text-[var(--mp-accent)]" />
                    Comments
                    <span className="text-sm font-semibold text-[var(--mp-text-muted)]">
                      ({allComments.length})
                    </span>
                  </h2>
                  <select
                    value={commentSort}
                    onChange={(e) => setCommentSort(e.target.value as 'Newest' | 'Top')}
                    className="rounded-full liquid-glass-pill px-3 py-1 text-xs font-semibold text-[var(--mp-text)] focus:outline-none"
                  >
                    <option value="Newest" className="bg-[#141a26] text-white">Newest</option>
                    <option value="Top" className="bg-[#141a26] text-white">Top</option>
                  </select>
                </div>

                {/* Composer (Zero sign-in required!) */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!commentText.trim()) return;
                    postComment(series.id, commentText, undefined, nickname);
                    setCommentText('');
                  }}
                  className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-2.5"
                >
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Name"
                    className="w-24 sm:w-28 rounded-xl border border-[var(--mp-border)] bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-[var(--mp-text)] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Share your thoughts on this chapter or series..."
                    className="min-w-[160px] flex-1 bg-transparent px-2 text-sm text-[var(--mp-text)] placeholder-[var(--mp-text-dim)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-full bg-[var(--mp-accent)] px-4 py-1.5 text-xs font-bold text-white"
                  >
                    Post
                  </button>
                </form>

                {/* Thread List */}
                <div className="mt-5 space-y-5">
                  {allComments.map((c) => (
                    <div key={c.id} className="space-y-3">
                      <div className="flex items-start gap-3">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                          style={{ backgroundColor: c.avatarColor }}
                        >
                          {c.author[0]?.toUpperCase()}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-bold text-[var(--mp-text)]">{c.author}</span>
                            <span className="text-[var(--mp-text-dim)]">
                              {formatRelativeTime(c.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1 text-sm leading-relaxed text-[var(--mp-text-muted)]">
                            {c.text}
                          </p>
                          <div className="mt-2 flex items-center gap-4 text-xs text-[var(--mp-text-muted)]">
                            <button
                              type="button"
                              onClick={() => voteComment(series.id, c.id, 'up')}
                              className="inline-flex items-center gap-1 hover:text-[var(--mp-accent)]"
                            >
                              <ThumbsUp className="h-3.5 w-3.5" /> {c.likes}
                            </button>
                            <button
                              type="button"
                              onClick={() => voteComment(series.id, c.id, 'down')}
                              className="inline-flex items-center gap-1 hover:text-rose-400"
                            >
                              <ThumbsDown className="h-3.5 w-3.5" /> {c.dislikes}
                            </button>
                            <button
                              type="button"
                              onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}
                              className="font-semibold hover:text-[var(--mp-text)]"
                            >
                              Reply
                            </button>
                          </div>

                          {replyTo === c.id && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!replyText.trim()) return;
                                postComment(series.id, replyText, c.id);
                                setReplyText('');
                                setReplyTo(null);
                              }}
                              className="mt-2 flex gap-2"
                            >
                              <input
                                type="text"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Write a reply..."
                                className="flex-1 rounded-xl border border-[var(--mp-border)] bg-white/5 px-3 py-1.5 text-xs text-[var(--mp-text)] focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="rounded-xl bg-[var(--mp-accent)] px-3 py-1.5 text-xs font-bold text-white"
                              >
                                Reply
                              </button>
                            </form>
                          )}

                          {c.replies.length > 0 && (
                            <div className="mt-3 space-y-2.5 border-l-2 border-[var(--mp-border)] pl-3">
                              {c.replies.map((r) => (
                                <div key={r.id} className="flex items-start gap-2.5">
                                  <div
                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                                    style={{ backgroundColor: r.avatarColor }}
                                  >
                                    {r.author[0]?.toUpperCase()}
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2 text-xs">
                                      <span className="font-bold text-[var(--mp-text)]">
                                        {r.author}
                                      </span>
                                      <span className="text-[var(--mp-text-dim)]">
                                        {formatRelativeTime(r.createdAt)}
                                      </span>
                                    </div>
                                    <p className="mt-0.5 text-xs text-[var(--mp-text-muted)]">
                                      {r.text}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Recommended + Featured in Collections */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Recommended */}
            <div className="rounded-3xl liquid-glass p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[var(--mp-text)]">Recommended</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRecOffset((o) => Math.max(0, o - 6))}
                    className="flex h-7 w-7 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRecOffset((o) => (o + 6 < recList.length ? o + 6 : 0))
                    }
                    className="flex h-7 w-7 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {visibleRecs.map((rec) => (
                  <Link
                    key={rec.id}
                    to={`/series/${rec.id}`}
                    className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-[var(--mp-surface-hover)]"
                  >
                    <img
                      src={rec.coverUrl}
                      alt={rec.title}
                      className="h-16 w-12 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-xs font-bold text-[var(--mp-text)]">
                        {rec.title}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--mp-text-muted)]">
                        <span>{rec.type}</span>
                        {rec.latestChapter && (
                          <>
                            <span>·</span>
                            <span className="text-[var(--mp-accent)] font-semibold">{rec.latestChapter}</span>
                          </>
                        )}
                      </div>
                      <StarRatingRow rating={rec.rating} />
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Featured in Collections matching Screenshot 9 */}
            <div className="rounded-3xl liquid-glass p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[var(--mp-text)]">
                  Featured in collections
                </h3>
                <Link
                  to="/library"
                  className="text-xs font-semibold text-[var(--mp-text-muted)] hover:text-[var(--mp-accent)]"
                >
                  See all
                </Link>
              </div>

              <div className="space-y-3">
                {(data?.collections || []).map((col) => (
                  <Link
                    key={col.id}
                    to={`/library?collection=${encodeURIComponent(col.id)}`}
                    className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-[var(--mp-surface-hover)]"
                  >
                    <div className="grid h-14 w-14 shrink-0 grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden rounded-lg bg-white/5">
                      {col.covers.slice(0, 4).map((cov, idx) => (
                        <img key={idx} src={cov} alt="" className="h-full w-full object-cover" />
                      ))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-xs font-bold text-[var(--mp-text)]">
                        {col.title}
                      </div>
                      <div className="mt-1 text-[11px] text-[var(--mp-text-muted)]">
                        {col.totalTitles} titles · ♥ {col.likes} · by {col.curator}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </aside>
        </section>
      </main>
    </div>
  );
};
