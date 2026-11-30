import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { preloadFaceModel } from '../lib/faceExtractor';
import type { Repo } from '../lib/repo';
import type { Profile } from '../lib/types';

interface Session {
  repo: Repo;
  profile: Profile | null;
  signedIn: boolean;
  loading: boolean;
  refresh: () => Promise<void>;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ repo, children }: { repo: Repo; children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      setSignedIn(await repo.isSignedIn());
      setProfile(await repo.currentProfile());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    return repo.onAuthChange(() => { refresh(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo]);

  // Start loading the face model at login (both modes), before the camera is needed.
  const userId = profile?.id;
  useEffect(() => { if (userId) preloadFaceModel(); }, [userId]);

  return <Ctx.Provider value={{ repo, profile, signedIn, loading, refresh }}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession outside SessionProvider');
  return s;
}

/** Small async-loading helper for screens. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    fn().then(
      d => { if (alive) { setData(d); setError(null); } },
      e => { if (alive) setError(String(e?.message ?? e)); },
    ).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error, loading };
}
