# つたえる記録 — pilot app

Parents record what each sign means and what helps; staff look it up during care.
Brief and hard rules: `CLAUDE.md`. Structure, data model, screens: `docs/PROPOSAL.md`.

## Try it without a backend
    npm install
    VITE_DEMO=1 npm run dev        # in-memory demo data, nothing saved

## Connect to Supabase (Tokyo)
1. Create a Supabase project in region **Northeast Asia (Tokyo) / ap-northeast-1**.
2. SQL editor → run `supabase/migrations/0001_init.sql`.
3. Authentication → Users → add each login (email + password). Turn off public sign-ups.
4. Fill in and run `supabase/seed_pilot.sql` (facility, profiles, people, parent links).
5. Copy `.env.example` to `.env` with the project URL and anon key → `npm run build`, deploy `dist/` to any static host.

## Tests
    npm run test:unit    # Japanese text matching
    npm run test:rls     # access rules on a throwaway local Postgres (needs Postgres binaries)

## Face model
The MediaPipe runtime is copied into `public/mediapipe` on install. The face model (~3.6 MB) is loaded on the device
from Google's model server the first time; run `npm run fetch-model` before building to host it yourself instead.
Camera needs HTTPS (any normal host provides it; `localhost` also works).
