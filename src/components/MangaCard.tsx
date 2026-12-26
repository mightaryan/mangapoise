import React from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Layers, Star } from 'lucide-react';
import type { UnifiedSeries } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { formatRelativeTime } from '../lib/time.ts';

interface Props {
  series: UnifiedSeries;
  compact?: boolean;
}

export const StarRatingRow: React.FC<{ rating: number }> = ({ rating }) => {
  const filledStars = Math.max(1, Math.min(5, Math.round((rating / 10) * 5)));
  return (
    <div className="mt-1 flex items-center gap-1.5">
      <div className="flex items-center gap-0.5" aria-label={`Rated ${rating.toFixed(1)} out of 10`}>
        {[1, 2, 3, 4, 5].map((idx) => (
          <Star
            key={idx}
            className={`h-3 w-3 ${
              idx <= filledStars
                ? 'fill-amber-400 text-amber-400'
                : 'fill-white/10 text-white/20'
            }`}
          />
        ))}
      </div>
      <span className="text-[11px] font-bold text-[var(--mp-text-muted)]">
        {rating.toFixed(1)}
      </span>
    </div>
  );
};

export const MangaCard: React.FC<Props> = ({ series }) => {
  const { bookmarks, history } = useApp();
  const isBookmarked = Boolean(bookmarks[series.id]);
  const progress = history[series.id];

  return (
    <Link to={`/series/${series.id}`} className="group block focus:outline-none">
      <div className="liquid-glass-card overflow-hidden rounded-xl aspect-[2/3]">
        <img
          src={series.coverUrl}
          alt={series.title}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="mp-card-sheen" />

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

        <div className="absolute left-2 top-2 flex items-center gap-1.5">
          <span className="rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md border border-white/15">
            {series.type}
          </span>
        </div>

        <div className="absolute right-2 top-2 flex items-center gap-1">
          {series.sources.length > 1 && (
            <span
              title={`Crawled from ${series.sources.map((s) => s.sourceName).join(', ')}`}
              className="flex items-center gap-0.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100 border border-white/15"
            >
              <Layers className="h-2.5 w-2.5" />
              {series.sources.length}
            </span>
          )}
          {isBookmarked && (
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--mp-accent)] text-white shadow">
              <Bookmark className="h-3 w-3 fill-current" />
            </span>
          )}
        </div>

        {progress && (
          <div className="absolute bottom-2 left-2 right-2">
            <span className="inline-flex items-center rounded-md bg-[var(--mp-accent)]/90 px-2 py-0.5 text-[10px] font-bold text-white shadow backdrop-blur-md">
              Continue Ch.{progress.chapter}
            </span>
          </div>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
        <span className="truncate font-semibold text-[var(--mp-accent)]">
          {series.latestChapter || 'Ch.1+'}
        </span>
        <span className="shrink-0 text-[11px] text-[var(--mp-text-muted)]">
          {formatRelativeTime(series.latestUpdatedAt)}
        </span>
      </div>

      <h3 className="mt-0.5 line-clamp-2 text-[13px] font-bold leading-snug text-[var(--mp-text)] transition-colors group-hover:text-[var(--mp-accent)]">
        {series.title}
      </h3>

      <StarRatingRow rating={series.rating} />
    </Link>
  );
};

export const MangaCardSkeleton: React.FC = () => (
  <div>
    <div className="aspect-[2/3] w-full rounded-xl mp-skeleton border border-[var(--mp-border)]" />
    <div className="mt-2 flex justify-between">
      <div className="h-3 w-14 rounded mp-skeleton" />
      <div className="h-3 w-16 rounded mp-skeleton" />
    </div>
    <div className="mt-1.5 h-4 w-4/5 rounded mp-skeleton" />
    <div className="mt-1.5 h-3 w-20 rounded mp-skeleton" />
  </div>
);
