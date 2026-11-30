# つたえる記録 — pilot app

Parents record what each sign means and what helps; staff look it up during care.
Brief and hard rules: `CLAUDE.md`. Structure, data model, screens: `docs/PROPOSAL.md`.

## Try it without a backend
    npm install
    npm run dev:demo               # in-memory demo data, nothing saved → http://localhost:5173

Add `?debug=1` to the address (http://localhost:5173/?debug=1) to see the similarity score
of each result and what the face model read. Developer use only.

## Try it on your phone (same Wi-Fi)
    npm run dev:phone
Open the `Network: https://192.168.x.x:5173` address it prints on your phone.
The phone warns about the certificate (it is self-signed, made on your Mac): choose
"details" → "visit this website" (iPhone Safari) or "Advanced" → "Proceed" (Chrome).
The camera only works over HTTPS, which is why this mode exists.

## Connect to Supabase (Tokyo)
1. Create a Supabase project in region **Northeast Asia (Tokyo) / ap-northeast-1**.
2. SQL editor → run every file in `supabase/migrations/` in number order (0001, 0002, 0003…).
3. Authentication → Users → add each login (email + password). Turn off public sign-ups.
4. Fill in and run `supabase/seed_pilot.sql` (facility, profiles, people, parent links).
5. Copy `.env.example` to `.env` with the project URL and anon key → `npm run build`, deploy `dist/` to any static host.

## Tests
    npm run test:unit    # Japanese text matching
    npm run test:rls     # access rules on a throwaway local Postgres (skipped if Postgres isn't installed)

To run the access-rule tests on a Mac, install Postgres with Homebrew: `brew install postgresql@17` (no need to start it or change PATH).

## Face model
The MediaPipe runtime is copied into `public/mediapipe` on install. The face model (~3.6 MB) is loaded on the device
from Google's model server the first time; run `npm run fetch-model` before building to host it yourself instead.
Camera needs HTTPS (any normal host provides it; `localhost` also works).
