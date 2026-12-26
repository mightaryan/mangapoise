import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  BookMarked,
  Compass,
  Flame,
  Home,
  Menu,
  Search,
  Settings,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { UnifiedSeries } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { MangaLogo } from './MangaLogo.tsx';

export const Header: React.FC = () => {
  const { setSettingsOpen, setCrawlerOpen, crawlerStatus, bookmarks } = useApp();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UnifiedSeries[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/browse?q=${encodeURIComponent(clean)}&live=true&limit=8`);
        const json = await res.json();
        setResults((json.items || []).slice(0, 7));
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDropdownOpen(false);
    setMobileSearchOpen(false);
    navigate(query.trim() ? `/browse?q=${encodeURIComponent(query.trim())}` : '/browse');
  };

  const bookmarkCount = Object.keys(bookmarks).length;
  const catalogCount = crawlerStatus?.englishReadyCount || crawlerStatus?.totalSeries || 0;

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--mp-border)] liquid-glass-strong">
      <div className="mx-auto flex h-14 sm:h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-6">
        {/* Manga-themed Brand */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 group focus:outline-none"
          aria-label="MangaPulse Home"
        >
          <span className="transition-transform group-hover:scale-105">
            <MangaLogo size={32} />
          </span>
          <span className="text-[17px] sm:text-[20px] font-extrabold tracking-tight">
            <span className="text-[var(--mp-text)]">manga</span>
            <span className="text-[var(--mp-accent)]">pulse</span>
          </span>
        </Link>

        {/* Centered Pill Search Bar + Inline Browse */}
        <div ref={searchRef} className="relative hidden flex-1 max-w-xl md:block min-w-0">
          <form
            onSubmit={handleSubmit}
            className="flex items-center rounded-full liquid-glass-pill pl-4 pr-1.5 py-1 transition-all focus-within:border-[var(--mp-accent)]/70 focus-within:ring-2 focus-within:ring-[var(--mp-accent)]/20"
          >
            <Search className="mr-2.5 h-4 w-4 shrink-0 text-[var(--mp-text-muted)]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Search 2,000+ English manga, manhwa & manhua..."
              className="w-full min-w-0 bg-transparent text-sm text-[var(--mp-text)] placeholder-[var(--mp-text-muted)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setResults([]);
                }}
                className="mr-1 rounded-full p-1 text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <Link
              to="/browse"
              className="ml-1 shrink-0 rounded-full bg-white/10 px-3.5 py-1 text-xs font-semibold text-[var(--mp-text)] transition hover:bg-white/20"
            >
              Browse
            </Link>
          </form>

          {dropdownOpen && query.trim().length >= 2 && (
            <div className="absolute left-0 right-0 top-full mt-2 overflow-hidden rounded-2xl liquid-glass-strong p-2 shadow-2xl">
              {searching && (
                <div className="flex items-center gap-2 px-3 py-4 text-xs text-[var(--mp-text-muted)]">
                  <Sparkles className="h-4 w-4 animate-spin text-[var(--mp-accent)]" />
                  Searching across all 7 manga sites...
                </div>
              )}
              {!searching && results.length === 0 && (
                <div className="px-3 py-4 text-center text-xs text-[var(--mp-text-muted)]">
                  No results found for "{query}". Press Enter to run deep search.
                </div>
              )}
              {!searching &&
                results.map((item) => (
                  <Link
                    key={item.id}
                    to={`/series/${item.id}`}
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-[var(--mp-surface-hover)]"
                  >
                    <img
                      src={item.coverUrl}
                      alt={item.title}
                      className="h-14 w-10 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-[var(--mp-text)]">
                        {item.title}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--mp-text-muted)]">
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold">
                          {item.type}
                        </span>
                        <span>★ {item.rating.toFixed(1)}</span>
                        {item.latestChapter && (
                          <span className="text-[var(--mp-accent)]">{item.latestChapter}</span>
                        )}
                        <span className="truncate opacity-75">
                          {item.sources.map((s) => s.sourceName).join(' · ')}
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              {!searching && results.length > 0 && (
                <button
                  type="button"
                  onClick={handleSubmit}
                  className="mt-1 w-full rounded-xl bg-[var(--mp-accent-soft)] py-2 text-xs font-semibold text-[var(--mp-accent)] transition hover:opacity-90"
                >
                  View all results for "{query}" →
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Mobile Search Toggle */}
          <button
            type="button"
            onClick={() => setMobileSearchOpen((o) => !o)}
            className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text-muted)] hover:text-[var(--mp-text)] md:hidden"
            aria-label="Search"
          >
            {mobileSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
          </button>

          {/* Next Manga Suggester Icon Button (hidden on <420px where it sits in bottom nav; shown sm+ or 420px+) */}
          <Link
            to="/suggester"
            title="Next Manga Suggester"
            aria-label="Next Manga Suggester"
            className="hidden min-[420px]:flex h-8 sm:h-9 items-center gap-1.5 rounded-full liquid-glass-pill px-2 sm:px-3 text-xs font-bold text-[var(--mp-accent)] transition hover:border-[var(--mp-accent)]/70 hover:bg-[var(--mp-accent-soft)]"
          >
            <Wand2 className="h-4 w-4" />
            <span className="hidden xl:inline">Suggest</span>
          </Link>

          {/* Autopilot Live Pulse Pill (compact dot on ultra-narrow screens, count badge on 375px+) */}
          <button
            type="button"
            onClick={() => setCrawlerOpen(true)}
            className="flex h-8 sm:h-9 items-center gap-1.5 rounded-full liquid-glass-pill px-2.5 sm:px-3 text-xs font-semibold text-[var(--mp-text)] transition hover:border-[var(--mp-accent)]/60"
            title="Autopilot Multi-Site Crawler Status"
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span
                className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  crawlerStatus?.isRunning
                    ? 'animate-ping bg-sky-400'
                    : crawlerStatus?.autopilotEnabled
                      ? 'animate-ping bg-emerald-400'
                      : 'bg-amber-400'
                }`}
              />
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  crawlerStatus?.isRunning
                    ? 'bg-sky-400'
                    : crawlerStatus?.autopilotEnabled
                      ? 'bg-emerald-400'
                      : 'bg-amber-400'
                }`}
              />
            </span>
            <span className="hidden lg:inline">
              {crawlerStatus?.isRunning ? 'Crawling' : 'Autopilot'}
            </span>
            {catalogCount > 0 && (
              <span className="hidden min-[360px]:inline rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-[var(--mp-text)]">
                {catalogCount.toLocaleString()}
              </span>
            )}
          </button>

          {/* Hamburger Menu */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text)] transition hover:bg-[var(--mp-surface-hover)]"
              aria-label="Menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl liquid-glass-strong p-2 shadow-2xl">
                <Link
                  to="/"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium hover:bg-[var(--mp-surface-hover)]"
                >
                  <Home className="h-4 w-4 text-[var(--mp-accent)]" /> Home
                </Link>
                <Link
                  to="/suggester"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium hover:bg-[var(--mp-surface-hover)]"
                >
                  <Wand2 className="h-4 w-4 text-violet-400" /> Next Manga Suggester
                </Link>
                <Link
                  to="/browse"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium hover:bg-[var(--mp-surface-hover)]"
                >
                  <Compass className="h-4 w-4 text-[var(--mp-accent)]" /> Browse 2,000+ English
                </Link>
                <Link
                  to="/browse?sort=latest"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium hover:bg-[var(--mp-surface-hover)]"
                >
                  <Flame className="h-4 w-4 text-orange-400" /> Latest Updates
                </Link>
                <Link
                  to="/library"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium hover:bg-[var(--mp-surface-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <BookMarked className="h-4 w-4 text-emerald-400" /> Library & History
                  </span>
                  {bookmarkCount > 0 && (
                    <span className="rounded-full bg-[var(--mp-accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--mp-accent)]">
                      {bookmarkCount}
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setCrawlerOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-[var(--mp-surface-hover)]"
                >
                  <Activity className="h-4 w-4 text-sky-400" /> Autopilot Crawler
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setSettingsOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-[var(--mp-surface-hover)] sm:hidden"
                >
                  <Settings className="h-4 w-4 text-[var(--mp-text-muted)]" /> Settings & Themes
                </button>
                <div className="my-1.5 border-t border-[var(--mp-border)]" />
                <div className="grid grid-cols-2 gap-1 px-1 pb-1">
                  {(['Manga', 'Manhwa', 'Manhua', 'Other'] as const).map((t) => (
                    <Link
                      key={t}
                      to={`/browse?type=${t}`}
                      onClick={() => setMenuOpen(false)}
                      className="rounded-lg bg-white/5 px-2.5 py-1.5 text-center text-xs font-semibold text-[var(--mp-text-muted)] transition hover:bg-[var(--mp-accent-soft)] hover:text-[var(--mp-accent)]"
                    >
                      {t}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Settings Gear (sm+ in header; also pinned in Mobile Bottom Nav & Menu on small phones) */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full liquid-glass-pill text-[var(--mp-text)] transition hover:bg-[var(--mp-surface-hover)]"
            aria-label="Settings"
          >
            <Settings className="h-4 w-4" />
          </button>

          {/* Direct Library CTA */}
          <Link
            to="/library"
            className="hidden sm:flex items-center gap-1.5 rounded-full bg-[var(--mp-accent)] px-4 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-md shadow-[var(--mp-accent)]/25 transition hover:brightness-110 active:scale-[0.98]"
          >
            <BookMarked className="h-3.5 w-3.5" />
            <span>Library</span>
            {bookmarkCount > 0 && (
              <span className="rounded-full bg-black/25 px-1.5 py-0.2 text-[10px] font-bold">
                {bookmarkCount}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* Expandable Mobile App Search Bar */}
      {mobileSearchOpen && (
        <div className="border-t border-[var(--mp-border)] px-3 py-2.5 md:hidden">
          <form
            onSubmit={handleSubmit}
            className="flex items-center rounded-full liquid-glass-pill pl-3.5 pr-1.5 py-1.5"
          >
            <Search className="mr-2 h-4 w-4 text-[var(--mp-text-muted)]" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search English manga, manhwa..."
              className="w-full min-w-0 bg-transparent text-sm text-[var(--mp-text)] placeholder-[var(--mp-text-muted)] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-full bg-[var(--mp-accent)] px-3.5 py-1 text-xs font-bold text-white"
            >
              Go
            </button>
          </form>
        </div>
      )}
    </header>
  );
};
