# Ability pilot app — project brief

Communication-support app for a 2-week paid pilot at one day-service facility in Tokyo (January 2027).
Week 1: parents record what each of the person's signs means and what helps. Week 2: facility staff use the app during care.

Pass bars (fixed in advance, do not change after results):
- Staff use it 3+ times a day on average.
- Staff change how they respond because of a parent's record.

Core idea: the AI finds the parent's record. It does not judge feelings. Staff see the parent's own words at the moment they need them, then decide for themselves.

## Hard rules
- No images or video stored, anywhere. Numbers only (face landmarks / feature vectors). No storage buckets, no binary columns.
- No medical wording. Never "diagnose", "detect abnormality", "pain score". Use "record", "share", "change" (記録 / 共有 / 変化).
- The app never states what the person feels. It shows the parent's record and says "similar to" (近い記録).
- Data stored in Japan (Supabase ap-northeast-1, Tokyo). Deletable on request (`delete_person_data`, `delete_facility_data`).
- UI text in Japanese (all strings in `src/i18n/ja.ts`). Code and comments in English.
- Login per user; a facility only sees its own people (enforced by RLS — see `tests/rls.test.ts`).
- Staff never write or edit records; records are always the parent's words.

## Milestones
1. Parent adds records; staff browse by sign (no photo). ✅
3. Photo → MediaPipe Face Landmarker on device → vector → cosine top-3; text match fallback. ✅ (moved ahead)
2. Logging: every staff attempt starts a usage_log row; `outcome` = chosen / none_fit / no_face / no_records / error / retake (null = left without answer) ✅. Still to do: decide what counts as one "use" for pass bar (a); what staff did, did it help, 「知らせてほしかった」, CSV export with daily uses per staff member.
4. Test with the founder's family before the facility pilot.

Out of scope: wearable auto-detection, polished design, AI-written explanations, emotion/pain scoring.

## Commands
- `npm run dev` — app (set `VITE_DEMO=1` to run with in-memory demo data, no backend)
- `npm test` — unit tests + RLS tests (RLS tests need local Postgres binaries; skipped otherwise)
- `npm run build` — production PWA build

See `docs/PROPOSAL.md` for structure, data model and screens, and `docs/PROMPTS.md` for the step-by-step plan.

## Screens (simplified, Nov 2026)
Two screens only. Parent: photo first (big 「この様子を撮る」), then the 3 fields appear + save (「写真なしで記録する」 as a small fallback). Staff: camera + 「様子が変わった」 → up to 3 parent records → 「これが近い」/「どれも当てはまらない」.
Face vector = 52 MediaPipe blendshape scores + head yaw/pitch/roll (`src/lib/faceVector.ts`, tag `mp-blendshapes52-pose3-v1`).
The video frame goes straight into the landmarker; it is never drawn to a canvas, saved or uploaded.
