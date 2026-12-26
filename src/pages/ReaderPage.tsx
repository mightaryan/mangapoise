import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  FileText,
  Maximize2,
  Minimize2,
  ScrollText,
  Settings,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { ChapterPage, UnifiedChapter, UnifiedSeries } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';

type ReadingMode = 'strip' | 'single' | 'double';

export const ReaderPage: React.FC = () => {
  const { seriesId, chapterId } = useParams<{ seriesId: string; chapterId: string }>();
  const navigate = useNavigate();
  const { recordProgress, setSettingsOpen, showToast } = useApp();

  const [series, setSeries] = useState<UnifiedSeries | null>(null);
  const [chapters, setChapters] = useState<UnifiedChapter[]>([]);
  const [pages, setPages] = useState<ChapterPage[]>([]);
  const [sourceName, setSourceName] = useState('');
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<ReadingMode>('strip');
  const [rtl, setRtl] = useState(false);
  const [quality, setQuality] = useState<'dataSaver' | 'data'>('dataSaver');
  const [maxWidth, setMaxWidth] = useState(860);
  const [brightness, setBrightness] = useState(100);
  const [currentPage, setCurrentPage] = useState(0);
  const [hudVisible, setHudVisible] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  // Load series + full chapter list
  useEffect(() => {
    if (!seriesId) return;
    fetch(`/api/series/${encodeURIComponent(seriesId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d?.series) {
          setSeries(d.series);
          setChapters(d.chapters || []);
          // Default to Long Strip for Manhwa/Manhua, Single or Strip for Manga
          if (d.series.type === 'Manhwa' || d.series.type === 'Manhua') {
            setMode('strip');
            setRtl(false);
          } else {
            setRtl(false);
          }
        }
      })
      .catch(() => {});
  }, [seriesId]);

  // Load chapter pages + warm prefetch cache + auto-failover across content providers
  useEffect(() => {
    if (!chapterId) return;
    let active = true;
    setLoading(true);
    setCurrentPage(0);
    window.scrollTo({ top: 0 });

    const matchedCh = chapters.find((c) => c.id === chapterId);
    const qs = new URLSearchParams({
      id: chapterId,
      quality,
    });
    if (seriesId) qs.set('seriesId', seriesId);
    if (matchedCh) qs.set('chapterNum', String(matchedCh.chapterNum));

    fetch(`/api/chapter?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        const loaded: ChapterPage[] = d.pages || [];
        setPages(loaded);
        setSourceName(d.sourceName || '');
        setLoading(false);

        if (d.switchedFrom && d.sourceName) {
          showToast(`Auto-switched from ${d.switchedFrom} to ${d.sourceName}`);
        }

        // Preload first 6 images in browser memory immediately
        loaded.slice(0, 6).forEach((p) => {
          const img = new Image();
          img.src = p.url;
        });
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [chapterId, quality, seriesId]);

  // Current chapter + adjacent chapters (filtered to same language if possible)
  const orderedChapters = useMemo(() => {
    const current = chapters.find((c) => c.id === chapterId);
    const sameLang = current
      ? chapters.filter((c) => c.lang === current.lang && c.source === current.source)
      : chapters;
    const pool = sameLang.length > 1 ? sameLang : chapters;
    return [...pool].sort((a, b) => a.chapterNum - b.chapterNum);
  }, [chapters, chapterId]);

  const currentIdx = orderedChapters.findIndex((c) => c.id === chapterId);
  const currentChapter = orderedChapters[currentIdx] || chapters.find((c) => c.id === chapterId);
  const prevChapter = currentIdx > 0 ? orderedChapters[currentIdx - 1] : null;
  const nextChapter =
    currentIdx >= 0 && currentIdx < orderedChapters.length - 1
      ? orderedChapters[currentIdx + 1]
      : null;

  // Record progress whenever chapter/page changes
  useEffect(() => {
    if (series && currentChapter && pages.length > 0) {
      recordProgress({
        seriesId: series.id,
        title: series.title,
        coverUrl: series.coverUrl,
        chapterId: currentChapter.id,
        chapter: currentChapter.chapter,
        page: currentPage,
        totalPages: pages.length,
      });
    }
  }, [series, currentChapter, currentPage, pages.length, recordProgress]);

  // Preload upcoming pages whenever currentPage advances
  useEffect(() => {
    if (!pages.length) return;
    const ahead = pages.slice(currentPage + 1, currentPage + 5);
    ahead.forEach((p) => {
      const img = new Image();
      img.src = p.url;
    });
    if (ahead.length) {
      fetch('/api/prefetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          urls: ahead.map((p) => ({ url: p.rawUrl })),
        }),
      }).catch(() => {});
    }
  }, [currentPage, pages]);

  const goChapter = useCallback(
    (ch: UnifiedChapter | null) => {
      if (!ch || !seriesId) return;
      navigate(`/read/${encodeURIComponent(seriesId)}/${encodeURIComponent(ch.id)}`);
    },
    [navigate, seriesId]
  );

  const stepPage = useCallback(
    (delta: number) => {
      const jump = mode === 'double' ? delta * 2 : delta;
      setCurrentPage((p) => {
        const next = p + jump;
        if (next < 0) {
          if (prevChapter) goChapter(prevChapter);
          return 0;
        }
        if (next >= pages.length) {
          if (nextChapter) goChapter(nextChapter);
          return Math.max(0, pages.length - 1);
        }
        return next;
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [mode, pages.length, prevChapter, nextChapter, goChapter]
  );

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  }, []);

  // Track current page in Long Strip scroll mode for accurate Continue Reading progress
  useEffect(() => {
    if (mode !== 'strip' || pages.length === 0) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const imgs = containerRef.current?.querySelectorAll('img[data-page-idx]');
        if (!imgs?.length) return;
        const midY = window.innerHeight * 0.45;
        let bestIdx = 0;
        let bestDist = Infinity;
        imgs.forEach((el) => {
          const rect = el.getBoundingClientRect();
          const dist = Math.abs(rect.top + rect.height / 2 - midY);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = Number((el as HTMLElement).dataset.pageIdx || 0);
          }
        });
        setCurrentPage(bestIdx);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, [mode, pages.length]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'ArrowRight') {
        if (mode !== 'strip') stepPage(rtl ? -1 : 1);
        else if (nextChapter && e.shiftKey) goChapter(nextChapter);
      } else if (e.key === 'ArrowLeft') {
        if (mode !== 'strip') stepPage(rtl ? 1 : -1);
        else if (prevChapter && e.shiftKey) goChapter(prevChapter);
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 'h') {
        setHudVisible((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, rtl, stepPage, nextChapter, prevChapter, goChapter, toggleFullscreen]);

  const displayedPages = useMemo(() => {
    if (mode === 'strip') return pages;
    if (mode === 'single') return pages.slice(currentPage, currentPage + 1);
    const pair = pages.slice(currentPage, currentPage + 2);
    return rtl ? [...pair].reverse() : pair;
  }, [mode, pages, currentPage, rtl]);

  return (
    <div ref={containerRef} className="relative min-h-screen bg-[#07090e] text-[var(--mp-text)]">
      {/* Top Floating Liquid Glass Reader Bar */}
      <header
        className={`fixed inset-x-0 top-0 z-40 bg-gradient-to-b from-[#07090e]/90 via-[#07090e]/50 to-transparent px-2.5 pt-2.5 pb-2 transition-transform duration-300 sm:px-4 sm:pt-3 ${
          hudVisible ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 rounded-full liquid-glass-strong px-2.5 py-1.5 sm:px-3.5 sm:py-2">
          {/* Left: Back + Title */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Link
              to={`/series/${encodeURIComponent(seriesId || '')}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              title="Back to series"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs sm:text-sm font-bold text-white leading-tight">
                {series?.title || 'Loading...'}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-slate-300 whitespace-nowrap overflow-hidden">
                <span className="shrink-0 font-semibold">Ch. {currentChapter?.chapter || '?'}</span>
                {sourceName && (
                  <span className="truncate rounded bg-[var(--mp-accent)]/30 px-1.5 py-0 text-[9px] sm:text-[10px] font-bold text-sky-200">
                    {sourceName}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Center Chapter Switcher (arrows on sm+ desktop; mobile uses clean compact select + bottom prev/next) */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              disabled={!prevChapter}
              onClick={() => goChapter(prevChapter)}
              className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white disabled:opacity-30 hover:bg-white/20"
              title="Previous Chapter"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <select
              value={chapterId || ''}
              onChange={(e) => {
                const target = chapters.find((c) => c.id === e.target.value);
                if (target) goChapter(target);
              }}
              aria-label="Select chapter"
              className="max-w-[96px] sm:max-w-[180px] truncate rounded-full bg-white/10 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-white focus:outline-none"
            >
              {orderedChapters.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#121622] text-white">
                  Ch. {c.chapter} ({c.sourceName})
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!nextChapter}
              onClick={() => goChapter(nextChapter)}
              className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white disabled:opacity-30 hover:bg-white/20"
              title="Next Chapter"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Right Reader Quick Controls */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => setDrawerOpen((d) => !d)}
              className="flex h-8 w-8 sm:w-auto items-center justify-center gap-1.5 rounded-full bg-[var(--mp-accent)] sm:px-3 text-xs font-bold text-white"
              aria-label="Reader settings"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reader</span>
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              title="Fullscreen (F)"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              title="Global Settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Reader Tuning Drawer */}
        {drawerOpen && (
          <div className="mx-auto mt-2 max-w-md rounded-3xl liquid-glass-strong p-4 text-xs shadow-2xl">
            <div className="space-y-3.5">
              {/* Reading Mode */}
              <div>
                <div className="mb-1.5 font-bold uppercase tracking-wider text-slate-400 text-[10px]">
                  Reading Mode
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['strip', 'Long Strip', ScrollText],
                      ['single', 'Single Page', FileText],
                      ['double', '2-Page Spread', Columns2],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMode(id)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl py-2 font-semibold transition ${
                        mode === id
                          ? 'bg-[var(--mp-accent)] text-white'
                          : 'bg-white/10 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" /> {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Direction & Image Quality */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRtl((v) => !v)}
                  className="rounded-xl bg-white/10 py-2 font-semibold text-white hover:bg-white/15"
                >
                  Direction: {rtl ? 'RTL (Manga)' : 'LTR (Standard)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextQ = quality === 'dataSaver' ? 'data' : 'dataSaver';
                    setQuality(nextQ);
                    showToast(
                      nextQ === 'data' ? 'Switched to Original HD scans' : 'Switched to Fast Load'
                    );
                  }}
                  className="rounded-xl bg-white/10 py-2 font-semibold text-white hover:bg-white/15"
                >
                  Quality: {quality === 'data' ? 'Original HD' : 'Fast Load'}
                </button>
              </div>

              {/* Max Width Slider */}
              <label className="block">
                <div className="mb-1 flex justify-between text-slate-300">
                  <span>Page Width</span>
                  <span>{maxWidth}px</span>
                </div>
                <input
                  type="range"
                  min={480}
                  max={1280}
                  step={20}
                  value={maxWidth}
                  onChange={(e) => setMaxWidth(Number(e.target.value))}
                  className="w-full accent-[var(--mp-accent)]"
                />
              </label>

              {/* Brightness Slider */}
              <label className="block">
                <div className="mb-1 flex justify-between text-slate-300">
                  <span>Night Eye-Care Brightness</span>
                  <span>{brightness}%</span>
                </div>
                <input
                  type="range"
                  min={55}
                  max={115}
                  step={5}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-[var(--mp-accent)]"
                />
              </label>
            </div>
          </div>
        )}
      </header>

      {/* Main Reader Canvas */}
      <div
        className="mx-auto min-h-screen pt-20 pb-24 flex flex-col items-center justify-center"
        onClick={(e) => {
          if (mode === 'strip') {
            setHudVisible((v) => !v);
            return;
          }
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left;
          if (x < rect.width * 0.32) stepPage(rtl ? 1 : -1);
          else if (x > rect.width * 0.68) stepPage(rtl ? -1 : 1);
          else setHudVisible((v) => !v);
        }}
      >
        {loading ? (
          <div className="flex flex-col items-center gap-3 py-32 text-sm text-slate-300">
            <Sparkles className="h-8 w-8 animate-spin text-[var(--mp-accent)]" />
            <span>Loading pages from {sourceName || 'mirror'}...</span>
          </div>
        ) : pages.length === 0 ? (
          <div className="mx-4 max-w-md rounded-3xl liquid-glass p-8 text-center">
            <h2 className="text-lg font-bold text-white">Chapter pages unavailable</h2>
            <p className="mt-2 text-xs text-slate-300">
              Tried {sourceName || 'primary'} and available mirrors for this chapter. Switch to
              another mirror or retry below.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {chapters
                .filter(
                  (c) =>
                    c.id !== chapterId &&
                    currentChapter &&
                    Math.abs(c.chapterNum - currentChapter.chapterNum) < 0.01
                )
                .map((alt) => (
                  <button
                    key={alt.id}
                    type="button"
                    onClick={() => goChapter(alt)}
                    className="rounded-full bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
                  >
                    Try {alt.sourceName}
                  </button>
                ))}
              <Link
                to={`/series/${encodeURIComponent(seriesId || '')}`}
                className="rounded-full bg-[var(--mp-accent)] px-5 py-2 text-xs font-bold text-white"
              >
                Return to Series
              </Link>
            </div>
          </div>
        ) : (
          <div
            style={{
              maxWidth: mode === 'double' ? Math.min(1400, maxWidth * 1.5) : maxWidth,
              filter: `brightness(${brightness}%)`,
            }}
            className={`w-full ${
              mode === 'double'
                ? 'grid grid-cols-1 sm:grid-cols-2 gap-1 px-2 items-center'
                : 'flex flex-col items-center'
            }`}
          >
            {displayedPages.map((p) => (
              <img
                key={p.index}
                data-page-idx={p.index}
                src={p.url}
                alt={`Page ${p.index + 1}`}
                loading={p.index < 5 ? 'eager' : 'lazy'}
                decoding="async"
                className={`select-none ${
                  mode === 'strip'
                    ? 'w-full h-auto block'
                    : 'max-h-[88vh] w-auto max-w-full mx-auto object-contain rounded-lg shadow-2xl'
                }`}
              />
            ))}
          </div>
        )}

        {/* End of Chapter Next Banner */}
        {!loading && pages.length > 0 && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="mt-10 mx-4 flex w-full max-w-xl flex-col items-center gap-3 rounded-3xl liquid-glass p-6 text-center"
          >
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Finished Chapter {currentChapter?.chapter}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {prevChapter && (
                <button
                  type="button"
                  onClick={() => goChapter(prevChapter)}
                  className="rounded-full liquid-glass-pill px-5 py-2.5 text-xs font-bold text-white hover:bg-white/10"
                >
                  ← Ch. {prevChapter.chapter}
                </button>
              )}
              {nextChapter ? (
                <button
                  type="button"
                  onClick={() => goChapter(nextChapter)}
                  className="rounded-full bg-[var(--mp-accent)] px-7 py-2.5 text-sm font-bold text-white shadow-lg shadow-[var(--mp-accent)]/30 hover:brightness-110"
                >
                  Next: Ch. {nextChapter.chapter} →
                </button>
              ) : (
                <Link
                  to={`/series/${encodeURIComponent(seriesId || '')}`}
                  className="rounded-full bg-[var(--mp-accent)] px-6 py-2.5 text-xs font-bold text-white"
                >
                  All Caught Up · Back to Series
                </Link>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Page Scrubber (Mobile thumb Prev/Next + Page progress) */}
      <footer
        className={`fixed inset-x-0 bottom-0 z-40 px-2.5 pb-2.5 sm:px-4 sm:pb-3 transition-transform duration-300 ${
          hudVisible ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="mx-auto flex max-w-xl items-center gap-2 sm:gap-3 rounded-full liquid-glass-strong px-3 sm:px-4 py-1.5 sm:py-2">
          <button
            type="button"
            disabled={!prevChapter}
            onClick={() => goChapter(prevChapter)}
            className="flex sm:hidden h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white disabled:opacity-30"
            aria-label="Previous Chapter"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          {mode !== 'strip' && pages.length > 0 ? (
            <>
              <span className="shrink-0 text-xs font-bold text-white">
                {currentPage + 1} / {pages.length}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(0, pages.length - 1)}
                value={currentPage}
                onChange={(e) => setCurrentPage(Number(e.target.value))}
                className="flex-1 min-w-0 accent-[var(--mp-accent)]"
              />
            </>
          ) : (
            <span className="flex-1 truncate text-center text-[11px] sm:text-xs text-slate-300">
              <span className="sm:hidden">Page {currentPage + 1}/{Math.max(1, pages.length)} · Tap HUD</span>
              <span className="hidden sm:inline">
                {pages.length} pages · Tap anywhere to toggle HUD · Keys: ←/→ Flip · F Fullscreen
              </span>
            </span>
          )}

          <button
            type="button"
            disabled={!nextChapter}
            onClick={() => goChapter(nextChapter)}
            className="flex sm:hidden h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white disabled:opacity-30"
            aria-label="Next Chapter"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setHudVisible(false)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-300 hover:text-white"
            title="Hide HUD (H)"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
        </div>
      </footer>
    </div>
  );
};
