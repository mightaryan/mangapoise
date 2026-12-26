import type { ContentRating } from '../../shared/types.ts';

const ADULT_KEYWORDS = new Set([
  'erotica',
  'pornographic',
  'hentai',
  'smut',
  'adult',
  '18+',
  'nsfw',
  'sexual content',
]);

export function isAdult18Plus(item: {
  contentRating?: ContentRating | string;
  genres?: string[];
  themes?: string[];
  tags?: string[];
}): boolean {
  const cr = String(item.contentRating || '').toLowerCase();
  if (cr === 'erotica' || cr === 'pornographic') return true;
  const all = [...(item.genres || []), ...(item.themes || []), ...(item.tags || [])];
  return all.some((t) => ADULT_KEYWORDS.has(t.trim().toLowerCase()));
}
