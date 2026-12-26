// server/app.ts
import fs2 from "node:fs";
import path2 from "node:path";
import express from "express";
import cors from "cors";
import compression from "compression";

// server/crawler.ts
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { EventEmitter } from "node:events";

// server/utils/normalize.ts
function stripHtmlTags(raw) {
  if (!raw) return "";
  return raw.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>\s*<p[^>]*>/gi, "\n\n").replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;|&#039;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}
function normalizeTitleKey(title) {
  return title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\(.*?\)|\[.*?\]/g, " ").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}
function slugify(text) {
  const s = text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
  return s || "series";
}
function makeSeriesId(title) {
  const key = normalizeTitleKey(title);
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const shortHash = (hash >>> 0).toString(36).slice(0, 6);
  return `${slugify(title)}-${shortHash}`;
}
function proxyImageUrl(rawUrl, source = "web") {
  if (!rawUrl) return "";
  if (rawUrl.startsWith("/api/img")) return rawUrl;
  return `/api/img?url=${encodeURIComponent(rawUrl)}&source=${encodeURIComponent(source)}`;
}
var ROMAJI_PARTICLES = /\b(wa|no|ga|wo|ni|de|to|mo|ka|na|kara|made|kedo|dakedo|shita|shitai|shite|naritai|naritakute|dekiru|dekinai|watashi|boku|ore|kimi|anata|kanojo|kare|sensei|senpai|kouhai|shoujo|bishoujo|shonen|sekai|isekai|mahou|maou|yuusha|akuyaku|reijou|tensei|bouken|shinai|orenchi|baito|tsubushi|utsug[ei]|honjaman|dake|kudasai|desu|masu|mashou|rashii|mitai|tachi|sama|kun|chan)\b/gi;
function isLikelyRomaji(title) {
  const t = title.trim();
  if (!t) return true;
  if (/[\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af\u0400-\u04ff]/.test(t)) {
    return true;
  }
  const words = t.toLowerCase().split(/[\s\-:,!?]+/).filter(Boolean);
  if (words.length < 2) return false;
  const matches = t.match(ROMAJI_PARTICLES) || [];
  if (matches.length >= 2) return true;
  if (matches.length === 1 && words.length <= 4) {
    const m = matches[0].toLowerCase();
    if (m === "no" || m === "to") {
      const englishHints = /\b(the|my|your|of|and|in|is|a|an|with|from|life|game|world|story|love|hero|girl|boy|queen|king|knight|level|return|reborn|sword|magic|academy)\b/i;
      if (englishHints.test(t)) return false;
    }
    return true;
  }
  if (/-(san|chan|kun|sama|senpai|sensei)\b/i.test(t)) return true;
  return false;
}
function isCleanEnglishTitle(title) {
  const t = title.trim();
  if (!t || t.length < 2) return false;
  if (!/[a-zA-Z]{2}/.test(t)) return false;
  return !isLikelyRomaji(t);
}
function inferTypeFromCountryOrTags(country, tags = [], title = "") {
  const c = (country || "").toLowerCase();
  if (c === "kr" || c === "ko" || c === "korea") return "Manhwa";
  if (c === "cn" || c === "zh" || c === "zh-hk" || c === "tw" || c === "china") return "Manhua";
  if (c === "jp" || c === "ja" || c === "japan") return "Manga";
  if (c && c !== "unknown") return "Other";
  const joined = (tags.join(" ") + " " + title).toLowerCase();
  if (joined.includes("manhwa") || joined.includes("korean") || joined.includes("webtoon")) {
    return "Manhwa";
  }
  if (joined.includes("manhua") || joined.includes("chinese") || joined.includes("cultivation")) {
    return "Manhua";
  }
  if (joined.includes("oel") || joined.includes("indonesian") || joined.includes("thai")) {
    return "Other";
  }
  return "Manga";
}
function normalizeStatus(raw) {
  const s = (raw || "").toLowerCase();
  if (s.includes("finish") || s.includes("complete")) return "Completed";
  if (s.includes("hiatus")) return "Hiatus";
  if (s.includes("cancel") || s.includes("discontinu")) return "Cancelled";
  return "Releasing";
}
function normalizeRating(raw) {
  const s = (raw || "").toLowerCase();
  if (s === "pornographic" || s === "18+" || s === "rx") return "Pornographic";
  if (s === "erotica" || s === "r18" || s === "mature") return "Erotica";
  if (s === "suggestive" || s === "ecchi") return "Suggestive";
  return "Safe";
}
function parseChapterNumber(ch) {
  if (typeof ch === "number" && !Number.isNaN(ch)) return ch;
  if (!ch) return 0;
  const s = String(ch).trim();
  const explicit = s.match(/(?:ch(?:apter)?\.?|ep(?:isode)?\.?|#)\s*(\d+(?:\.\d+)?)/i);
  if (explicit) return parseFloat(explicit[1]);
  const stripped = s.replace(/\b(?:season|s|vol(?:ume)?\.?)\s*\d+\b/gi, "").trim();
  const m = (stripped || s).match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}
function langCodeToName(code) {
  const map = {
    en: "English",
    ja: "Japanese",
    ko: "Korean",
    zh: "Chinese",
    "zh-hk": "Chinese (Trad.)",
    es: "Spanish",
    "es-la": "Spanish (LATAM)",
    fr: "French",
    de: "German",
    it: "Italian",
    pt: "Portuguese",
    "pt-br": "Portuguese (BR)",
    ru: "Russian",
    id: "Indonesian",
    vi: "Vietnamese",
    th: "Thai",
    ar: "Arabic",
    tr: "Turkish",
    pl: "Polish"
  };
  return map[code.toLowerCase()] || code.toUpperCase();
}

// server/sources/mangadex.ts
var BASE = "https://api.mangadex.org";
var HEADERS = {
  "User-Agent": "MangaPulse/1.0 (+https://mangapulse.local)",
  Accept: "application/json"
};
var MANGADEX_RATINGS = {
  Safe: "safe",
  Suggestive: "suggestive",
  Erotica: "erotica",
  Pornographic: "pornographic"
};
function pickLocalizedString(obj) {
  if (!obj) return "";
  return obj.en || obj["ja-ro"] || obj["ko-ro"] || obj["zh-ro"] || obj.ja || obj.ko || Object.values(obj)[0] || "";
}
function pickEnglishTitleAndAlts(attr) {
  const primaryEn = attr?.title?.en ? String(attr.title.en).trim() : "";
  const altEnCandidates = [];
  const allAlts = [];
  if (attr?.title && typeof attr.title === "object") {
    for (const v of Object.values(attr.title)) {
      if (typeof v === "string" && v.trim() && !allAlts.includes(v.trim())) {
        allAlts.push(v.trim());
      }
    }
  }
  if (Array.isArray(attr?.altTitles)) {
    for (const alt of attr.altTitles) {
      if (alt?.en && typeof alt.en === "string") {
        const clean = alt.en.trim();
        if (clean && !altEnCandidates.includes(clean)) altEnCandidates.push(clean);
      }
      const v = Object.values(alt || {})[0];
      if (typeof v === "string" && v.trim() && !allAlts.includes(v.trim())) {
        allAlts.push(v.trim());
      }
    }
  }
  let chosen = "";
  if (primaryEn && isCleanEnglishTitle(primaryEn)) {
    chosen = primaryEn;
  } else {
    const cleanAltEn = altEnCandidates.find((c) => isCleanEnglishTitle(c));
    if (cleanAltEn) chosen = cleanAltEn;
  }
  const hasEnglishTitle = Boolean(chosen);
  if (!chosen) {
    chosen = primaryEn || altEnCandidates[0] || pickLocalizedString(attr?.title) || allAlts[0] || "";
  }
  const filteredAlts = allAlts.filter((a) => a !== chosen).slice(0, 14);
  return { title: chosen, altTitles: filteredAlts, hasEnglishTitle };
}
function mapMangaDexEntity(item, statsMap = {}) {
  const attr = item?.attributes;
  if (!attr) return null;
  const availableLangs = Array.isArray(attr.availableTranslatedLanguages) ? attr.availableTranslatedLanguages : [];
  if (availableLangs.length > 0 && !availableLangs.includes("en")) {
    return null;
  }
  const { title, altTitles, hasEnglishTitle } = pickEnglishTitleAndAlts(attr);
  if (!title) return null;
  const coverRel = (item.relationships || []).find((r) => r.type === "cover_art");
  const fileName = coverRel?.attributes?.fileName;
  const rawCoverUrl = fileName ? `https://uploads.mangadex.org/covers/${item.id}/${fileName}.512.jpg` : "";
  if (!rawCoverUrl) return null;
  const authors = [];
  const artists = [];
  for (const rel of item.relationships || []) {
    if (rel.type === "author" && rel.attributes?.name) authors.push(rel.attributes.name);
    if (rel.type === "artist" && rel.attributes?.name) artists.push(rel.attributes.name);
  }
  const genres = [];
  const themes = [];
  const tags = [];
  for (const t of attr.tags || []) {
    const name = pickLocalizedString(t?.attributes?.name);
    if (!name) continue;
    const group = t?.attributes?.group;
    if (group === "genre") genres.push(name);
    else if (group === "theme") themes.push(name);
    else tags.push(name);
  }
  const type = inferTypeFromCountryOrTags(
    attr.originalLanguage,
    [...genres, ...themes, ...tags],
    title
  );
  const stat = statsMap[item.id] || {};
  const bayesian = stat?.rating?.bayesian ?? stat?.rating?.average ?? 0;
  const rating = bayesian ? Number(Number(bayesian).toFixed(2)) : 8.2;
  const follows = Number(stat?.follows || 0);
  const ratingCount = Number(
    Object.values(stat?.rating?.distribution || {}).reduce(
      (a, b) => a + Number(b || 0),
      0
    )
  ) || Math.max(12, Math.floor(follows / 45));
  const lastChNum = attr.lastChapter ? parseChapterNumber(attr.lastChapter) : 0;
  const lastCh = lastChNum > 0 ? `Ch.${lastChNum}` : attr.lastChapter ? `Ch.${attr.lastChapter}` : void 0;
  const trackerUrls = {
    MangaDex: `https://mangadex.org/title/${item.id}`
  };
  if (attr.links?.mal) trackerUrls.MyAnimeList = `https://myanimelist.net/manga/${attr.links.mal}`;
  if (attr.links?.al) trackerUrls.AniList = `https://anilist.co/manga/${attr.links.al}`;
  if (attr.links?.mu) trackerUrls.MangaUpdates = `https://www.mangaupdates.com/series.html?id=${attr.links.mu}`;
  if (attr.links?.kt) trackerUrls.Kitsu = `https://kitsu.io/manga/${attr.links.kt}`;
  const now = Date.now();
  const updatedAt = attr.updatedAt || (/* @__PURE__ */ new Date()).toISOString();
  return {
    id: makeSeriesId(title),
    slug: slugify(title),
    title,
    altTitles,
    hasEnglishTitle,
    hasEnglishChapters: true,
    synopsis: pickLocalizedString(attr.description) || "No synopsis available yet.",
    rawCoverUrl,
    coverUrl: proxyImageUrl(rawCoverUrl, "mangadex"),
    type,
    year: attr.year || void 0,
    status: normalizeStatus(attr.status),
    contentRating: normalizeRating(attr.contentRating),
    demographic: attr.publicationDemographic ? attr.publicationDemographic.charAt(0).toUpperCase() + attr.publicationDemographic.slice(1) : void 0,
    authors: authors.length ? [...new Set(authors)] : ["Unknown"],
    artists: artists.length ? [...new Set(artists)] : authors.length ? [...new Set(authors)] : ["Unknown"],
    genres: [...new Set(genres)],
    themes: [...new Set(themes)],
    tags: [...new Set(tags)],
    rating,
    ratingCount,
    follows,
    latestChapter: lastCh,
    latestChapterNum: lastChNum || void 0,
    latestUpdatedAt: updatedAt,
    sources: [
      {
        source: "mangadex",
        sourceName: "MangaDex",
        externalId: item.id,
        url: `https://mangadex.org/title/${item.id}`,
        lastSyncedAt: now
      }
    ],
    sourceIds: { mangadex: item.id },
    trackerUrls
  };
}
async function fetchStatsBatch(ids) {
  if (!ids.length) return {};
  try {
    const params = new URLSearchParams();
    ids.slice(0, 100).forEach((id) => params.append("manga[]", id));
    const res = await fetch(`${BASE}/statistics/manga?${params.toString()}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(8e3)
    });
    if (!res.ok) return {};
    const json = await res.json();
    return json?.statistics || {};
  } catch {
    return {};
  }
}
async function crawlMangaDexFeed(options) {
  const {
    order = "followedCount",
    limit = 100,
    offset = 0,
    originalLanguage,
    ratings = ["Safe", "Suggestive", "Erotica"],
    withStats = true
  } = options;
  const params = new URLSearchParams();
  params.set("limit", String(Math.min(100, limit)));
  params.set("offset", String(offset));
  params.append("includes[]", "cover_art");
  params.append("includes[]", "author");
  params.append("includes[]", "artist");
  params.append("availableTranslatedLanguage[]", "en");
  params.set(`order[${order}]`, "desc");
  params.set("hasAvailableChapters", "true");
  ratings.forEach((r) => params.append("contentRating[]", MANGADEX_RATINGS[r] || "safe"));
  if (originalLanguage?.length) {
    originalLanguage.forEach((l) => params.append("originalLanguage[]", l));
  }
  const res = await fetch(`${BASE}/manga?${params.toString()}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(1e4)
  });
  if (!res.ok) throw new Error(`MangaDex HTTP ${res.status}`);
  const data = await res.json();
  const list = data?.data || [];
  const stats = withStats ? await fetchStatsBatch(list.map((m) => m.id)) : {};
  const out = [];
  for (const item of list) {
    const mapped = mapMangaDexEntity(item, stats);
    if (mapped) {
      if (order === "latestUploadedChapter") mapped.isHot = true;
      if (order === "createdAt") mapped.isNew = true;
      out.push(mapped);
    }
  }
  return out;
}
async function crawlMangaDexLatestChapters(offset = 0) {
  const params = new URLSearchParams();
  params.set("limit", "100");
  params.set("offset", String(offset));
  params.append("translatedLanguage[]", "en");
  params.set("order[readableAt]", "desc");
  params.append("contentRating[]", "safe");
  params.append("contentRating[]", "suggestive");
  params.set("includeFutureUpdates", "0");
  const res = await fetch(`${BASE}/chapter?${params.toString()}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(9e3)
  });
  if (!res.ok) return [];
  const data = await res.json();
  const updates = [];
  for (const ch of data?.data || []) {
    const mangaRel = (ch.relationships || []).find((r) => r.type === "manga");
    if (!mangaRel?.id) continue;
    if (ch.attributes?.externalUrl && Number(ch.attributes?.pages || 0) === 0) continue;
    const rawNum = ch.attributes?.chapter;
    const chNum = parseChapterNumber(rawNum);
    updates.push({
      mangaId: mangaRel.id,
      chapterLabel: rawNum ? `Ch.${rawNum}` : "Oneshot",
      chapterNum: chNum,
      readableAt: ch.attributes?.readableAt || ch.attributes?.publishAt || (/* @__PURE__ */ new Date()).toISOString()
    });
  }
  return updates;
}
async function searchMangaDex(query, limit = 24) {
  const params = new URLSearchParams();
  params.set("title", query);
  params.set("limit", String(limit));
  params.append("includes[]", "cover_art");
  params.append("includes[]", "author");
  params.append("includes[]", "artist");
  params.append("availableTranslatedLanguage[]", "en");
  params.set("order[relevance]", "desc");
  params.append("contentRating[]", "safe");
  params.append("contentRating[]", "suggestive");
  params.append("contentRating[]", "erotica");
  const res = await fetch(`${BASE}/manga?${params.toString()}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(9e3)
  });
  if (!res.ok) return [];
  const data = await res.json();
  const list = data?.data || [];
  const stats = await fetchStatsBatch(list.map((m) => m.id));
  return list.map((item) => mapMangaDexEntity(item, stats)).filter((x) => Boolean(x));
}
async function fetchMangaDexChapters(mangaId) {
  const chapters = [];
  const seenKey = /* @__PURE__ */ new Set();
  for (let offset = 0; offset < 2500; offset += 100) {
    const params = new URLSearchParams();
    params.set("limit", "100");
    params.set("offset", String(offset));
    params.append("translatedLanguage[]", "en");
    params.append("includes[]", "scanlation_group");
    params.set("order[chapter]", "desc");
    params.append("contentRating[]", "safe");
    params.append("contentRating[]", "suggestive");
    params.append("contentRating[]", "erotica");
    params.append("contentRating[]", "pornographic");
    const res = await fetch(`${BASE}/manga/${mangaId}/feed?${params.toString()}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(1e4)
    });
    if (!res.ok) break;
    const data = await res.json();
    const rows = data?.data || [];
    if (!rows.length) break;
    for (const ch of rows) {
      const attr = ch.attributes || {};
      if (attr.externalUrl && Number(attr.pages || 0) === 0) continue;
      const groupRel = (ch.relationships || []).find((r) => r.type === "scanlation_group");
      const groupName = groupRel?.attributes?.name || "MangaDex Scan";
      const chStr = attr.chapter ? String(attr.chapter) : "0";
      const chNum = parseChapterNumber(chStr);
      const dedupeKey = `${chNum}:${groupName}`;
      if (seenKey.has(dedupeKey)) continue;
      seenKey.add(dedupeKey);
      chapters.push({
        id: `md:${ch.id}`,
        source: "mangadex",
        sourceName: "MangaDex",
        chapter: chStr,
        chapterNum: chNum,
        volume: attr.volume || void 0,
        title: attr.title || void 0,
        lang: "en",
        langName: langCodeToName("en"),
        scanlationGroup: groupName,
        publishedAt: attr.readableAt || attr.publishAt || attr.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
        pagesCount: attr.pages || void 0
      });
    }
    if (rows.length < 100) break;
  }
  return chapters;
}
async function fetchMangaDexPages(rawChapterId, quality = "dataSaver") {
  const id = rawChapterId.replace(/^md:/, "");
  const res = await fetch(`${BASE}/at-home/server/${id}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(9e3)
  });
  if (!res.ok) throw new Error(`MangaDex At-Home HTTP ${res.status}`);
  const data = await res.json();
  const baseUrl = data?.baseUrl;
  const hash = data?.chapter?.hash;
  const files = quality === "data" && data?.chapter?.data?.length ? data.chapter.data : data?.chapter?.dataSaver || data?.chapter?.data || [];
  if (!baseUrl || !hash || !files.length) return [];
  const folder = quality === "data" && data?.chapter?.data?.length ? "data" : "data-saver";
  return files.map((file, index) => {
    const rawUrl = `${baseUrl}/${folder}/${hash}/${file}`;
    return {
      index,
      rawUrl,
      url: proxyImageUrl(rawUrl, "mangadex")
    };
  });
}

// server/sources/anilist.ts
var ANILIST_ENDPOINT = "https://graphql.anilist.co";
var MEDIA_QUERY = `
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
function cleanSynopsis(raw) {
  if (!raw) return "No synopsis available yet.";
  return raw.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#039;/g, "'").trim();
}
function mapAniListMedia(m) {
  const enTitle = m?.title?.english ? String(m.title.english).trim() : "";
  const romaji = m?.title?.romaji ? String(m.title.romaji).trim() : "";
  const native = m?.title?.native ? String(m.title.native).trim() : "";
  const synonyms = (m?.synonyms || []).map((s) => String(s).trim()).filter(Boolean);
  const cleanEn = (enTitle && isCleanEnglishTitle(enTitle) ? enTitle : "") || synonyms.find((s) => isCleanEnglishTitle(s)) || (romaji && isCleanEnglishTitle(romaji) ? romaji : "");
  const title = cleanEn || enTitle || romaji || native;
  const rawCoverUrl = m?.coverImage?.extraLarge || m?.coverImage?.large || "";
  if (!title || !rawCoverUrl) return null;
  const altTitles = [];
  for (const cand of [enTitle, romaji, native, ...synonyms]) {
    if (cand && cand !== title && !altTitles.includes(cand)) altTitles.push(cand);
  }
  const authors = [];
  const artists = [];
  for (const edge of m?.staff?.edges || []) {
    const name = edge?.node?.name?.full;
    const role = (edge?.role || "").toLowerCase();
    if (!name) continue;
    if (role.includes("art")) artists.push(name);
    else authors.push(name);
  }
  const genres = m?.genres || [];
  const themes = [];
  const tags = [];
  for (const t of m?.tags || []) {
    if (t?.isGeneralSpoiler || !t?.name) continue;
    if (t.category?.toLowerCase().includes("theme")) themes.push(t.name);
    else tags.push(t.name);
  }
  const type = inferTypeFromCountryOrTags(
    m?.countryOfOrigin,
    [...genres, ...themes, ...tags],
    title
  );
  const score100 = m?.meanScore || m?.averageScore || 78;
  const rating = Number((score100 / 10).toFixed(2));
  const follows = Number(m?.favourites || Math.floor((m?.popularity || 1e3) * 0.25));
  const contentRating = genres.includes("Ecchi") ? "Suggestive" : "Safe";
  const trackerUrls = {
    AniList: m.siteUrl || `https://anilist.co/manga/${m.id}`
  };
  if (m.idMal) {
    trackerUrls.MyAnimeList = `https://myanimelist.net/manga/${m.idMal}`;
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  return {
    id: makeSeriesId(title),
    slug: slugify(title),
    title,
    altTitles: altTitles.slice(0, 12),
    hasEnglishTitle: Boolean(cleanEn),
    hasEnglishChapters: false,
    // Enabled once merged with MangaDex/WeebCentral/MangaPill/Asura
    synopsis: cleanSynopsis(m?.description),
    rawCoverUrl,
    coverUrl: proxyImageUrl(rawCoverUrl, "anilist"),
    bannerUrl: m?.bannerImage ? proxyImageUrl(m.bannerImage, "anilist") : void 0,
    type,
    year: m?.startDate?.year || void 0,
    status: normalizeStatus(m?.status),
    contentRating,
    authors: authors.length ? [...new Set(authors)] : ["Unknown"],
    artists: artists.length ? [...new Set(artists)] : authors.length ? [...new Set(authors)] : ["Unknown"],
    genres: [...new Set(genres)],
    themes: [...new Set(themes)].slice(0, 12),
    tags: [...new Set(tags)].slice(0, 24),
    rating,
    ratingCount: Math.max(45, Math.floor((m?.popularity || 500) / 18)),
    follows,
    latestChapter: m?.chapters ? `Ch.${m.chapters}` : void 0,
    latestChapterNum: m?.chapters || void 0,
    latestUpdatedAt: nowIso,
    sources: [
      {
        source: "anilist",
        sourceName: "AniList",
        externalId: String(m.id),
        url: m.siteUrl || `https://anilist.co/manga/${m.id}`,
        lastSyncedAt: Date.now()
      }
    ],
    sourceIds: { anilist: String(m.id) },
    trackerUrls
  };
}
async function crawlAniList(options) {
  const { page = 1, sort = ["TRENDING_DESC"], perPage = 50, country, search } = options;
  const res = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "MangaPulse/1.0"
    },
    body: JSON.stringify({
      query: MEDIA_QUERY,
      variables: {
        page,
        perPage,
        sort,
        country,
        search
      }
    }),
    signal: AbortSignal.timeout(9e3)
  });
  if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
  const json = await res.json();
  const list = json?.data?.Page?.media || [];
  return list.map(mapAniListMedia).filter((x) => Boolean(x));
}

