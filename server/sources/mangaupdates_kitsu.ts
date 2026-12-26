import type { UnifiedSeries } from '../../shared/types.ts';
import {
  inferTypeFromCountryOrTags,
  isCleanEnglishTitle,
  makeSeriesId,
  normalizeStatus,
  parseChapterNumber,
  proxyImageUrl,
  slugify,
} from '../utils/normalize.ts';

const HEADERS = {
  'User-Agent': 'MangaPulse/1.0',
  Accept: 'application/json',
};

export async function crawlMangaUpdatesReleases(page = 1): Promise<
  Array<{
    title: string;
    chapterLabel: string;
    chapterNum: number;
    group: string;
    seriesId: string;
    url: string;
    genres: string[];
    year?: number;
    rating?: number;
    typeHint?: string;
    coverUrl?: string;
    releasedAt: string;
  }>
> {
  const res = await fetch(
    `https://api.mangaupdates.com/v1/releases/days?include_metadata=true&page=${page}`,
    { headers: HEADERS, signal: AbortSignal.timeout(9000) }
  );
  if (!res.ok) throw new Error(`MangaUpdates HTTP ${res.status}`);
  const json: any = await res.json();
  const rows: any[] = json?.results || [];
  const out: Array<{
    title: string;
    chapterLabel: string;
    chapterNum: number;
    group: string;
    seriesId: string;
    url: string;
    genres: string[];
    year?: number;
    rating?: number;
    typeHint?: string;
    coverUrl?: string;
    releasedAt: string;
  }> = [];

  for (const row of rows.slice(0, 60)) {
    const rec = row?.record;
    const seriesMeta = row?.metadata?.series;
    if (!rec?.title) continue;
    const chNum = parseChapterNumber(rec.chapter);
    const genres = (seriesMeta?.genres || []).map((g: any) => g.genre).filter(Boolean);
    const thumb = seriesMeta?.image?.url?.original || seriesMeta?.image?.url?.thumb;

    out.push({
      title: rec.title,
      chapterLabel: chNum > 0 ? `Ch.${chNum}` : rec.chapter ? `Ch.${rec.chapter}` : 'Update',
      chapterNum: chNum,
      group: rec.groups?.[0]?.name || 'Scanlation',
      seriesId: String(seriesMeta?.series_id || rec.id),
      url: seriesMeta?.url || `https://www.mangaupdates.com`,
      genres,
      year: seriesMeta?.year ? parseInt(seriesMeta.year, 10) : undefined,
      rating: seriesMeta?.bayesian_rating || undefined,
      typeHint: seriesMeta?.type,
      coverUrl: thumb,
      releasedAt: rec.release_date
        ? new Date(rec.release_date).toISOString()
        : new Date().toISOString(),
    });
  }
  return out;
}

export async function crawlKitsuCatalog(offset = 0): Promise<UnifiedSeries[]> {
  const res = await fetch(
    `https://kitsu.io/api/edge/manga?sort=-userCount&page[limit]=20&page[offset]=${offset}&include=categories`,
    {
      headers: { ...HEADERS, Accept: 'application/vnd.api+json' },
      signal: AbortSignal.timeout(9000),
    }
  );
  if (!res.ok) throw new Error(`Kitsu HTTP ${res.status}`);
  const json: any = await res.json();
  const catMap = new Map<string, string>();
  for (const inc of json?.included || []) {
    if (inc.type === 'categories' && inc.attributes?.title) {
      catMap.set(inc.id, inc.attributes.title);
    }
  }

  const out: UnifiedSeries[] = [];
  for (const item of json?.data || []) {
    const a = item.attributes;
    const enTitle = a?.titles?.en || '';
    const title = (enTitle && isCleanEnglishTitle(enTitle) ? enTitle : '') || a?.titles?.en_jp || a?.canonicalTitle;
    const rawCover = a?.posterImage?.large || a?.posterImage?.medium || a?.posterImage?.original;
    if (!title || !rawCover) continue;

    const cats: string[] = [];
    for (const rel of item?.relationships?.categories?.data || []) {
      const c = catMap.get(rel.id);
      if (c) cats.push(c);
    }

    const avg = a?.averageRating ? Number((parseFloat(a.averageRating) / 10).toFixed(2)) : 8.1;
    const type =
      a?.subtype === 'manhwa'
        ? 'Manhwa'
        : a?.subtype === 'manhua'
          ? 'Manhua'
          : inferTypeFromCountryOrTags(undefined, cats, title);

    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: Object.values(a?.titles || {}).filter(
        (v): v is string => typeof v === 'string' && v !== title
      ),
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: false,
      synopsis: a?.synopsis || a?.description || 'Synced via Kitsu.',
      rawCoverUrl: rawCover,
      coverUrl: proxyImageUrl(rawCover, 'kitsu'),
      bannerUrl: a?.coverImage?.large ? proxyImageUrl(a.coverImage.large, 'kitsu') : undefined,
      type,
      year: a?.startDate ? parseInt(a.startDate.slice(0, 4), 10) : undefined,
      status: normalizeStatus(a?.status),
      contentRating: 'Safe',
      authors: ['Unknown'],
      artists: ['Unknown'],
      genres: cats.slice(0, 6),
      themes: [],
      tags: cats.slice(6, 16),
      rating: avg,
      ratingCount: Math.max(40, Math.floor((a?.userCount || 500) / 12)),
      follows: Number(a?.favoritesCount || Math.floor((a?.userCount || 500) * 0.2)),
      latestChapter: a?.chapterCount ? `Ch.${a.chapterCount}` : undefined,
      latestChapterNum: a?.chapterCount || undefined,
      latestUpdatedAt: a?.updatedAt || new Date().toISOString(),
      sources: [
        {
          source: 'kitsu',
          sourceName: 'Kitsu',
          externalId: String(item.id),
          url: `https://kitsu.io/manga/${a?.slug || item.id}`,
          lastSyncedAt: Date.now(),
        },
      ],
      sourceIds: { kitsu: String(item.id) },
      trackerUrls: {
        Kitsu: `https://kitsu.io/manga/${a?.slug || item.id}`,
      },
    });
  }

  return out;
}
