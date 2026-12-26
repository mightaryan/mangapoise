import type {
  ChapterPage,
  ContentRating,
  MangaType,
  UnifiedChapter,
  UnifiedSeries,
} from '../../shared/types.ts';
import {
  inferTypeFromCountryOrTags,
  isCleanEnglishTitle,
  langCodeToName,
  makeSeriesId,
  normalizeRating,
  normalizeStatus,
  parseChapterNumber,
  proxyImageUrl,
  slugify,
} from '../utils/normalize.ts';

const BASE = 'https://api.mangadex.org';
const HEADERS = {
  'User-Agent': 'MangaPulse/1.0 (+https://mangapulse.local)',
  Accept: 'application/json',
};

const MANGADEX_RATINGS: Record<ContentRating, string> = {
  Safe: 'safe',
  Suggestive: 'suggestive',
  Erotica: 'erotica',
  Pornographic: 'pornographic',
};

function pickLocalizedString(obj?: Record<string, string> | null): string {
  if (!obj) return '';
  return (
    obj.en ||
    obj['ja-ro'] ||
    obj['ko-ro'] ||
    obj['zh-ro'] ||
    obj.ja ||
    obj.ko ||
    Object.values(obj)[0] ||
    ''
  );
}

function pickEnglishTitleAndAlts(attr: any): {
  title: string;
  altTitles: string[];
  hasEnglishTitle: boolean;
} {
  const primaryEn = attr?.title?.en ? String(attr.title.en).trim() : '';
  const altEnCandidates: string[] = [];
  const allAlts: string[] = [];

  if (attr?.title && typeof attr.title === 'object') {
    for (const v of Object.values(attr.title)) {
      if (typeof v === 'string' && v.trim() && !allAlts.includes(v.trim())) {
        allAlts.push(v.trim());
      }
    }
  }
  if (Array.isArray(attr?.altTitles)) {
    for (const alt of attr.altTitles) {
      if (alt?.en && typeof alt.en === 'string') {
        const clean = alt.en.trim();
        if (clean && !altEnCandidates.includes(clean)) altEnCandidates.push(clean);
      }
      const v = Object.values(alt || {})[0];
      if (typeof v === 'string' && v.trim() && !allAlts.includes(v.trim())) {
        allAlts.push(v.trim());
      }
    }
  }

  // Prefer natural non-romaji English title over romaji primary title
  let chosen = '';
  if (primaryEn && isCleanEnglishTitle(primaryEn)) {
    chosen = primaryEn;
  } else {
    const cleanAltEn = altEnCandidates.find((c) => isCleanEnglishTitle(c));
    if (cleanAltEn) chosen = cleanAltEn;
  }

  const hasEnglishTitle = Boolean(chosen);
  if (!chosen) {
    chosen =
      primaryEn ||
      altEnCandidates[0] ||
      pickLocalizedString(attr?.title) ||
      allAlts[0] ||
      '';
  }

  const filteredAlts = allAlts.filter((a) => a !== chosen).slice(0, 14);
  return { title: chosen, altTitles: filteredAlts, hasEnglishTitle };
}

