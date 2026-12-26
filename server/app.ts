import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { crawler } from './crawler.ts';
import { handleImageProxy, prefetchImageUrls } from './imgProxy.ts';

export const app = express();
const IS_VERCEL = Boolean(process.env.VERCEL);

app.use(cors());
if (!IS_VERCEL) {
  app.use(compression());
}
app.use(express.json());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'MangaPoise API',
    runtime: IS_VERCEL ? 'vercel-serverless' : 'node-daemon',
    status: crawler.getStatus(),
  });
});

// Fast Image Proxy & Cache
app.get('/api/img', handleImageProxy);

// Background page prefetch for ultra-fast reading
app.post('/api/prefetch', async (req, res) => {
  const urls = Array.isArray(req.body?.urls) ? req.body.urls : [];
  if (!IS_VERCEL) {
    void prefetchImageUrls(urls);
  }
  res.json({ queued: IS_VERCEL ? 0 : Math.min(urls.length, 6) });
});

// Home feed with user content/type/exclusion filters
app.get('/api/home', (req, res) => {
  const parseCsv = (v: unknown) =>
    typeof v === 'string' && v.trim()
      ? v
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean)
      : undefined;

  const feed = crawler.getHomeFeed({
    ratings: parseCsv(req.query.ratings),
    types: parseCsv(req.query.types),
    excludedGenres: parseCsv(req.query.excludedGenres),
    excludedThemes: parseCsv(req.query.excludedThemes),
    excludedDemographics: parseCsv(req.query.excludedDemographics),
  });

  if (feed.popularToday.length > 0) {
    res.set('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
  } else {
    res.set('Cache-Control', 'no-store');
  }
  res.json(feed);
});

// Browse & live multi-site search
app.get('/api/browse', async (req, res) => {
  const parseCsv = (v: unknown) =>
    typeof v === 'string' && v.trim()
      ? v
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean)
      : undefined;

  try {
    const result = await crawler.liveSearchAndFilter({
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      type: typeof req.query.type === 'string' ? req.query.type : undefined,
      genre: typeof req.query.genre === 'string' ? req.query.genre : undefined,
      source: typeof req.query.source === 'string' ? req.query.source : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      sort: typeof req.query.sort === 'string' ? req.query.sort : undefined,
      page: typeof req.query.page === 'string' ? Number(req.query.page) : 1,
      limit: typeof req.query.limit === 'string' ? Number(req.query.limit) : 36,
      ratings: parseCsv(req.query.ratings),
      types: parseCsv(req.query.types),
      live: req.query.live !== 'false',
    });
    if (result.items.length > 0 && !req.query.q) {
      res.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Browse search failed' });
  }
});

// Collections
app.get('/api/collections', (_req, res) => {
  res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.json({ collections: crawler.getCollections() });
});

app.get('/api/collections/:id', (req, res) => {
  const payload = crawler.getCollectionSeries(req.params.id);
  if (!payload.collection) {
    res.status(404).json({ error: 'Collection not found' });
    return;
  }
  res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.json(payload);
});

// Next Manga Suggester endpoint
app.post('/api/suggest', (req, res) => {
  const suggestions = crawler.suggestNextManga(req.body || {});
  res.json({ suggestions });
});

app.get('/api/suggest', (req, res) => {
  const parseCsv = (v: unknown) =>
    typeof v === 'string' && v.trim()
      ? v
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean)
      : undefined;

  const suggestions = crawler.suggestNextManga({
    genres: parseCsv(req.query.genres),
    types: parseCsv(req.query.types) as any,
    pacing: (typeof req.query.pacing === 'string' ? req.query.pacing : 'any') as any,
    status: (typeof req.query.status === 'string' ? req.query.status : 'any') as any,
    popularityMode: (typeof req.query.popularityMode === 'string'
      ? req.query.popularityMode
      : 'balanced') as any,
    minRating: req.query.minRating ? Number(req.query.minRating) : 0,
    seedSeriesIds: parseCsv(req.query.seedSeriesIds),
    excludeIds: parseCsv(req.query.excludeIds),
    ratings: parseCsv(req.query.ratings),
    limit: req.query.limit ? Number(req.query.limit) : 12,
  });
  res.set('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300');
  res.json({ suggestions });
});

// Series details + multi-site chapters
app.get('/api/series/:id', async (req, res) => {
  try {
    const force = req.query.refresh === 'true';
    const detail = await crawler.getSeriesDetailsAndChapters(req.params.id, force);
    if (!detail) {
      res.status(404).json({ error: 'Series not found in catalog' });
      return;
    }
    if (!force && detail.chapters.length > 0) {
      res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
    }
    res.json(detail);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load series' });
  }
});

// Chapter pages for Reader (with automatic multi-provider failover)
app.get('/api/chapter', async (req, res) => {
  const chapterId = String(req.query.id || '');
  const quality = req.query.quality === 'data' ? 'data' : 'dataSaver';
  const seriesId = typeof req.query.seriesId === 'string' ? req.query.seriesId : undefined;
  const chapterNum =
    typeof req.query.chapterNum === 'string' && req.query.chapterNum !== ''
      ? Number(req.query.chapterNum)
      : undefined;
  if (!chapterId) {
    res.status(400).json({ error: 'Missing chapter id' });
    return;
  }
  try {
    const payload = await crawler.getChapterPages(chapterId, quality, seriesId, chapterNum);
    if (!IS_VERCEL && payload.pages.length) {
      void prefetchImageUrls(
        payload.pages.slice(0, 3).map((p) => ({ url: p.rawUrl, source: payload.source }))
      );
    }
    if (payload.pages.length > 0) {
      res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
    }
    res.json(payload);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to fetch chapter pages' });
  }
});

// Autopilot Crawler Control & Live SSE Stream
app.get('/api/crawler/status', (_req, res) => {
  res.json(crawler.getStatus());
});

app.post('/api/crawler/trigger', async (_req, res) => {
  const status = await crawler.runCrawlCycle();
  res.json(status);
});

app.post('/api/crawler/config', (req, res) => {
  const status = crawler.configureAutopilot({
    enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
    intervalSeconds:
      typeof req.body?.intervalSeconds === 'number' ? req.body.intervalSeconds : undefined,
  });
  res.json(status);
});

app.get('/api/crawler/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const send = (status: ReturnType<typeof crawler.getStatus>) => {
    res.write(`data: ${JSON.stringify(status)}\n\n`);
  };

  send(crawler.getStatus());
  if (IS_VERCEL) {
    res.end();
    return;
  }

  const handler = (status: ReturnType<typeof crawler.getStatus>) => send(status);
  crawler.on('status', handler);

  const keepalive = setInterval(() => {
    res.write(': ping\n\n');
  }, 20_000);

  req.on('close', () => {
    crawler.off('status', handler);
    clearInterval(keepalive);
  });
});

// Production static serving on standalone Node server (Vercel CDN serves dist/ directly)
if (!IS_VERCEL) {
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile('index.html', { root: distDir });
    });
  }
}
