import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { EventEmitter } from 'node:events';
import type {
  ChapterPage,
  CollectionItem,
  CrawlerLogEntry,
  CrawlerStatus,
  HomeFeedResponse,
  MangaType,
  SourceHealth,
  SourceId,
  SuggestionMatch,
  SuggestionRequest,
  UnifiedChapter,
  UnifiedSeries,
} from '../shared/types.ts';
import {
  crawlMangaDexFeed,
  crawlMangaDexLatestChapters,
  fetchMangaDexChapters,
  fetchMangaDexPages,
  searchMangaDex,
} from './sources/mangadex.ts';
import { crawlAniList } from './sources/anilist.ts';
import {
  crawlWeebCentralCatalogPage,
  crawlWeebCentralUpdates,
  fetchWeebCentralDetailsAndChapters,
  fetchWeebCentralPages,
  searchWeebCentral,
} from './sources/weebcentral.ts';
import { crawlAsuraScansPage } from './sources/asurascans.ts';
import {
  crawlMangaPillLatest,
  fetchMangaPillChapters,
  fetchMangaPillPages,
  searchMangaPill,
} from './sources/mangapill.ts';
import { crawlKitsuCatalog, crawlMangaUpdatesReleases } from './sources/mangaupdates_kitsu.ts';
import {
  inferTypeFromCountryOrTags,
  isCleanEnglishTitle,
  normalizeTitleKey,
  proxyImageUrl,
  stripHtmlTags,
} from './utils/normalize.ts';
import { isMainstreamPopularException } from '../shared/erotic.ts';
import { prefetchImageUrls } from './imgProxy.ts';

const IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY
);
let runtimeDir = process.cwd();
try {
  runtimeDir = path.dirname(fileURLToPath(import.meta.url));
} catch {
  // Ignore if unavailable
}
const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const CATALOG_FILE = path.join(DATA_DIR, 'catalog.json');
const CHAPTERS_FILE = path.join(DATA_DIR, 'chapters.json');
const SEED_CANDIDATES = [
  path.resolve(process.cwd(), 'server', 'seed-catalog.json.gz'),
  path.resolve(process.cwd(), 'seed-catalog.json.gz'),
  path.resolve(runtimeDir, 'seed-catalog.json.gz'),
  path.resolve(runtimeDir, 'server', 'seed-catalog.json.gz'),
  path.resolve(runtimeDir, '..', 'server', 'seed-catalog.json.gz'),
];

interface ChapterCacheEntry {
  chapters: UnifiedChapter[];
  fetchedAt: number;
}

interface PageCacheEntry {
  pages: ChapterPage[];
  source: SourceId;
  sourceName: string;
  fetchedAt: number;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export class AutopilotCrawlerEngine extends EventEmitter {
  private catalog = new Map<string, UnifiedSeries>();
  private aliasToId = new Map<string, string>();
  private sourceKeyToId = new Map<string, string>();
  private mdIdToSeriesId = new Map<string, string>();
  private chapterCache = new Map<string, ChapterCacheEntry>();
  private pageCache = new Map<string, PageCacheEntry>();
  private homeFeedCache = new Map<string, { data: HomeFeedResponse; cachedAt: number }>();

  private autopilotEnabled = true;
  private intervalSeconds = 240; // 4-minute continuous autopilot sync
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;
  private isSaving = false;
  private pendingSave = false;
  private lastCycleAt: string | null = null;
  private nextCycleAt: string | null = null;
  private cycleCount = 0;
  private logs: CrawlerLogEntry[] = [];
  private saveTimer: NodeJS.Timeout | null = null;

  private sourcesHealth: Record<SourceId, SourceHealth> = {
    mangadex: {
      id: 'mangadex',
      name: 'MangaDex',
      description: 'English-translated Manga, Manhwa, Manhua & chapters',
      status: 'healthy',
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null,
    },
    weebcentral: {
      id: 'weebcentral',
      name: 'WeebCentral',
      description: 'Popular English series & fast official/scan chapter mirrors',
      status: 'healthy',
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null,
    },
    asurascans: {
      id: 'asurascans',
      name: 'AsuraScans',
      description: 'Top English Manhwa, Action, System & Cultivation hits',
      status: 'healthy',
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null,
    },
    anilist: {
      id: 'anilist',
      name: 'AniList',
      description: 'English official titles, trending rankings & high-res art',
      status: 'healthy',
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null,
    },
    mangapill: {
      id: 'mangapill',
      name: 'MangaPill',
      description: 'Rapid English chapter updates & high-availability page CDN',
      status: 'healthy',
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null,
    },
    mangaupdates: {
      id: 'mangaupdates',
      name: 'MangaUpdates',
      description: 'Live English scanlation release tracker',
      status: 'healthy',
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null,
    },
    kitsu: {
      id: 'kitsu',
      name: 'Kitsu',
      description: 'Catalog enrichment, categories & popularity scores',
      status: 'healthy',
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null,
    },
  };

  constructor() {
    super();
    this.loadFromDisk();
  }

  private addLog(source: SourceId | 'system', message: string, count?: number) {
    const entry: CrawlerLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      time: new Date().toISOString(),
      source,
      message,
      count,
    };
    this.logs.unshift(entry);
    if (this.logs.length > 50) this.logs.length = 50;
    this.emit('status', this.getStatus());
  }