function mapMangaDexEntity(
  item: any,
  statsMap: Record<string, any> = {}
): UnifiedSeries | null {
  const attr = item?.attributes;
  if (!attr) return null;

  const availableLangs: string[] = Array.isArray(attr.availableTranslatedLanguages)
    ? attr.availableTranslatedLanguages
    : [];
  // Require English translation availability
  if (availableLangs.length > 0 && !availableLangs.includes('en')) {
    return null;
  }

  const { title, altTitles, hasEnglishTitle } = pickEnglishTitleAndAlts(attr);
  if (!title) return null;

  const coverRel = (item.relationships || []).find((r: any) => r.type === 'cover_art');
  const fileName = coverRel?.attributes?.fileName;
  const rawCoverUrl = fileName
    ? `https://uploads.mangadex.org/covers/${item.id}/${fileName}.512.jpg`
    : '';
  if (!rawCoverUrl) return null;

  const authors: string[] = [];
  const artists: string[] = [];
  for (const rel of item.relationships || []) {
    if (rel.type === 'author' && rel.attributes?.name) authors.push(rel.attributes.name);
    if (rel.type === 'artist' && rel.attributes?.name) artists.push(rel.attributes.name);
  }

  const genres: string[] = [];
  const themes: string[] = [];
  const tags: string[] = [];
  for (const t of attr.tags || []) {
    const name = pickLocalizedString(t?.attributes?.name);
    if (!name) continue;
    const group = t?.attributes?.group;
    if (group === 'genre') genres.push(name);
    else if (group === 'theme') themes.push(name);
    else tags.push(name);
  }

  const type: MangaType = inferTypeFromCountryOrTags(
    attr.originalLanguage,
    [...genres, ...themes, ...tags],
    title
  );

  const stat = statsMap[item.id] || {};
  const bayesian = stat?.rating?.bayesian ?? stat?.rating?.average ?? 0;
  const rating = bayesian ? Number(Number(bayesian).toFixed(2)) : 8.2;
  const follows = Number(stat?.follows || 0);
  const ratingCount =
    Number(
      Object.values(stat?.rating?.distribution || {}).reduce(
        (a: number, b: any) => a + Number(b || 0),
        0
      )
    ) || Math.max(12, Math.floor(follows / 45));

  const lastChNum = attr.lastChapter ? parseChapterNumber(attr.lastChapter) : 0;
  const lastCh = lastChNum > 0 ? `Ch.${lastChNum}` : attr.lastChapter ? `Ch.${attr.lastChapter}` : undefined;

  const trackerUrls: Record<string, string> = {
    MangaDex: `https://mangadex.org/title/${item.id}`,
  };
  if (attr.links?.mal) trackerUrls.MyAnimeList = `https://myanimelist.net/manga/${attr.links.mal}`;
  if (attr.links?.al) trackerUrls.AniList = `https://anilist.co/manga/${attr.links.al}`;
  if (attr.links?.mu) trackerUrls.MangaUpdates = `https://www.mangaupdates.com/series.html?id=${attr.links.mu}`;
  if (attr.links?.kt) trackerUrls.Kitsu = `https://kitsu.io/manga/${attr.links.kt}`;

  const now = Date.now();
  const updatedAt = attr.updatedAt || new Date().toISOString();

  return {
    id: makeSeriesId(title),
    slug: slugify(title),
    title,
    altTitles,
    hasEnglishTitle,
    hasEnglishChapters: true,
    synopsis: pickLocalizedString(attr.description) || 'No synopsis available yet.',
    rawCoverUrl,
    coverUrl: proxyImageUrl(rawCoverUrl, 'mangadex'),
    type,
    year: attr.year || undefined,
    status: normalizeStatus(attr.status),
    contentRating: normalizeRating(attr.contentRating),
    demographic: attr.publicationDemographic
      ? attr.publicationDemographic.charAt(0).toUpperCase() + attr.publicationDemographic.slice(1)
      : undefined,
    authors: authors.length ? [...new Set(authors)] : ['Unknown'],
    artists: artists.length ? [...new Set(artists)] : authors.length ? [...new Set(authors)] : ['Unknown'],
    genres: [...new Set(genres)],
    themes: [...new Set(themes)],
    tags: [...new Set(tags)],
    rating,
    ratingCount,
    follows,
    latestChapter: lastCh,
    latestChapterNum: lastChNum || undefined,
    latestUpdatedAt: updatedAt,
    sources: [
      {
        source: 'mangadex',
        sourceName: 'MangaDex',
        externalId: item.id,
        url: `https://mangadex.org/title/${item.id}`,
        lastSyncedAt: now,
      },
    ],
    sourceIds: { mangadex: item.id },
    trackerUrls,
  };
}

