import * as cheerio from 'cheerio';
import type { ChapterPage, UnifiedChapter, UnifiedSeries } from '../../shared/types.ts';
import {
  inferTypeFromCountryOrTags,
  isCleanEnglishTitle,
  makeSeriesId,
  normalizeStatus,
  parseChapterNumber,
  proxyImageUrl,
  slugify,
} from '../utils/normalize.ts';

const BASE = 'https://mangapill.com';
const HEADERS = {
  'User-Agent': 'MangaPulse/1.0',
  Accept: 'text/html,application/xhtml+xml',
};

export async function crawlMangaPillLatest(): Promise<UnifiedSeries[]> {
  const res = await fetch(`${BASE}/chapters`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`MangaPill HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const out: UnifiedSeries[] = [];
  const seen = new Set<string>();

  $('a[href^="/manga/"]').each((_, el) => {
    const link = $(el);
    const href = link.attr('href') || '';
    const match = href.match(/^(\/manga\/\d+\/[^/?#]+)/);
    if (!match) return;
    const extId = match[1];
    if (seen.has(extId)) return;

    const card = link.closest('div');
    const title = link.text().trim() || card.find('div.font-black').first().text().trim();
    if (!title || title.length < 2 || /novel$/i.test(title)) return;

    const imgEl = card.parent().find('img').first();
    const rawCover = imgEl.attr('data-src') || imgEl.attr('src') || '';
    if (!rawCover) return;

    seen.add(extId);
    const chLink = card.parent().find('a[href^="/chapters/"]').first().text().trim();
    const chNum = parseChapterNumber(chLink);

    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: [],
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: true,
      synopsis: 'Aggregated from MangaPill English chapter feed.',
      rawCoverUrl: rawCover,
      coverUrl: proxyImageUrl(rawCover, 'mangapill'),
      type: inferTypeFromCountryOrTags(undefined, [], title),
      status: 'Releasing',
      contentRating: 'Safe',
      authors: ['Unknown'],
      artists: ['Unknown'],
      genres: [],
      themes: [],
      tags: [],
      rating: 8.3,
      ratingCount: 42,
      follows: 950,
      latestChapter: chNum > 0 ? `Ch.${chNum}` : undefined,
      latestChapterNum: chNum > 0 ? chNum : undefined,
      latestUpdatedAt: new Date().toISOString(),
      isHot: true,
      sources: [
        {
          source: 'mangapill',
          sourceName: 'MangaPill',
          externalId: extId,
          url: `${BASE}${extId}`,
          lastSyncedAt: Date.now(),
        },
      ],
      sourceIds: { mangapill: extId },
      trackerUrls: {
        MangaPill: `${BASE}${extId}`,
      },
    });
  });

  return out;
}

export async function searchMangaPill(query: string): Promise<UnifiedSeries[]> {
  const res = await fetch(`${BASE}/search?q=${encodeURIComponent(query)}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const html = await res.text();
  const $ = cheerio.load(html);

  const out: UnifiedSeries[] = [];
  const seen = new Set<string>();

  $('a[href^="/manga/"]').each((_, el) => {
    const a = $(el);
    const href = a.attr('href') || '';
    const match = href.match(/^(\/manga\/\d+\/[^/?#]+)/);
    if (!match) return;
    const extId = match[1];
    if (seen.has(extId)) return;

    const parent = a.parent();
    const img = parent.find('img').first().length ? parent.find('img').first() : a.find('img').first();
    const rawCover = img.attr('data-src') || img.attr('src') || '';
    const title =
      parent.find('div.font-black, div.leading-tight').first().text().trim() ||
      a.text().trim();

    if (!title || title.length < 2 || !rawCover) return;
    if (/novel$/i.test(title)) return;
    seen.add(extId);

    const metaText = parent.text();
    const type = /manhwa/i.test(metaText)
      ? 'Manhwa'
      : /manhua/i.test(metaText)
        ? 'Manhua'
        : 'Manga';

    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: [],
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: true,
      synopsis: 'Indexed via MangaPill.',
      rawCoverUrl: rawCover,
      coverUrl: proxyImageUrl(rawCover, 'mangapill'),
      type,
      status: 'Releasing',
      contentRating: 'Safe',
      authors: ['Unknown'],
      artists: ['Unknown'],
      genres: [],
      themes: [],
      tags: [],
      rating: 8.3,
      ratingCount: 38,
      follows: 900,
      latestUpdatedAt: new Date().toISOString(),
      sources: [
        {
          source: 'mangapill',
          sourceName: 'MangaPill',
          externalId: extId,
          url: `${BASE}${extId}`,
          lastSyncedAt: Date.now(),
        },
      ],
      sourceIds: { mangapill: extId },
      trackerUrls: {
        MangaPill: `${BASE}${extId}`,
      },
    });
  });

  return out;
}

export async function fetchMangaPillChapters(extPath: string): Promise<{
  chapters: UnifiedChapter[];
  synopsis?: string;
  genres?: string[];
  year?: number;
  status?: 'Releasing' | 'Completed' | 'Hiatus' | 'Cancelled';
}> {
  const path = extPath.startsWith('/') ? extPath : `/${extPath}`;
  const res = await fetch(`${BASE}${path}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return { chapters: [] };
  const html = await res.text();
  const $ = cheerio.load(html);

  const synopsis = $('p.text-sm.text-secondary').first().text().trim() || undefined;
  const genres: string[] = [];
  $('a[href^="/search?genre="]').each((_, g) => {
    const t = $(g).text().trim();
    if (t && !genres.includes(t)) genres.push(t);
  });

  const infoText = $('div.grid').first().text();
  const ym = infoText.match(/\b(19\d\d|20[0-2]\d)\b/);
  const year = ym ? parseInt(ym[1], 10) : undefined;
  const status = infoText ? normalizeStatus(infoText) : undefined;

  const chapters: UnifiedChapter[] = [];
  const seen = new Set<string>();
  $('#chapters a[href^="/chapters/"], a[href^="/chapters/"]').each((_, el) => {
    const a = $(el);
    const href = a.attr('href') || '';
    if (!href || seen.has(href)) return;
    seen.add(href);
    const label = a.text().trim();
    const chNum = parseChapterNumber(label);
    chapters.push({
      id: `mp:${href}`,
      source: 'mangapill',
      sourceName: 'MangaPill',
      chapter: chNum > 0 ? String(chNum) : label.replace(/Chapter\s*/i, '').trim() || '1',
      chapterNum: chNum,
      lang: 'en',
      langName: 'English',
      scanlationGroup: 'MangaPill Mirror',
      publishedAt: new Date().toISOString(),
      externalUrl: `${BASE}${href}`,
    });
  });

  return {
    chapters,
    synopsis,
    genres: genres.length ? genres : undefined,
    year,
    status,
  };
}

export async function fetchMangaPillPages(rawChapterId: string): Promise<ChapterPage[]> {
  const path = rawChapterId.replace(/^mp:/, '');
  const res = await fetch(`${BASE}${path}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`MangaPill Pages HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const pages: ChapterPage[] = [];

  $('chapter-page img, img.js-page').each((_, img) => {
    const src = $(img).attr('data-src') || $(img).attr('src') || '';
    if (!src || !src.startsWith('http')) return;
    pages.push({
      index: pages.length,
      rawUrl: src,
      url: proxyImageUrl(src, 'mangapill'),
    });
  });

  return pages;
}
