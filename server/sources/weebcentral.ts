import * as cheerio from 'cheerio';
import type { ChapterPage, MangaType, UnifiedChapter, UnifiedSeries } from '../../shared/types.ts';
import {
  inferTypeFromCountryOrTags,
  isCleanEnglishTitle,
  makeSeriesId,
  normalizeStatus,
  parseChapterNumber,
  proxyImageUrl,
  slugify,
} from '../utils/normalize.ts';

const BASE = 'https://weebcentral.com';
const HEADERS = {
  'User-Agent': 'MangaPulse/1.0',
  Accept: 'text/html,application/xhtml+xml',
};

function parseRelativeTime(text: string): string {
  const s = text.trim().toLowerCase();
  const now = Date.now();
  const m = s.match(/(\d+)\s*(sec|min|hour|hr|day|week|month|year)/);
  if (!m) {
    const parsed = Date.parse(text);
    return Number.isNaN(parsed) ? new Date(now).toISOString() : new Date(parsed).toISOString();
  }
  const n = parseInt(m[1], 10);
  const unit = m[2];
  const mult: Record<string, number> = {
    sec: 1000,
    min: 60_000,
    hour: 3_600_000,
    hr: 3_600_000,
    day: 86_400_000,
    week: 604_800_000,
    month: 2_592_000_000,
    year: 31_536_000_000,
  };
  return new Date(now - n * (mult[unit] || 60_000)).toISOString();
}

export async function crawlWeebCentralUpdates(page = 1): Promise<UnifiedSeries[]> {
  const res = await fetch(`${BASE}/latest-updates/${page}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`WeebCentral HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const out: UnifiedSeries[] = [];
  const seen = new Set<string>();

  $('article').each((_, el) => {
    const art = $(el);
    const seriesHref = art.find('a[href*="/series/"]').first().attr('href') || '';
    const idMatch = seriesHref.match(/\/series\/([A-Z0-9]+)/i);
    if (!idMatch) return;
    const extId = idMatch[1];
    if (seen.has(extId)) return;
    seen.add(extId);

    const title =
      art.attr('data-tip')?.trim() ||
      art.find('.truncate').first().text().trim() ||
      art.find('img').attr('alt')?.replace(/\s+cover$/i, '').trim() ||
      '';
    if (!title) return;

    const rawCover =
      art.find('img').attr('src') ||
      art.find('source').attr('srcset')?.split(' ')[0] ||
      `https://temp.compsci88.com/cover/normal/${extId}.jpg`;
    const upgradedCover = rawCover.replace('/cover/small/', '/cover/normal/');

    const chText = art.find('a[href*="/chapters/"]').first().text().trim();
    const chNum = parseChapterNumber(chText);
    const timeEl = art.find('time').attr('datetime') || art.find('time').text().trim();
    const latestUpdatedAt = timeEl ? parseRelativeTime(timeEl) : new Date().toISOString();

    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: [],
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: true,
      synopsis: `Synced live from WeebCentral English chapter feed.`,
      rawCoverUrl: upgradedCover,
      coverUrl: proxyImageUrl(upgradedCover, 'weebcentral'),
      type: inferTypeFromCountryOrTags(undefined, [], title),
      status: 'Releasing',
      contentRating: 'Safe',
      authors: ['Unknown'],
      artists: ['Unknown'],
      genres: [],
      themes: [],
      tags: [],
      rating: 8.4,
      ratingCount: 64,
      follows: 1200,
      latestChapter: chNum > 0 ? `Ch.${chNum}` : chText || undefined,
      latestChapterNum: chNum > 0 ? chNum : undefined,
      latestUpdatedAt,
      isHot: true,
      sources: [
        {
          source: 'weebcentral',
          sourceName: 'WeebCentral',
          externalId: extId,
          url: `${BASE}/series/${extId}`,
          lastSyncedAt: Date.now(),
        },
      ],
      sourceIds: { weebcentral: extId },
      trackerUrls: {
        WeebCentral: `${BASE}/series/${extId}`,
      },
    });
  });

  return out;
}