// server/sources/weebcentral.ts
import * as cheerio from "cheerio";
var BASE2 = "https://weebcentral.com";
var HEADERS2 = {
  "User-Agent": "MangaPulse/1.0",
  Accept: "text/html,application/xhtml+xml"
};
function parseRelativeTime(text) {
  const s = text.trim().toLowerCase();
  const now = Date.now();
  const m = s.match(/(\d+)\s*(sec|min|hour|hr|day|week|month|year)/);
  if (!m) {
    const parsed = Date.parse(text);
    return Number.isNaN(parsed) ? new Date(now).toISOString() : new Date(parsed).toISOString();
  }
  const n = parseInt(m[1], 10);
  const unit = m[2];
  const mult = {
    sec: 1e3,
    min: 6e4,
    hour: 36e5,
    hr: 36e5,
    day: 864e5,
    week: 6048e5,
    month: 2592e6,
    year: 31536e6
  };
  return new Date(now - n * (mult[unit] || 6e4)).toISOString();
}
async function crawlWeebCentralUpdates(page = 1) {
  const res = await fetch(`${BASE2}/latest-updates/${page}`, {
    headers: HEADERS2,
    signal: AbortSignal.timeout(9e3)
  });
  if (!res.ok) throw new Error(`WeebCentral HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  $("article").each((_, el) => {
    const art = $(el);
    const seriesHref = art.find('a[href*="/series/"]').first().attr("href") || "";
    const idMatch = seriesHref.match(/\/series\/([A-Z0-9]+)/i);
    if (!idMatch) return;
    const extId = idMatch[1];
    if (seen.has(extId)) return;
    seen.add(extId);
    const title = art.attr("data-tip")?.trim() || art.find(".truncate").first().text().trim() || art.find("img").attr("alt")?.replace(/\s+cover$/i, "").trim() || "";
    if (!title) return;
    const rawCover = art.find("img").attr("src") || art.find("source").attr("srcset")?.split(" ")[0] || `https://temp.compsci88.com/cover/normal/${extId}.jpg`;
    const upgradedCover = rawCover.replace("/cover/small/", "/cover/normal/");
    const chText = art.find('a[href*="/chapters/"]').first().text().trim();
    const chNum = parseChapterNumber(chText);
    const timeEl = art.find("time").attr("datetime") || art.find("time").text().trim();
    const latestUpdatedAt = timeEl ? parseRelativeTime(timeEl) : (/* @__PURE__ */ new Date()).toISOString();
    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: [],
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: true,
      synopsis: `Synced live from WeebCentral English chapter feed.`,
      rawCoverUrl: upgradedCover,
      coverUrl: proxyImageUrl(upgradedCover, "weebcentral"),
      type: inferTypeFromCountryOrTags(void 0, [], title),
      status: "Releasing",
      contentRating: "Safe",
      authors: ["Unknown"],
      artists: ["Unknown"],
      genres: [],
      themes: [],
      tags: [],
      rating: 8.4,
      ratingCount: 64,
      follows: 1200,
      latestChapter: chNum > 0 ? `Ch.${chNum}` : chText || void 0,
      latestChapterNum: chNum > 0 ? chNum : void 0,
      latestUpdatedAt,
      isHot: true,
      sources: [
        {
          source: "weebcentral",
          sourceName: "WeebCentral",
          externalId: extId,
          url: `${BASE2}/series/${extId}`,
          lastSyncedAt: Date.now()
        }
      ],
      sourceIds: { weebcentral: extId },
      trackerUrls: {
        WeebCentral: `${BASE2}/series/${extId}`
      }
    });
  });
  return out;
}
async function crawlWeebCentralCatalogPage(options) {
  const { offset = 0, limit = 32, includedType, sort = "Popularity" } = options;
  const params = new URLSearchParams();
  params.set("sort", sort.replace("+", " "));
  params.set("order", "Descending");
  params.set("official", "Any");
  params.set("anime", "Any");
  params.set("adult", "Any");
  params.set("display_mode", "Full Display");
  params.set("limit", String(limit));
  params.set("offset", String(offset));
  if (includedType && includedType !== "Other") {
    params.set("included_type", includedType);
  }
  const res = await fetch(`${BASE2}/search/data?${params.toString()}`, {
    headers: { ...HEADERS2, "HX-Request": "true" },
    signal: AbortSignal.timeout(1e4)
  });
  if (!res.ok) throw new Error(`WeebCentral search HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  $("article.bg-base-300").each((idx, el) => {
    const art = $(el);
    const href = art.find('a[href*="/series/"]').first().attr("href") || "";
    const idMatch = href.match(/\/series\/([A-Z0-9]+)/i);
    if (!idMatch) return;
    const extId = idMatch[1];
    if (seen.has(extId)) return;
    seen.add(extId);
    const title = art.find("a.link.link-hover").first().text().trim() || art.find("div.truncate").first().text().trim() || art.find("img").attr("alt")?.replace(/\s+cover$/i, "").trim() || "";
    if (!title) return;
    const rawCover = art.find('source[media*="768"]').attr("srcset") || art.find("img").attr("src") || `https://temp.compsci88.com/cover/normal/${extId}.jpg`;
    const upgradedCover = rawCover.replace("/cover/small/", "/cover/normal/");
    const allText = art.text();
    const typeMatch = allText.match(/\b(Manga|Manhwa|Manhua|OEL)\b/i);
    const statusMatch = allText.match(/\b(Ongoing|Complete|Completed|Hiatus|Canceled)\b/i);
    const yearMatch = allText.match(/\b(19\d\d|20[0-2]\d)\b/);
    const type = includedType ? includedType : typeMatch?.[1]?.toLowerCase() === "manhwa" ? "Manhwa" : typeMatch?.[1]?.toLowerCase() === "manhua" ? "Manhua" : typeMatch?.[1]?.toLowerCase() === "oel" ? "Other" : "Manga";
    const genres = [];
    art.find('span.badge, a[href*="included_tag"]').each((_, b) => {
      const g = $(b).text().trim();
      if (g && g.length < 28 && !genres.includes(g)) genres.push(g);
    });
    const authors = [];
    art.find('a[href*="author="]').each((_, a) => {
      const au = $(a).text().trim();
      if (au && !authors.includes(au)) authors.push(au);
    });
    const popRank = offset + idx + 1;
    const follows = Math.max(800, Math.round(45e3 / Math.sqrt(popRank)));
    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: [],
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: true,
      synopsis: "Popular English series indexed from WeebCentral.",
      rawCoverUrl: upgradedCover,
      coverUrl: proxyImageUrl(upgradedCover, "weebcentral"),
      type,
      year: yearMatch ? parseInt(yearMatch[1], 10) : void 0,
      status: normalizeStatus(statusMatch?.[1]),
      contentRating: "Safe",
      authors: authors.length ? authors : ["Unknown"],
      artists: authors.length ? authors : ["Unknown"],
      genres: genres.slice(0, 10),
      themes: [],
      tags: [],
      rating: Number(Math.max(7.6, 9.3 - popRank * 12e-4).toFixed(2)),
      ratingCount: Math.max(40, Math.round(follows / 25)),
      follows,
      latestUpdatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      sources: [
        {
          source: "weebcentral",
          sourceName: "WeebCentral",
          externalId: extId,
          url: `${BASE2}/series/${extId}`,
          lastSyncedAt: Date.now()
        }
      ],
      sourceIds: { weebcentral: extId },
      trackerUrls: {
        WeebCentral: `${BASE2}/series/${extId}`
      }
    });
  });
  return out;
}
async function searchWeebCentral(query) {
  const url = `${BASE2}/search/data?text=${encodeURIComponent(query)}&display_mode=Full+Display`;
  const res = await fetch(url, {
    headers: { ...HEADERS2, "HX-Request": "true" },
    signal: AbortSignal.timeout(8e3)
  });
  if (!res.ok) return [];
  const html = await res.text();
  const $ = cheerio.load(html);
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  $("article.bg-base-300, article").each((_, el) => {
    const art = $(el);
    const href = art.find('a[href*="/series/"]').first().attr("href") || "";
    const idMatch = href.match(/\/series\/([A-Z0-9]+)/i);
    if (!idMatch) return;
    const extId = idMatch[1];
    if (seen.has(extId)) return;
    seen.add(extId);
    const title = art.find("a.link.link-hover").first().text().trim() || art.find("img").attr("alt")?.replace(/\s+cover$/i, "").trim() || art.attr("data-tip")?.trim() || "";
    if (!title) return;
    const rawCover = art.find("img").attr("src") || `https://temp.compsci88.com/cover/normal/${extId}.jpg`;
    const allText = art.text();
    const typeMatch = allText.match(/\b(Manga|Manhwa|Manhua|OEL)\b/i);
    const statusMatch = allText.match(/\b(Ongoing|Complete|Completed|Hiatus|Canceled)\b/i);
    const yearMatch = allText.match(/\b(19\d\d|20[0-2]\d)\b/);
    const type = typeMatch?.[1]?.toLowerCase() === "manhwa" ? "Manhwa" : typeMatch?.[1]?.toLowerCase() === "manhua" ? "Manhua" : typeMatch?.[1]?.toLowerCase() === "oel" ? "Other" : "Manga";
    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: [],
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: true,
      synopsis: "Aggregated from WeebCentral.",
      rawCoverUrl: rawCover,
      coverUrl: proxyImageUrl(rawCover, "weebcentral"),
      type,
      year: yearMatch ? parseInt(yearMatch[1], 10) : void 0,
      status: normalizeStatus(statusMatch?.[1]),
      contentRating: "Safe",
      authors: ["Unknown"],
      artists: ["Unknown"],
      genres: [],
      themes: [],
      tags: [],
      rating: 8.5,
      ratingCount: 80,
      follows: 1500,
      latestUpdatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      sources: [
        {
          source: "weebcentral",
          sourceName: "WeebCentral",
          externalId: extId,
          url: `${BASE2}/series/${extId}`,
          lastSyncedAt: Date.now()
        }
      ],
      sourceIds: { weebcentral: extId },
      trackerUrls: {
        WeebCentral: `${BASE2}/series/${extId}`
      }
    });
  });
  return out;
}
async function fetchWeebCentralDetailsAndChapters(extId) {
  const [seriesHtml, chaptersHtml] = await Promise.all([
    fetch(`${BASE2}/series/${extId}`, {
      headers: HEADERS2,
      signal: AbortSignal.timeout(8e3)
    }).then((r) => r.ok ? r.text() : "").catch(() => ""),
    fetch(`${BASE2}/series/${extId}/full-chapter-list`, {
      headers: { ...HEADERS2, "HX-Request": "true" },
      signal: AbortSignal.timeout(9e3)
    }).then((r) => r.ok ? r.text() : "").catch(() => "")
  ]);
  let synopsis;
  const genres = [];
  const authors = [];
  let year;
  let type;
  if (seriesHtml) {
    const $s = cheerio.load(seriesHtml);
    const desc = $s("section p.whitespace-pre-line").first().text().trim();
    if (desc) synopsis = desc;
    $s('a[href*="included_tag="]').each((_, a) => {
      const g = $s(a).text().trim();
      if (g && !genres.includes(g)) genres.push(g);
    });
    $s('a[href*="author="]').each((_, a) => {
      const au = $s(a).text().trim();
      if (au && !authors.includes(au)) authors.push(au);
    });
    const bodyText = $s("main").text();
    const ym = bodyText.match(/Released:\s*(19\d\d|20[0-2]\d)/i);
    if (ym) year = parseInt(ym[1], 10);
    if (/Type:\s*Manhwa/i.test(bodyText)) type = "Manhwa";
    else if (/Type:\s*Manhua/i.test(bodyText)) type = "Manhua";
    else if (/Type:\s*OEL/i.test(bodyText)) type = "Other";
    else if (/Type:\s*Manga/i.test(bodyText)) type = "Manga";
  }
  const chapters = [];
  const seenChIds = /* @__PURE__ */ new Set();
  if (chaptersHtml) {
    const $c = cheerio.load(chaptersHtml);
    $c('a[href*="/chapters/"]').each((_, el) => {
      const a = $c(el);
      const href = a.attr("href") || "";
      const chMatch = href.match(/\/chapters\/([A-Z0-9]+)/i);
      if (!chMatch) return;
      const chId = chMatch[1];
      if (seenChIds.has(chId)) return;
      seenChIds.add(chId);
      const label = a.find("span.grow span").first().text().trim() || a.text().trim();
      const chNum = parseChapterNumber(label);
      const chStr = chNum > 0 ? String(chNum) : label.replace(/Chapter\s*/i, "").trim() || "1";
      const timeRaw = a.find("time").attr("datetime") || a.find("time").text().trim();
      chapters.push({
        id: `wc:${chId}`,
        source: "weebcentral",
        sourceName: "WeebCentral",
        chapter: chStr,
        chapterNum: chNum,
        title: label.includes(":") ? label.split(":").slice(1).join(":").trim() : void 0,
        lang: "en",
        langName: "English",
        scanlationGroup: "WeebCentral Mirror",
        publishedAt: timeRaw ? parseRelativeTime(timeRaw) : (/* @__PURE__ */ new Date()).toISOString(),
        externalUrl: `${BASE2}/chapters/${chId}`
      });
    });
  }
  return {
    chapters,
    synopsis,
    genres: genres.length ? genres : void 0,
    authors: authors.length ? authors : void 0,
    year,
    type
  };
}
async function fetchWeebCentralPages(rawChapterId) {
  const id = rawChapterId.replace(/^wc:/, "");
  const res = await fetch(
    `${BASE2}/chapters/${id}/images?is_prev=False&current_page=1&reading_style=long_strip`,
    {
      headers: { ...HEADERS2, "HX-Request": "true" },
      signal: AbortSignal.timeout(14e3)
    }
  );
  if (!res.ok) throw new Error(`WeebCentral Pages HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const pages = [];
  $("img").each((_, img) => {
    const src = $(img).attr("src") || $(img).attr("data-src") || "";
    if (!src || src.includes("broken_image") || src.includes("/static/")) return;
    pages.push({
      index: pages.length,
      rawUrl: src,
      url: proxyImageUrl(src, "weebcentral")
    });
  });
  return pages;
}

// server/sources/asurascans.ts
var BASE3 = "https://asurascans.com";
var HEADERS3 = {
  "User-Agent": "MangaPulse/1.0",
  Accept: "text/html,application/xhtml+xml"
};
function decodeAstroValue(v) {
  if (Array.isArray(v)) {
    if (v.length === 2 && v[0] === 0) return decodeAstroValue(v[1]);
    if (v.length === 2 && v[0] === 1 && Array.isArray(v[1])) return v[1].map(decodeAstroValue);
    return v.map(decodeAstroValue);
  }
  if (v && typeof v === "object") {
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = decodeAstroValue(val);
    return out;
  }
  return v;
}
function mapAsuraType(raw) {
  const s = (raw || "").toLowerCase();
  if (s === "manhwa" || s === "webtoon") return "Manhwa";
  if (s === "manhua") return "Manhua";
  if (s === "manga") return "Manga";
  return "Manhwa";
}
async function crawlAsuraScansPage(page = 1) {
  const res = await fetch(`${BASE3}/browse?page=${page}`, {
    headers: HEADERS3,
    signal: AbortSignal.timeout(9e3)
  });
  if (!res.ok) throw new Error(`AsuraScans HTTP ${res.status}`);
  const html = await res.text();
  const match = html.match(/props="(\{[^"]*initialSeries[^"]*\})"/);
  if (!match) return { series: [], totalPages: 1 };
  const decoded = match[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  const rawProps = JSON.parse(decoded);
  const rawList = decodeAstroValue(rawProps.initialSeries || []);
  const totalPages = Number(decodeAstroValue(rawProps.initialTotalPages || 1)) || 1;
  const out = [];
  const now = Date.now();
  for (const item of Array.isArray(rawList) ? rawList : []) {
    const title = String(item?.title || "").trim();
    const rawCover = String(item?.cover || "").trim();
    if (!title || !rawCover) continue;
    const altTitles = Array.isArray(item?.alt_titles) ? item.alt_titles.map((x) => String(x).trim()).filter(Boolean) : [];
    const genres = Array.isArray(item?.genres) ? item.genres.map((g) => g?.name).filter(Boolean) : [];
    const chaptersArr = Array.isArray(item?.latest_chapters) ? item.latest_chapters : [];
    const publicChapters = chaptersArr.filter((c) => !c?.is_premium);
    const topChapter = publicChapters[0] || chaptersArr[0];
    const chNum = Number(topChapter?.number) || Number(item?.chapter_count) || 0;
    const publicUrl = item?.public_url ? `${BASE3}${item.public_url}` : `${BASE3}/comics/${item.slug}`;
    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: altTitles.slice(0, 12),
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: true,
      synopsis: stripHtmlTags(String(item?.description || "")) || "Popular English series indexed from AsuraScans.",
      rawCoverUrl: rawCover,
      coverUrl: proxyImageUrl(rawCover, "asurascans"),
      bannerUrl: item?.banner ? proxyImageUrl(String(item.banner), "asurascans") : void 0,
      type: mapAsuraType(item?.type),
      status: normalizeStatus(item?.status),
      contentRating: "Safe",
      authors: item?.author ? [String(item.author)] : ["Unknown"],
      artists: item?.artist ? [String(item.artist)] : item?.author ? [String(item.author)] : ["Unknown"],
      genres: genres.slice(0, 10),
      themes: [],
      tags: ["AsuraScans"],
      rating: Number(item?.rating) ? Number(Number(item.rating).toFixed(2)) : 8.7,
      ratingCount: Math.max(40, Math.floor((Number(item?.bookmark_count) || 500) / 10)),
      follows: Number(item?.bookmark_count) || 2500,
      latestChapter: chNum > 0 ? `Ch.${chNum}` : void 0,
      latestChapterNum: chNum > 0 ? chNum : void 0,
      latestUpdatedAt: item?.last_chapter_at || item?.updated_at || (/* @__PURE__ */ new Date()).toISOString(),
      isHot: true,
      sources: [
        {
          source: "asurascans",
          sourceName: "AsuraScans",
          externalId: String(item?.slug || item?.id),
          url: publicUrl,
          lastSyncedAt: now
        }
      ],
      sourceIds: { asurascans: String(item?.slug || item?.id) },
      trackerUrls: { AsuraScans: publicUrl }
    });
  }
  return { series: out, totalPages };
}

// server/sources/mangapill.ts
import * as cheerio2 from "cheerio";
var BASE4 = "https://mangapill.com";
var HEADERS4 = {
  "User-Agent": "MangaPulse/1.0",
  Accept: "text/html,application/xhtml+xml"
};
async function crawlMangaPillLatest() {
  const res = await fetch(`${BASE4}/chapters`, {
    headers: HEADERS4,
    signal: AbortSignal.timeout(9e3)
  });
  if (!res.ok) throw new Error(`MangaPill HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio2.load(html);
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  $('a[href^="/manga/"]').each((_, el) => {
    const link = $(el);
    const href = link.attr("href") || "";
    const match = href.match(/^(\/manga\/\d+\/[^/?#]+)/);
    if (!match) return;
    const extId = match[1];
    if (seen.has(extId)) return;
    const card = link.closest("div");
    const title = link.text().trim() || card.find("div.font-black").first().text().trim();
    if (!title || title.length < 2 || /novel$/i.test(title)) return;
    const imgEl = card.parent().find("img").first();
    const rawCover = imgEl.attr("data-src") || imgEl.attr("src") || "";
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
      synopsis: "Aggregated from MangaPill English chapter feed.",
      rawCoverUrl: rawCover,
      coverUrl: proxyImageUrl(rawCover, "mangapill"),
      type: inferTypeFromCountryOrTags(void 0, [], title),
      status: "Releasing",
      contentRating: "Safe",
      authors: ["Unknown"],
      artists: ["Unknown"],
      genres: [],
      themes: [],
      tags: [],
      rating: 8.3,
      ratingCount: 42,
      follows: 950,
      latestChapter: chNum > 0 ? `Ch.${chNum}` : void 0,
      latestChapterNum: chNum > 0 ? chNum : void 0,
      latestUpdatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      isHot: true,
      sources: [
        {
          source: "mangapill",
          sourceName: "MangaPill",
          externalId: extId,
          url: `${BASE4}${extId}`,
          lastSyncedAt: Date.now()
        }
      ],
      sourceIds: { mangapill: extId },
      trackerUrls: {
        MangaPill: `${BASE4}${extId}`
      }
    });
  });
  return out;
}
async function searchMangaPill(query) {
  const res = await fetch(`${BASE4}/search?q=${encodeURIComponent(query)}`, {
    headers: HEADERS4,
    signal: AbortSignal.timeout(8e3)
  });
  if (!res.ok) return [];
  const html = await res.text();
  const $ = cheerio2.load(html);
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  $('a[href^="/manga/"]').each((_, el) => {
    const a = $(el);
    const href = a.attr("href") || "";
    const match = href.match(/^(\/manga\/\d+\/[^/?#]+)/);
    if (!match) return;
    const extId = match[1];
    if (seen.has(extId)) return;
    const parent = a.parent();
    const img = parent.find("img").first().length ? parent.find("img").first() : a.find("img").first();
    const rawCover = img.attr("data-src") || img.attr("src") || "";
    const title = parent.find("div.font-black, div.leading-tight").first().text().trim() || a.text().trim();
    if (!title || title.length < 2 || !rawCover) return;
    if (/novel$/i.test(title)) return;
    seen.add(extId);
    const metaText = parent.text();
    const type = /manhwa/i.test(metaText) ? "Manhwa" : /manhua/i.test(metaText) ? "Manhua" : "Manga";
    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: [],
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: true,
      synopsis: "Indexed via MangaPill.",
      rawCoverUrl: rawCover,
      coverUrl: proxyImageUrl(rawCover, "mangapill"),
      type,
      status: "Releasing",
      contentRating: "Safe",
      authors: ["Unknown"],
      artists: ["Unknown"],
      genres: [],
      themes: [],
      tags: [],
      rating: 8.3,
      ratingCount: 38,
      follows: 900,
      latestUpdatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      sources: [
        {
          source: "mangapill",
          sourceName: "MangaPill",
          externalId: extId,
          url: `${BASE4}${extId}`,
          lastSyncedAt: Date.now()
        }
      ],
      sourceIds: { mangapill: extId },
      trackerUrls: {
        MangaPill: `${BASE4}${extId}`
      }
    });
  });
  return out;
}
async function fetchMangaPillChapters(extPath) {
  const path3 = extPath.startsWith("/") ? extPath : `/${extPath}`;
  const res = await fetch(`${BASE4}${path3}`, {
    headers: HEADERS4,
    signal: AbortSignal.timeout(8e3)
  });
  if (!res.ok) return { chapters: [] };
  const html = await res.text();
  const $ = cheerio2.load(html);
  const synopsis = $("p.text-sm.text-secondary").first().text().trim() || void 0;
  const genres = [];
  $('a[href^="/search?genre="]').each((_, g) => {
    const t = $(g).text().trim();
    if (t && !genres.includes(t)) genres.push(t);
  });
  const infoText = $("div.grid").first().text();
  const ym = infoText.match(/\b(19\d\d|20[0-2]\d)\b/);
  const year = ym ? parseInt(ym[1], 10) : void 0;
  const status = infoText ? normalizeStatus(infoText) : void 0;
  const chapters = [];
  const seen = /* @__PURE__ */ new Set();
  $('#chapters a[href^="/chapters/"], a[href^="/chapters/"]').each((_, el) => {
    const a = $(el);
    const href = a.attr("href") || "";
    if (!href || seen.has(href)) return;
    seen.add(href);
    const label = a.text().trim();
    const chNum = parseChapterNumber(label);
    chapters.push({
      id: `mp:${href}`,
      source: "mangapill",
      sourceName: "MangaPill",
      chapter: chNum > 0 ? String(chNum) : label.replace(/Chapter\s*/i, "").trim() || "1",
      chapterNum: chNum,
      lang: "en",
      langName: "English",
      scanlationGroup: "MangaPill Mirror",
      publishedAt: (/* @__PURE__ */ new Date()).toISOString(),
      externalUrl: `${BASE4}${href}`
    });
  });
  return {
    chapters,
    synopsis,
    genres: genres.length ? genres : void 0,
    year,
    status
  };
}
async function fetchMangaPillPages(rawChapterId) {
  const path3 = rawChapterId.replace(/^mp:/, "");
  const res = await fetch(`${BASE4}${path3}`, {
    headers: HEADERS4,
    signal: AbortSignal.timeout(9e3)
  });
  if (!res.ok) throw new Error(`MangaPill Pages HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio2.load(html);
  const pages = [];
  $("chapter-page img, img.js-page").each((_, img) => {
    const src = $(img).attr("data-src") || $(img).attr("src") || "";
    if (!src || !src.startsWith("http")) return;
    pages.push({
      index: pages.length,
      rawUrl: src,
      url: proxyImageUrl(src, "mangapill")
    });
  });
  return pages;
}

// server/sources/mangaupdates_kitsu.ts
var HEADERS5 = {
  "User-Agent": "MangaPulse/1.0",
  Accept: "application/json"
};
async function crawlMangaUpdatesReleases(page = 1) {
  const res = await fetch(
    `https://api.mangaupdates.com/v1/releases/days?include_metadata=true&page=${page}`,
    { headers: HEADERS5, signal: AbortSignal.timeout(9e3) }
  );
  if (!res.ok) throw new Error(`MangaUpdates HTTP ${res.status}`);
  const json = await res.json();
  const rows = json?.results || [];
  const out = [];
  for (const row of rows.slice(0, 60)) {
    const rec = row?.record;
    const seriesMeta = row?.metadata?.series;
    if (!rec?.title) continue;
    const chNum = parseChapterNumber(rec.chapter);
    const genres = (seriesMeta?.genres || []).map((g) => g.genre).filter(Boolean);
    const thumb = seriesMeta?.image?.url?.original || seriesMeta?.image?.url?.thumb;
    out.push({
      title: rec.title,
      chapterLabel: chNum > 0 ? `Ch.${chNum}` : rec.chapter ? `Ch.${rec.chapter}` : "Update",
      chapterNum: chNum,
      group: rec.groups?.[0]?.name || "Scanlation",
      seriesId: String(seriesMeta?.series_id || rec.id),
      url: seriesMeta?.url || `https://www.mangaupdates.com`,
      genres,
      year: seriesMeta?.year ? parseInt(seriesMeta.year, 10) : void 0,
      rating: seriesMeta?.bayesian_rating || void 0,
      typeHint: seriesMeta?.type,
      coverUrl: thumb,
      releasedAt: rec.release_date ? new Date(rec.release_date).toISOString() : (/* @__PURE__ */ new Date()).toISOString()
    });
  }
  return out;
}
async function crawlKitsuCatalog(offset = 0) {
  const res = await fetch(
    `https://kitsu.io/api/edge/manga?sort=-userCount&page[limit]=20&page[offset]=${offset}&include=categories`,
    {
      headers: { ...HEADERS5, Accept: "application/vnd.api+json" },
      signal: AbortSignal.timeout(9e3)
    }
  );
  if (!res.ok) throw new Error(`Kitsu HTTP ${res.status}`);
  const json = await res.json();
  const catMap = /* @__PURE__ */ new Map();
  for (const inc of json?.included || []) {
    if (inc.type === "categories" && inc.attributes?.title) {
      catMap.set(inc.id, inc.attributes.title);
    }
  }
  const out = [];
  for (const item of json?.data || []) {
    const a = item.attributes;
    const enTitle = a?.titles?.en || "";
    const title = (enTitle && isCleanEnglishTitle(enTitle) ? enTitle : "") || a?.titles?.en_jp || a?.canonicalTitle;
    const rawCover = a?.posterImage?.large || a?.posterImage?.medium || a?.posterImage?.original;
    if (!title || !rawCover) continue;
    const cats = [];
    for (const rel of item?.relationships?.categories?.data || []) {
      const c = catMap.get(rel.id);
      if (c) cats.push(c);
    }
    const avg = a?.averageRating ? Number((parseFloat(a.averageRating) / 10).toFixed(2)) : 8.1;
    const type = a?.subtype === "manhwa" ? "Manhwa" : a?.subtype === "manhua" ? "Manhua" : inferTypeFromCountryOrTags(void 0, cats, title);
    out.push({
      id: makeSeriesId(title),
      slug: slugify(title),
      title,
      altTitles: Object.values(a?.titles || {}).filter(
        (v) => typeof v === "string" && v !== title
      ),
      hasEnglishTitle: isCleanEnglishTitle(title),
      hasEnglishChapters: false,
      synopsis: a?.synopsis || a?.description || "Synced via Kitsu.",
      rawCoverUrl: rawCover,
      coverUrl: proxyImageUrl(rawCover, "kitsu"),
      bannerUrl: a?.coverImage?.large ? proxyImageUrl(a.coverImage.large, "kitsu") : void 0,
      type,
      year: a?.startDate ? parseInt(a.startDate.slice(0, 4), 10) : void 0,
      status: normalizeStatus(a?.status),
      contentRating: "Safe",
      authors: ["Unknown"],
      artists: ["Unknown"],
      genres: cats.slice(0, 6),
      themes: [],
      tags: cats.slice(6, 16),
      rating: avg,
      ratingCount: Math.max(40, Math.floor((a?.userCount || 500) / 12)),
      follows: Number(a?.favoritesCount || Math.floor((a?.userCount || 500) * 0.2)),
      latestChapter: a?.chapterCount ? `Ch.${a.chapterCount}` : void 0,
      latestChapterNum: a?.chapterCount || void 0,
      latestUpdatedAt: a?.updatedAt || (/* @__PURE__ */ new Date()).toISOString(),
      sources: [
        {
          source: "kitsu",
          sourceName: "Kitsu",
          externalId: String(item.id),
          url: `https://kitsu.io/manga/${a?.slug || item.id}`,
          lastSyncedAt: Date.now()
        }
      ],
      sourceIds: { kitsu: String(item.id) },
      trackerUrls: {
        Kitsu: `https://kitsu.io/manga/${a?.slug || item.id}`
      }
    });
  }
  return out;
}

// shared/erotic.ts
var MAINSTREAM_NON_EROTIC_TITLES = /* @__PURE__ */ new Set([
  "berserk",
  "chainsaw man",
  "vagabond",
  "monster",
  "vinland saga",
  "tokyo ghoul",
  "jujutsu kaisen",
  "one punch man",
  "kingdom",
  "attack on titan",
  "gantz",
  "dandadan",
  "claymore",
  "hell s paradise",
  "hells paradise"
]);
function normalizeSeriesTitleKey(t) {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function isMainstreamPopularException(title) {
  return MAINSTREAM_NON_EROTIC_TITLES.has(normalizeSeriesTitleKey(title));
}

// server/imgProxy.ts
var MAX_CACHE_ITEMS = 1200;
var MAX_CACHE_BYTES = 240 * 1024 * 1024;
var TTL_MS = 1e3 * 60 * 60 * 12;
var MAX_CONCURRENT_PER_HOST = 8;
var cache = /* @__PURE__ */ new Map();
var inflight = /* @__PURE__ */ new Map();
var totalBytes = 0;
var hostActive = /* @__PURE__ */ new Map();
var hostQueues = /* @__PURE__ */ new Map();
async function withHostLimit(hostname, task) {
  const active = hostActive.get(hostname) || 0;
  if (active >= MAX_CONCURRENT_PER_HOST) {
    await new Promise((resolve) => {
      const q = hostQueues.get(hostname) || [];
      q.push(resolve);
      hostQueues.set(hostname, q);
    });
  }
  hostActive.set(hostname, (hostActive.get(hostname) || 0) + 1);
  try {
    return await task();
  } finally {
    const nextCount = Math.max(0, (hostActive.get(hostname) || 1) - 1);
    hostActive.set(hostname, nextCount);
    const q = hostQueues.get(hostname);
    if (q && q.length > 0) {
      const next = q.shift();
      next();
    }
  }
}
function isSafeExternalUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h === "127.0.0.1" || h === "::1" || h.startsWith("10.") || h.startsWith("192.168.") || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
function getHeadersForUrl(targetUrl, sourceHint) {
  const lower = targetUrl.toLowerCase();
  const headers = {
    "User-Agent": "MangaPoise/1.0 (+https://mangapoise.local)",
    Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8"
  };
  if (sourceHint === "mangapill" || lower.includes("readdetectiveconan") || lower.includes("mangapill")) {
    headers.Referer = "https://mangapill.com/";
  } else if (sourceHint === "weebcentral" || lower.includes("weebcentral")) {
    headers.Referer = "https://weebcentral.com/";
  } else if (sourceHint === "asurascans" || lower.includes("asurascans")) {
    headers.Referer = "https://asurascans.com/";
  } else if (lower.includes("mangaupdates")) {
    headers.Referer = "https://www.mangaupdates.com/";
  }
  return headers;
}
function evictIfNeeded(incomingSize) {
  while ((cache.size >= MAX_CACHE_ITEMS || totalBytes + incomingSize > MAX_CACHE_BYTES) && cache.size > 0) {
    const oldestKey = cache.keys().next().value;
    if (!oldestKey) break;
    const entry = cache.get(oldestKey);
    if (entry) totalBytes -= entry.buffer.length;
    cache.delete(oldestKey);
  }
}
function buildFallbackCandidateUrls(url) {
  const list = [url];
  if (url.includes("uploads.mangadex.org") && url.endsWith(".512.jpg")) {
    list.push(url.replace(/\.512\.jpg$/, ".256.jpg"));
    list.push(url.replace(/\.512\.jpg$/, ""));
  }
  if (url.includes("temp.compsci88.com/cover/")) {
    list.push(url.replace("/cover/normal/", "/cover/fallback/").replace(/\.webp$/i, ".jpg"));
    list.push(url.replace("/cover/small/", "/cover/fallback/").replace(/\.webp$/i, ".jpg"));
  }
  return [...new Set(list)];
}
async function fetchRemoteImage(url, sourceHint) {
  const candidates = buildFallbackCandidateUrls(url);
  let hostname = "default";
  try {
    hostname = new URL(url).hostname;
  } catch {
    return null;
  }
  return withHostLimit(hostname, async () => {
    for (const candidate of candidates) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(candidate, {
            headers: getHeadersForUrl(candidate, sourceHint),
            signal: AbortSignal.timeout(6500)
          });
          if (res.status === 429 || res.status >= 500) {
            await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
            continue;
          }
          if (!res.ok) break;
          const ct = res.headers.get("content-type") || "image/jpeg";
          if (!ct.startsWith("image/") && !ct.includes("octet-stream")) break;
          const arr = await res.arrayBuffer();
          const buffer = Buffer.from(arr);
          if (buffer.length < 100) break;
          if (buffer.length < 12 * 1024 * 1024) {
            evictIfNeeded(buffer.length);
            cache.set(url, { buffer, contentType: ct, cachedAt: Date.now() });
            totalBytes += buffer.length;
          }
          return { buffer, contentType: ct, cachedAt: Date.now() };
        } catch {
          if (attempt === 0) await new Promise((r) => setTimeout(r, 150));
        }
      }
    }
    return null;
  });
}
var FALLBACK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#141a29"/>
      <stop offset="100%" stop-color="#0b0f18"/>
    </linearGradient>
  </defs>
  <rect width="400" height="600" fill="url(#g)"/>
  <circle cx="200" cy="270" r="44" fill="rgba(59,130,246,0.16)" stroke="rgba(255,255,255,0.18)"/>
  <path d="M180 284 L192 256 L200 274 L208 256 L220 284" fill="none" stroke="#60a5fa" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="200" y="348" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="16" font-weight="600">MangaPoise</text>
</svg>`;
async function handleImageProxy(req, res) {
  const rawUrl = String(req.query.url || "");
  const sourceHint = String(req.query.source || "web");
  if (!rawUrl || !isSafeExternalUrl(rawUrl)) {
    res.status(400).set("Content-Type", "image/svg+xml").set("Cache-Control", "no-store").send(FALLBACK_SVG);
    return;
  }
  const cached = cache.get(rawUrl);
  if (cached && Date.now() - cached.cachedAt < TTL_MS) {
    cache.delete(rawUrl);
    cache.set(rawUrl, cached);
    res.status(200).set("Content-Type", cached.contentType).set("Cache-Control", "public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800").set("X-MangaPulse-Cache", "HIT").send(cached.buffer);
    return;
  }
  let task = inflight.get(rawUrl);
  if (!task) {
    task = fetchRemoteImage(rawUrl, sourceHint).finally(() => inflight.delete(rawUrl));
    inflight.set(rawUrl, task);
  }
  const result = await task;
  if (!result) {
    res.status(503).set("Content-Type", "image/svg+xml").set("Cache-Control", "no-store").set("X-MangaPulse-Cache", "FALLBACK").send(FALLBACK_SVG);
    return;
  }
  res.status(200).set("Content-Type", result.contentType).set("Cache-Control", "public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800").set("X-MangaPulse-Cache", "MISS").send(result.buffer);
}
async function prefetchImageUrls(urls) {
  await Promise.allSettled(
    urls.slice(0, 24).map(async ({ url, source }) => {
      if (!url || !isSafeExternalUrl(url)) return;
      const existing = cache.get(url);
      if (existing && Date.now() - existing.cachedAt < TTL_MS) return;
      await fetchRemoteImage(url, source);
    })
  );
}

// server/crawler.ts
var IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY
);
var runtimeDir = process.cwd();
try {
  runtimeDir = path.dirname(fileURLToPath(import.meta.url));
} catch {
}
var DATA_DIR = path.resolve(process.cwd(), "server", "data");
var CATALOG_FILE = path.join(DATA_DIR, "catalog.json");
var CHAPTERS_FILE = path.join(DATA_DIR, "chapters.json");
var SEED_CANDIDATES = [
  path.resolve(process.cwd(), "server", "seed-catalog.json.gz"),
  path.resolve(process.cwd(), "seed-catalog.json.gz"),
  path.resolve(runtimeDir, "seed-catalog.json.gz"),
  path.resolve(runtimeDir, "server", "seed-catalog.json.gz"),
  path.resolve(runtimeDir, "..", "server", "seed-catalog.json.gz")
];
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
var AutopilotCrawlerEngine = class extends EventEmitter {
  catalog = /* @__PURE__ */ new Map();
  aliasToId = /* @__PURE__ */ new Map();
  sourceKeyToId = /* @__PURE__ */ new Map();
  mdIdToSeriesId = /* @__PURE__ */ new Map();
  chapterCache = /* @__PURE__ */ new Map();
  pageCache = /* @__PURE__ */ new Map();
  homeFeedCache = /* @__PURE__ */ new Map();
  autopilotEnabled = true;
  intervalSeconds = 240;
  // 4-minute continuous autopilot sync
  timer = null;
  isRunning = false;
  isSaving = false;
  pendingSave = false;
  lastCycleAt = null;
  nextCycleAt = null;
  cycleCount = 0;
  logs = [];
  saveTimer = null;
  sourcesHealth = {
    mangadex: {
      id: "mangadex",
      name: "MangaDex",
      description: "English-translated Manga, Manhwa, Manhua & chapters",
      status: "healthy",
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null
    },
    weebcentral: {
      id: "weebcentral",
      name: "WeebCentral",
      description: "Popular English series & fast official/scan chapter mirrors",
      status: "healthy",
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null
    },
    asurascans: {
      id: "asurascans",
      name: "AsuraScans",
      description: "Top English Manhwa, Action, System & Cultivation hits",
      status: "healthy",
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null
    },
    anilist: {
      id: "anilist",
      name: "AniList",
      description: "English official titles, trending rankings & high-res art",
      status: "healthy",
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null
    },
    mangapill: {
      id: "mangapill",
      name: "MangaPill",
      description: "Rapid English chapter updates & high-availability page CDN",
      status: "healthy",
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null
    },
    mangaupdates: {
      id: "mangaupdates",
      name: "MangaUpdates",
      description: "Live English scanlation release tracker",
      status: "healthy",
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null
    },
    kitsu: {
      id: "kitsu",
      name: "Kitsu",
      description: "Catalog enrichment, categories & popularity scores",
      status: "healthy",
      latencyMs: 0,
      itemCount: 0,
      lastSuccessAt: null
    }
  };
  constructor() {
    super();
    this.loadFromDisk();
  }
  addLog(source, message, count) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      time: (/* @__PURE__ */ new Date()).toISOString(),
      source,
      message,
      count
    };
    this.logs.unshift(entry);
    if (this.logs.length > 50) this.logs.length = 50;
    this.emit("status", this.getStatus());
  }
  loadFromDisk() {
    try {
      let raw = null;
      let loadedFrom = "disk";
      if (!IS_SERVERLESS && fs.existsSync(CATALOG_FILE)) {
        raw = fs.readFileSync(CATALOG_FILE, "utf-8");
      } else {
        const seedPath = SEED_CANDIDATES.find((p) => fs.existsSync(p));
        if (seedPath) {
          raw = zlib.gunzipSync(fs.readFileSync(seedPath)).toString("utf-8");
          loadedFrom = "starter seed";
        }
      }
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item.synopsis) item.synopsis = stripHtmlTags(item.synopsis);
            if ((item.contentRating === "Erotica" || item.contentRating === "Pornographic") && isMainstreamPopularException(item.title)) {
              item.contentRating = "Suggestive";
            }
            if (item.hasEnglishTitle === void 0) {
              item.hasEnglishTitle = isCleanEnglishTitle(item.title);
            }
            if (item.hasEnglishChapters === void 0) {
              item.hasEnglishChapters = Boolean(
                item.sourceIds?.mangadex || item.sourceIds?.weebcentral || item.sourceIds?.mangapill || item.sourceIds?.asurascans
              );
            }
            this.registerAliases(item);
            this.catalog.set(item.id, item);
          }
          this.recountSources();
          this.addLog(
            "system",
            `Loaded ${this.catalog.size} cached titles from ${loadedFrom}`,
            this.catalog.size
          );
        }
      }
      if (fs.existsSync(CHAPTERS_FILE)) {
        const rawCh = fs.readFileSync(CHAPTERS_FILE, "utf-8");
        const parsedCh = JSON.parse(rawCh);
        if (parsedCh && typeof parsedCh === "object") {
          for (const [k, v] of Object.entries(parsedCh)) {
            if (v && Array.isArray(v.chapters)) {
              this.chapterCache.set(k, v);
            }
          }
        }
      }
    } catch {
    }
  }
  async flushSaveAsync() {
    if (this.isSaving) {
      this.pendingSave = true;
      return;
    }
    this.isSaving = true;
    try {
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
      const list = [...this.catalog.values()].slice(0, 5e3);
      const tmpCat = `${CATALOG_FILE}.tmp`;
      await fs.promises.writeFile(tmpCat, JSON.stringify(list));
      await fs.promises.rename(tmpCat, CATALOG_FILE);
      const chEntries = [...this.chapterCache.entries()].sort((a, b) => b[1].fetchedAt - a[1].fetchedAt).slice(0, 300);
      const tmpCh = `${CHAPTERS_FILE}.tmp`;
      await fs.promises.writeFile(tmpCh, JSON.stringify(Object.fromEntries(chEntries)));
      await fs.promises.rename(tmpCh, CHAPTERS_FILE);
    } catch {
    } finally {
      this.isSaving = false;
      if (this.pendingSave) {
        this.pendingSave = false;
        this.scheduleSave();
      }
    }
  }
  scheduleSave() {
    if (IS_SERVERLESS) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      void this.flushSaveAsync();
    }, 3e3);
  }
  toCardSeries(s, includeShortSynopsis = false) {
    return {
      id: s.id,
      slug: s.slug,
      title: s.title,
      altTitles: [],
      hasEnglishTitle: s.hasEnglishTitle,
      hasEnglishChapters: s.hasEnglishChapters,
      synopsis: includeShortSynopsis && s.synopsis ? s.synopsis.slice(0, 260) : "",
      coverUrl: s.coverUrl,
      rawCoverUrl: s.rawCoverUrl,
      type: s.type,
      year: s.year,
      status: s.status,
      contentRating: s.contentRating,
      genres: s.genres,
      themes: s.themes,
      tags: s.tags,
      rating: s.rating,
      ratingCount: s.ratingCount,
      follows: s.follows,
      latestChapter: s.latestChapter,
      latestChapterNum: s.latestChapterNum,
      latestUpdatedAt: s.latestUpdatedAt,
      isHot: s.isHot,
      isNew: s.isNew,
      sources: [],
      sourceIds: s.sourceIds,
      trackerUrls: {},
      authors: [],
      artists: []
    };
  }
  registerAliases(s) {
    if (s.sourceIds?.mangadex) {
      this.mdIdToSeriesId.set(s.sourceIds.mangadex, s.id);
    }
    for (const [src, extId] of Object.entries(s.sourceIds || {})) {
      if (extId) {
        this.sourceKeyToId.set(`${src}:${extId}`, s.id);
      }
    }
    const keys = [s.title, ...s.altTitles || []].map(normalizeTitleKey).filter((k) => k.length >= 2);
    for (const k of keys) {
      if (!this.aliasToId.has(k)) {
        this.aliasToId.set(k, s.id);
      }
    }
  }
  findCanonicalId(incoming) {
    for (const [src, extId] of Object.entries(incoming.sourceIds || {})) {
      if (extId) {
        const hit = this.sourceKeyToId.get(`${src}:${extId}`);
        if (hit && this.catalog.has(hit)) return hit;
      }
    }
    const candidates = [incoming.title, ...incoming.altTitles || []].map(normalizeTitleKey).filter((k) => k.length >= 3);
    for (const k of candidates) {
      const hit = this.aliasToId.get(k);
      if (hit && this.catalog.has(hit)) return hit;
    }
    return null;
  }
  mergeSeries(incoming) {
    this.homeFeedCache.clear();
    if ((incoming.contentRating === "Erotica" || incoming.contentRating === "Pornographic") && isMainstreamPopularException(incoming.title)) {
      incoming.contentRating = "Suggestive";
    }
    const existingId = this.findCanonicalId(incoming);
    if (!existingId) {
      this.catalog.set(incoming.id, incoming);
      this.registerAliases(incoming);
      return incoming;
    }
    const ex = this.catalog.get(existingId);
    if (!ex.hasEnglishTitle && incoming.hasEnglishTitle) {
      if (!ex.altTitles.includes(ex.title)) ex.altTitles.unshift(ex.title);
      ex.title = incoming.title;
      ex.hasEnglishTitle = true;
    } else if (incoming.hasEnglishTitle && incoming.sources[0]?.source === "anilist" && isCleanEnglishTitle(incoming.title) && ex.title !== incoming.title && ex.altTitles.some((a) => normalizeTitleKey(a) === normalizeTitleKey(incoming.title))) {
      if (!ex.altTitles.includes(ex.title)) ex.altTitles.unshift(ex.title);
      ex.title = incoming.title;
    }
    if (incoming.hasEnglishChapters) {
      ex.hasEnglishChapters = true;
    }
    for (const alt of [incoming.title, ...incoming.altTitles || []]) {
      if (alt && alt !== ex.title && !ex.altTitles.includes(alt) && ex.altTitles.length < 16) {
        ex.altTitles.push(alt);
      }
    }
    if (incoming.synopsis && incoming.synopsis.length > ex.synopsis.length + 25 && !incoming.synopsis.startsWith("Aggregated") && !incoming.synopsis.startsWith("Indexed") && !incoming.synopsis.startsWith("Synced") && !incoming.synopsis.startsWith("Popular English")) {
      ex.synopsis = incoming.synopsis;
    }
    const incomingSrc = incoming.sources[0]?.source;
    if (incomingSrc === "anilist" && !ex.sourceIds.anilist || incomingSrc === "asurascans" && !ex.sourceIds.anilist && !ex.sourceIds.mangadex || incomingSrc === "mangadex" && !ex.sourceIds.mangadex && !ex.sourceIds.anilist) {
      ex.rawCoverUrl = incoming.rawCoverUrl;
      ex.coverUrl = incoming.coverUrl;
    }
    if (incoming.bannerUrl && !ex.bannerUrl) {
      ex.bannerUrl = incoming.bannerUrl;
    }
    if (ex.authors[0] === "Unknown" && incoming.authors[0] && incoming.authors[0] !== "Unknown") {
      ex.authors = incoming.authors;
    }
    if (ex.artists[0] === "Unknown" && incoming.artists[0] && incoming.artists[0] !== "Unknown") {
      ex.artists = incoming.artists;
    }
    if (!ex.year && incoming.year) ex.year = incoming.year;
    if (!ex.demographic && incoming.demographic) ex.demographic = incoming.demographic;
    if (ex.type === "Manga" && incoming.type !== "Manga") ex.type = incoming.type;
    ex.genres = [.../* @__PURE__ */ new Set([...ex.genres, ...incoming.genres])].slice(0, 14);
    ex.themes = [.../* @__PURE__ */ new Set([...ex.themes, ...incoming.themes])].slice(0, 14);
    ex.tags = [.../* @__PURE__ */ new Set([...ex.tags, ...incoming.tags])].slice(0, 32);
    if (incoming.rating > 0) {
      if (incomingSrc === "anilist" || incomingSrc === "mangadex" || incomingSrc === "asurascans") {
        ex.rating = Number(((ex.rating + incoming.rating) / 2).toFixed(2));
      }
      ex.ratingCount = Math.max(ex.ratingCount, incoming.ratingCount);
    }
    ex.follows = Math.max(ex.follows, incoming.follows);
    if (incoming.latestChapterNum && (!ex.latestChapterNum || incoming.latestChapterNum >= ex.latestChapterNum)) {
      ex.latestChapterNum = incoming.latestChapterNum;
      ex.latestChapter = incoming.latestChapter || `Ch.${incoming.latestChapterNum}`;
    }
    if (Date.parse(incoming.latestUpdatedAt) > Date.parse(ex.latestUpdatedAt)) {
      ex.latestUpdatedAt = incoming.latestUpdatedAt;
    }
    if (incoming.isHot) ex.isHot = true;
    if (incoming.isNew) ex.isNew = true;
    if ((ex.contentRating === "Erotica" || ex.contentRating === "Pornographic") && isMainstreamPopularException(ex.title)) {
      ex.contentRating = "Suggestive";
    }
    for (const sLink of incoming.sources) {
      const idx = ex.sources.findIndex((s) => s.source === sLink.source);
      if (idx >= 0) ex.sources[idx] = sLink;
      else ex.sources.push(sLink);
    }
    ex.sourceIds = { ...ex.sourceIds, ...incoming.sourceIds };
    ex.trackerUrls = { ...ex.trackerUrls, ...incoming.trackerUrls };
    this.registerAliases(ex);
    return ex;
  }
  recountSources() {
    const counts = {
      mangadex: 0,
      weebcentral: 0,
      asurascans: 0,
      anilist: 0,
      mangapill: 0,
      mangaupdates: 0,
      kitsu: 0
    };
    for (const s of this.catalog.values()) {
      for (const link of s.sources) {
        counts[link.source] = (counts[link.source] || 0) + 1;
      }
    }
    for (const k of Object.keys(counts)) {
      this.sourcesHealth[k].itemCount = counts[k];
    }
  }
  warmupTopCovers(limit = 24) {
    const top = this.getAllSeries().filter(
      (s) => s.hasEnglishTitle && s.hasEnglishChapters && s.contentRating !== "Erotica" && s.contentRating !== "Pornographic" && Boolean(s.rawCoverUrl)
    ).sort((a, b) => b.follows - a.follows).slice(0, limit).map((s) => ({
      url: s.rawCoverUrl,
      source: s.sources[0]?.source
    }));
    if (top.length > 0) {
      void prefetchImageUrls(top);
    }
  }
  startAutopilot() {
    if (IS_SERVERLESS) return;
    this.warmupTopCovers(24);
    if (this.catalog.size >= 1500) {
      setTimeout(() => {
        if (this.autopilotEnabled && !this.isRunning) {
          void this.runCrawlCycle();
        }
      }, 1e4);
    } else {
      void this.runCrawlCycle();
    }
    this.scheduleNextCycle();
  }
  scheduleNextCycle() {
    if (this.timer) clearInterval(this.timer);
    if (!this.autopilotEnabled) {
      this.nextCycleAt = null;
      return;
    }
    this.nextCycleAt = new Date(Date.now() + this.intervalSeconds * 1e3).toISOString();
    this.timer = setInterval(() => {
      if (this.autopilotEnabled && !this.isRunning) {
        void this.runCrawlCycle();
      }
    }, this.intervalSeconds * 1e3);
  }
  configureAutopilot(opts) {
    if (typeof opts.enabled === "boolean") this.autopilotEnabled = opts.enabled;
    if (typeof opts.intervalSeconds === "number" && opts.intervalSeconds >= 30) {
      this.intervalSeconds = Math.min(3600, opts.intervalSeconds);
    }
    this.scheduleNextCycle();
    this.addLog(
      "system",
      `Autopilot ${this.autopilotEnabled ? "enabled" : "paused"} (every ${this.intervalSeconds}s)`
    );
    return this.getStatus();
  }
  async trackSource(sourceId, label, fn) {
    this.sourcesHealth[sourceId].status = "crawling";
    const start = Date.now();
    try {
      const res = await fn();
      this.sourcesHealth[sourceId].latencyMs = Date.now() - start;
      this.sourcesHealth[sourceId].status = "healthy";
      this.sourcesHealth[sourceId].lastSuccessAt = (/* @__PURE__ */ new Date()).toISOString();
      this.sourcesHealth[sourceId].lastError = void 0;
      return res;
    } catch (err) {
      this.sourcesHealth[sourceId].latencyMs = Date.now() - start;
      this.sourcesHealth[sourceId].status = "degraded";
      this.sourcesHealth[sourceId].lastError = err?.message || "Fetch error";
      this.addLog(sourceId, `${label} note: ${this.sourcesHealth[sourceId].lastError}`);
      return null;
    }
  }
  applyMangaDexChapterUpdates(updates) {
    for (const u of updates) {
      const sid = this.mdIdToSeriesId.get(u.mangaId);
      if (!sid) continue;
      const s = this.catalog.get(sid);
      if (!s) continue;
      s.hasEnglishChapters = true;
      if (u.chapterNum >= (s.latestChapterNum || 0)) {
        s.latestChapterNum = u.chapterNum;
        s.latestChapter = u.chapterLabel;
      }
      if (Date.parse(u.readableAt) > Date.parse(s.latestUpdatedAt)) {
        s.latestUpdatedAt = u.readableAt;
      }
      s.isHot = true;
    }
  }
  async preCrawlChaptersForTopSeries(limit = 45) {
    const candidates = this.getAllSeries().filter(
      (s) => s.hasEnglishTitle && s.hasEnglishChapters && !this.chapterCache.has(s.id) && (s.sourceIds.weebcentral || s.sourceIds.mangadex || s.sourceIds.mangapill)
    ).sort((a, b) => b.follows - a.follows).slice(0, limit);
    let syncedCount = 0;
    const chunkSize = 4;
    for (let i = 0; i < candidates.length; i += chunkSize) {
      const batch = candidates.slice(i, i + chunkSize);
      await Promise.allSettled(
        batch.map(async (s) => {
          const res = await this.getSeriesDetailsAndChapters(s.id, false, false);
          if (res?.chapters.length) syncedCount += res.chapters.length;
        })
      );
      await sleep(180);
    }
    if (syncedCount > 0) {
      this.addLog(
        "system",
        `Chapter pre-crawler cached ${syncedCount} English episodes for instant reading`,
        syncedCount
      );
      this.scheduleSave();
    }
  }
  async runCrawlCycle() {
    if (this.isRunning) return this.getStatus();
    this.isRunning = true;
    this.cycleCount += 1;
    this.addLog("system", `Autopilot cycle #${this.cycleCount} started (targeting 2000+ English titles)`);
    try {
      await Promise.allSettled([
        this.trackSource("mangadex", "MangaDex", async () => {
          const [pop, hot, manhwa, chFeed] = await Promise.all([
            crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 0 }),
            crawlMangaDexFeed({ order: "latestUploadedChapter", limit: 100, offset: 0 }),
            crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 0, originalLanguage: ["ko"] }),
            crawlMangaDexLatestChapters(0)
          ]);
          [...pop, ...hot, ...manhwa].forEach((s) => this.mergeSeries(s));
          this.applyMangaDexChapterUpdates(chFeed);
          this.addLog("mangadex", `Wave 1 synced ${pop.length + hot.length + manhwa.length} English titles`);
        }),
        this.trackSource("weebcentral", "WeebCentral", async () => {
          const [pop1, pop2, upd1] = await Promise.all([
            crawlWeebCentralCatalogPage({ offset: 0, limit: 32 }),
            crawlWeebCentralCatalogPage({ offset: 32, limit: 32 }),
            crawlWeebCentralUpdates(1)
          ]);
          [...pop1, ...pop2, ...upd1].forEach((s) => this.mergeSeries(s));
          this.addLog("weebcentral", `Wave 1 indexed ${pop1.length + pop2.length + upd1.length} English series`);
        }),
        this.trackSource("asurascans", "AsuraScans", async () => {
          const [p1, p2] = await Promise.all([
            crawlAsuraScansPage(1),
            crawlAsuraScansPage(2)
          ]);
          const all = [...p1.series, ...p2.series];
          all.forEach((s) => this.mergeSeries(s));
          this.addLog("asurascans", `Wave 1 synced ${all.length} top English Manhwa/Manhua`);
        }),
        this.trackSource("anilist", "AniList", async () => {
          const [tr, pop, kr] = await Promise.all([
            crawlAniList({ page: 1, perPage: 50, sort: ["TRENDING_DESC"] }),
            crawlAniList({ page: 1, perPage: 50, sort: ["POPULARITY_DESC"] }),
            crawlAniList({ page: 1, perPage: 50, sort: ["POPULARITY_DESC"], country: "KR" })
          ]);
          [...tr, ...pop, ...kr].forEach((s) => this.mergeSeries(s));
        }),
        this.trackSource("mangapill", "MangaPill", async () => {
          const list = await crawlMangaPillLatest();
          list.forEach((s) => this.mergeSeries(s));
        }),
        this.trackSource("mangaupdates", "MangaUpdates", async () => {
          const releases = await crawlMangaUpdatesReleases(1);
          for (const rel of releases) {
            const key = normalizeTitleKey(rel.title);
            const hitId = this.aliasToId.get(key);
            if (hitId && this.catalog.has(hitId)) {
              const ex = this.catalog.get(hitId);
              ex.isHot = true;
              if (rel.chapterNum > (ex.latestChapterNum || 0)) {
                ex.latestChapterNum = rel.chapterNum;
                ex.latestChapter = rel.chapterLabel;
              }
              if (Date.parse(rel.releasedAt) > Date.parse(ex.latestUpdatedAt)) {
                ex.latestUpdatedAt = rel.releasedAt;
              }
              ex.sourceIds.mangaupdates = rel.seriesId;
              ex.trackerUrls.MangaUpdates = rel.url;
              if (!ex.sources.some((s) => s.source === "mangaupdates")) {
                ex.sources.push({
                  source: "mangaupdates",
                  sourceName: "MangaUpdates",
                  externalId: rel.seriesId,
                  url: rel.url,
                  lastSyncedAt: Date.now()
                });
              }
            }
          }
        }),
        this.trackSource("kitsu", "Kitsu", async () => {
          const kitsuList = await crawlKitsuCatalog(0);
          kitsuList.forEach((s) => this.mergeSeries(s));
        })
      ]);
      this.recountSources();
      this.emit("status", this.getStatus());
      const wave3Promise = this.preCrawlChaptersForTopSeries(40);
      const targetReached = this.getEnglishCatalogCount() >= 2400 && this.cycleCount > 1;
      if (!targetReached) {
        this.addLog("system", "Wave 2 deep-crawling 2,000+ Manga, Manhwa & Manhua in parallel...");
        await Promise.allSettled([
          // 2A. MangaDex deep pagination (Manga + Manhwa + Manhua + Latest + Rating)
          this.trackSource("mangadex", "MangaDex Deep", async () => {
            const jobs = [
              () => crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 100, withStats: true }),
              () => crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 200, withStats: true }),
              () => crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 300, withStats: false }),
              () => crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 400, withStats: false }),
              () => crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 500, withStats: false }),
              () => crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 600, withStats: false }),
              () => crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 100, originalLanguage: ["ko"], withStats: true }),
              () => crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 200, originalLanguage: ["ko"], withStats: false }),
              () => crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 300, originalLanguage: ["ko"], withStats: false }),
              () => crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 0, originalLanguage: ["zh", "zh-hk"], withStats: true }),
              () => crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 100, originalLanguage: ["zh", "zh-hk"], withStats: false }),
              () => crawlMangaDexFeed({ order: "followedCount", limit: 100, offset: 200, originalLanguage: ["zh", "zh-hk"], withStats: false }),
              () => crawlMangaDexFeed({ order: "latestUploadedChapter", limit: 100, offset: 100, withStats: false }),
              () => crawlMangaDexFeed({ order: "latestUploadedChapter", limit: 100, offset: 200, withStats: false }),
              () => crawlMangaDexFeed({ order: "rating", limit: 100, offset: 0, withStats: true })
            ];
            let added = 0;
            for (let i = 0; i < jobs.length; i += 3) {
              const chunk = await Promise.allSettled(jobs.slice(i, i + 3).map((fn) => fn()));
              for (const r of chunk) {
                if (r.status === "fulfilled") {
                  r.value.forEach((s) => this.mergeSeries(s));
                  added += r.value.length;
                }
              }
              const chBatch = await crawlMangaDexLatestChapters(100 + i * 33).catch(() => []);
              this.applyMangaDexChapterUpdates(chBatch);
              this.recountSources();
              this.emit("status", this.getStatus());
              await sleep(180);
            }
            this.addLog("mangadex", `Deep crawl processed ${added} English Manga/Manhwa/Manhua`, added);
          }),
          // 2B. WeebCentral deep pagination (~1,100+ popular English Manga/Manhwa/Manhua)
          this.trackSource("weebcentral", "WeebCentral Deep", async () => {
            const offsets = [];
            for (let off = 64; off <= 1120; off += 32) offsets.push(off);
            let count = 0;
            for (let i = 0; i < offsets.length; i += 4) {
              const batch = offsets.slice(i, i + 4);
              const res = await Promise.allSettled(
                batch.map((off) => crawlWeebCentralCatalogPage({ offset: off, limit: 32 }))
              );
              for (const r of res) {
                if (r.status === "fulfilled") {
                  r.value.forEach((s) => this.mergeSeries(s));
                  count += r.value.length;
                }
              }
              this.recountSources();
              this.emit("status", this.getStatus());
              await sleep(120);
            }
            const extraRes = await Promise.allSettled([
              crawlWeebCentralCatalogPage({ offset: 0, limit: 32, includedType: "Manhwa" }),
              crawlWeebCentralCatalogPage({ offset: 32, limit: 32, includedType: "Manhwa" }),
              crawlWeebCentralCatalogPage({ offset: 64, limit: 32, includedType: "Manhwa" }),
              crawlWeebCentralCatalogPage({ offset: 96, limit: 32, includedType: "Manhwa" }),
              crawlWeebCentralCatalogPage({ offset: 0, limit: 32, includedType: "Manhua" }),
              crawlWeebCentralCatalogPage({ offset: 32, limit: 32, includedType: "Manhua" }),
              crawlWeebCentralCatalogPage({ offset: 64, limit: 32, includedType: "Manhua" }),
              crawlWeebCentralUpdates(2),
              crawlWeebCentralUpdates(3),
              crawlWeebCentralUpdates(4)
            ]);
            for (const r of extraRes) {
              if (r.status === "fulfilled") {
                r.value.forEach((s) => this.mergeSeries(s));
                count += r.value.length;
              }
            }
            this.addLog("weebcentral", `Deep crawl indexed ${count} English series & chapters`, count);
          }),
          // 2C. AsuraScans pages 3..14 (all popular Manhwa & Manhua)
          this.trackSource("asurascans", "AsuraScans Deep", async () => {
            let total = 0;
            const pages = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
            for (let i = 0; i < pages.length; i += 3) {
              const chunk = await Promise.allSettled(
                pages.slice(i, i + 3).map((p) => crawlAsuraScansPage(p))
              );
              for (const r of chunk) {
                if (r.status === "fulfilled") {
                  r.value.series.forEach((s) => this.mergeSeries(s));
                  total += r.value.series.length;
                }
              }
              await sleep(140);
            }
            this.addLog("asurascans", `Deep crawl indexed ${total} Manhwa/Manhua titles`, total);
          }),
          // 2D. AniList & Kitsu enrichment pages
          this.trackSource("anilist", "AniList Deep", async () => {
            const jobs = [
              crawlAniList({ page: 2, perPage: 50, sort: ["POPULARITY_DESC"] }),
              crawlAniList({ page: 3, perPage: 50, sort: ["POPULARITY_DESC"] }),
              crawlAniList({ page: 4, perPage: 50, sort: ["POPULARITY_DESC"] }),
              crawlAniList({ page: 1, perPage: 50, sort: ["SCORE_DESC"] }),
              crawlAniList({ page: 2, perPage: 50, sort: ["POPULARITY_DESC"], country: "KR" }),
              crawlAniList({ page: 1, perPage: 50, sort: ["POPULARITY_DESC"], country: "CN" })
            ];
            const res = await Promise.allSettled(jobs);
            let count = 0;
            for (const r of res) {
              if (r.status === "fulfilled") {
                r.value.forEach((s) => this.mergeSeries(s));
                count += r.value.length;
              }
            }
            this.addLog("anilist", `Enriched ${count} titles with English names & art`, count);
          }),
          this.trackSource("kitsu", "Kitsu Deep", async () => {
            const res = await Promise.allSettled([
              crawlKitsuCatalog(20),
              crawlKitsuCatalog(40),
              crawlKitsuCatalog(60)
            ]);
            for (const r of res) {
              if (r.status === "fulfilled") r.value.forEach((s) => this.mergeSeries(s));
            }
          })
        ]);
      }
      await wave3Promise;
    } finally {
      this.isRunning = false;
      this.emit("status", this.getStatus());
    }
    return this.getStatus();
  }
  getEnglishCatalogCount() {
    let n = 0;
    for (const s of this.catalog.values()) {
      if (s.hasEnglishTitle && s.hasEnglishChapters) n += 1;
    }
    return n;
  }
  getStatus() {
    let totalChaptersIndexed = 0;
    for (const c of this.chapterCache.values()) {
      totalChaptersIndexed += c.chapters.length;
    }
    return {
      isRunning: this.isRunning,
      autopilotEnabled: this.autopilotEnabled,
      intervalSeconds: this.intervalSeconds,
      lastCycleAt: this.lastCycleAt,
      nextCycleAt: this.nextCycleAt,
      cycleCount: this.cycleCount,
      totalSeries: this.catalog.size,
      englishReadyCount: this.getEnglishCatalogCount(),
      totalChaptersIndexed,
      sources: { ...this.sourcesHealth },
      recentLogs: [...this.logs]
    };
  }
  getAllSeries() {
    return [...this.catalog.values()];
  }
  getSeriesById(id) {
    const direct = this.catalog.get(id);
    if (direct) return direct;
    const withoutHash = id.replace(/-[a-z0-9]{4,8}$/i, "");
    const norm = normalizeTitleKey(withoutHash.replace(/-/g, " "));
    const aliasHit = this.aliasToId.get(norm);
    if (aliasHit && this.catalog.has(aliasHit)) {
      return this.catalog.get(aliasHit);
    }
    const normFull = normalizeTitleKey(id.replace(/-/g, " "));
    const aliasFull = this.aliasToId.get(normFull);
    if (aliasFull && this.catalog.has(aliasFull)) {
      return this.catalog.get(aliasFull);
    }
    return void 0;
  }
  getHomeFeed(filters) {
    const cacheKey = JSON.stringify({
      r: (filters?.ratings || []).slice().sort(),
      t: (filters?.types || []).slice().sort(),
      g: (filters?.excludedGenres || []).slice().sort(),
      th: (filters?.excludedThemes || []).slice().sort(),
      d: (filters?.excludedDemographics || []).slice().sort()
    });
    const hit = this.homeFeedCache.get(cacheKey);
    if (hit && Date.now() - hit.cachedAt < 15e3 && this.catalog.size > 0) {
      return hit.data;
    }
    const allowedRatings = new Set(
      filters?.ratings?.length ? filters.ratings : ["Safe", "Suggestive", "Erotica", "Pornographic"]
    );
    const allowedTypes = new Set(
      filters?.types?.length ? filters.types : ["Manga", "Manhwa", "Manhua", "Other"]
    );
    const exGenres = new Set((filters?.excludedGenres || []).map((g) => g.toLowerCase()));
    const exThemes = new Set((filters?.excludedThemes || []).map((t) => t.toLowerCase()));
    const exDemos = new Set((filters?.excludedDemographics || []).map((d) => d.toLowerCase()));
    const filtered = this.getAllSeries().filter((s) => {
      if (!s.hasEnglishTitle || !s.hasEnglishChapters) return false;
      if (!allowedRatings.has(s.contentRating)) return false;
      if (!allowedTypes.has(s.type)) return false;
      if (s.demographic && exDemos.has(s.demographic.toLowerCase())) return false;
      if (s.genres.some((g) => exGenres.has(g.toLowerCase()))) return false;
      if (s.themes.some((t) => exThemes.has(t.toLowerCase()))) return false;
      return true;
    });
    const hasChBonus = (s) => s.latestChapterNum && s.latestChapterNum > 0 ? 15e3 : 0;
    const popularSorted = [...filtered].sort((a, b) => {
      const scoreA = a.follows + a.sources.length * 6e3 + hasChBonus(a) + (a.isHot ? 4e3 : 0);
      const scoreB = b.follows + b.sources.length * 6e3 + hasChBonus(b) + (b.isHot ? 4e3 : 0);
      return scoreB - scoreA;
    });
    const popularToday = popularSorted.slice(0, 24).map((s) => this.toCardSeries(s));
    const popularWeek = [...filtered].sort(
      (a, b) => b.follows * 0.7 + b.rating * 4e3 + hasChBonus(b) - (a.follows * 0.7 + a.rating * 4e3 + hasChBonus(a))
    ).slice(0, 24).map((s) => this.toCardSeries(s));
    const popularMonth = [...filtered].sort((a, b) => b.sources.length * 8e3 + b.follows - (a.sources.length * 8e3 + a.follows)).slice(0, 24).map((s) => this.toCardSeries(s));
    const newestPool = [...filtered].filter((s) => (s.year || 2020) >= 2020).sort((a, b) => {
      const scoreA = (a.year || 2020) * 1e3 + a.follows + hasChBonus(a);
      const scoreB = (b.year || 2020) * 1e3 + b.follows + hasChBonus(b);
      return scoreB - scoreA;
    });
    const newFollowsToday = newestPool.slice(0, 24).map((s) => this.toCardSeries(s));
    const newFollowsWeek = (newestPool.slice(6, 30).length ? newestPool.slice(6, 30) : newestPool.slice(0, 24)).map((s) => this.toCardSeries(s));
    const newFollowsMonth = (newestPool.slice(12, 36).length ? newestPool.slice(12, 36) : newestPool.slice(0, 24)).map((s) => this.toCardSeries(s));
    const recommended = [...filtered].sort(
      (a, b) => b.rating * 100 + b.sources.length * 40 + (b.latestChapterNum ? 80 : 0) - (a.rating * 100 + a.sources.length * 40 + (a.latestChapterNum ? 80 : 0))
    ).slice(0, 24).map((s) => this.toCardSeries(s));
    const latestHot = [...filtered].filter((s) => s.latestChapter || s.isHot).sort((a, b) => {
      const aScore = (a.latestChapterNum ? 1e12 : 0) + Date.parse(a.latestUpdatedAt);
      const bScore = (b.latestChapterNum ? 1e12 : 0) + Date.parse(b.latestUpdatedAt);
      return bScore - aScore;
    }).slice(0, 36).map((s) => this.toCardSeries(s));
    const latestNew = [...filtered].sort((a, b) => {
      const scoreA = (a.isNew ? 1e12 : 0) + Date.parse(a.latestUpdatedAt);
      const scoreB = (b.isNew ? 1e12 : 0) + Date.parse(b.latestUpdatedAt);
      return scoreB - scoreA;
    }).slice(0, 36).map((s) => this.toCardSeries(s));
    const healthyCount = Object.values(this.sourcesHealth).filter((s) => s.status !== "degraded").length;
    const result = {
      popularToday,
      popularWeek,
      popularMonth,
      newFollowsToday,
      newFollowsWeek,
      newFollowsMonth,
      recommended,
      latestHot,
      latestNew,
      stats: {
        totalSeries: this.catalog.size,
        englishReadyCount: this.getEnglishCatalogCount(),
        sourcesActive: healthyCount,
        lastUpdatedAt: this.lastCycleAt
      }
    };
    if (popularToday.length > 0) {
      this.homeFeedCache.set(cacheKey, { data: result, cachedAt: Date.now() });
    }
    return result;
  }
  filterBrowseCatalog(params) {
    const qLower = (params.q || "").trim().toLowerCase();
    const allowedRatings = new Set(
      params.ratings?.length ? params.ratings : ["Safe", "Suggestive", "Erotica", "Pornographic"]
    );
    const allowedTypes = new Set(
      params.types?.length ? params.types : ["Manga", "Manhwa", "Manhua", "Other"]
    );
    const list = this.getAllSeries().filter((s) => {
      if (!qLower && (!s.hasEnglishChapters || !s.hasEnglishTitle)) return false;
      if (qLower && !s.hasEnglishChapters) return false;
      if (!allowedRatings.has(s.contentRating)) return false;
      if (!allowedTypes.has(s.type)) return false;
      if (params.type && params.type !== "All" && s.type !== params.type) return false;
      if (params.status && params.status !== "All" && s.status !== params.status) return false;
      if (params.source && params.source !== "All" && !s.sourceIds[params.source]) return false;
      if (params.genre && params.genre !== "All" && !s.genres.some((g) => g.toLowerCase() === params.genre.toLowerCase()) && !s.themes.some((t) => t.toLowerCase() === params.genre.toLowerCase())) {
        return false;
      }
      if (qLower) {
        const hay = `${s.title} ${s.altTitles.join(" ")} ${s.genres.join(" ")} ${s.authors.join(" ")}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
    const sort = params.sort || "popular";
    list.sort((a, b) => {
      if (qLower) {
        const aExact = a.title.toLowerCase().startsWith(qLower) ? 1 : 0;
        const bExact = b.title.toLowerCase().startsWith(qLower) ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
      }
      if (a.hasEnglishTitle !== b.hasEnglishTitle) return a.hasEnglishTitle ? -1 : 1;
      if (sort === "latest") return Date.parse(b.latestUpdatedAt) - Date.parse(a.latestUpdatedAt);
      if (sort === "rating") return b.rating - a.rating;
      if (sort === "newest") return (b.year || 0) - (a.year || 0);
      return b.follows - a.follows;
    });
    return list;
  }
  async liveSearchAndFilter(params) {
    const q = (params.q || "").trim();
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(60, Math.max(12, params.limit || 36));
    let list = this.filterBrowseCatalog(params);
    if (q && params.live !== false) {
      const fetchLive = async () => {
        const [mdRes, wcRes, mpRes, alRes] = await Promise.allSettled([
          searchMangaDex(q, 18),
          searchWeebCentral(q),
          searchMangaPill(q),
          crawlAniList({ search: q, sort: ["POPULARITY_DESC"], perPage: 16 })
        ]);
        const merged = [];
        for (const r of [mdRes, wcRes, mpRes, alRes]) {
          if (r.status === "fulfilled") {
            for (const item of r.value) {
              merged.push(this.mergeSeries(item));
            }
          }
        }
        if (merged.length) this.scheduleSave();
      };
      if (list.length >= 8) {
        void fetchLive();
      } else {
        await Promise.race([fetchLive(), sleep(3e3)]);
        list = this.filterBrowseCatalog(params);
      }
    }
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    return {
      items: list.slice(offset, offset + limit).map((s) => this.toCardSeries(s)),
      total,
      page,
      totalPages
    };
  }
  async discoverSeriesMirrors(series) {
    const missingSources = [];
    if (!series.sourceIds.mangadex) missingSources.push("mangadex");
    if (!series.sourceIds.weebcentral) missingSources.push("weebcentral");
    if (!series.sourceIds.mangapill) missingSources.push("mangapill");
    if (missingSources.length === 0) return;
    const latinAlts = series.altTitles.filter(
      (t) => /[a-zA-Z]{3}/.test(t) && normalizeTitleKey(t) !== normalizeTitleKey(series.title)
    );
    const queries = [...new Set([series.title, latinAlts[0]].filter(Boolean))];
    const discoveryTasks = [];
    for (const q of queries) {
      if (missingSources.includes("mangadex")) discoveryTasks.push(searchMangaDex(q, 4).catch(() => []));
      if (missingSources.includes("weebcentral")) discoveryTasks.push(searchWeebCentral(q).catch(() => []));
      if (missingSources.includes("mangapill")) discoveryTasks.push(searchMangaPill(q).catch(() => []));
    }
    const results = await Promise.race([
      Promise.all(discoveryTasks),
      sleep(3200).then(() => [])
    ]);
    const targetKey = normalizeTitleKey(series.title);
    const altKeys = /* @__PURE__ */ new Set([targetKey, ...series.altTitles.map(normalizeTitleKey)]);
    const seriesIsNovel = /\bnovel\b/i.test(series.title);
    for (const list of results) {
      for (const cand of list) {
        if (!seriesIsNovel && /\bnovel\b/i.test(cand.title)) continue;
        const candKeys = [cand.title, ...cand.altTitles].map(normalizeTitleKey);
        if (candKeys.some((ck) => altKeys.has(ck))) {
          this.mergeSeries({ ...cand, id: series.id });
          break;
        }
      }
    }
  }
  async getSeriesDetailsAndChapters(seriesId, forceRefresh = false, withDiscovery = true) {
    const series = this.getSeriesById(seriesId);
    if (!series) return null;
    if (forceRefresh) {
      this.chapterCache.delete(series.id);
    }
    const hasReadableSource = Boolean(
      series.sourceIds.mangadex || series.sourceIds.weebcentral || series.sourceIds.mangapill
    );
    if (withDiscovery && !this.chapterCache.has(series.id) && !hasReadableSource) {
      await this.discoverSeriesMirrors(series);
    }
    const fetchChaptersFromKnownSources = async () => {
      const tasks = [];
      if (series.sourceIds.weebcentral) {
        tasks.push(
          fetchWeebCentralDetailsAndChapters(series.sourceIds.weebcentral).then((d) => {
            if (d.synopsis && series.synopsis.length < 80) series.synopsis = d.synopsis;
            if (d.genres?.length) series.genres = [.../* @__PURE__ */ new Set([...series.genres, ...d.genres])];
            if (d.authors?.length && series.authors[0] === "Unknown") series.authors = d.authors;
            if (d.year && !series.year) series.year = d.year;
            if (d.type) series.type = d.type;
            return d.chapters;
          }).catch(() => [])
        );
      }
      if (series.sourceIds.mangadex) {
        tasks.push(fetchMangaDexChapters(series.sourceIds.mangadex).catch(() => []));
      }
      if (series.sourceIds.mangapill) {
        tasks.push(
          fetchMangaPillChapters(series.sourceIds.mangapill).then((d) => {
            if (d.synopsis && series.synopsis.length < 80) series.synopsis = d.synopsis;
            if (d.genres?.length) series.genres = [.../* @__PURE__ */ new Set([...series.genres, ...d.genres])];
            if (d.year && !series.year) series.year = d.year;
            return d.chapters;
          }).catch(() => [])
        );
      }
      const settled = await Promise.all(tasks);
      return settled.flat().filter((c) => c.lang === "en").sort((a, b) => {
        if (b.chapterNum !== a.chapterNum) return b.chapterNum - a.chapterNum;
        return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
      });
    };
    const cached = this.chapterCache.get(series.id);
    let chapters = [];
    if (cached && Date.now() - cached.fetchedAt < 1e3 * 60 * 15) {
      chapters = cached.chapters;
    } else {
      chapters = await fetchChaptersFromKnownSources();
      if (chapters.length === 0 && withDiscovery) {
        await this.discoverSeriesMirrors(series);
        chapters = await fetchChaptersFromKnownSources();
      }
      if (chapters.length) {
        const top = chapters[0];
        series.hasEnglishChapters = true;
        if (top.chapterNum >= (series.latestChapterNum || 0)) {
          series.latestChapter = `Ch.${top.chapter}`;
          series.latestChapterNum = top.chapterNum;
        }
        this.chapterCache.set(series.id, { chapters, fetchedAt: Date.now() });
        this.scheduleSave();
      }
    }
    const genreSet = new Set(series.genres.map((g) => g.toLowerCase()));
    const recommended = this.getAllSeries().filter((other) => other.id !== series.id && other.hasEnglishTitle && other.hasEnglishChapters).map((other) => {
      const overlap = other.genres.filter((g) => genreSet.has(g.toLowerCase())).length;
      const typeBonus = other.type === series.type ? 1.5 : 0;
      return { other, score: overlap * 2 + typeBonus + other.rating * 0.25 };
    }).sort((a, b) => b.score - a.score).slice(0, 12).map((x) => this.toCardSeries(x.other));
    const collections = this.getCollections(series.type, series.genres[0]);
    return { series, chapters, recommended, collections };
  }
  async fetchSingleSourcePages(chapterId, quality) {
    let source = "mangadex";
    let sourceName = "MangaDex";
    if (chapterId.startsWith("wc:")) {
      source = "weebcentral";
      sourceName = "WeebCentral";
    } else if (chapterId.startsWith("mp:")) {
      source = "mangapill";
      sourceName = "MangaPill";
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const pages = source === "weebcentral" ? await fetchWeebCentralPages(chapterId) : source === "mangapill" ? await fetchMangaPillPages(chapterId) : await fetchMangaDexPages(chapterId, quality);
        if (pages.length > 0) return { source, sourceName, pages };
      } catch {
      }
    }
    return { source, sourceName, pages: [] };
  }
  async getChapterPages(chapterId, quality = "dataSaver", seriesId, chapterNum) {
    const cacheKey = `${chapterId}:${quality}`;
    const cached = this.pageCache.get(cacheKey);
    if (cached && cached.pages.length > 0 && Date.now() - cached.fetchedAt < 1e3 * 60 * 15) {
      return {
        chapterId,
        source: cached.source,
        sourceName: cached.sourceName,
        pages: cached.pages
      };
    }
    const primary = await this.fetchSingleSourcePages(chapterId, quality);
    if (primary.pages.length > 0) {
      this.pageCache.set(cacheKey, {
        pages: primary.pages,
        source: primary.source,
        sourceName: primary.sourceName,
        fetchedAt: Date.now()
      });
      return {
        chapterId,
        source: primary.source,
        sourceName: primary.sourceName,
        pages: primary.pages
      };
    }
    if (seriesId) {
      const detail = await this.getSeriesDetailsAndChapters(seriesId, false, true).catch(() => null);
      if (detail) {
        const targetCh = detail.chapters.find((c) => c.id === chapterId);
        const targetNum = typeof chapterNum === "number" && !Number.isNaN(chapterNum) ? chapterNum : targetCh?.chapterNum;
        if (typeof targetNum === "number") {
          const alts = detail.chapters.filter(
            (c) => c.id !== chapterId && Math.abs(c.chapterNum - targetNum) < 0.01
          );
          for (const alt of alts) {
            const altRes = await this.fetchSingleSourcePages(alt.id, quality);
            if (altRes.pages.length > 0) {
              this.pageCache.set(`${alt.id}:${quality}`, {
                pages: altRes.pages,
                source: altRes.source,
                sourceName: altRes.sourceName,
                fetchedAt: Date.now()
              });
              return {
                chapterId: alt.id,
                source: altRes.source,
                sourceName: altRes.sourceName,
                switchedFrom: primary.sourceName,
                pages: altRes.pages
              };
            }
          }
        }
      }
    }
    return {
      chapterId,
      source: primary.source,
      sourceName: primary.sourceName,
      pages: []
    };
  }
  getCollections(focusType, focusGenre) {
    const all = this.getAllSeries().filter((s) => s.hasEnglishTitle && s.hasEnglishChapters);
    const pick = (pred, limit = 4) => all.filter(pred).sort((a, b) => b.follows - a.follows).slice(0, limit);
    const specs = [
      {
        id: "col-peak-manhwa",
        title: "BEST MANGAS, HWAS & HUAS (LITERALLY PEAK)",
        curator: "heart.attack",
        items: pick((s) => s.rating >= 8.5, 24),
        totalTitles: Math.max(48, all.filter((s) => s.rating >= 8.5).length),
        likes: 415,
        views: 3120
      },
      {
        id: "col-system-leveling",
        title: "system peak up 100 chapters of manhua/manhwa",
        curator: "Jhoward_reading",
        items: pick((s) => s.type === "Manhwa" || s.type === "Manhua", 24),
        totalTitles: Math.max(64, all.filter((s) => s.type !== "Manga").length),
        likes: 382,
        views: 1940
      },
      {
        id: "col-action-manhwa",
        title: focusGenre ? `all my ${focusGenre.toLowerCase()} & action picks` : "all my action manhwa",
        curator: "kowalski1108",
        items: pick((s) => s.genres.includes("Action") || (focusType ? s.type === focusType : true), 24),
        totalTitles: Math.max(52, all.filter((s) => s.genres.includes("Action")).length),
        likes: 194,
        views: 870
      },
      {
        id: "col-mixed-top",
        title: "BEST ACTION MANGA/HWA/HUA (MIXED)",
        curator: "Arabeya",
        items: pick((s) => s.sources.length >= 2, 24),
        totalTitles: Math.max(40, all.filter((s) => s.sources.length >= 2).length),
        likes: 172,
        views: 640
      }
    ];
    return specs.map((sp) => ({
      id: sp.id,
      title: sp.title,
      curator: sp.curator,
      seriesIds: sp.items.map((x) => x.id),
      covers: sp.items.slice(0, 4).map((x) => x.coverUrl).filter(Boolean),
      totalTitles: sp.totalTitles,
      likes: sp.likes,
      views: sp.views
    }));
  }
  getCollectionSeries(collectionId) {
    const col = this.getCollections().find((c) => c.id === collectionId) || null;
    if (!col) return { collection: null, items: [] };
    const items = col.seriesIds.map((id) => this.getSeriesById(id)).filter((x) => Boolean(x));
    return { collection: col, items };
  }
  suggestNextManga(req = {}) {
    const selectedGenres = (req.genres || []).map((g) => g.toLowerCase());
    const selectedTypes = new Set(req.types?.length ? req.types : ["Manga", "Manhwa", "Manhua", "Other"]);
    const allowedRatings = new Set(
      req.ratings?.length ? req.ratings : ["Safe", "Suggestive", "Erotica", "Pornographic"]
    );
    const excludeSet = new Set(req.excludeIds || []);
    const seedIds = req.seedSeriesIds || [];
    const pacing = req.pacing || "any";
    const statusPref = req.status || "any";
    const popMode = req.popularityMode || "balanced";
    const minRating = req.minRating || 0;
    const limit = Math.min(24, Math.max(4, req.limit || 12));
    const tasteGenreWeights = /* @__PURE__ */ new Map();
    const tasteTypeWeights = /* @__PURE__ */ new Map();
    const seedTitles = [];
    for (const sid of seedIds.slice(0, 20)) {
      const seed = this.getSeriesById(sid);
      if (!seed) continue;
      excludeSet.add(seed.id);
      if (seedTitles.length < 3) seedTitles.push(seed.title);
      tasteTypeWeights.set(seed.type, (tasteTypeWeights.get(seed.type) || 0) + 1);
      for (const g of [...seed.genres, ...seed.themes]) {
        const key = g.toLowerCase();
        tasteGenreWeights.set(key, (tasteGenreWeights.get(key) || 0) + 1);
      }
    }
    const candidates = this.getAllSeries().filter((s) => {
      if (!s.hasEnglishTitle || !s.hasEnglishChapters) return false;
      if (excludeSet.has(s.id)) return false;
      if (!allowedRatings.has(s.contentRating)) return false;
      if (!selectedTypes.has(s.type)) return false;
      if (statusPref !== "any" && s.status !== statusPref) return false;
      if (s.rating < minRating) return false;
      return true;
    });
    const scored = candidates.map((s) => {
      let score = 45;
      const reasons = [];
      const sGenres = new Set([...s.genres, ...s.themes, ...s.tags].map((x) => x.toLowerCase()));
      const matchedExplicit = [];
      for (const g of selectedGenres) {
        if (sGenres.has(g)) {
          score += 18;
          const pretty = s.genres.find((x) => x.toLowerCase() === g) || g;
          matchedExplicit.push(pretty);
        }
      }
      if (matchedExplicit.length > 0) {
        reasons.push(`Matches ${matchedExplicit.slice(0, 2).join(" + ")}`);
      } else if (selectedGenres.length > 0) {
        score -= 18;
      }
      let dnaHits = 0;
      const dnaGenres = [];
      for (const [gKey, weight] of tasteGenreWeights.entries()) {
        if (sGenres.has(gKey)) {
          dnaHits += weight;
          if (dnaGenres.length < 2) dnaGenres.push(gKey);
        }
      }
      if (dnaHits > 0) {
        score += Math.min(20, dnaHits * 5);
        if (seedTitles.length) reasons.push(`Similar vibe to ${seedTitles[0]}`);
      }
      if (tasteTypeWeights.has(s.type) && !req.types?.length) {
        score += 5;
      }
      const ch = s.latestChapterNum || 0;
      if (pacing === "short") {
        if (ch > 0 && ch <= 60) {
          score += 11;
          reasons.push(`${ch} chapters \xB7 Quick Binge`);
        } else if (ch > 140) score -= 8;
      } else if (pacing === "medium") {
        if (ch >= 50 && ch <= 170) {
          score += 11;
          reasons.push(`${ch} chapters \xB7 Solid Run`);
        }
      } else if (pacing === "long") {
        if (ch >= 150) {
          score += 12;
          reasons.push(`${ch}+ chapters \xB7 Epic Read`);
        } else if (ch > 0 && ch < 60) score -= 10;
      } else if (ch >= 100) {
        reasons.push(`${ch}+ chapters`);
      }
      if (popMode === "trending") {
        score += Math.min(18, Math.log10(Math.max(10, s.follows)) * 3.6);
        if (s.follows >= 25e3) reasons.push("Top Fan Favorite");
      } else if (popMode === "hidden_gem") {
        if (s.rating >= 8.2 && s.follows < 18e3) {
          score += 16;
          reasons.push(`Hidden Gem \xB7 ${s.rating.toFixed(1)}\u2605`);
        } else if (s.follows > 6e4) {
          score -= 6;
        }
      } else {
        score += Math.min(12, Math.log10(Math.max(10, s.follows)) * 2.4);
      }
      score += Math.max(0, (s.rating - 7) * 5);
      if (s.sourceIds.weebcentral || s.sourceIds.mangadex || s.sourceIds.mangapill) {
        score += 6;
      }
      if (s.rating >= 8.6 && reasons.length < 3) {
        reasons.push(`Rated ${s.rating.toFixed(1)}\u2605`);
      }
      if (reasons.length === 0) {
        reasons.push(`${s.type} \xB7 ${s.genres.slice(0, 2).join(", ") || "Popular English"}`);
      }
      const matchScore = Math.max(68, Math.min(99, Math.round(score)));
      return {
        series: this.toCardSeries(s, true),
        matchScore,
        reasons: reasons.slice(0, 3)
      };
    });
    scored.sort((a, b) => {
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return b.series.follows - a.series.follows;
    });
    return scored.slice(0, limit);
  }
};
var crawler = new AutopilotCrawlerEngine();

// server/app.ts
var app = express();
var IS_VERCEL = Boolean(process.env.VERCEL);
app.use(cors());
if (!IS_VERCEL) {
  app.use(compression());
}
app.use(express.json());
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "MangaPoise API",
    runtime: IS_VERCEL ? "vercel-serverless" : "node-daemon",
    status: crawler.getStatus()
  });
});
app.get("/api/img", handleImageProxy);
app.post("/api/prefetch", async (req, res) => {
  const urls = Array.isArray(req.body?.urls) ? req.body.urls : [];
  if (!IS_VERCEL) {
    void prefetchImageUrls(urls);
  }
  res.json({ queued: IS_VERCEL ? 0 : Math.min(urls.length, 6) });
});
app.get("/api/home", (req, res) => {
  const parseCsv = (v) => typeof v === "string" && v.trim() ? v.split(",").map((x) => x.trim()).filter(Boolean) : void 0;
  const feed = crawler.getHomeFeed({
    ratings: parseCsv(req.query.ratings),
    types: parseCsv(req.query.types),
    excludedGenres: parseCsv(req.query.excludedGenres),
    excludedThemes: parseCsv(req.query.excludedThemes),
    excludedDemographics: parseCsv(req.query.excludedDemographics)
  });
  if (feed.popularToday.length > 0) {
    res.set("Cache-Control", "public, s-maxage=120, stale-while-revalidate=600");
  } else {
    res.set("Cache-Control", "no-store");
  }
  res.json(feed);
});
app.get("/api/browse", async (req, res) => {
  const parseCsv = (v) => typeof v === "string" && v.trim() ? v.split(",").map((x) => x.trim()).filter(Boolean) : void 0;
  try {
    const result = await crawler.liveSearchAndFilter({
      q: typeof req.query.q === "string" ? req.query.q : void 0,
      type: typeof req.query.type === "string" ? req.query.type : void 0,
      genre: typeof req.query.genre === "string" ? req.query.genre : void 0,
      source: typeof req.query.source === "string" ? req.query.source : void 0,
      status: typeof req.query.status === "string" ? req.query.status : void 0,
      sort: typeof req.query.sort === "string" ? req.query.sort : void 0,
      page: typeof req.query.page === "string" ? Number(req.query.page) : 1,
      limit: typeof req.query.limit === "string" ? Number(req.query.limit) : 36,
      ratings: parseCsv(req.query.ratings),
      types: parseCsv(req.query.types),
      live: req.query.live !== "false"
    });
    if (result.items.length > 0 && !req.query.q) {
      res.set("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err?.message || "Browse search failed" });
  }
});
app.get("/api/collections", (_req, res) => {
  res.set("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.json({ collections: crawler.getCollections() });
});
app.get("/api/collections/:id", (req, res) => {
  const payload = crawler.getCollectionSeries(req.params.id);
  if (!payload.collection) {
    res.status(404).json({ error: "Collection not found" });
    return;
  }
  res.set("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.json(payload);
});
app.post("/api/suggest", (req, res) => {
  const suggestions = crawler.suggestNextManga(req.body || {});
  res.json({ suggestions });
});
app.get("/api/suggest", (req, res) => {
  const parseCsv = (v) => typeof v === "string" && v.trim() ? v.split(",").map((x) => x.trim()).filter(Boolean) : void 0;
  const suggestions = crawler.suggestNextManga({
    genres: parseCsv(req.query.genres),
    types: parseCsv(req.query.types),
    pacing: typeof req.query.pacing === "string" ? req.query.pacing : "any",
    status: typeof req.query.status === "string" ? req.query.status : "any",
    popularityMode: typeof req.query.popularityMode === "string" ? req.query.popularityMode : "balanced",
    minRating: req.query.minRating ? Number(req.query.minRating) : 0,
    seedSeriesIds: parseCsv(req.query.seedSeriesIds),
    excludeIds: parseCsv(req.query.excludeIds),
    ratings: parseCsv(req.query.ratings),
    limit: req.query.limit ? Number(req.query.limit) : 12
  });
  res.set("Cache-Control", "public, s-maxage=120, stale-while-revalidate=300");
  res.json({ suggestions });
});
app.get("/api/series/:id", async (req, res) => {
  try {
    const force = req.query.refresh === "true";
    const detail = await crawler.getSeriesDetailsAndChapters(req.params.id, force);
    if (!detail) {
      res.status(404).json({ error: "Series not found in catalog" });
      return;
    }
    if (!force && detail.chapters.length > 0) {
      res.set("Cache-Control", "public, s-maxage=300, stale-while-revalidate=900");
    }
    res.json(detail);
  } catch (err) {
    res.status(500).json({ error: err?.message || "Failed to load series" });
  }
});
app.get("/api/chapter", async (req, res) => {
  const chapterId = String(req.query.id || "");
  const quality = req.query.quality === "data" ? "data" : "dataSaver";
  const seriesId = typeof req.query.seriesId === "string" ? req.query.seriesId : void 0;
  const chapterNum = typeof req.query.chapterNum === "string" && req.query.chapterNum !== "" ? Number(req.query.chapterNum) : void 0;
  if (!chapterId) {
    res.status(400).json({ error: "Missing chapter id" });
    return;
  }
  try {
    const payload = await crawler.getChapterPages(chapterId, quality, seriesId, chapterNum);
    if (!IS_VERCEL && payload.pages.length) {
      void prefetchImageUrls(
        payload.pages.slice(0, 3).map((p) => ({ url: p.rawUrl, source: payload.source }))
      );
    }
    if (payload.pages.length > 0) {
      res.set("Cache-Control", "public, s-maxage=300, stale-while-revalidate=900");
    }
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err?.message || "Failed to fetch chapter pages" });
  }
});
app.get("/api/crawler/status", (_req, res) => {
  res.json(crawler.getStatus());
});
app.post("/api/crawler/trigger", async (_req, res) => {
  const status = await crawler.runCrawlCycle();
  res.json(status);
});
app.post("/api/crawler/config", (req, res) => {
  const status = crawler.configureAutopilot({
    enabled: typeof req.body?.enabled === "boolean" ? req.body.enabled : void 0,
    intervalSeconds: typeof req.body?.intervalSeconds === "number" ? req.body.intervalSeconds : void 0
  });
  res.json(status);
});
app.get("/api/crawler/stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  const send = (status) => {
    res.write(`data: ${JSON.stringify(status)}

`);
  };
  send(crawler.getStatus());
  if (IS_VERCEL) {
    res.end();
    return;
  }
  const handler2 = (status) => send(status);
  crawler.on("status", handler2);
  const keepalive = setInterval(() => {
    res.write(": ping\n\n");
  }, 2e4);
  req.on("close", () => {
    crawler.off("status", handler2);
    clearInterval(keepalive);
  });
});
if (!IS_VERCEL) {
  const distDir = path2.resolve(process.cwd(), "dist");
  if (fs2.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile("index.html", { root: distDir });
    });
  }
}

// server/vercelEntry.ts
function handler(req, res) {
  try {
    const rawUrl = req.url || "/";
    const qIdx = rawUrl.indexOf("?");
    const pathOnly = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl;
    const params = new URLSearchParams(qIdx >= 0 ? rawUrl.slice(qIdx + 1) : "");
    const vp = params.get("__vp");
    if (vp !== null) {
      params.delete("__vp");
      const cleanQs = params.toString();
      if (pathOnly === "/api" || pathOnly === "/api/" || pathOnly.startsWith("/api/index")) {
        req.url = `/api/${vp}${cleanQs ? `?${cleanQs}` : ""}`;
      } else {
        req.url = `${pathOnly}${cleanQs ? `?${cleanQs}` : ""}`;
      }
    }
    return app(req, res);
  } catch (err) {
    console.error("[Vercel API Handler Error]", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: err?.message || "Internal server error" }));
    }
  }
}
export {
  handler as default
};
