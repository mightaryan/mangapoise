import type { Request, Response } from 'express';

interface CachedImage {
  buffer: Buffer;
  contentType: string;
  cachedAt: number;
}

const MAX_CACHE_ITEMS = 500;
const MAX_CACHE_BYTES = 180 * 1024 * 1024;
const TTL_MS = 1000 * 60 * 60 * 6;

const cache = new Map<string, CachedImage>();
const inflight = new Map<string, Promise<CachedImage | null>>();
let totalBytes = 0;

function isSafeExternalUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getHeadersForUrl(targetUrl: string, sourceHint?: string): Record<string, string> {
  const lower = targetUrl.toLowerCase();
  const headers: Record<string, string> = {
    'User-Agent': 'MangaPulse/1.0 (+https://mangapulse.local)',
    Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
  };
  if (
    sourceHint === 'mangapill' ||
    lower.includes('readdetectiveconan') ||
    lower.includes('mangapill')
  ) {
    headers.Referer = 'https://mangapill.com/';
  } else if (sourceHint === 'weebcentral' || lower.includes('weebcentral')) {
    headers.Referer = 'https://weebcentral.com/';
  } else if (sourceHint === 'asurascans' || lower.includes('asurascans')) {
    headers.Referer = 'https://asurascans.com/';
  } else if (lower.includes('mangaupdates')) {
    headers.Referer = 'https://www.mangaupdates.com/';
  }
  return headers;
}

function evictIfNeeded(incomingSize: number) {
  while ((cache.size >= MAX_CACHE_ITEMS || totalBytes + incomingSize > MAX_CACHE_BYTES) && cache.size > 0) {
    const oldestKey = cache.keys().next().value;
    if (!oldestKey) break;
    const entry = cache.get(oldestKey);
    if (entry) totalBytes -= entry.buffer.length;
    cache.delete(oldestKey);
  }
}

async function fetchRemoteImage(url: string, sourceHint?: string): Promise<CachedImage | null> {
  try {
    const res = await fetch(url, {
      headers: getHeadersForUrl(url, sourceHint),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || 'image/jpeg';
    if (!ct.startsWith('image/') && !ct.includes('octet-stream')) return null;
    const arr = await res.arrayBuffer();
    const buffer = Buffer.from(arr);
    if (buffer.length < 100) return null;

    if (buffer.length < 12 * 1024 * 1024) {
      evictIfNeeded(buffer.length);
      cache.set(url, { buffer, contentType: ct, cachedAt: Date.now() });
      totalBytes += buffer.length;
    }
    return { buffer, contentType: ct, cachedAt: Date.now() };
  } catch {
    return null;
  }
}

const FALLBACK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#141a29"/>
      <stop offset="100%" stop-color="#0b0f18"/>
    </linearGradient>
  </defs>
  <rect width="400" height="600" fill="url(#g)"/>
  <circle cx="200" cy="270" r="44" fill="rgba(59,130,246,0.16)" stroke="rgba(255,255,255,0.18)"/>
  <path d="M180 284 L192 256 L200 274 L208 256 L220 284" fill="none" stroke="#60a5fa" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="200" y="348" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="16" font-weight="600">MangaPulse Cover</text>
</svg>`;

export async function handleImageProxy(req: Request, res: Response) {
  const rawUrl = String(req.query.url || '');
  const sourceHint = String(req.query.source || 'web');

  if (!rawUrl || !isSafeExternalUrl(rawUrl)) {
    res.status(400).set('Content-Type', 'image/svg+xml').send(FALLBACK_SVG);
    return;
  }

  const cached = cache.get(rawUrl);
  if (cached && Date.now() - cached.cachedAt < TTL_MS) {
    // Refresh LRU order
    cache.delete(rawUrl);
    cache.set(rawUrl, cached);
    res
      .status(200)
      .set('Content-Type', cached.contentType)
      .set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')
      .set('X-MangaPulse-Cache', 'HIT')
      .send(cached.buffer);
    return;
  }

  let task = inflight.get(rawUrl);
  if (!task) {
    task = fetchRemoteImage(rawUrl, sourceHint).finally(() => inflight.delete(rawUrl));
    inflight.set(rawUrl, task);
  }

  const result = await task;
  if (!result) {
    res
      .status(200)
      .set('Content-Type', 'image/svg+xml')
      .set('Cache-Control', 'public, max-age=120')
      .set('X-MangaPulse-Cache', 'FALLBACK')
      .send(FALLBACK_SVG);
    return;
  }

  res
    .status(200)
    .set('Content-Type', result.contentType)
    .set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')
    .set('X-MangaPulse-Cache', 'MISS')
    .send(result.buffer);
}

export async function prefetchImageUrls(urls: Array<{ url: string; source?: string }>) {
  await Promise.allSettled(
    urls.slice(0, 6).map(async ({ url, source }) => {
      if (!url || !isSafeExternalUrl(url)) return;
      const existing = cache.get(url);
      if (existing && Date.now() - existing.cachedAt < TTL_MS) return;
      await fetchRemoteImage(url, source);
    })
  );
}
