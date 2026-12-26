import type { ContentRating, MangaType, SeriesStatus, SourceId } from '../../shared/types.ts';

export function stripHtmlTags(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function slugify(text: string): string {
  const s = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return s || 'series';
}

export function makeSeriesId(title: string): string {
  const key = normalizeTitleKey(title);
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const shortHash = (hash >>> 0).toString(36).slice(0, 6);
  return `${slugify(title)}-${shortHash}`;
}

export function proxyImageUrl(rawUrl: string, source: SourceId | 'web' = 'web'): string {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('/api/img')) return rawUrl;
  return `/api/img?url=${encodeURIComponent(rawUrl)}&source=${encodeURIComponent(source)}`;
}

// Detect non-English / Japanese / Korean romanized titles such as
// "Cool na Eikoku Bishoujo wa Orenchi ni Homestay Shitairashii"
const ROMAJI_PARTICLES =
  /\b(wa|no|ga|wo|ni|de|to|mo|ka|na|kara|made|kedo|dakedo|shita|shitai|shite|naritai|naritakute|dekiru|dekinai|watashi|boku|ore|kimi|anata|kanojo|kare|sensei|senpai|kouhai|shoujo|bishoujo|shonen|sekai|isekai|mahou|maou|yuusha|akuyaku|reijou|tensei|bouken|shinai|orenchi|baito|tsubushi|utsug[ei]|honjaman|dake|kudasai|desu|masu|mashou|rashii|mitai|tachi|sama|kun|chan)\b/gi;

export function isLikelyRomaji(title: string): boolean {
  const t = title.trim();
  if (!t) return true;
  // Non-Latin script check (Japanese/Korean/Chinese/Cyrillic/Arabic)
  if (/[\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af\u0400-\u04ff]/.test(t)) {
    return true;
  }
  const words = t.toLowerCase().split(/[\s\-:,!?]+/).filter(Boolean);
  if (words.length < 2) return false;

  const matches = t.match(ROMAJI_PARTICLES) || [];
  // Short titles like "One Piece" or "Solo Leveling" have 0 romaji particles;
  // romaji titles typically have 2+ Japanese/Korean particles OR >= 25% particle ratio
  if (matches.length >= 2) return true;
  if (matches.length === 1 && words.length <= 4) {
    // Allow genuine English words like "No Game No Life" or "My Dress-Up" or "To Your Eternity"
    const m = matches[0].toLowerCase();
    if (m === 'no' || m === 'to') {
      // Check if surrounded by common English words
      const englishHints = /\b(the|my|your|of|and|in|is|a|an|with|from|life|game|world|story|love|hero|girl|boy|queen|king|knight|level|return|reborn|sword|magic|academy)\b/i;
      if (englishHints.test(t)) return false;
    }
    return true;
  }
  // Check hyphenated Japanese suffixes like "-san", "-chan", "-kun", "-sama"
  if (/-(san|chan|kun|sama|senpai|sensei)\b/i.test(t)) return true;
  return false;
}

export function isCleanEnglishTitle(title: string): boolean {
  const t = title.trim();
  if (!t || t.length < 2) return false;
  if (!/[a-zA-Z]{2}/.test(t)) return false;
  return !isLikelyRomaji(t);
}

export function inferTypeFromCountryOrTags(
  country?: string,
  tags: string[] = [],
  title = ''
): MangaType {
  const c = (country || '').toLowerCase();
  if (c === 'kr' || c === 'ko' || c === 'korea') return 'Manhwa';
  if (c === 'cn' || c === 'zh' || c === 'zh-hk' || c === 'tw' || c === 'china') return 'Manhua';
  if (c === 'jp' || c === 'ja' || c === 'japan') return 'Manga';
  if (c && c !== 'unknown') return 'Other';

  const joined = (tags.join(' ') + ' ' + title).toLowerCase();
  if (joined.includes('manhwa') || joined.includes('korean') || joined.includes('webtoon')) {
    return 'Manhwa';
  }
  if (joined.includes('manhua') || joined.includes('chinese') || joined.includes('cultivation')) {
    return 'Manhua';
  }
  if (joined.includes('oel') || joined.includes('indonesian') || joined.includes('thai')) {
    return 'Other';
  }
  return 'Manga';
}

export function normalizeStatus(raw?: string): SeriesStatus {
  const s = (raw || '').toLowerCase();
  if (s.includes('finish') || s.includes('complete')) return 'Completed';
  if (s.includes('hiatus')) return 'Hiatus';
  if (s.includes('cancel') || s.includes('discontinu')) return 'Cancelled';
  return 'Releasing';
}

export function normalizeRating(raw?: string): ContentRating {
  const s = (raw || '').toLowerCase();
  if (s === 'pornographic' || s === '18+' || s === 'rx') return 'Pornographic';
  if (s === 'erotica' || s === 'r18' || s === 'mature') return 'Erotica';
  if (s === 'suggestive' || s === 'ecchi') return 'Suggestive';
  return 'Safe';
}

export function parseChapterNumber(ch?: string | number | null): number {
  if (typeof ch === 'number' && !Number.isNaN(ch)) return ch;
  if (!ch) return 0;
  const s = String(ch).trim();
  const explicit = s.match(/(?:ch(?:apter)?\.?|ep(?:isode)?\.?|#)\s*(\d+(?:\.\d+)?)/i);
  if (explicit) return parseFloat(explicit[1]);
  const stripped = s.replace(/\b(?:season|s|vol(?:ume)?\.?)\s*\d+\b/gi, '').trim();
  const m = (stripped || s).match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

export function langCodeToName(code: string): string {
  const map: Record<string, string> = {
    en: 'English',
    ja: 'Japanese',
    ko: 'Korean',
    zh: 'Chinese',
    'zh-hk': 'Chinese (Trad.)',
    es: 'Spanish',
    'es-la': 'Spanish (LATAM)',
    fr: 'French',
    de: 'German',
    it: 'Italian',
    pt: 'Portuguese',
    'pt-br': 'Portuguese (BR)',
    ru: 'Russian',
    id: 'Indonesian',
    vi: 'Vietnamese',
    th: 'Thai',
    ar: 'Arabic',
    tr: 'Turkish',
    pl: 'Polish',
  };
  return map[code.toLowerCase()] || code.toUpperCase();
}