  private loadFromDisk() {
    try {
      let raw: string | null = null;
      let loadedFrom = 'disk';
      if (!IS_SERVERLESS && fs.existsSync(CATALOG_FILE)) {
        raw = fs.readFileSync(CATALOG_FILE, 'utf-8');
      } else {
        const seedPath = SEED_CANDIDATES.find((p) => fs.existsSync(p));
        if (seedPath) {
          raw = zlib.gunzipSync(fs.readFileSync(seedPath)).toString('utf-8');
          loadedFrom = 'starter seed';
        }
      }
      if (raw) {
        const parsed: UnifiedSeries[] = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item.synopsis) item.synopsis = stripHtmlTags(item.synopsis);
            if (
              (item.contentRating === 'Erotica' || item.contentRating === 'Pornographic') &&
              isMainstreamPopularException(item.title)
            ) {
              item.contentRating = 'Suggestive';
            }
            if (item.hasEnglishTitle === undefined) {
              item.hasEnglishTitle = isCleanEnglishTitle(item.title);
            }
            if (item.hasEnglishChapters === undefined) {
              item.hasEnglishChapters = Boolean(
                item.sourceIds?.mangadex ||
                  item.sourceIds?.weebcentral ||
                  item.sourceIds?.mangapill ||
                  item.sourceIds?.asurascans
              );
            }
            this.registerAliases(item);
            this.catalog.set(item.id, item);
          }
          this.recountSources();
          this.addLog(
            'system',
            `Loaded ${this.catalog.size} cached titles from ${loadedFrom}`,
            this.catalog.size
          );
        }
      }
      if (fs.existsSync(CHAPTERS_FILE)) {
        const rawCh = fs.readFileSync(CHAPTERS_FILE, 'utf-8');
        const parsedCh: Record<string, ChapterCacheEntry> = JSON.parse(rawCh);
        if (parsedCh && typeof parsedCh === 'object') {
          for (const [k, v] of Object.entries(parsedCh)) {
            if (v && Array.isArray(v.chapters)) {
              this.chapterCache.set(k, v);
            }
          }
        }
      }
    } catch {
      // Ignore corrupt cache and rebuild live
    }
  }

  private async flushSaveAsync() {
    if (this.isSaving) {
      this.pendingSave = true;
      return;
    }
    this.isSaving = true;
    try {
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
      const list = [...this.catalog.values()].slice(0, 5000);
      const tmpCat = `${CATALOG_FILE}.tmp`;
      await fs.promises.writeFile(tmpCat, JSON.stringify(list));
      await fs.promises.rename(tmpCat, CATALOG_FILE);

      // Persist most recent 300 series chapter lists for instant startup
      const chEntries = [...this.chapterCache.entries()]
        .sort((a, b) => b[1].fetchedAt - a[1].fetchedAt)
        .slice(0, 300);
      const tmpCh = `${CHAPTERS_FILE}.tmp`;
      await fs.promises.writeFile(tmpCh, JSON.stringify(Object.fromEntries(chEntries)));
      await fs.promises.rename(tmpCh, CHAPTERS_FILE);
    } catch {
      // Non-fatal
    } finally {
      this.isSaving = false;
      if (this.pendingSave) {
        this.pendingSave = false;
        this.scheduleSave();
      }
    }
  }

  private scheduleSave() {
    if (IS_SERVERLESS) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      void this.flushSaveAsync();
    }, 3000);
  }

  private toCardSeries(s: UnifiedSeries, includeShortSynopsis = false): UnifiedSeries {
    return {
      id: s.id,
      slug: s.slug,
      title: s.title,
      altTitles: [],
      hasEnglishTitle: s.hasEnglishTitle,
      hasEnglishChapters: s.hasEnglishChapters,
      synopsis: includeShortSynopsis && s.synopsis ? s.synopsis.slice(0, 260) : '',
      coverUrl: s.coverUrl,
      rawCoverUrl: s.rawCoverUrl,
      type: s.type,
      year: s.year,
      status: s.status,
      contentRating: s.contentRating,
      genres: s.genres,
      themes: s.themes,
      tags: s.tags,
      rating: s.rating,
      ratingCount: s.ratingCount,
      follows: s.follows,
      latestChapter: s.latestChapter,
      latestChapterNum: s.latestChapterNum,
      latestUpdatedAt: s.latestUpdatedAt,
      isHot: s.isHot,
      isNew: s.isNew,
      sources: [],
      sourceIds: s.sourceIds,
      trackerUrls: {},
      authors: [],
      artists: [],
    };
  }

  private registerAliases(s: UnifiedSeries) {
    if (s.sourceIds?.mangadex) {
      this.mdIdToSeriesId.set(s.sourceIds.mangadex, s.id);
    }
    for (const [src, extId] of Object.entries(s.sourceIds || {})) {
      if (extId) {
        this.sourceKeyToId.set(`${src}:${extId}`, s.id);
      }
    }
    const keys = [s.title, ...(s.altTitles || [])]
      .map(normalizeTitleKey)
      .filter((k) => k.length >= 2);
    for (const k of keys) {
      if (!this.aliasToId.has(k)) {
        this.aliasToId.set(k, s.id);
      }
    }
  }

  private findCanonicalId(incoming: UnifiedSeries): string | null {
    for (const [src, extId] of Object.entries(incoming.sourceIds || {})) {
      if (extId) {
        const hit = this.sourceKeyToId.get(`${src}:${extId}`);
        if (hit && this.catalog.has(hit)) return hit;
      }
    }
    const candidates = [incoming.title, ...(incoming.altTitles || [])]
      .map(normalizeTitleKey)
      .filter((k) => k.length >= 3);
    for (const k of candidates) {
      const hit = this.aliasToId.get(k);
      if (hit && this.catalog.has(hit)) return hit;
    }
    return null;
  }

  public mergeSeries(incoming: UnifiedSeries): UnifiedSeries {
    this.homeFeedCache.clear();
    if (
      (incoming.contentRating === 'Erotica' || incoming.contentRating === 'Pornographic') &&
      isMainstreamPopularException(incoming.title)
    ) {
      incoming.contentRating = 'Suggestive';
    }
    const existingId = this.findCanonicalId(incoming);
    if (!existingId) {
      this.catalog.set(incoming.id, incoming);
      this.registerAliases(incoming);
      return incoming;
    }

    const ex = this.catalog.get(existingId)!;

    // Strictly prefer genuine non-romaji English titles over romanized ones
    if (!ex.hasEnglishTitle && incoming.hasEnglishTitle) {
      if (!ex.altTitles.includes(ex.title)) ex.altTitles.unshift(ex.title);
      ex.title = incoming.title;
      ex.hasEnglishTitle = true;
    } else if (
      incoming.hasEnglishTitle &&
      incoming.sources[0]?.source === 'anilist' &&
      isCleanEnglishTitle(incoming.title) &&
      ex.title !== incoming.title &&
      ex.altTitles.some((a) => normalizeTitleKey(a) === normalizeTitleKey(incoming.title))
    ) {
      if (!ex.altTitles.includes(ex.title)) ex.altTitles.unshift(ex.title);
      ex.title = incoming.title;
    }

    if (incoming.hasEnglishChapters) {
      ex.hasEnglishChapters = true;
    }

    for (const alt of [incoming.title, ...(incoming.altTitles || [])]) {
      if (alt && alt !== ex.title && !ex.altTitles.includes(alt) && ex.altTitles.length < 16) {
        ex.altTitles.push(alt);
      }
    }

    if (
      incoming.synopsis &&
      incoming.synopsis.length > ex.synopsis.length + 25 &&
      !incoming.synopsis.startsWith('Aggregated') &&
      !incoming.synopsis.startsWith('Indexed') &&
      !incoming.synopsis.startsWith('Synced') &&
      !incoming.synopsis.startsWith('Popular English')
    ) {
      ex.synopsis = incoming.synopsis;
    }

    const incomingSrc = incoming.sources[0]?.source;
    if (
      (incomingSrc === 'anilist' && !ex.sourceIds.anilist) ||
      (incomingSrc === 'asurascans' && !ex.sourceIds.anilist && !ex.sourceIds.mangadex) ||
      (incomingSrc === 'mangadex' && !ex.sourceIds.mangadex && !ex.sourceIds.anilist)
    ) {
      ex.rawCoverUrl = incoming.rawCoverUrl;
      ex.coverUrl = incoming.coverUrl;
    }
    if (incoming.bannerUrl && !ex.bannerUrl) {
      ex.bannerUrl = incoming.bannerUrl;
    }

    if (ex.authors[0] === 'Unknown' && incoming.authors[0] && incoming.authors[0] !== 'Unknown') {
      ex.authors = incoming.authors;
    }
    if (ex.artists[0] === 'Unknown' && incoming.artists[0] && incoming.artists[0] !== 'Unknown') {
      ex.artists = incoming.artists;
    }

    if (!ex.year && incoming.year) ex.year = incoming.year;
    if (!ex.demographic && incoming.demographic) ex.demographic = incoming.demographic;
    if (ex.type === 'Manga' && incoming.type !== 'Manga') ex.type = incoming.type;

    ex.genres = [...new Set([...ex.genres, ...incoming.genres])].slice(0, 14);
    ex.themes = [...new Set([...ex.themes, ...incoming.themes])].slice(0, 14);
    ex.tags = [...new Set([...ex.tags, ...incoming.tags])].slice(0, 32);

    if (incoming.rating > 0) {
      if (incomingSrc === 'anilist' || incomingSrc === 'mangadex' || incomingSrc === 'asurascans') {
        ex.rating = Number(((ex.rating + incoming.rating) / 2).toFixed(2));
      }
      ex.ratingCount = Math.max(ex.ratingCount, incoming.ratingCount);
    }
    ex.follows = Math.max(ex.follows, incoming.follows);

    if (
      incoming.latestChapterNum &&
      (!ex.latestChapterNum || incoming.latestChapterNum >= ex.latestChapterNum)
    ) {
      ex.latestChapterNum = incoming.latestChapterNum;
      ex.latestChapter = incoming.latestChapter || `Ch.${incoming.latestChapterNum}`;
    }

    if (Date.parse(incoming.latestUpdatedAt) > Date.parse(ex.latestUpdatedAt)) {
      ex.latestUpdatedAt = incoming.latestUpdatedAt;
    }
    if (incoming.isHot) ex.isHot = true;
    if (incoming.isNew) ex.isNew = true;
    if (
      (ex.contentRating === 'Erotica' || ex.contentRating === 'Pornographic') &&
      isMainstreamPopularException(ex.title)
    ) {
      ex.contentRating = 'Suggestive';
    }

    for (const sLink of incoming.sources) {
      const idx = ex.sources.findIndex((s) => s.source === sLink.source);
      if (idx >= 0) ex.sources[idx] = sLink;
      else ex.sources.push(sLink);
    }
    ex.sourceIds = { ...ex.sourceIds, ...incoming.sourceIds };
    ex.trackerUrls = { ...ex.trackerUrls, ...incoming.trackerUrls };

    this.registerAliases(ex);
    return ex;
  }

  private recountSources() {
    const counts: Record<SourceId, number> = {
      mangadex: 0,
      weebcentral: 0,
      asurascans: 0,
      anilist: 0,
      mangapill: 0,
      mangaupdates: 0,
      kitsu: 0,
    };
    for (const s of this.catalog.values()) {
      for (const link of s.sources) {
        counts[link.source] = (counts[link.source] || 0) + 1;
      }
    }
    for (const k of Object.keys(counts) as SourceId[]) {
      this.sourcesHealth[k].itemCount = counts[k];
    }
  }

  private warmupTopCovers(limit = 24) {
    const top = this.getAllSeries()
      .filter(
        (s) =>
          s.hasEnglishTitle &&
          s.hasEnglishChapters &&
          s.contentRating !== 'Erotica' &&
          s.contentRating !== 'Pornographic' &&
          Boolean(s.rawCoverUrl)
      )
      .sort((a, b) => b.follows - a.follows)
      .slice(0, limit)
      .map((s) => ({
        url: s.rawCoverUrl,
        source: s.sources[0]?.source,
      }));
    if (top.length > 0) {
      void prefetchImageUrls(top);
    }
  }

  public startAutopilot() {
    if (IS_SERVERLESS) return;
    this.warmupTopCovers(24);
    if (this.catalog.size >= 1500) {
      // Seed or disk cache already provides 2,000+ series immediately; defer background crawl
      setTimeout(() => {
        if (this.autopilotEnabled && !this.isRunning) {
          void this.runCrawlCycle();
        }
      }, 10_000);
    } else {
      void this.runCrawlCycle();
    }
    this.scheduleNextCycle();
  }

  private scheduleNextCycle() {
    if (this.timer) clearInterval(this.timer);
    if (!this.autopilotEnabled) {
      this.nextCycleAt = null;
      return;
    }
    this.nextCycleAt = new Date(Date.now() + this.intervalSeconds * 1000).toISOString();
    this.timer = setInterval(() => {
      if (this.autopilotEnabled && !this.isRunning) {
        void this.runCrawlCycle();
      }
    }, this.intervalSeconds * 1000);
  }

  public configureAutopilot(opts: { enabled?: boolean; intervalSeconds?: number }) {
    if (typeof opts.enabled === 'boolean') this.autopilotEnabled = opts.enabled;
    if (typeof opts.intervalSeconds === 'number' && opts.intervalSeconds >= 30) {
      this.intervalSeconds = Math.min(3600, opts.intervalSeconds);
    }
    this.scheduleNextCycle();
    this.addLog(
      'system',
      `Autopilot ${this.autopilotEnabled ? 'enabled' : 'paused'} (every ${this.intervalSeconds}s)`
    );
    return this.getStatus();
  }

  private async trackSource<T>(
    sourceId: SourceId,
    label: string,
    fn: () => Promise<T>
  ): Promise<T | null> {
    this.sourcesHealth[sourceId].status = 'crawling';
    const start = Date.now();
    try {
      const res = await fn();
      this.sourcesHealth[sourceId].latencyMs = Date.now() - start;
      this.sourcesHealth[sourceId].status = 'healthy';
      this.sourcesHealth[sourceId].lastSuccessAt = new Date().toISOString();
      this.sourcesHealth[sourceId].lastError = undefined;
      return res;
    } catch (err: any) {
      this.sourcesHealth[sourceId].latencyMs = Date.now() - start;
      this.sourcesHealth[sourceId].status = 'degraded';
      this.sourcesHealth[sourceId].lastError = err?.message || 'Fetch error';
      this.addLog(sourceId, `${label} note: ${this.sourcesHealth[sourceId].lastError}`);
      return null;
    }
  }

  private applyMangaDexChapterUpdates(
    updates: Array<{ mangaId: string; chapterLabel: string; chapterNum: number; readableAt: string }>
  ) {
    for (const u of updates) {
      const sid = this.mdIdToSeriesId.get(u.mangaId);
      if (!sid) continue;
      const s = this.catalog.get(sid);
      if (!s) continue;
      s.hasEnglishChapters = true;
      if (u.chapterNum >= (s.latestChapterNum || 0)) {
        s.latestChapterNum = u.chapterNum;
        s.latestChapter = u.chapterLabel;
      }
      if (Date.parse(u.readableAt) > Date.parse(s.latestUpdatedAt)) {
        s.latestUpdatedAt = u.readableAt;
      }
      s.isHot = true;
    }
  }

  private async preCrawlChaptersForTopSeries(limit = 45) {
    // Background chapter sync for popular English titles lacking exact chapter numbers
    const candidates = this.getAllSeries()
      .filter(
        (s) =>
          s.hasEnglishTitle &&
          s.hasEnglishChapters &&
          !this.chapterCache.has(s.id) &&
          (s.sourceIds.weebcentral || s.sourceIds.mangadex || s.sourceIds.mangapill)
      )
      .sort((a, b) => b.follows - a.follows)
      .slice(0, limit);

    let syncedCount = 0;
    const chunkSize = 4;
    for (let i = 0; i < candidates.length; i += chunkSize) {
      const batch = candidates.slice(i, i + chunkSize);
      await Promise.allSettled(
        batch.map(async (s) => {
          const res = await this.getSeriesDetailsAndChapters(s.id, false, false);
          if (res?.chapters.length) syncedCount += res.chapters.length;
        })
      );
      await sleep(180);
    }
    if (syncedCount > 0) {
      this.addLog(
        'system',
        `Chapter pre-crawler cached ${syncedCount} English episodes for instant reading`,
        syncedCount
      );
      this.scheduleSave();
    }
  }

  public async runCrawlCycle(): Promise<CrawlerStatus> {
    if (this.isRunning) return this.getStatus();
    this.isRunning = true;
    this.cycleCount += 1;
    this.addLog('system', `Autopilot cycle #${this.cycleCount} started (targeting 2000+ English titles)`);

    try {
      // WAVE 1: Fast launch batch (<3s) across all 7 sites
      await Promise.allSettled([
        this.trackSource('mangadex', 'MangaDex', async () => {
          const [pop, hot, manhwa, chFeed] = await Promise.all([
            crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 0 }),
            crawlMangaDexFeed({ order: 'latestUploadedChapter', limit: 100, offset: 0 }),
            crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 0, originalLanguage: ['ko'] }),
            crawlMangaDexLatestChapters(0),
          ]);
          [...pop, ...hot, ...manhwa].forEach((s) => this.mergeSeries(s));
          this.applyMangaDexChapterUpdates(chFeed);
          this.addLog('mangadex', `Wave 1 synced ${pop.length + hot.length + manhwa.length} English titles`);
        }),

        this.trackSource('weebcentral', 'WeebCentral', async () => {
          const [pop1, pop2, upd1] = await Promise.all([
            crawlWeebCentralCatalogPage({ offset: 0, limit: 32 }),
            crawlWeebCentralCatalogPage({ offset: 32, limit: 32 }),
            crawlWeebCentralUpdates(1),
          ]);
          [...pop1, ...pop2, ...upd1].forEach((s) => this.mergeSeries(s));
          this.addLog('weebcentral', `Wave 1 indexed ${pop1.length + pop2.length + upd1.length} English series`);
        }),

        this.trackSource('asurascans', 'AsuraScans', async () => {
          const [p1, p2] = await Promise.all([
            crawlAsuraScansPage(1),
            crawlAsuraScansPage(2),
          ]);
          const all = [...p1.series, ...p2.series];
          all.forEach((s) => this.mergeSeries(s));
          this.addLog('asurascans', `Wave 1 synced ${all.length} top English Manhwa/Manhua`);
        }),

        this.trackSource('anilist', 'AniList', async () => {
          const [tr, pop, kr] = await Promise.all([
            crawlAniList({ page: 1, perPage: 50, sort: ['TRENDING_DESC'] }),
            crawlAniList({ page: 1, perPage: 50, sort: ['POPULARITY_DESC'] }),
            crawlAniList({ page: 1, perPage: 50, sort: ['POPULARITY_DESC'], country: 'KR' }),
          ]);
          [...tr, ...pop, ...kr].forEach((s) => this.mergeSeries(s));
        }),

        this.trackSource('mangapill', 'MangaPill', async () => {
          const list = await crawlMangaPillLatest();
          list.forEach((s) => this.mergeSeries(s));
        }),

        this.trackSource('mangaupdates', 'MangaUpdates', async () => {
          const releases = await crawlMangaUpdatesReleases(1);
          for (const rel of releases) {
            const key = normalizeTitleKey(rel.title);
            const hitId = this.aliasToId.get(key);
            if (hitId && this.catalog.has(hitId)) {
              const ex = this.catalog.get(hitId)!;
              ex.isHot = true;
              if (rel.chapterNum > (ex.latestChapterNum || 0)) {
                ex.latestChapterNum = rel.chapterNum;
                ex.latestChapter = rel.chapterLabel;
              }
              if (Date.parse(rel.releasedAt) > Date.parse(ex.latestUpdatedAt)) {
                ex.latestUpdatedAt = rel.releasedAt;
              }
              ex.sourceIds.mangaupdates = rel.seriesId;
              ex.trackerUrls.MangaUpdates = rel.url;
              if (!ex.sources.some((s) => s.source === 'mangaupdates')) {
                ex.sources.push({
                  source: 'mangaupdates',
                  sourceName: 'MangaUpdates',
                  externalId: rel.seriesId,
                  url: rel.url,
                  lastSyncedAt: Date.now(),
                });
              }
            }
          }
        }),

        this.trackSource('kitsu', 'Kitsu', async () => {
          const kitsuList = await crawlKitsuCatalog(0);
          kitsuList.forEach((s) => this.mergeSeries(s));
        }),
      ]);

      this.recountSources();
      this.emit('status', this.getStatus());

      // Start chapter pre-crawler on top popular titles concurrently so Home shows Ch.XXX fast
      const wave3Promise = this.preCrawlChaptersForTopSeries(40);

      // WAVE 2: Parallel Deep Crawl across all 7 sites to hit 2,000+ English Manga, Manhwa & Manhua
      const targetReached = this.getEnglishCatalogCount() >= 2400 && this.cycleCount > 1;
      if (!targetReached) {
        this.addLog('system', 'Wave 2 deep-crawling 2,000+ Manga, Manhwa & Manhua in parallel...');

        await Promise.allSettled([
          // 2A. MangaDex deep pagination (Manga + Manhwa + Manhua + Latest + Rating)
          this.trackSource('mangadex', 'MangaDex Deep', async () => {
            const jobs = [
              () => crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 100, withStats: true }),
              () => crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 200, withStats: true }),
              () => crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 300, withStats: false }),
              () => crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 400, withStats: false }),
              () => crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 500, withStats: false }),
              () => crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 600, withStats: false }),
              () => crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 100, originalLanguage: ['ko'], withStats: true }),
              () => crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 200, originalLanguage: ['ko'], withStats: false }),
              () => crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 300, originalLanguage: ['ko'], withStats: false }),
              () => crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 0, originalLanguage: ['zh', 'zh-hk'], withStats: true }),
              () => crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 100, originalLanguage: ['zh', 'zh-hk'], withStats: false }),
              () => crawlMangaDexFeed({ order: 'followedCount', limit: 100, offset: 200, originalLanguage: ['zh', 'zh-hk'], withStats: false }),
              () => crawlMangaDexFeed({ order: 'latestUploadedChapter', limit: 100, offset: 100, withStats: false }),
              () => crawlMangaDexFeed({ order: 'latestUploadedChapter', limit: 100, offset: 200, withStats: false }),
              () => crawlMangaDexFeed({ order: 'rating', limit: 100, offset: 0, withStats: true }),
            ];

            let added = 0;
            for (let i = 0; i < jobs.length; i += 3) {
              const chunk = await Promise.allSettled(jobs.slice(i, i + 3).map((fn) => fn()));
              for (const r of chunk) {
                if (r.status === 'fulfilled') {
                  r.value.forEach((s) => this.mergeSeries(s));
                  added += r.value.length;
                }
              }
              const chBatch = await crawlMangaDexLatestChapters(100 + i * 33).catch(() => []);
              this.applyMangaDexChapterUpdates(chBatch);
              this.recountSources();
              this.emit('status', this.getStatus());
              await sleep(180);
            }
            this.addLog('mangadex', `Deep crawl processed ${added} English Manga/Manhwa/Manhua`, added);
          }),

          // 2B. WeebCentral deep pagination (~1,100+ popular English Manga/Manhwa/Manhua)
          this.trackSource('weebcentral', 'WeebCentral Deep', async () => {
            const offsets: number[] = [];
            for (let off = 64; off <= 1120; off += 32) offsets.push(off);

            let count = 0;
            for (let i = 0; i < offsets.length; i += 4) {
              const batch = offsets.slice(i, i + 4);
              const res = await Promise.allSettled(
                batch.map((off) => crawlWeebCentralCatalogPage({ offset: off, limit: 32 }))
              );
              for (const r of res) {
                if (r.status === 'fulfilled') {
                  r.value.forEach((s) => this.mergeSeries(s));
                  count += r.value.length;
                }
              }
              this.recountSources();
              this.emit('status', this.getStatus());
              await sleep(120);
            }

            const extraRes = await Promise.allSettled([
              crawlWeebCentralCatalogPage({ offset: 0, limit: 32, includedType: 'Manhwa' }),
              crawlWeebCentralCatalogPage({ offset: 32, limit: 32, includedType: 'Manhwa' }),
              crawlWeebCentralCatalogPage({ offset: 64, limit: 32, includedType: 'Manhwa' }),
              crawlWeebCentralCatalogPage({ offset: 96, limit: 32, includedType: 'Manhwa' }),
              crawlWeebCentralCatalogPage({ offset: 0, limit: 32, includedType: 'Manhua' }),
              crawlWeebCentralCatalogPage({ offset: 32, limit: 32, includedType: 'Manhua' }),
              crawlWeebCentralCatalogPage({ offset: 64, limit: 32, includedType: 'Manhua' }),
              crawlWeebCentralUpdates(2),
              crawlWeebCentralUpdates(3),
              crawlWeebCentralUpdates(4),
            ]);
            for (const r of extraRes) {
              if (r.status === 'fulfilled') {
                r.value.forEach((s) => this.mergeSeries(s));
                count += r.value.length;
              }
            }
            this.addLog('weebcentral', `Deep crawl indexed ${count} English series & chapters`, count);
          }),

          // 2C. AsuraScans pages 3..14 (all popular Manhwa & Manhua)
          this.trackSource('asurascans', 'AsuraScans Deep', async () => {
            let total = 0;
            const pages = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
            for (let i = 0; i < pages.length; i += 3) {
              const chunk = await Promise.allSettled(
                pages.slice(i, i + 3).map((p) => crawlAsuraScansPage(p))
              );
              for (const r of chunk) {
                if (r.status === 'fulfilled') {
                  r.value.series.forEach((s) => this.mergeSeries(s));
                  total += r.value.series.length;
                }
              }
              await sleep(140);
            }
            this.addLog('asurascans', `Deep crawl indexed ${total} Manhwa/Manhua titles`, total);
          }),

          // 2D. AniList & Kitsu enrichment pages
          this.trackSource('anilist', 'AniList Deep', async () => {
            const jobs = [
              crawlAniList({ page: 2, perPage: 50, sort: ['POPULARITY_DESC'] }),
              crawlAniList({ page: 3, perPage: 50, sort: ['POPULARITY_DESC'] }),
              crawlAniList({ page: 4, perPage: 50, sort: ['POPULARITY_DESC'] }),
              crawlAniList({ page: 1, perPage: 50, sort: ['SCORE_DESC'] }),
              crawlAniList({ page: 2, perPage: 50, sort: ['POPULARITY_DESC'], country: 'KR' }),
              crawlAniList({ page: 1, perPage: 50, sort: ['POPULARITY_DESC'], country: 'CN' }),
            ];
            const res = await Promise.allSettled(jobs);
            let count = 0;
            for (const r of res) {
              if (r.status === 'fulfilled') {
                r.value.forEach((s) => this.mergeSeries(s));
                count += r.value.length;
              }
            }
            this.addLog('anilist', `Enriched ${count} titles with English names & art`, count);
          }),

          this.trackSource('kitsu', 'Kitsu Deep', async () => {
            const res = await Promise.allSettled([
              crawlKitsuCatalog(20),
              crawlKitsuCatalog(40),
              crawlKitsuCatalog(60),
            ]);
            for (const r of res) {
              if (r.status === 'fulfilled') r.value.forEach((s) => this.mergeSeries(s));
            }
          }),
        ]);
      }

      await wave3Promise;
    } finally {
      this.isRunning = false;
      this.emit('status', this.getStatus());
    }

    return this.getStatus();
  }

  public getEnglishCatalogCount(): number {
    let n = 0;
    for (const s of this.catalog.values()) {
      if (s.hasEnglishTitle && s.hasEnglishChapters) n += 1;
    }
    return n;
  }

  public getStatus(): CrawlerStatus {
    let totalChaptersIndexed = 0;
    for (const c of this.chapterCache.values()) {
      totalChaptersIndexed += c.chapters.length;
    }
    return {
      isRunning: this.isRunning,
      autopilotEnabled: this.autopilotEnabled,
      intervalSeconds: this.intervalSeconds,
      lastCycleAt: this.lastCycleAt,
      nextCycleAt: this.nextCycleAt,
      cycleCount: this.cycleCount,
      totalSeries: this.catalog.size,
      englishReadyCount: this.getEnglishCatalogCount(),
      totalChaptersIndexed,
      sources: { ...this.sourcesHealth },
      recentLogs: [...this.logs],
    };
  }

  public getAllSeries(): UnifiedSeries[] {
    return [...this.catalog.values()];
  }

  public getSeriesById(id: string): UnifiedSeries | undefined {
    const direct = this.catalog.get(id);
    if (direct) return direct;
    // Fallback: resolve legacy or slug-only IDs (e.g., na-honjaman-level-up-1byqz1 -> solo-leveling-...)
    const withoutHash = id.replace(/-[a-z0-9]{4,8}$/i, '');
    const norm = normalizeTitleKey(withoutHash.replace(/-/g, ' '));
    const aliasHit = this.aliasToId.get(norm);
    if (aliasHit && this.catalog.has(aliasHit)) {
      return this.catalog.get(aliasHit);
    }
    const normFull = normalizeTitleKey(id.replace(/-/g, ' '));
    const aliasFull = this.aliasToId.get(normFull);
    if (aliasFull && this.catalog.has(aliasFull)) {
      return this.catalog.get(aliasFull);
    }
    return undefined;
  }

  public getHomeFeed(filters?: {
    ratings?: string[];
    types?: string[];
    excludedGenres?: string[];
    excludedThemes?: string[];
    excludedDemographics?: string[];
  }): HomeFeedResponse {
    const cacheKey = JSON.stringify({
      r: (filters?.ratings || []).slice().sort(),
      t: (filters?.types || []).slice().sort(),
      g: (filters?.excludedGenres || []).slice().sort(),
      th: (filters?.excludedThemes || []).slice().sort(),
      d: (filters?.excludedDemographics || []).slice().sort(),
    });
    const hit = this.homeFeedCache.get(cacheKey);
    if (hit && Date.now() - hit.cachedAt < 15_000 && this.catalog.size > 0) {
      return hit.data;
    }

    const allowedRatings = new Set(
      filters?.ratings?.length ? filters.ratings : ['Safe', 'Suggestive', 'Erotica', 'Pornographic']
    );
    const allowedTypes = new Set(
      filters?.types?.length ? filters.types : ['Manga', 'Manhwa', 'Manhua', 'Other']
    );
    const exGenres = new Set((filters?.excludedGenres || []).map((g) => g.toLowerCase()));
    const exThemes = new Set((filters?.excludedThemes || []).map((t) => t.toLowerCase()));
    const exDemos = new Set((filters?.excludedDemographics || []).map((d) => d.toLowerCase()));

    // STRICT HOME POLICY: English title + English chapters available!
    const filtered = this.getAllSeries().filter((s) => {
      if (!s.hasEnglishTitle || !s.hasEnglishChapters) return false;
      if (!allowedRatings.has(s.contentRating)) return false;
      if (!allowedTypes.has(s.type)) return false;
      if (s.demographic && exDemos.has(s.demographic.toLowerCase())) return false;
      if (s.genres.some((g) => exGenres.has(g.toLowerCase()))) return false;
      if (s.themes.some((t) => exThemes.has(t.toLowerCase()))) return false;
      return true;
    });

    // Prefer series that have real latestChapter numbers & readable mirrors
    const hasChBonus = (s: UnifiedSeries) => (s.latestChapterNum && s.latestChapterNum > 0 ? 15000 : 0);

    const popularSorted = [...filtered].sort((a, b) => {
      const scoreA = a.follows + a.sources.length * 6000 + hasChBonus(a) + (a.isHot ? 4000 : 0);
      const scoreB = b.follows + b.sources.length * 6000 + hasChBonus(b) + (b.isHot ? 4000 : 0);
      return scoreB - scoreA;
    });

    const popularToday = popularSorted.slice(0, 24).map((s) => this.toCardSeries(s));
    const popularWeek = [...filtered]
      .sort(
        (a, b) =>
          b.follows * 0.7 + b.rating * 4000 + hasChBonus(b) -
          (a.follows * 0.7 + a.rating * 4000 + hasChBonus(a))
      )
      .slice(0, 24)
      .map((s) => this.toCardSeries(s));
    const popularMonth = [...filtered]
      .sort((a, b) => b.sources.length * 8000 + b.follows - (a.sources.length * 8000 + a.follows))
      .slice(0, 24)
      .map((s) => this.toCardSeries(s));

    const newestPool = [...filtered]
      .filter((s) => (s.year || 2020) >= 2020)
      .sort((a, b) => {
        const scoreA = (a.year || 2020) * 1000 + a.follows + hasChBonus(a);
        const scoreB = (b.year || 2020) * 1000 + b.follows + hasChBonus(b);
        return scoreB - scoreA;
      });
    const newFollowsToday = newestPool.slice(0, 24).map((s) => this.toCardSeries(s));
    const newFollowsWeek = (
      newestPool.slice(6, 30).length ? newestPool.slice(6, 30) : newestPool.slice(0, 24)
    ).map((s) => this.toCardSeries(s));
    const newFollowsMonth = (
      newestPool.slice(12, 36).length ? newestPool.slice(12, 36) : newestPool.slice(0, 24)
    ).map((s) => this.toCardSeries(s));

    const recommended = [...filtered]
      .sort(
        (a, b) =>
          b.rating * 100 + b.sources.length * 40 + (b.latestChapterNum ? 80 : 0) -
          (a.rating * 100 + a.sources.length * 40 + (a.latestChapterNum ? 80 : 0))
      )
      .slice(0, 24)
      .map((s) => this.toCardSeries(s));

    const latestHot = [...filtered]
      .filter((s) => s.latestChapter || s.isHot)
      .sort((a, b) => {
        const aScore = (a.latestChapterNum ? 1e12 : 0) + Date.parse(a.latestUpdatedAt);
        const bScore = (b.latestChapterNum ? 1e12 : 0) + Date.parse(b.latestUpdatedAt);
        return bScore - aScore;
      })
      .slice(0, 36)
      .map((s) => this.toCardSeries(s));

    const latestNew = [...filtered]
      .sort((a, b) => {
        const scoreA = (a.isNew ? 1e12 : 0) + Date.parse(a.latestUpdatedAt);
        const scoreB = (b.isNew ? 1e12 : 0) + Date.parse(b.latestUpdatedAt);
        return scoreB - scoreA;
      })
      .slice(0, 36)
      .map((s) => this.toCardSeries(s));

    const healthyCount = Object.values(this.sourcesHealth).filter((s) => s.status !== 'degraded').length;

    const result: HomeFeedResponse = {
      popularToday,
      popularWeek,
      popularMonth,
      newFollowsToday,
      newFollowsWeek,
      newFollowsMonth,
      recommended,
      latestHot,
      latestNew,
      stats: {
        totalSeries: this.catalog.size,
        englishReadyCount: this.getEnglishCatalogCount(),
        sourcesActive: healthyCount,
        lastUpdatedAt: this.lastCycleAt,
      },
    };
    if (popularToday.length > 0) {
      this.homeFeedCache.set(cacheKey, { data: result, cachedAt: Date.now() });
    }
    return result;
  }

  private filterBrowseCatalog(params: {
    q?: string;
    type?: string;
    genre?: string;
    source?: string;
    status?: string;
    sort?: string;
    ratings?: string[];
    types?: string[];
  }): UnifiedSeries[] {
    const qLower = (params.q || '').trim().toLowerCase();
    const allowedRatings = new Set(
      params.ratings?.length ? params.ratings : ['Safe', 'Suggestive', 'Erotica', 'Pornographic']
    );
    const allowedTypes = new Set(
      params.types?.length ? params.types : ['Manga', 'Manhwa', 'Manhua', 'Other']
    );

    const list = this.getAllSeries().filter((s) => {
      if (!qLower && (!s.hasEnglishChapters || !s.hasEnglishTitle)) return false;
      if (qLower && !s.hasEnglishChapters) return false;

      if (!allowedRatings.has(s.contentRating)) return false;
      if (!allowedTypes.has(s.type)) return false;
      if (params.type && params.type !== 'All' && s.type !== params.type) return false;
      if (params.status && params.status !== 'All' && s.status !== params.status) return false;
      if (params.source && params.source !== 'All' && !s.sourceIds[params.source as SourceId]) return false;
      if (
        params.genre &&
        params.genre !== 'All' &&
        !s.genres.some((g) => g.toLowerCase() === params.genre!.toLowerCase()) &&
        !s.themes.some((t) => t.toLowerCase() === params.genre!.toLowerCase())
      ) {
        return false;
      }
      if (qLower) {
        const hay = `${s.title} ${s.altTitles.join(' ')} ${s.genres.join(' ')} ${s.authors.join(' ')}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });

    const sort = params.sort || 'popular';
    list.sort((a, b) => {
      if (qLower) {
        const aExact = a.title.toLowerCase().startsWith(qLower) ? 1 : 0;
        const bExact = b.title.toLowerCase().startsWith(qLower) ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
      }
      if (a.hasEnglishTitle !== b.hasEnglishTitle) return a.hasEnglishTitle ? -1 : 1;
      if (sort === 'latest') return Date.parse(b.latestUpdatedAt) - Date.parse(a.latestUpdatedAt);
      if (sort === 'rating') return b.rating - a.rating;
      if (sort === 'newest') return (b.year || 0) - (a.year || 0);
      return b.follows - a.follows;
    });
    return list;
  }

  public async liveSearchAndFilter(params: {
    q?: string;
    type?: string;
    genre?: string;
    source?: string;
    status?: string;
    sort?: string;
    page?: number;
    limit?: number;
    ratings?: string[];
    types?: string[];
    live?: boolean;
  }): Promise<{ items: UnifiedSeries[]; total: number; page: number; totalPages: number }> {
    const q = (params.q || '').trim();
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(60, Math.max(12, params.limit || 36));

    let list = this.filterBrowseCatalog(params);

    if (q && params.live !== false) {
      const fetchLive = async () => {
        const [mdRes, wcRes, mpRes, alRes] = await Promise.allSettled([
          searchMangaDex(q, 18),
          searchWeebCentral(q),
          searchMangaPill(q),
          crawlAniList({ search: q, sort: ['POPULARITY_DESC'], perPage: 16 }),
        ]);
        const merged: UnifiedSeries[] = [];
        for (const r of [mdRes, wcRes, mpRes, alRes]) {
          if (r.status === 'fulfilled') {
            for (const item of r.value) {
              merged.push(this.mergeSeries(item));
            }
          }
        }
        if (merged.length) this.scheduleSave();
      };

      if (list.length >= 8) {
        // Already have instant local hits: serve immediately while refreshing live sources in background
        void fetchLive();
      } else {
        await Promise.race([fetchLive(), sleep(3000)]);
        list = this.filterBrowseCatalog(params);
      }
    }

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    return {
      items: list.slice(offset, offset + limit).map((s) => this.toCardSeries(s)),
      total,
      page,
      totalPages,
    };
  }

  private async discoverSeriesMirrors(series: UnifiedSeries) {
    const missingSources: Array<'mangadex' | 'weebcentral' | 'mangapill'> = [];
    if (!series.sourceIds.mangadex) missingSources.push('mangadex');
    if (!series.sourceIds.weebcentral) missingSources.push('weebcentral');
    if (!series.sourceIds.mangapill) missingSources.push('mangapill');
    if (missingSources.length === 0) return;

    const latinAlts = series.altTitles.filter(
      (t) => /[a-zA-Z]{3}/.test(t) && normalizeTitleKey(t) !== normalizeTitleKey(series.title)
    );
    const queries = [...new Set([series.title, latinAlts[0]].filter(Boolean))] as string[];
    const discoveryTasks: Promise<UnifiedSeries[]>[] = [];
    for (const q of queries) {
      if (missingSources.includes('mangadex')) discoveryTasks.push(searchMangaDex(q, 4).catch(() => []));
      if (missingSources.includes('weebcentral')) discoveryTasks.push(searchWeebCentral(q).catch(() => []));
      if (missingSources.includes('mangapill')) discoveryTasks.push(searchMangaPill(q).catch(() => []));
    }

    const results = await Promise.race([
      Promise.all(discoveryTasks),
      sleep(3200).then(() => [] as UnifiedSeries[][]),
    ]);
    const targetKey = normalizeTitleKey(series.title);
    const altKeys = new Set([targetKey, ...series.altTitles.map(normalizeTitleKey)]);
    const seriesIsNovel = /\bnovel\b/i.test(series.title);

    for (const list of results) {
      for (const cand of list) {
        if (!seriesIsNovel && /\bnovel\b/i.test(cand.title)) continue;
        const candKeys = [cand.title, ...cand.altTitles].map(normalizeTitleKey);
        if (candKeys.some((ck) => altKeys.has(ck))) {
          this.mergeSeries({ ...cand, id: series.id });
          break;
        }
      }
    }
  }

  public async getSeriesDetailsAndChapters(
    seriesId: string,
    forceRefresh = false,
    withDiscovery = true
  ): Promise<{
    series: UnifiedSeries;
    chapters: UnifiedChapter[];
    recommended: UnifiedSeries[];
    collections: CollectionItem[];
  } | null> {
    const series = this.getSeriesById(seriesId);
    if (!series) return null;

    if (forceRefresh) {
      this.chapterCache.delete(series.id);
    }

    const hasReadableSource = Boolean(
      series.sourceIds.mangadex || series.sourceIds.weebcentral || series.sourceIds.mangapill
    );

    // Only block on discovery before chapter fetch when zero readable mirrors exist
    if (withDiscovery && !this.chapterCache.has(series.id) && !hasReadableSource) {
      await this.discoverSeriesMirrors(series);
    }

    const fetchChaptersFromKnownSources = async () => {
      const tasks: Promise<UnifiedChapter[]>[] = [];
      if (series.sourceIds.weebcentral) {
        tasks.push(
          fetchWeebCentralDetailsAndChapters(series.sourceIds.weebcentral)
            .then((d) => {
              if (d.synopsis && series.synopsis.length < 80) series.synopsis = d.synopsis;
              if (d.genres?.length) series.genres = [...new Set([...series.genres, ...d.genres])];
              if (d.authors?.length && series.authors[0] === 'Unknown') series.authors = d.authors;
              if (d.year && !series.year) series.year = d.year;
              if (d.type) series.type = d.type;
              return d.chapters;
            })
            .catch(() => [])
        );
      }
      if (series.sourceIds.mangadex) {
        tasks.push(fetchMangaDexChapters(series.sourceIds.mangadex).catch(() => []));
      }
      if (series.sourceIds.mangapill) {
        tasks.push(
          fetchMangaPillChapters(series.sourceIds.mangapill)
            .then((d) => {
              if (d.synopsis && series.synopsis.length < 80) series.synopsis = d.synopsis;
              if (d.genres?.length) series.genres = [...new Set([...series.genres, ...d.genres])];
              if (d.year && !series.year) series.year = d.year;
              return d.chapters;
            })
            .catch(() => [])
        );
      }

      const settled = await Promise.all(tasks);
      return settled
        .flat()
        .filter((c) => c.lang === 'en')
        .sort((a, b) => {
          if (b.chapterNum !== a.chapterNum) return b.chapterNum - a.chapterNum;
          return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
        });
    };

    const cached = this.chapterCache.get(series.id);
    let chapters: UnifiedChapter[] = [];

    if (cached && Date.now() - cached.fetchedAt < 1000 * 60 * 15) {
      chapters = cached.chapters;
    } else {
      chapters = await fetchChaptersFromKnownSources();

      // If known mirrors returned zero chapters, run mirror discovery once and retry
      if (chapters.length === 0 && withDiscovery) {
        await this.discoverSeriesMirrors(series);
        chapters = await fetchChaptersFromKnownSources();
      }

      if (chapters.length) {
        const top = chapters[0];
        series.hasEnglishChapters = true;
        if (top.chapterNum >= (series.latestChapterNum || 0)) {
          series.latestChapter = `Ch.${top.chapter}`;
          series.latestChapterNum = top.chapterNum;
        }
        this.chapterCache.set(series.id, { chapters, fetchedAt: Date.now() });
        this.scheduleSave();
      }
    }

    const genreSet = new Set(series.genres.map((g) => g.toLowerCase()));
    const recommended = this.getAllSeries()
      .filter((other) => other.id !== series.id && other.hasEnglishTitle && other.hasEnglishChapters)
      .map((other) => {
        const overlap = other.genres.filter((g) => genreSet.has(g.toLowerCase())).length;
        const typeBonus = other.type === series.type ? 1.5 : 0;
        return { other, score: overlap * 2 + typeBonus + other.rating * 0.25 };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((x) => this.toCardSeries(x.other));

    const collections = this.getCollections(series.type, series.genres[0]);

    return { series, chapters, recommended, collections };
  }

  private async fetchSingleSourcePages(
    chapterId: string,
    quality: 'data' | 'dataSaver'
  ): Promise<{ source: SourceId; sourceName: string; pages: ChapterPage[] }> {
    let source: SourceId = 'mangadex';
    let sourceName = 'MangaDex';
    if (chapterId.startsWith('wc:')) {
      source = 'weebcentral';
      sourceName = 'WeebCentral';
    } else if (chapterId.startsWith('mp:')) {
      source = 'mangapill';
      sourceName = 'MangaPill';
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const pages =
          source === 'weebcentral'
            ? await fetchWeebCentralPages(chapterId)
            : source === 'mangapill'
              ? await fetchMangaPillPages(chapterId)
              : await fetchMangaDexPages(chapterId, quality);
        if (pages.length > 0) return { source, sourceName, pages };
      } catch {
        // Retry once on transient timeout
      }
    }
    return { source, sourceName, pages: [] };
  }

  public async getChapterPages(
    chapterId: string,
    quality: 'data' | 'dataSaver' = 'dataSaver',
    seriesId?: string,
    chapterNum?: number
  ): Promise<{
    chapterId: string;
    source: SourceId;
    sourceName: string;
    switchedFrom?: string;
    pages: ChapterPage[];
  }> {
    const cacheKey = `${chapterId}:${quality}`;
    const cached = this.pageCache.get(cacheKey);
    if (cached && cached.pages.length > 0 && Date.now() - cached.fetchedAt < 1000 * 60 * 15) {
      return {
        chapterId,
        source: cached.source,
        sourceName: cached.sourceName,
        pages: cached.pages,
      };
    }

    const primary = await this.fetchSingleSourcePages(chapterId, quality);
    if (primary.pages.length > 0) {
      this.pageCache.set(cacheKey, {
        pages: primary.pages,
        source: primary.source,
        sourceName: primary.sourceName,
        fetchedAt: Date.now(),
      });
      return {
        chapterId,
        source: primary.source,
        sourceName: primary.sourceName,
        pages: primary.pages,
      };
    }

    // Automatic Content-Provider Failover!
    // If primary mirror has 0 pages or failed, look up alternative mirrors for the same series & chapterNum
    if (seriesId) {
      const detail = await this.getSeriesDetailsAndChapters(seriesId, false, true).catch(() => null);
      if (detail) {
        const targetCh = detail.chapters.find((c) => c.id === chapterId);
        const targetNum =
          typeof chapterNum === 'number' && !Number.isNaN(chapterNum)
            ? chapterNum
            : targetCh?.chapterNum;

        if (typeof targetNum === 'number') {
          const alts = detail.chapters.filter(
            (c) => c.id !== chapterId && Math.abs(c.chapterNum - targetNum) < 0.01
          );
          for (const alt of alts) {
            const altRes = await this.fetchSingleSourcePages(alt.id, quality);
            if (altRes.pages.length > 0) {
              this.pageCache.set(`${alt.id}:${quality}`, {
                pages: altRes.pages,
                source: altRes.source,
                sourceName: altRes.sourceName,
                fetchedAt: Date.now(),
              });
              return {
                chapterId: alt.id,
                source: altRes.source,
                sourceName: altRes.sourceName,
                switchedFrom: primary.sourceName,
                pages: altRes.pages,
              };
            }
          }
        }
      }
    }

    return {
      chapterId,
      source: primary.source,
      sourceName: primary.sourceName,
      pages: [],
    };
  }

  public getCollections(focusType?: MangaType, focusGenre?: string): CollectionItem[] {
    const all = this.getAllSeries().filter((s) => s.hasEnglishTitle && s.hasEnglishChapters);
    const pick = (pred: (s: UnifiedSeries) => boolean, limit = 4) =>
      all.filter(pred).sort((a, b) => b.follows - a.follows).slice(0, limit);

    const specs = [
      {
        id: 'col-peak-manhwa',
        title: 'BEST MANGAS, HWAS & HUAS (LITERALLY PEAK)',
        curator: 'heart.attack',
        items: pick((s) => s.rating >= 8.5, 24),
        totalTitles: Math.max(48, all.filter((s) => s.rating >= 8.5).length),
        likes: 415,
        views: 3120,
      },
      {
        id: 'col-system-leveling',
        title: 'system peak up 100 chapters of manhua/manhwa',
        curator: 'Jhoward_reading',
        items: pick((s) => s.type === 'Manhwa' || s.type === 'Manhua', 24),
        totalTitles: Math.max(64, all.filter((s) => s.type !== 'Manga').length),
        likes: 382,
        views: 1940,
      },
      {
        id: 'col-action-manhwa',
        title: focusGenre ? `all my ${focusGenre.toLowerCase()} & action picks` : 'all my action manhwa',
        curator: 'kowalski1108',
        items: pick((s) => s.genres.includes('Action') || (focusType ? s.type === focusType : true), 24),
        totalTitles: Math.max(52, all.filter((s) => s.genres.includes('Action')).length),
        likes: 194,
        views: 870,
      },
      {
        id: 'col-mixed-top',
        title: 'BEST ACTION MANGA/HWA/HUA (MIXED)',
        curator: 'Arabeya',
        items: pick((s) => s.sources.length >= 2, 24),
        totalTitles: Math.max(40, all.filter((s) => s.sources.length >= 2).length),
        likes: 172,
        views: 640,
      },
    ];

    return specs.map((sp) => ({
      id: sp.id,
      title: sp.title,
      curator: sp.curator,
      seriesIds: sp.items.map((x) => x.id),
      covers: sp.items.slice(0, 4).map((x) => x.coverUrl).filter(Boolean),
      totalTitles: sp.totalTitles,
      likes: sp.likes,
      views: sp.views,
    }));
  }

  public getCollectionSeries(collectionId: string): {
    collection: CollectionItem | null;
    items: UnifiedSeries[];
  } {
    const col = this.getCollections().find((c) => c.id === collectionId) || null;
    if (!col) return { collection: null, items: [] };
    const items = col.seriesIds
      .map((id) => this.getSeriesById(id))
      .filter((x): x is UnifiedSeries => Boolean(x));
    return { collection: col, items };
  }

  public suggestNextManga(req: SuggestionRequest = {}): SuggestionMatch[] {
    const selectedGenres = (req.genres || []).map((g) => g.toLowerCase());
    const selectedTypes = new Set(req.types?.length ? req.types : ['Manga', 'Manhwa', 'Manhua', 'Other']);
    const allowedRatings = new Set(
      req.ratings?.length ? req.ratings : ['Safe', 'Suggestive', 'Erotica', 'Pornographic']
    );
    const excludeSet = new Set(req.excludeIds || []);
    const seedIds = req.seedSeriesIds || [];
    const pacing = req.pacing || 'any';
    const statusPref = req.status || 'any';
    const popMode = req.popularityMode || 'balanced';
    const minRating = req.minRating || 0;
    const limit = Math.min(24, Math.max(4, req.limit || 12));

    // Extract implicit genre & theme DNA from user's Library / Bookmarks / History
    const tasteGenreWeights = new Map<string, number>();
    const tasteTypeWeights = new Map<MangaType, number>();
    const seedTitles: string[] = [];

    for (const sid of seedIds.slice(0, 20)) {
      const seed = this.getSeriesById(sid);
      if (!seed) continue;
      excludeSet.add(seed.id);
      if (seedTitles.length < 3) seedTitles.push(seed.title);
      tasteTypeWeights.set(seed.type, (tasteTypeWeights.get(seed.type) || 0) + 1);
      for (const g of [...seed.genres, ...seed.themes]) {
        const key = g.toLowerCase();
        tasteGenreWeights.set(key, (tasteGenreWeights.get(key) || 0) + 1);
      }
    }

    const candidates = this.getAllSeries().filter((s) => {
      if (!s.hasEnglishTitle || !s.hasEnglishChapters) return false;
      if (excludeSet.has(s.id)) return false;
      if (!allowedRatings.has(s.contentRating)) return false;
      if (!selectedTypes.has(s.type)) return false;
      if (statusPref !== 'any' && s.status !== statusPref) return false;
      if (s.rating < minRating) return false;
      return true;
    });

    const scored: SuggestionMatch[] = candidates.map((s) => {
      let score = 45; // Base score
      const reasons: string[] = [];
      const sGenres = new Set([...s.genres, ...s.themes, ...s.tags].map((x) => x.toLowerCase()));

      // 1. Explicit user genre selections
      const matchedExplicit: string[] = [];
      for (const g of selectedGenres) {
        if (sGenres.has(g)) {
          score += 18;
          const pretty = s.genres.find((x) => x.toLowerCase() === g) || g;
          matchedExplicit.push(pretty);
        }
      }
      if (matchedExplicit.length > 0) {
        reasons.push(`Matches ${matchedExplicit.slice(0, 2).join(' + ')}`);
      } else if (selectedGenres.length > 0) {
        score -= 18;
      }

      // 2. Implicit Library DNA match
      let dnaHits = 0;
      const dnaGenres: string[] = [];
      for (const [gKey, weight] of tasteGenreWeights.entries()) {
        if (sGenres.has(gKey)) {
          dnaHits += weight;
          if (dnaGenres.length < 2) dnaGenres.push(gKey);
        }
      }
      if (dnaHits > 0) {
        score += Math.min(20, dnaHits * 5);
        if (seedTitles.length) reasons.push(`Similar vibe to ${seedTitles[0]}`);
      }

      // 3. Format preference bonus
      if (tasteTypeWeights.has(s.type) && !req.types?.length) {
        score += 5;
      }

      // 4. Pacing / Chapter length match
      const ch = s.latestChapterNum || 0;
      if (pacing === 'short') {
        if (ch > 0 && ch <= 60) {
          score += 11;
          reasons.push(`${ch} chapters · Quick Binge`);
        } else if (ch > 140) score -= 8;
      } else if (pacing === 'medium') {
        if (ch >= 50 && ch <= 170) {
          score += 11;
          reasons.push(`${ch} chapters · Solid Run`);
        }
      } else if (pacing === 'long') {
        if (ch >= 150) {
          score += 12;
          reasons.push(`${ch}+ chapters · Epic Read`);
        } else if (ch > 0 && ch < 60) score -= 10;
      } else if (ch >= 100) {
        reasons.push(`${ch}+ chapters`);
      }

      // 5. Popularity Mode
      if (popMode === 'trending') {
        score += Math.min(18, Math.log10(Math.max(10, s.follows)) * 3.6);
        if (s.follows >= 25000) reasons.push('Top Fan Favorite');
      } else if (popMode === 'hidden_gem') {
        if (s.rating >= 8.2 && s.follows < 18000) {
          score += 16;
          reasons.push(`Hidden Gem · ${s.rating.toFixed(1)}★`);
        } else if (s.follows > 60000) {
          score -= 6;
        }
      } else {
        score += Math.min(12, Math.log10(Math.max(10, s.follows)) * 2.4);
      }

      // 6. Rating & Multi-source Mirror Availability
      score += Math.max(0, (s.rating - 7.0) * 5);
      if (s.sourceIds.weebcentral || s.sourceIds.mangadex || s.sourceIds.mangapill) {
        score += 6;
      }
      if (s.rating >= 8.6 && reasons.length < 3) {
        reasons.push(`Rated ${s.rating.toFixed(1)}★`);
      }
      if (reasons.length === 0) {
        reasons.push(`${s.type} · ${s.genres.slice(0, 2).join(', ') || 'Popular English'}`);
      }

      const matchScore = Math.max(68, Math.min(99, Math.round(score)));
      return {
        series: this.toCardSeries(s, true),
        matchScore,
        reasons: reasons.slice(0, 3),
      };
    });

    scored.sort((a, b) => {
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return b.series.follows - a.series.follows;
    });

    return scored.slice(0, limit);
  }
}

export const crawler = new AutopilotCrawlerEngine();
