import type { ContentRating, MangaType, UnifiedSeries } from '../../shared/types.ts';
import {
  inferTypeFromCountryOrTags,
  isCleanEnglishTitle,
  makeSeriesId,
  normalizeStatus,
  proxyImageUrl,
  slugify,
} from '../utils/normalize.ts';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const MEDIA_QUERY = `
query ($page: Int, $perPage: Int, $sort: [MediaSort], $country: CountryCode, $search: String) {
  Page(page: $page, perPage: $perPage) {
    media(
      type: MANGA
      sort: $sort
      countryOfOrigin: $country
      search: $search
      isAdult: false
    ) {
      id
      idMal
      siteUrl
      title {
        english
        romaji
        native
      }
      synonyms
      description(asHtml: false)
      countryOfOrigin
      status
      chapters
      volumes
      startDate { year }
      averageScore
      meanScore
      popularity
      favourites
      isAdult
      genres
      tags {
        name
        category
        isGeneralSpoiler
      }
      coverImage {
        extraLarge
        large
      }
      bannerImage
      staff(perPage: 6) {
        edges {
          role
          node { name { full } }
        }
      }
    }
  }
}
`;

function cleanSynopsis(raw?: string | null): string {
  if (!raw) return 'No synopsis available yet.';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .trim();
}

function mapAniListMedia(m: any): UnifiedSeries | null {
  const enTitle = m?.title?.english ? String(m.title.english).trim() : '';
  const romaji = m?.title?.romaji ? String(m.title.romaji).trim() : '';
  const native = m?.title?.native ? String(m.title.native).trim() : '';
  const synonyms: string[] = (m?.synonyms || []).map((s: any) => String(s).trim()).filter(Boolean);

  // Prefer natural English title over romaji
  const cleanEn =
    (enTitle && isCleanEnglishTitle(enTitle) ? enTitle : '') ||
    synonyms.find((s) => isCleanEnglishTitle(s)) ||
    (romaji && isCleanEnglishTitle(romaji) ? romaji : '');

  const title = cleanEn || enTitle || romaji || native;
  const rawCoverUrl = m?.coverImage?.extraLarge || m?.coverImage?.large || '';
  if (!title || !rawCoverUrl) return null;

  const altTitles: string[] = [];
  for (const cand of [enTitle, romaji, native, ...synonyms]) {
    if (cand && cand !== title && !altTitles.includes(cand)) altTitles.push(cand);
  }

  const authors: string[] = [];
  const artists: string[] = [];
  for (const edge of m?.staff?.edges || []) {
    const name = edge?.node?.name?.full;
    const role = (edge?.role || '').toLowerCase();
    if (!name) continue;
    if (role.includes('art')) artists.push(name);
    else authors.push(name);
  }

  const genres: string[] = m?.genres || [];
  const themes: string[] = [];
  const tags: string[] = [];
  for (const t of m?.tags || []) {
    if (t?.isGeneralSpoiler || !t?.name) continue;
    if (t.category?.toLowerCase().includes('theme')) themes.push(t.name);
    else tags.push(t.name);
  }

  const type: MangaType = inferTypeFromCountryOrTags(
    m?.countryOfOrigin,
    [...genres, ...themes, ...tags],
    title
  );

  const score100 = m?.meanScore || m?.averageScore || 78;
  const rating = Number((score100 / 10).toFixed(2));
  const follows = Number(m?.favourites || Math.floor((m?.popularity || 1000) * 0.25));
  const contentRating: ContentRating = genres.includes('Ecchi') ? 'Suggestive' : 'Safe';

  const trackerUrls: Record<string, string> = {
    AniList: m.siteUrl || `https://anilist.co/manga/${m.id}`,
  };
  if (m.idMal) {
    trackerUrls.MyAnimeList = `https://myanimelist.net/manga/${m.idMal}`;
  }

  const nowIso = new Date().toISOString();

  return {
    id: makeSeriesId(title),
    slug: slugify(title),
    title,
    altTitles: altTitles.slice(0, 12),
    hasEnglishTitle: Boolean(cleanEn),
    hasEnglishChapters: false, // Enabled once merged with MangaDex/WeebCentral/MangaPill/Asura
    synopsis: cleanSynopsis(m?.description),
    rawCoverUrl,
    coverUrl: proxyImageUrl(rawCoverUrl, 'anilist'),
    bannerUrl: m?.bannerImage ? proxyImageUrl(m.bannerImage, 'anilist') : undefined,
    type,
    year: m?.startDate?.year || undefined,
    status: normalizeStatus(m?.status),
    contentRating,
    authors: authors.length ? [...new Set(authors)] : ['Unknown'],
    artists: artists.length ? [...new Set(artists)] : authors.length ? [...new Set(authors)] : ['Unknown'],
    genres: [...new Set(genres)],
    themes: [...new Set(themes)].slice(0, 12),
    tags: [...new Set(tags)].slice(0, 24),
    rating,
    ratingCount: Math.max(45, Math.floor((m?.popularity || 500) / 18)),
    follows,
    latestChapter: m?.chapters ? `Ch.${m.chapters}` : undefined,
    latestChapterNum: m?.chapters || undefined,
    latestUpdatedAt: nowIso,
    sources: [
      {
        source: 'anilist',
        sourceName: 'AniList',
        externalId: String(m.id),
        url: m.siteUrl || `https://anilist.co/manga/${m.id}`,
        lastSyncedAt: Date.now(),
      },
    ],
    sourceIds: { anilist: String(m.id) },
    trackerUrls,
  };
}

export async function crawlAniList(options: {
  page?: number;
  sort?: string[];
  perPage?: number;
  country?: 'JP' | 'KR' | 'CN';
  search?: string;
}): Promise<UnifiedSeries[]> {
  const { page = 1, sort = ['TRENDING_DESC'], perPage = 50, country, search } = options;

  const res = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'MangaPulse/1.0',
    },
    body: JSON.stringify({
      query: MEDIA_QUERY,
      variables: {
        page,
        perPage,
        sort,
        country,
        search,
      },
    }),
    signal: AbortSignal.timeout(9000),
  });

  if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
  const json: any = await res.json();
  const list: any[] = json?.data?.Page?.media || [];

  return list
    .map(mapAniListMedia)
    .filter((x): x is UnifiedSeries => Boolean(x));
}
