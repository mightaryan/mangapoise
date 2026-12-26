import type { MangaType, UnifiedSeries } from '../../shared/types.ts';
import {
  isCleanEnglishTitle,
  makeSeriesId,
  normalizeStatus,
  proxyImageUrl,
  slugify,
  stripHtmlTags,
} from '../utils/normalize.ts';

const BASE = 'https://asurascans.com';
const HEADERS = {
  'User-Agent': 'MangaPulse/1.0',
  Accept: 'text/html,application/xhtml+xml',
};

function decodeAstroValue(v: any): any {
  if (Array.isArray(v)) {
    if (v.length === 2 && v[0] === 0) return decodeAstroValue(v[1]);
    if (v.length === 2 && v[0] === 1 && Array.isArray(v[1])) return v[1].map(decodeAstroValue);
    return v.map(decodeAstroValue);
  }
  if (v && typeof v === 'object') {
    const out: Record<string, any> = {};
    for (const [k, val] of Object.entries(v)) out[k] = decodeAstroValue(val);
    return out;
  }
  return v;
}

function mapAsuraType(raw?: string): MangaType {
  const s = (raw || '').toLowerCase();
  if (s === 'manhwa' || s === 'webtoon') return 'Manhwa';
  if (s === 'manhua') return 'Manhua';
  if (s === 'manga') return 'Manga';
  return 'Manhwa';
}

export async function crawlAsuraScansPage(page = 1): Promise<{
  series: UnifiedSeries[];
  totalPages: number;
}> {
  const res = await fetch(`${BASE}/browse?page=${page}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`AsuraScans HTTP ${res.status}`);
  const html = await res.text();

  const match = html.match(/props="(\{[^"]*initialSeries[^"]*\})"/);
  if (!match) return { series: [], totalPages: 1 };

  const decoded = match[1]
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

  const rawProps = JSON.parse(decoded);
  const rawList = decodeAstroValue(rawProps.initialSeries || []);
  const totalPages = Number(decodeAstroValue(rawProps.initialTotalPages || 1)) || 1;

  const out: UnifiedSeries[] = [];
  const now = Date.now();

  for (const item of Array.isArray(rawList) ? rawList : []) {
    const title = String(item?.title || '').trim();
    const rawCover = String(item?.cover || '').trim();
    if (!title || !rawCover) continue;

    const altTitles: string[] = Array.isArray(item?.alt_titles)
      ? item.alt_titles.map((x: any) => String(x).trim()).filter(Boolean)
      : [];

    const genres: string[] = Array.isArray(item?.genres)
      ? item.genres.map((g: any) => g?.name).filter(Boolean)
      : [];

    // Only pick non-premium public chapters for display count when present
    const chaptersArr: any[] = Array.isArray(item?.latest_chapters) ? item.latest_chapters : [];
    const publicChapters = chaptersArr.filter((c) => !c?.is_premium);
    const topChapter = publicChapters[0] || chaptersArr[0];
    const chNum =
      Number(topChapter?.number) || Number(item?.chapter_count) || 0;

    const publicUrl = item?.public_url
      ? `${BASE}${item.public_url}`
      : `${BASE}/comics/${item.slug}`;

    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: altTitles.slice(0, 12),
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: true,
      synopsis:
        stripHtmlTags(String(item?.description || '')) ||
        'Popular English series indexed from AsuraScans.',
      rawCoverUrl: rawCover,
      coverUrl: proxyImageUrl(rawCover, 'asurascans'),
      bannerUrl: item?.banner ? proxyImageUrl(String(item.banner), 'asurascans') : undefined,
      type: mapAsuraType(item?.type),
      status: normalizeStatus(item?.status),
      contentRating: 'Safe',
      authors: item?.author ? [String(item.author)] : ['Unknown'],
      artists: item?.artist ? [String(item.artist)] : item?.author ? [String(item.author)] : ['Unknown'],
      genres: genres.slice(0, 10),
      themes: [],
      tags: ['AsuraScans'],
      rating: Number(item?.rating) ? Number(Number(item.rating).toFixed(2)) : 8.7,
      ratingCount: Math.max(40, Math.floor((Number(item?.bookmark_count) || 500) / 10)),
      follows: Number(item?.bookmark_count) || 2500,
      latestChapter: chNum > 0 ? `Ch.${chNum}` : undefined,
      latestChapterNum: chNum > 0 ? chNum : undefined,
      latestUpdatedAt: item?.last_chapter_at || item?.updated_at || new Date().toISOString(),
      isHot: true,
      sources: [
        {
          source: 'asurascans',
          sourceName: 'AsuraScans',
          externalId: String(item?.slug || item?.id),
          url: publicUrl,
          lastSyncedAt: now,
        },
      ],
      sourceIds: { asurascans: String(item?.slug || item?.id) },
      trackerUrls: { AsuraScans: publicUrl },
    });
  }

  return { series: out, totalPages };
}
