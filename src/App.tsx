import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { Activity, Compass, Sparkles, Wand2 } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Header } from './components/Header.tsx';
import { MangaLogo } from './components/MangaLogo.tsx';
import { MobileBottomNav } from './components/MobileBottomNav.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { CrawlerModal } from './components/CrawlerModal.tsx';
import { HomePage } from './pages/HomePage.tsx';

const BrowsePage = lazy(() =>
  import('./pages/BrowsePage.tsx').then((m) => ({ default: m.BrowsePage }))
);
const SeriesPage = lazy(() =>
  import('./pages/SeriesPage.tsx').then((m) => ({ default: m.SeriesPage }))
);
const ReaderPage = lazy(() =>
  import('./pages/ReaderPage.tsx').then((m) => ({ default: m.ReaderPage }))
);
const LibraryPage = lazy(() =>
  import('./pages/LibraryPage.tsx').then((m) => ({ default: m.LibraryPage }))
);
const SuggesterPage = lazy(() =>
  import('./pages/SuggesterPage.tsx').then((m) => ({ default: m.SuggesterPage }))
);

const RouteFallback: React.FC = () => (
  <div className="mx-auto flex max-w-[1440px] items-center justify-center py-24 text-sm text-[var(--mp-text-muted)]">
    <Sparkles className="mr-2 h-5 w-5 animate-spin text-[var(--mp-accent)]" />
    Loading...
  </div>
);

const AppShell: React.FC = () => {
  const location = useLocation();
  const { toast, crawlerStatus, setCrawlerOpen, setSettingsOpen } = useApp();
  const isReader = location.pathname.startsWith('/read/');

  return (
    <div className="relative min-h-screen flex flex-col">
      {!isReader && (
        <div className="mp-ambient-bg" aria-hidden="true">
          <div
            className="mp-ambient-orb -top-24 -left-24 h-96 w-96"
            style={{ background: 'var(--mp-orb-1)' }}
          />
          <div
            className="mp-ambient-orb top-1/4 -right-24 h-[28rem] w-[28rem]"
            style={{ background: 'var(--mp-orb-2)', animationDelay: '-7s' }}
          />
          <div
            className="mp-ambient-orb bottom-0 left-1/3 h-80 w-80"
            style={{ background: 'var(--mp-orb-3)', animationDelay: '-13s' }}
          />
        </div>
      )}

      {!isReader && <Header />}

      <div className={`relative z-10 flex-1 ${!isReader ? 'pb-20 md:pb-0' : ''}`}>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/browse" element={<BrowsePage />} />
            <Route path="/suggester" element={<SuggesterPage />} />
            <Route path="/series/:id" element={<SeriesPage />} />
            <Route path="/read/:seriesId/:chapterId" element={<ReaderPage />} />
            <Route path="/library" element={<LibraryPage />} />
          </Routes>
        </Suspense>
      </div>

      {!isReader && (
        <footer className="relative z-10 mt-14 border-t border-[var(--mp-border)] liquid-glass">
          <div className="mx-auto flex max-w-[1440px] flex-col items-center px-4 py-8 text-center sm:px-6">
            {/* Brand */}
            <Link to="/" className="inline-flex items-center gap-2.5 group">
              <MangaLogo size={32} />
              <span className="text-lg font-extrabold tracking-tight">
                <span className="text-[var(--mp-text)]">manga</span>
                <span className="text-[var(--mp-accent)]">pulse</span>
              </span>
            </Link>

            {/* Centered Navigation Links */}
            <nav
              aria-label="Footer navigation"
              className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs sm:text-sm font-medium text-[var(--mp-text-muted)]"
            >
              <Link to="/" className="transition hover:text-[var(--mp-text)]">
                Home
              </Link>
              <Link to="/browse" className="transition hover:text-[var(--mp-text)]">
                Browse Library
              </Link>
              <Link to="/suggester" className="transition hover:text-[var(--mp-text)]">
                Next Suggester
              </Link>
              <Link to="/library" className="transition hover:text-[var(--mp-text)]">
                My Bookmarks
              </Link>
              <button
                type="button"
                onClick={() => setCrawlerOpen(true)}
                className="transition hover:text-[var(--mp-text)]"
              >
                Crawler Status
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="transition hover:text-[var(--mp-text)]"
              >
                Settings
              </button>
            </nav>

            {/* Centered Action Pills (Inspired by Asura Footer) */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Link
                to="/suggester"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--mp-accent)] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-[var(--mp-accent)]/25 transition hover:brightness-110 active:scale-95"
              >
                <Wand2 className="h-3.5 w-3.5" /> Next Manga Suggester
              </Link>
              <Link
                to="/browse"
                className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-pill px-4 py-2 text-xs font-bold text-[var(--mp-text)] transition hover:border-[var(--mp-accent)]/60"
              >
                <Compass className="h-3.5 w-3.5 text-[var(--mp-accent)]" />
                {(crawlerStatus?.englishReadyCount || crawlerStatus?.totalSeries || 0).toLocaleString()}+
                English Titles
              </Link>
              <button
                type="button"
                onClick={() => setCrawlerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl liquid-glass-pill px-4 py-2 text-xs font-bold text-emerald-400 transition hover:border-emerald-400/50"
              >
                <Activity className="h-3.5 w-3.5" /> Autopilot Live
              </button>
            </div>

            {/* Bottom Copyright Line */}
            <div className="mt-6 w-full border-t border-[var(--mp-border)] pt-5 text-xs text-[var(--mp-text-dim)]">
              © 2026 MangaPulse · Liquid Glass Multi-Site English Manga Reader. All rights reserved.
            </div>
          </div>
        </footer>
      )}

      {!isReader && <MobileBottomNav />}

      <SettingsModal />
      <CrawlerModal />

      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-full liquid-glass-strong px-5 py-2.5 text-xs font-bold text-[var(--mp-text)] shadow-2xl border border-[var(--mp-accent)]/40">
          {toast}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </BrowserRouter>
  );
}
