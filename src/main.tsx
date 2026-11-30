import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import type { Repo } from './lib/repo';
import { createDemoRepo } from './lib/repoDemo';
import { createSupabaseRepo } from './lib/repoSupabase';
import './styles.css';

function makeRepo(): Repo {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (import.meta.env.VITE_DEMO === '1' || !url || !key) return createDemoRepo();
  return createSupabaseRepo(url, key);
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App repo={makeRepo()} />
  </React.StrictMode>,
);