export async function crawlWeebCentralCatalogPage(options: {
  offset?: number;
  limit?: number;
  includedType?: MangaType;
  sort?: 'Popularity' | 'Latest+Updates' | 'Subscribers';
}): Promise<UnifiedSeries[]> {
  const { offset = 0, limit = 32, includedType, sort = 'Popularity' } = options;
  const params = new URLSearchParams();
  params.set('sort', sort.replace('+', ' '));
  params.set('order', 'Descending');
  params.set('official', 'Any');
  params.set('anime', 'Any');
  params.set('adult', 'Any');
  params.set('display_mode', 'Full Display');
  params.set('limit', String(limit));
  params.set('offset', String(offset));
  if (includedType && includedType !== 'Other') {
    params.set('included_type', includedType);
  }

  const res = await fetch(`${BASE}/search/data?${params.toString()}`, {
    headers: { ...HEADERS, 'HX-Request': 'true' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`WeebCentral search HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const out: UnifiedSeries[] = [];
  const seen = new Set<string>();

  $('article.bg-base-300').each((idx, el) => {
    const art = $(el);
    const href = art.find('a[href*="/series/"]').first().attr('href') || '';
    const idMatch = href.match(/\/series\/([A-Z0-9]+)/i);
    if (!idMatch) return;
    const extId = idMatch[1];
    if (seen.has(extId)) return;
    seen.add(extId);

    const title =
      art.find('a.link.link-hover').first().text().trim() ||
      art.find('div.truncate').first().text().trim() ||
      art.find('img').attr('alt')?.replace(/\s+cover$/i, '').trim() ||
      '';
    if (!title) return;

    const rawCover =
      art.find('source[media*="768"]').attr('srcset') ||
      art.find('img').attr('src') ||
      `https://temp.compsci88.com/cover/normal/${extId}.jpg`;
    const upgradedCover = rawCover.replace('/cover/small/', '/cover/normal/');

    const allText = art.text();
    const typeMatch = allText.match(/\b(Manga|Manhwa|Manhua|OEL)\b/i);
    const statusMatch = allText.match(/\b(Ongoing|Complete|Completed|Hiatus|Canceled)\b/i);
    const yearMatch = allText.match(/\b(19\d\d|20[0-2]\d)\b/);

    const type: MangaType = includedType
      ? includedType
      : typeMatch?.[1]?.toLowerCase() === 'manhwa'
        ? 'Manhwa'
        : typeMatch?.[1]?.toLowerCase() === 'manhua'
          ? 'Manhua'
          : typeMatch?.[1]?.toLowerCase() === 'oel'
            ? 'Other'
            : 'Manga';

    const genres: string[] = [];
    art.find('span.badge, a[href*="included_tag"]').each((_, b) => {
      const g = $(b).text().trim();
      if (g && g.length < 28 && !genres.includes(g)) genres.push(g);
    });

    const authors: string[] = [];
    art.find('a[href*="author="]').each((_, a) => {
      const au = $(a).text().trim();
      if (au && !authors.includes(au)) authors.push(au);
    });

    // Rank-derived popularity so top popular WeebCentral titles stay prominent
    const popRank = offset + idx + 1;
    const follows = Math.max(800, Math.round(45000 / Math.sqrt(popRank)));

    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: [],
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: true,
      synopsis: 'Popular English series indexed from WeebCentral.',
      rawCoverUrl: upgradedCover,
      coverUrl: proxyImageUrl(upgradedCover, 'weebcentral'),
      type,
      year: yearMatch ? parseInt(yearMatch[1], 10) : undefined,
      status: normalizeStatus(statusMatch?.[1]),
      contentRating: 'Safe',
      authors: authors.length ? authors : ['Unknown'],
      artists: authors.length ? authors : ['Unknown'],
      genres: genres.slice(0, 10),
      themes: [],
      tags: [],
      rating: Number(Math.max(7.6, 9.3 - popRank * 0.0012).toFixed(2)),
      ratingCount: Math.max(40, Math.round(follows / 25)),
      follows,
      latestUpdatedAt: new Date().toISOString(),
      sources: [
        {
          source: 'weebcentral',
          sourceName: 'WeebCentral',
          externalId: extId,
          url: `${BASE}/series/${extId}`,
          lastSyncedAt: Date.now(),
        },
      ],
      sourceIds: { weebcentral: extId },
      trackerUrls: {
        WeebCentral: `${BASE}/series/${extId}`,
      },
    });
  });

  return out;
}

