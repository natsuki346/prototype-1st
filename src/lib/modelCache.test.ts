import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearModelCache, loadModelFile, MODEL_CACHE } from './modelCache';

const LOCAL = '/models/face.task';
const REMOTE = 'https://example.com/face.task';
const file = () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'application/octet-stream' } });
const html = () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } });

let stores: Map<string, Map<string, Response>>;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  stores = new Map();
  vi.stubGlobal('caches', {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        match: async (u: string) => store.get(u)?.clone(),
        put: async (u: string, r: Response) => { store.set(u, r); },
      };
    },
    delete: async (name: string) => stores.delete(name),
  });
  fetchMock = vi.fn(async (u: string) => (u === LOCAL ? html() : file()));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('loadModelFile', () => {
  it('skips an index.html answer, and caches only the model file', async () => {
    const m = await loadModelFile([LOCAL, REMOTE]);
    expect(m).toMatchObject({ url: REMOTE, fromCache: false });
    expect([...m.bytes]).toEqual([1, 2, 3]);
    expect([...stores.keys()]).toEqual([MODEL_CACHE]);
    expect([...stores.get(MODEL_CACHE)!.keys()]).toEqual([REMOTE]);
  });

  it('uses the cache the next time, without any request', async () => {
    await loadModelFile([LOCAL, REMOTE]);
    fetchMock.mockClear();
    const m = await loadModelFile([LOCAL, REMOTE]);
    expect(m.fromCache).toBe(true);
    expect([...m.bytes]).toEqual([1, 2, 3]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('downloads again after the cache is cleared', async () => {
    await loadModelFile([REMOTE]);
    await clearModelCache();
    expect((await loadModelFile([REMOTE])).fromCache).toBe(false);
  });

  it('still works when Cache Storage is not available', async () => {
    vi.stubGlobal('caches', undefined);
    expect((await loadModelFile([REMOTE])).fromCache).toBe(false);
  });

  it('fails without caching anything when no URL serves the model', async () => {
    await expect(loadModelFile([LOCAL])).rejects.toThrow('not available');
    expect(stores.get(MODEL_CACHE)!.size).toBe(0);
  });
});
