import type { ContentRating } from './types.ts';

// Strictly identifies genuinely erotic / pornographic 18+ manga.
// Mainstream action/dark-fantasy manga (e.g. Berserk, Chainsaw Man) are NOT flagged 18+.
const STRICT_EROTIC_TAGS = new Set([
  'erotica',
  'pornographic',
  'hentai',
  'smut',
]);

const MAINSTREAM_NON_EROTIC_TITLES = new Set([
  'berserk',
  'chainsaw man',
  'vagabond',
  'monster',
  'vinland saga',
  'tokyo ghoul',
  'jujutsu kaisen',
  'one punch man',
  'kingdom',
  'attack on titan',
  'gantz',
  'dandadan',
  'claymore',
  'hell s paradise',
  'hells paradise',
]);

export function normalizeSeriesTitleKey(t: string): string {
  return t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isMainstreamPopularException(title: string): boolean {
  return MAINSTREAM_NON_EROTIC_TITLES.has(normalizeSeriesTitleKey(title));
}

export function isErotic18Plus(item: {
  title?: string;
  contentRating?: ContentRating | string;
  genres?: string[];
  themes?: string[];
  tags?: string[];
}): boolean {
  if (item.title && isMainstreamPopularException(item.title)) {
    return false;
  }
  const cr = String(item.contentRating || '').toLowerCase();
  if (cr === 'erotica' || cr === 'pornographic') return true;

  const all = [...(item.genres || []), ...(item.themes || []), ...(item.tags || [])];
  return all.some((t) => STRICT_EROTIC_TAGS.has(t.trim().toLowerCase()));
}
