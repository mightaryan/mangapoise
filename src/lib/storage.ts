// Multi-layer browser persistence: localStorage + Cookies + Cache Storage API

const CACHE_NAME = 'mangapulse-state-v1';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year
const CHUNK_SIZE = 3200;

function writeChunkedCookie(prefix: string, rawJson: string) {
  try {
    const encoded = encodeURIComponent(rawJson);
    const totalChunks = Math.min(6, Math.ceil(encoded.length / CHUNK_SIZE));
    for (let i = 0; i < 6; i++) {
      const name = `${prefix}_${i}`;
      if (i < totalChunks) {
        const chunk = encoded.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        document.cookie = `${name}=${chunk}; max-age=${COOKIE_MAX_AGE}; path=/; SameSite=Lax`;
      } else {
        document.cookie = `${name}=; max-age=0; path=/; SameSite=Lax`;
      }
    }
    document.cookie = `${prefix}_n=${totalChunks}; max-age=${COOKIE_MAX_AGE}; path=/; SameSite=Lax`;
  } catch {
    // Ignore cookie quota errors cleanly
  }
}

function readChunkedCookie(prefix: string): string | null {
  try {
    const cookieMap = new Map<string, string>();
    for (const part of document.cookie.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      cookieMap.set(k, v);
    }
    const countStr = cookieMap.get(`${prefix}_n`);
    if (!countStr) return null;
    const n = parseInt(countStr, 10);
    if (!Number.isFinite(n) || n <= 0) return null;
    let joined = '';
    for (let i = 0; i < n; i++) {
      const c = cookieMap.get(`${prefix}_${i}`);
      if (c === undefined) return null;
      joined += c;
    }
    return decodeURIComponent(joined);
  } catch {
    return null;
  }
}

async function writeCacheSnapshot(key: string, data: unknown) {
  try {
    if (!('caches' in window)) return;
    const cache = await caches.open(CACHE_NAME);
    const body = JSON.stringify(data);
    await cache.put(
      `/_mp_cache/${key}.json`,
      new Response(body, { headers: { 'Content-Type': 'application/json' } })
    );
  } catch {
    // Ignore cache API restrictions
  }
}

export async function readCacheSnapshot<T>(key: string): Promise<T | null> {
  try {
    if (!('caches' in window)) return null;
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(`/_mp_cache/${key}.json`);
    if (!match) return null;
    return (await match.json()) as T;
  } catch {
    return null;
  }
}

export function loadPersistedSync<T>(localKey: string, cookiePrefix: string, fallback: T): T {
  try {
    const fromLocal = localStorage.getItem(localKey);
    if (fromLocal) return JSON.parse(fromLocal) as T;
    const fromCookie = readChunkedCookie(cookiePrefix);
    if (fromCookie) {
      localStorage.setItem(localKey, fromCookie);
      return JSON.parse(fromCookie) as T;
    }
  } catch {
    // Fallback cleanly
  }
  return fallback;
}

export function savePersistedAll(
  localKey: string,
  cookiePrefix: string,
  cacheKey: string,
  value: unknown,
  cookieSubset?: unknown
) {
  try {
    const json = JSON.stringify(value);
    localStorage.setItem(localKey, json);
    const cookiePayload = cookieSubset !== undefined ? JSON.stringify(cookieSubset) : json;
    writeChunkedCookie(cookiePrefix, cookiePayload);
    void writeCacheSnapshot(cacheKey, value);
  } catch {
    // Non-fatal
  }
}
