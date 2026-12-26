import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookMarked, Compass, Home, Settings, Wand2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

export const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const { setSettingsOpen, bookmarks } = useApp();
  const bookmarkCount = Object.keys(bookmarks).length;

  const isHome = location.pathname === '/';
  const isBrowse = location.pathname === '/browse';
  const isSuggester = location.pathname === '/suggester';
  const isLibrary = location.pathname === '/library';

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--mp-border)] liquid-glass-strong pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="grid grid-cols-5 h-15 items-center px-1">
        <Link
          to="/"
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition active:scale-95 ${
            isHome ? 'text-[var(--mp-accent)]' : 'text-[var(--mp-text-muted)]'
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Home</span>
        </Link>

        <Link
          to="/browse"
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition active:scale-95 ${
            isBrowse ? 'text-[var(--mp-accent)]' : 'text-[var(--mp-text-muted)]'
          }`}
        >
          <Compass className="h-5 w-5" />
          <span>Browse</span>
        </Link>

        <Link
          to="/suggester"
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition active:scale-95 ${
            isSuggester ? 'text-[var(--mp-accent)]' : 'text-[var(--mp-text-muted)]'
          }`}
        >
          <Wand2 className="h-5 w-5" />
          <span>Suggester</span>
        </Link>

        <Link
          to="/library"
          className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition active:scale-95 ${
            isLibrary ? 'text-[var(--mp-accent)]' : 'text-[var(--mp-text-muted)]'
          }`}
        >
          <div className="relative">
            <BookMarked className="h-5 w-5" />
            {bookmarkCount > 0 && (
              <span className="absolute -right-2 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[var(--mp-accent)] px-1 text-[9px] font-bold text-white">
                {bookmarkCount}
              </span>
            )}
          </div>
          <span>Library</span>
        </Link>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[var(--mp-text-muted)] active:scale-95"
        >
          <Settings className="h-5 w-5" />
          <span>Settings</span>
        </button>
      </div>
    </nav>
  );
};
