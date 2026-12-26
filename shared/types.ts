export type MangaType = 'Manga' | 'Manhwa' | 'Manhua' | 'Other';

export type ContentRating = 'Safe' | 'Suggestive' | 'Erotica' | 'Pornographic';

export type SeriesStatus = 'Releasing' | 'Completed' | 'Hiatus' | 'Cancelled';

export type SourceId =
  | 'mangadex'
  | 'weebcentral'
  | 'asurascans'
  | 'mangapill'
  | 'anilist'
  | 'kitsu'
  | 'mangaupdates';

export interface SourceLink {
  source: SourceId;
  sourceName: string;
  externalId: string;
  url: string;
  lastSyncedAt: number;
}

export interface UnifiedSeries {
  id: string;
  slug: string;
  title: string;
  altTitles: string[];
  hasEnglishTitle: boolean;
  hasEnglishChapters: boolean;
  synopsis: string;
  coverUrl: string;
  rawCoverUrl: string;
  bannerUrl?: string;
  type: MangaType;
  year?: number;
  status: SeriesStatus;
  contentRating: ContentRating;
  demographic?: string;
  authors: string[];
  artists: string[];
  genres: string[];
  themes: string[];
  tags: string[];
  rating: number;
  ratingCount: number;
  follows: number;
  rank?: number;
  latestChapter?: string;
  latestChapterNum?: number;
  latestUpdatedAt: string;
  isHot?: boolean;
  isNew?: boolean;
  sources: SourceLink[];
  sourceIds: Partial<Record<SourceId, string>>;
  trackerUrls: Record<string, string>;
}

export interface UnifiedChapter {
  id: string;
  source: SourceId;
  sourceName: string;
  chapter: string;
  chapterNum: number;
  volume?: string;
  title?: string;
  lang: string;
  langName: string;
  scanlationGroup?: string;
  publishedAt: string;
  externalUrl?: string;
  pagesCount?: number;
}

export interface ChapterPage {
  index: number;
  url: string;
  rawUrl: string;
  width?: number;
  height?: number;
}

export interface ChapterPagesResponse {
  chapterId: string;
  source: SourceId;
  sourceName: string;
  pages: ChapterPage[];
}

export interface SourceHealth {
  id: SourceId;
  name: string;
  description: string;
  status: 'healthy' | 'crawling' | 'degraded';
  latencyMs: number;
  itemCount: number;
  lastSuccessAt: string | null;
  lastError?: string;
}

export interface CrawlerLogEntry {
  id: string;
  time: string;
  source: SourceId | 'system';
  message: string;
  count?: number;
}

export interface CrawlerStatus {
  isRunning: boolean;
  autopilotEnabled: boolean;
  intervalSeconds: number;
  lastCycleAt: string | null;
  nextCycleAt: string | null;
  cycleCount: number;
  totalSeries: number;
  englishReadyCount: number;
  totalChaptersIndexed: number;
  sources: Record<SourceId, SourceHealth>;
  recentLogs: CrawlerLogEntry[];
}

export interface CollectionItem {
  id: string;
  title: string;
  curator: string;
  seriesIds: string[];
  covers: string[];
  totalTitles: number;
  likes: number;
  views: number;
}

export interface HomeFeedResponse {
  popularToday: UnifiedSeries[];
  popularWeek: UnifiedSeries[];
  popularMonth: UnifiedSeries[];
  newFollowsToday: UnifiedSeries[];
  newFollowsWeek: UnifiedSeries[];
  newFollowsMonth: UnifiedSeries[];
  recommended: UnifiedSeries[];
  latestHot: UnifiedSeries[];
  latestNew: UnifiedSeries[];
  stats: {
    totalSeries: number;
    englishReadyCount: number;
    sourcesActive: number;
    lastUpdatedAt: string | null;
  };
}

export interface SuggestionRequest {
  genres?: string[];
  types?: MangaType[];
  pacing?: 'any' | 'short' | 'medium' | 'long';
  status?: 'any' | 'Releasing' | 'Completed';
  popularityMode?: 'trending' | 'balanced' | 'hidden_gem';
  minRating?: number;
  seedSeriesIds?: string[];
  excludeIds?: string[];
  ratings?: string[];
  limit?: number;
}

export interface SuggestionMatch {
  series: UnifiedSeries;
  matchScore: number;
  reasons: string[];
}

