// Keeps the public face model file in the browser's Cache Storage after the first download.
// ONLY the model file goes in this cache: never API responses, personal data or camera data.

/** Change this name when the model file changes; old versions are then ignored. */
export const MODEL_CACHE = 'face-model-v1';

export interface ModelFile { bytes: Uint8Array; url: string; fromCache: boolean }

/** Cache Storage can be missing (plain http) or blocked; the app must still work without it. */
async function openCache(): Promise<Cache | null> {
  try { return await caches.open(MODEL_CACHE); } catch { return null; }
}

/** The model from the cache, else from the first URL that really serves it (then cached). */
export async function loadModelFile(urls: string[]): Promise<ModelFile> {
  const cache = await openCache();
  for (const url of urls) {
    const hit = await cache?.match(url).catch(() => undefined);
    if (hit) return { bytes: new Uint8Array(await hit.arrayBuffer()), url, fromCache: true };
  }
  let lastErr: unknown = new Error('no model url');
  for (const url of urls) {
    try {
      const res = await fetch(url);
      // Hosts with an SPA fallback answer a missing file with index.html and status 200.
      const isHtml = (res.headers.get('content-type') ?? '').includes('text/html');
      if (!res.ok || isHtml) throw new Error(`model not available: ${url}`);
      const copy = res.clone();
      const bytes = new Uint8Array(await res.arrayBuffer());
      await cache?.put(url, copy).catch(() => undefined); // e.g. storage full
      return { bytes, url, fromCache: false };
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

/** Forget the cached file (e.g. it could not be opened), so a retry downloads it again. */
export async function clearModelCache(): Promise<void> {
  try { await caches.delete(MODEL_CACHE); } catch { /* nothing to clear */ }
}