async function fetchStatsBatch(ids: string[]): Promise<Record<string, any>> {
  if (!ids.length) return {};
  try {
    const params = new URLSearchParams();
    ids.slice(0, 100).forEach((id) => params.append('manga[]', id));
    const res = await fetch(`${BASE}/statistics/manga?${params.toString()}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return {};
    const json: any = await res.json();
    return json?.statistics || {};
  } catch {
    return {};
  }
}

export async function crawlMangaDexFeed(options: {
  order?: 'followedCount' | 'latestUploadedChapter' | 'createdAt' | 'rating';
  limit?: number;
  offset?: number;
  originalLanguage?: string[];
  ratings?: ContentRating[];
  withStats?: boolean;
}): Promise<UnifiedSeries[]> {
  const {
    order = 'followedCount',
    limit = 100,
    offset = 0,
    originalLanguage,
    ratings = ['Safe', 'Suggestive', 'Erotica'],
    withStats = true,
  } = options;

  const params = new URLSearchParams();
  params.set('limit', String(Math.min(100, limit)));
  params.set('offset', String(offset));
  params.append('includes[]', 'cover_art');
  params.append('includes[]', 'author');
  params.append('includes[]', 'artist');
  params.append('availableTranslatedLanguage[]', 'en');
  params.set(`order[${order}]`, 'desc');
  params.set('hasAvailableChapters', 'true');
  ratings.forEach((r) => params.append('contentRating[]', MANGADEX_RATINGS[r] || 'safe'));
  if (originalLanguage?.length) {
    originalLanguage.forEach((l) => params.append('originalLanguage[]', l));
  }

  const res = await fetch(`${BASE}/manga?${params.toString()}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`MangaDex HTTP ${res.status}`);
  const data: any = await res.json();
  const list: any[] = data?.data || [];
  const stats = withStats ? await fetchStatsBatch(list.map((m) => m.id)) : {};

  const out: UnifiedSeries[] = [];
  for (const item of list) {
    const mapped = mapMangaDexEntity(item, stats);
    if (mapped) {
      if (order === 'latestUploadedChapter') mapped.isHot = true;
      if (order === 'createdAt') mapped.isNew = true;
      out.push(mapped);
    }
  }
  return out;
}

export async function crawlMangaDexLatestChapters(offset = 0): Promise<
  Array<{ mangaId: string; chapterLabel: string; chapterNum: number; readableAt: string }>
> {
  const params = new URLSearchParams();
  params.set('limit', '100');
  params.set('offset', String(offset));
  params.append('translatedLanguage[]', 'en');
  params.set('order[readableAt]', 'desc');
  params.append('contentRating[]', 'safe');
  params.append('contentRating[]', 'suggestive');
  params.set('includeFutureUpdates', '0');

  const res = await fetch(`${BASE}/chapter?${params.toString()}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) return [];
  const data: any = await res.json();
  const updates: Array<{
    mangaId: string;
    chapterLabel: string;
    chapterNum: number;
    readableAt: string;
  }> = [];

  for (const ch of data?.data || []) {
    const mangaRel = (ch.relationships || []).find((r: any) => r.type === 'manga');
    if (!mangaRel?.id) continue;
    if (ch.attributes?.externalUrl && Number(ch.attributes?.pages || 0) === 0) continue;
    const rawNum = ch.attributes?.chapter;
    const chNum = parseChapterNumber(rawNum);
    updates.push({
      mangaId: mangaRel.id,
      chapterLabel: rawNum ? `Ch.${rawNum}` : 'Oneshot',
      chapterNum: chNum,
      readableAt:
        ch.attributes?.readableAt || ch.attributes?.publishAt || new Date().toISOString(),
    });
  }
  return updates;
}

export async function searchMangaDex(query: string, limit = 24): Promise<UnifiedSeries[]> {
  const params = new URLSearchParams();
  params.set('title', query);
  params.set('limit', String(limit));
  params.append('includes[]', 'cover_art');
  params.append('includes[]', 'author');
  params.append('includes[]', 'artist');
  params.append('availableTranslatedLanguage[]', 'en');
  params.set('order[relevance]', 'desc');
  params.append('contentRating[]', 'safe');
  params.append('contentRating[]', 'suggestive');
  params.append('contentRating[]', 'erotica');

  const res = await fetch(`${BASE}/manga?${params.toString()}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) return [];
  const data: any = await res.json();
  const list: any[] = data?.data || [];
  const stats = await fetchStatsBatch(list.map((m) => m.id));
  return list
    .map((item) => mapMangaDexEntity(item, stats))
    .filter((x): x is UnifiedSeries => Boolean(x));
}

export async function fetchMangaDexChapters(mangaId: string): Promise<UnifiedChapter[]> {
  const chapters: UnifiedChapter[] = [];
  const seenKey = new Set<string>();

  for (let offset = 0; offset < 2500; offset += 100) {
    const params = new URLSearchParams();
    params.set('limit', '100');
    params.set('offset', String(offset));
    params.append('translatedLanguage[]', 'en');
    params.append('includes[]', 'scanlation_group');
    params.set('order[chapter]', 'desc');
    params.append('contentRating[]', 'safe');
    params.append('contentRating[]', 'suggestive');
    params.append('contentRating[]', 'erotica');
    params.append('contentRating[]', 'pornographic');

    const res = await fetch(`${BASE}/manga/${mangaId}/feed?${params.toString()}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) break;
    const data: any = await res.json();
    const rows: any[] = data?.data || [];
    if (!rows.length) break;

    for (const ch of rows) {
      const attr = ch.attributes || {};
      // Skip external-only link chapters with 0 hosted pages
      if (attr.externalUrl && Number(attr.pages || 0) === 0) continue;

      const groupRel = (ch.relationships || []).find((r: any) => r.type === 'scanlation_group');
      const groupName = groupRel?.attributes?.name || 'MangaDex Scan';
      const chStr = attr.chapter ? String(attr.chapter) : '0';
      const chNum = parseChapterNumber(chStr);

      // Deduplicate duplicate releases of same chapter from same group
      const dedupeKey = `${chNum}:${groupName}`;
      if (seenKey.has(dedupeKey)) continue;
      seenKey.add(dedupeKey);

      chapters.push({
        id: `md:${ch.id}`,
        source: 'mangadex',
        sourceName: 'MangaDex',
        chapter: chStr,
        chapterNum: chNum,
        volume: attr.volume || undefined,
        title: attr.title || undefined,
        lang: 'en',
        langName: langCodeToName('en'),
        scanlationGroup: groupName,
        publishedAt:
          attr.readableAt || attr.publishAt || attr.createdAt || new Date().toISOString(),
        pagesCount: attr.pages || undefined,
      });
    }

    if (rows.length < 100) break;
  }

  return chapters;
}

export async function fetchMangaDexPages(
  rawChapterId: string,
  quality: 'data' | 'dataSaver' = 'dataSaver'
): Promise<ChapterPage[]> {
  const id = rawChapterId.replace(/^md:/, '');
  const res = await fetch(`${BASE}/at-home/server/${id}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`MangaDex At-Home HTTP ${res.status}`);
  const data: any = await res.json();
  const baseUrl: string = data?.baseUrl;
  const hash: string = data?.chapter?.hash;
  const files: string[] =
    quality === 'data' && data?.chapter?.data?.length
      ? data.chapter.data
      : data?.chapter?.dataSaver || data?.chapter?.data || [];

  if (!baseUrl || !hash || !files.length) return [];
  const folder = quality === 'data' && data?.chapter?.data?.length ? 'data' : 'data-saver';

  return files.map((file, index) => {
    const rawUrl = `${baseUrl}/${folder}/${hash}/${file}`;
    return {
      index,
      rawUrl,
      url: proxyImageUrl(rawUrl, 'mangadex'),
    };
  });
}
