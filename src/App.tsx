import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Header } from './components/Header.tsx';
import { MangaLogo } from './components/MangaLogo.tsx';
import { MobileBottomNav } from './components/MobileBottomNav.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { Snowfall } from './components/Snowfall.tsx';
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
const LegalPage = lazy(() =>
  import('./pages/LegalPage.tsx').then((m) => ({ default: m.LegalPage }))
);

const RouteFallback: React.FC = () => (
  <div className="mx-auto flex max-w-[1440px] items-center justify-center py-24 text-sm text-[var(--mp-text-muted)]">
    <Sparkles className="mr-2 h-5 w-5 animate-spin text-[var(--mp-accent)]" />
    Loading...
  </div>
);

const AppShell: React.FC = () => {
  const location = useLocation();
  const { toast, setSettingsOpen } = useApp();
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

      {!isReader && <Snowfall />}
      {!isReader && <Header />}

      <div className="relative z-10 flex-1">
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/browse" element={<BrowsePage />} />
            <Route path="/suggester" element={<SuggesterPage />} />
            <Route path="/series/:id" element={<SeriesPage />} />
            <Route path="/read/:seriesId/:chapterId" element={<ReaderPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/terms" element={<LegalPage page="terms" />} />
            <Route path="/privacy" element={<LegalPage page="privacy" />} />
            <Route path="/dmca" element={<LegalPage page="dmca" />} />
            <Route path="/contact" element={<LegalPage page="contact" />} />
          </Routes>
        </Suspense>
      </div>

      {!isReader && (
        <footer className="relative z-10 mt-6 border-t border-[var(--mp-border)] liquid-glass">
          <div className="mx-auto max-w-[1440px] space-y-1.5 px-3 pt-2.5 pb-20 text-center sm:px-6 md:py-3">
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 sm:justify-between">
              <Link to="/" className="inline-flex items-center gap-2">
                <MangaLogo size={20} />
                <span className="text-sm font-extrabold tracking-tight">
                  <span className="text-[var(--mp-text)]">manga</span>
                  <span className="text-[var(--mp-accent)]">poise</span>
                </span>
                <span className="hidden text-[11px] font-medium text-[var(--mp-text-dim)] sm:inline">
                  · only for manga fans
                </span>
              </Link>

              <nav
                aria-label="Footer navigation"
                className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-[11px] font-medium text-[var(--mp-text-muted)]"
              >
                <Link to="/" className="transition hover:text-[var(--mp-text)]">
                  Home
                </Link>
                <Link to="/browse" className="transition hover:text-[var(--mp-text)]">
                  Browse
                </Link>
                <Link to="/suggester" className="transition hover:text-[var(--mp-text)]">
                  Suggester
                </Link>
                <Link to="/library" className="transition hover:text-[var(--mp-text)]">
                  Library
                </Link>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="transition hover:text-[var(--mp-text)]"
                >
                  Settings
                </button>
                <Link to="/terms" className="transition hover:text-[var(--mp-text)]">
                  Terms
                </Link>
                <Link to="/privacy" className="transition hover:text-[var(--mp-text)]">
                  Privacy
                </Link>
                <Link to="/dmca" className="transition hover:text-[var(--mp-text)]">
                  DMCA
                </Link>
                <Link to="/contact" className="transition hover:text-[var(--mp-text)]">
                  Contact
                </Link>
              </nav>

              <span className="text-[11px] text-[var(--mp-text-dim)]">© 2026 MangaPoise</span>
            </div>

            <p className="border-t border-[var(--mp-border)]/50 pt-1.5 text-[10px] leading-snug text-[var(--mp-text-dim)]">
              Test Project Disclaimer: MangaPoise is strictly a non-commercial technical test site
              evaluating an automated crawler &amp; autopilot engine. It hosts no copyrighted files
              and does not promote piracy.
            </p>
          </div>
        </footer>
      )}

      {!isReader && <MobileBottomNav />}

      <SettingsModal />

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