export async function searchWeebCentral(query: string): Promise<UnifiedSeries[]> {
  const url = `${BASE}/search/data?text=${encodeURIComponent(query)}&display_mode=Full+Display`;
  const res = await fetch(url, {
    headers: { ...HEADERS, 'HX-Request': 'true' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const html = await res.text();
  const $ = cheerio.load(html);
  const out: UnifiedSeries[] = [];
  const seen = new Set<string>();

  $('article.bg-base-300, article').each((_, el) => {
    const art = $(el);
    const href = art.find('a[href*="/series/"]').first().attr('href') || '';
    const idMatch = href.match(/\/series\/([A-Z0-9]+)/i);
    if (!idMatch) return;
    const extId = idMatch[1];
    if (seen.has(extId)) return;
    seen.add(extId);

    const title =
      art.find('a.link.link-hover').first().text().trim() ||
      art.find('img').attr('alt')?.replace(/\s+cover$/i, '').trim() ||
      art.attr('data-tip')?.trim() ||
      '';
    if (!title) return;

    const rawCover =
      art.find('img').attr('src') || `https://temp.compsci88.com/cover/normal/${extId}.jpg`;

    const allText = art.text();
    const typeMatch = allText.match(/\b(Manga|Manhwa|Manhua|OEL)\b/i);
    const statusMatch = allText.match(/\b(Ongoing|Complete|Completed|Hiatus|Canceled)\b/i);
    const yearMatch = allText.match(/\b(19\d\d|20[0-2]\d)\b/);

    const type: MangaType =
      typeMatch?.[1]?.toLowerCase() === 'manhwa'
        ? 'Manhwa'
        : typeMatch?.[1]?.toLowerCase() === 'manhua'
          ? 'Manhua'
          : typeMatch?.[1]?.toLowerCase() === 'oel'
            ? 'Other'
            : 'Manga';

    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: [],
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: true,
      synopsis: 'Aggregated from WeebCentral.',
      rawCoverUrl: rawCover,
      coverUrl: proxyImageUrl(rawCover, 'weebcentral'),
      type,
      year: yearMatch ? parseInt(yearMatch[1], 10) : undefined,
      status: normalizeStatus(statusMatch?.[1]),
      contentRating: 'Safe',
      authors: ['Unknown'],
      artists: ['Unknown'],
      genres: [],
      themes: [],
      tags: [],
      rating: 8.5,
      ratingCount: 80,
      follows: 1500,
      latestUpdatedAt: new Date().toISOString(),
      sources: [
        {
          source: 'weebcentral',
          sourceName: 'WeebCentral',
          externalId: extId,
          url: `${BASE}/series/${extId}`,
          lastSyncedAt: Date.now(),
        },
      ],
      sourceIds: { weebcentral: extId },
      trackerUrls: {
        WeebCentral: `${BASE}/series/${extId}`,
      },
    });
  });

  return out;
}

export async function fetchWeebCentralDetailsAndChapters(extId: string): Promise<{
  chapters: UnifiedChapter[];
  synopsis?: string;
  genres?: string[];
  authors?: string[];
  year?: number;
  type?: MangaType;
}> {
  const [seriesHtml, chaptersHtml] = await Promise.all([
    fetch(`${BASE}/series/${extId}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(8000),
    })
      .then((r) => (r.ok ? r.text() : ''))
      .catch(() => ''),
    fetch(`${BASE}/series/${extId}/full-chapter-list`, {
      headers: { ...HEADERS, 'HX-Request': 'true' },
      signal: AbortSignal.timeout(9000),
    })
      .then((r) => (r.ok ? r.text() : ''))
      .catch(() => ''),
  ]);

  let synopsis: string | undefined;
  const genres: string[] = [];
  const authors: string[] = [];
  let year: number | undefined;
  let type: MangaType | undefined;

  if (seriesHtml) {
    const $s = cheerio.load(seriesHtml);
    const desc = $s('section p.whitespace-pre-line').first().text().trim();
    if (desc) synopsis = desc;

    $s('a[href*="included_tag="]').each((_, a) => {
      const g = $s(a).text().trim();
      if (g && !genres.includes(g)) genres.push(g);
    });
    $s('a[href*="author="]').each((_, a) => {
      const au = $s(a).text().trim();
      if (au && !authors.includes(au)) authors.push(au);
    });
    const bodyText = $s('main').text();
    const ym = bodyText.match(/Released:\s*(19\d\d|20[0-2]\d)/i);
    if (ym) year = parseInt(ym[1], 10);
    if (/Type:\s*Manhwa/i.test(bodyText)) type = 'Manhwa';
    else if (/Type:\s*Manhua/i.test(bodyText)) type = 'Manhua';
    else if (/Type:\s*OEL/i.test(bodyText)) type = 'Other';
    else if (/Type:\s*Manga/i.test(bodyText)) type = 'Manga';
  }

  const chapters: UnifiedChapter[] = [];
  const seenChIds = new Set<string>();

  if (chaptersHtml) {
    const $c = cheerio.load(chaptersHtml);
    $c('a[href*="/chapters/"]').each((_, el) => {
      const a = $c(el);
      const href = a.attr('href') || '';
      const chMatch = href.match(/\/chapters\/([A-Z0-9]+)/i);
      if (!chMatch) return;
      const chId = chMatch[1];
      if (seenChIds.has(chId)) return;
      seenChIds.add(chId);

      const label = a.find('span.grow span').first().text().trim() || a.text().trim();
      const chNum = parseChapterNumber(label);
      const chStr = chNum > 0 ? String(chNum) : label.replace(/Chapter\s*/i, '').trim() || '1';
      const timeRaw = a.find('time').attr('datetime') || a.find('time').text().trim();

      chapters.push({
        id: `wc:${chId}`,
        source: 'weebcentral',
        sourceName: 'WeebCentral',
        chapter: chStr,
        chapterNum: chNum,
        title: label.includes(':') ? label.split(':').slice(1).join(':').trim() : undefined,
        lang: 'en',
        langName: 'English',
        scanlationGroup: 'WeebCentral Mirror',
        publishedAt: timeRaw ? parseRelativeTime(timeRaw) : new Date().toISOString(),
        externalUrl: `${BASE}/chapters/${chId}`,
      });
    });
  }

  return {
    chapters,
    synopsis,
    genres: genres.length ? genres : undefined,
    authors: authors.length ? authors : undefined,
    year,
    type,
  };
}

export async function fetchWeebCentralPages(rawChapterId: string): Promise<ChapterPage[]> {
  const id = rawChapterId.replace(/^wc:/, '');
  const res = await fetch(
    `${BASE}/chapters/${id}/images?is_prev=False&current_page=1&reading_style=long_strip`,
    {
      headers: { ...HEADERS, 'HX-Request': 'true' },
      signal: AbortSignal.timeout(14000),
    }
  );
  if (!res.ok) throw new Error(`WeebCentral Pages HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const pages: ChapterPage[] = [];

  $('img').each((_, img) => {
    const src = $(img).attr('src') || $(img).attr('data-src') || '';
    if (!src || src.includes('broken_image') || src.includes('/static/')) return;
    pages.push({
      index: pages.length,
      rawUrl: src,
      url: proxyImageUrl(src, 'weebcentral'),
    });
  });

  return pages;
}
