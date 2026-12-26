import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookMarked,
  BookOpen,
  Clock,
  Layers,
  ListPlus,
  Trash2,
  X,
} from 'lucide-react';
import type { CollectionItem, UnifiedSeries } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { formatRelativeTime } from '../lib/time.ts';
import { MangaCard } from '../components/MangaCard.tsx';

type LibraryTab = 'all' | 'history' | 'bookmarks' | 'queue' | 'collections';

export const LibraryPage: React.FC = () => {
  const {
    bookmarks,
    toggleBookmark,
    readingQueue,
    toggleQueue,
    history,
    removeHistoryItem,
    clearHistory,
  } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<LibraryTab>('all');
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [activeCollection, setActiveCollection] = useState<{
    collection: CollectionItem;
    items: UnifiedSeries[];
  } | null>(null);
  const [loadingCollection, setLoadingCollection] = useState(false);

  const selectedColId = searchParams.get('collection');

  useEffect(() => {
    fetch('/api/collections')
      .then((r) => r.json())
      .then((d) => setCollections(d.collections || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedColId) {
      setActiveCollection(null);
      return;
    }
    setTab('collections');
    setLoadingCollection(true);
    fetch(`/api/collections/${encodeURIComponent(selectedColId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.collection) setActiveCollection(d);
      })
      .finally(() => setLoadingCollection(false));
  }, [selectedColId]);

  const historyList = Object.values(history).sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  );
  const bookmarkList = Object.values(bookmarks).sort(
    (a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt)
  );
  const queueList = Object.values(readingQueue).sort(
    (a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt)
  );

  const openCollection = (id: string) => {
    setSearchParams({ collection: id }, { replace: true });
  };

  const closeCollection = () => {
    setSearchParams({}, { replace: true });
    setActiveCollection(null);
  };

  return (
    <main className="mx-auto max-w-[1440px] space-y-6 px-3 py-5 sm:px-6 sm:py-7">
      {/* Library Tabs Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl liquid-glass p-4 sm:p-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--mp-text)]">My Library</h1>
          <p className="text-xs text-[var(--mp-text-muted)]">
            Synced across Browser Cache, Cookies & Local Storage · Zero sign-in required
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `All`],
              ['history', `History (${historyList.length})`],
              ['bookmarks', `Bookmarks (${bookmarkList.length})`],
              ['queue', `Queue (${queueList.length})`],
              ['collections', `Collections (${collections.length})`],
            ] as Array<[LibraryTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                tab === id
                  ? 'bg-[var(--mp-accent)] text-white shadow'
                  : 'bg-white/[0.05] text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Reading History */}
      {(tab === 'all' || tab === 'history') && (
        <section className="rounded-3xl liquid-glass p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg sm:text-xl font-extrabold text-[var(--mp-text)]">
              <Clock className="h-5 w-5 text-[var(--mp-accent)]" /> Continue Reading (
              {historyList.length})
            </h2>
            {historyList.length > 0 && (
              <button
                type="button"
                onClick={clearHistory}
                className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-3 py-1 text-xs font-semibold text-[var(--mp-text-muted)] transition hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear All
              </button>
            )}
          </div>

          {historyList.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-[var(--mp-border)] bg-white/[0.02] p-6 text-center">
              <p className="text-sm text-[var(--mp-text-muted)]">
                No reading history yet. Open any manga chapter and your exact page progress will
                appear here.
              </p>
              <Link
                to="/browse"
                className="mt-3 inline-block rounded-full bg-[var(--mp-accent)] px-5 py-2 text-xs font-bold text-white"
              >
                Discover Manga
              </Link>
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {historyList.map((h) => {
                const total = Math.max(1, h.totalPages);
                const pct = Math.min(100, Math.round(((h.page + 1) / total) * 100));
                return (
                  <div
                    key={h.seriesId}
                    className="group relative flex items-center gap-3.5 rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-3 transition hover:border-[var(--mp-accent)]/60 hover:bg-[var(--mp-surface-hover)]"
                  >
                    <Link to={`/series/${encodeURIComponent(h.seriesId)}`} className="shrink-0">
                      <img
                        src={h.coverUrl}
                        alt={h.title}
                        className="h-22 w-15 rounded-xl object-cover"
                      />
                    </Link>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/series/${encodeURIComponent(h.seriesId)}`}
                          className="truncate text-sm font-bold text-[var(--mp-text)] hover:text-[var(--mp-accent)]"
                        >
                          {h.title}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeHistoryItem(h.seriesId)}
                          className="shrink-0 rounded-full p-1 text-[var(--mp-text-dim)] hover:bg-white/10 hover:text-rose-400"
                          title="Remove from history"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="text-xs font-semibold text-[var(--mp-accent)]">
                        Ch. {h.chapter} · Page {h.page + 1}/{total}
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-[var(--mp-accent)] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between pt-0.5 text-[11px] text-[var(--mp-text-muted)]">
                        <span>{formatRelativeTime(h.updatedAt)}</span>
                        <Link
                          to={`/read/${encodeURIComponent(h.seriesId)}/${encodeURIComponent(h.chapterId)}`}
                          className="inline-flex items-center gap-1 rounded-full bg-[var(--mp-accent-soft)] px-2.5 py-0.5 font-bold text-[var(--mp-accent)] hover:brightness-110"
                        >
                          <BookOpen className="h-3 w-3" /> Resume
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Bookmarks */}
      {(tab === 'all' || tab === 'bookmarks') && (
        <section className="rounded-3xl liquid-glass p-4 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg sm:text-xl font-extrabold text-[var(--mp-text)]">
            <BookMarked className="h-5 w-5 text-emerald-400" /> Bookmarks ({bookmarkList.length})
          </h2>
          {bookmarkList.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-[var(--mp-border)] bg-white/[0.02] p-6 text-center">
              <p className="text-sm text-[var(--mp-text-muted)]">
                No bookmarks yet. Open any manga and tap <strong>Bookmark</strong> to save it here.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {bookmarkList.map((b) => (
                <div key={b.seriesId} className="group relative">
                  <Link to={`/series/${encodeURIComponent(b.seriesId)}`} className="block">
                    <div className="liquid-glass-card overflow-hidden rounded-xl aspect-[2/3]">
                      <img
                        src={b.coverUrl}
                        alt={b.title}
                        className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04] ${
                          b.isAdult ? 'blur-xl scale-110 brightness-[0.65]' : ''
                        }`}
                      />
                      <span className="absolute left-2 top-2 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-semibold text-white">
                        {b.type}
                      </span>
                      {b.isAdult && (
                        <span className="absolute right-2 top-2 rounded-md bg-rose-500/90 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          18+
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--mp-accent)]">
                        {b.latestChapter || 'Saved'}
                      </span>
                      <span className="text-[11px] text-[var(--mp-text-muted)]">
                        {formatRelativeTime(b.addedAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-xs font-bold text-[var(--mp-text)]">
                      {b.title}
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleBookmark(b)}
                    className="mt-1 text-[11px] text-[var(--mp-text-muted)] hover:text-rose-400"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Reading Queue */}
      {(tab === 'all' || tab === 'queue') && (
        <section className="rounded-3xl liquid-glass p-4 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg sm:text-xl font-extrabold text-[var(--mp-text)]">
            <ListPlus className="h-5 w-5 text-violet-400" /> Reading Queue ({queueList.length})
          </h2>
          {queueList.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--mp-text-muted)]">
              Tap the <ListPlus className="inline h-4 w-4 mx-0.5" /> button on any series page to
              queue titles to read later.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {queueList.map((q) => (
                <div key={q.seriesId} className="group relative">
                  <Link to={`/series/${encodeURIComponent(q.seriesId)}`} className="block">
                    <div className="liquid-glass-card overflow-hidden rounded-xl aspect-[2/3]">
                      <img src={q.coverUrl} alt={q.title} className="h-full w-full object-cover" />
                      <span className="absolute left-2 top-2 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-semibold text-white">
                        {q.type}
                      </span>
                    </div>
                    <div className="mt-2 line-clamp-2 text-xs font-bold text-[var(--mp-text)]">
                      {q.title}
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleQueue(q)}
                    className="mt-1 text-[11px] text-[var(--mp-text-muted)] hover:text-rose-400"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Curated Collections */}
      {(tab === 'all' || tab === 'collections') && (
        <section className="rounded-3xl liquid-glass p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg sm:text-xl font-extrabold text-[var(--mp-text)]">
              <Layers className="h-5 w-5 text-sky-400" /> Featured Community Collections
            </h2>
            {activeCollection && (
              <button
                type="button"
                onClick={closeCollection}
                className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[var(--mp-text)] hover:bg-white/20"
              >
                ← All Collections
              </button>
            )}
          </div>

          {activeCollection ? (
            <div className="mt-4 space-y-4">
              <div className="rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-4">
                <div className="text-base font-extrabold text-[var(--mp-text)]">
                  {activeCollection.collection.title}
                </div>
                <div className="mt-1 text-xs text-[var(--mp-text-muted)]">
                  Showing {activeCollection.items.length} of{' '}
                  {activeCollection.collection.totalTitles} curated titles · ♥{' '}
                  {activeCollection.collection.likes} · by {activeCollection.collection.curator}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {activeCollection.items.map((series) => (
                  <MangaCard key={series.id} series={series} />
                ))}
              </div>
            </div>
          ) : loadingCollection ? (
            <div className="mt-4 text-sm text-[var(--mp-text-muted)]">Loading collection...</div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {collections.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => openCollection(col.id)}
                  className="flex items-center gap-4 rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-4 text-left transition hover:border-[var(--mp-accent)]/50 hover:bg-[var(--mp-surface-hover)]"
                >
                  <div className="grid h-20 w-20 shrink-0 grid-cols-2 grid-rows-2 gap-1 overflow-hidden rounded-xl bg-white/5">
                    {col.covers.slice(0, 4).map((cov, idx) => (
                      <img key={idx} src={cov} alt="" className="h-full w-full object-cover" />
                    ))}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[var(--mp-text)]">{col.title}</div>
                    <div className="mt-1 text-xs text-[var(--mp-text-muted)]">
                      {col.totalTitles} titles · ♥ {col.likes} · by {col.curator}
                    </div>
                    <span className="mt-1.5 inline-block text-[11px] font-bold text-[var(--mp-accent)]">
                      Open Collection →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
};
