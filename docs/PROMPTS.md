# Prompts for Claude Code / Antigravity

Copy one prompt at a time, in order. Start a new session for each step.
Each prompt already tells the tool to read `CLAUDE.md` (Antigravity does not read it on its own).

After every step:
- `npm test` passes
- you tried it yourself on your phone
- commit with a short message

---

## 0. First session: check the project

```
Read CLAUDE.md and docs/PROPOSAL.md first. They contain hard rules for this project
(no images stored anywhere, no medical wording, the app never says what the person feels,
staff never write records, each facility sees only its own data).

Then:
1. Run `npm install` and `npm test` and tell me the results.
2. Run `VITE_DEMO=1 npm run dev` and confirm the app starts.
3. Give me a short summary (max 10 lines) of how the code is organised:
   which file does the parent screen, which does the staff screen, where face features are computed,
   where matching happens.

Do not change any code in this session.
```

---

## 1. Phone camera test (most important — do this first)

> Already built (Nov 30): the `?debug=1` panel and `npm run dev:phone`. See README.
> Skip the prompt below and go straight to testing on your phone; use 1b if matching is poor.

```
Read CLAUDE.md first and follow its hard rules.

I need to check that photo matching works with a real face on my phone, because it was only
tested with a fake extractor so far.

Add a debug panel to the STAFF camera screen that is only visible when the URL has `?debug=1`:
- after 「様子が変わった」, show under each of the 3 results its cosine similarity (2 decimals)
  and the record id
- also show: whether a face was found, how long feature extraction took (ms),
  and which model path loaded (local or Google URL)
- show the top 5 blendshape names with the highest scores for the current photo
  (names and numbers only)

Rules:
- Do NOT draw the video to a canvas, do NOT save or upload any image, not even in debug mode.
- Debug text is developer-only; it can be English. Normal staff UI stays Japanese.
- Keep src/lib/faceVector.ts pure and keep its unit tests passing. Add a test if you change it.

Then tell me how to open the app on my phone over HTTPS (the camera needs HTTPS),
using `vite --host` with a tunnel or a Vercel preview — whichever is simpler.
```

After this, test on your phone in demo mode: as the parent, record 4–5 clearly different signs
(eyes closed, mouth open, head turned left, head turned right, smiling). Then switch to staff and
make each face again. Write down how often the right record comes first.
If it is wrong often, use prompt 1b.

### 1b. (only if matching is poor)

```
Read CLAUDE.md first.

On a real phone, photo matching often puts the wrong record first. Here is what I observed:
[paste your notes: which sign you made → which record came first → the debug scores]

Improve matching in src/lib/faceVector.ts without storing anything new except numbers.
Ideas to consider (pick what the data supports, explain why):
- subtract a neutral baseline so cosine compares changes, not the resting face
- different weights for head pose vs expression
- use only the blendshapes that actually vary between my records
If the vector format changes, bump FEATURES_MODEL to a new version string,
and make the parent screen show which records need a new photo.
Add unit tests for the new behaviour. Keep all existing tests passing.
```

---

## 2. Supabase (Tokyo) + deploy

```
Read CLAUDE.md, README.md and supabase/migrations/0001_init.sql first.

Help me connect the app to a real Supabase project, step by step. I will do the clicks
in the dashboard; you tell me exactly what to do and write any files needed.

1. The project must be in region Northeast Asia (Tokyo), ap-northeast-1. Remind me to check this.
2. Apply supabase/migrations/0001_init.sql (via the Supabase CLI if I have it, otherwise the SQL editor).
3. Turn OFF public sign-ups (only I create logins).
4. Help me fill in supabase/seed_pilot.sql for a TEST setup: 1 facility, 1 admin (me),
   1 staff, 1 parent, 1 person with a nickname. Do not put real names in the repo —
   keep the filled-in seed file out of git (add it to .gitignore).
5. Create .env with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (never commit .env).
6. Deploy to Vercel. Set the env vars there. Confirm the deployed site is HTTPS.
7. Give me a checklist to confirm on the real backend:
   - parent can add a record with a photo
   - staff sees it and photo matching works
   - a second test parent CANNOT see the first family's records
   - usage_log gets a row when staff taps 「これが近い」

Do not weaken any row-level security policy. If something fails, show me the error first.
```

---

## 3. Milestone 2: finish the pilot log + CSV export

```
Read CLAUDE.md, docs/PROPOSAL.md and supabase/migrations/0001_init.sql first.

Finish milestone 2. The pilot's pass bars are:
(a) staff use the app 3+ times a day on average,
(b) staff change how they respond because of a parent's record.
The log must let us measure both.

Already done: each lookup is logged in usage_log with shown_record_ids, chosen_record_id, none_fit, input_mode.

Add:
1. After staff tap 「これが近い」 or 「どれも当てはまらない」, show ONE short follow-up screen:
   - 「何をしましたか？」 free text (optional, 1 line is fine)
   - 「記録を見て、対応を変えましたか？」 はい / いいえ   ← this measures pass bar (b)
   - 「助けになりましたか？」 はい / 少し / いいえ
   - a 「あとで」 button that skips it
   Save into the same usage_log row (update the row that was just inserted).
   This needs a new column for "changed response" — write a new migration file
   supabase/migrations/0002_*.sql (do not edit 0001).
2. A small 「知らせてほしかった」 button on the staff camera screen. One tap = one usage_log row
   with event_type 'wish_alert' and an optional short note. Keep it one tap; note is optional.
3. Admin-only export screen (role = admin):
   - download CSV of usage_log for a chosen date range
     (columns: date/time JST, staff display name, person nickname, input mode, chosen sign text,
     none_fit, action_text, changed_response, helped, event_type)
   - a table: uses per staff member per day, and the average per day
   - CSV must open correctly in Excel in Japanese (UTF-8 with BOM)
4. Tests: extend tests/rls.test.ts — staff can update only their own log rows,
   parents cannot read usage_log, admin of another facility sees nothing.

Keep the staff flow fast: the follow-up must never block going back to the camera.
All UI text in Japanese in src/i18n/ja.ts. No medical wording.
```

---

## 4. Family test (before the facility)

```
Read CLAUDE.md first.

I am about to test the app with my own family for one week before the facility pilot.
Prepare:
1. A one-page guide in Japanese for the parent (how to record: photo first, then the 3 fields),
   as docs/guide-parent.md. Simple words, short sentences.
2. A one-page guide in Japanese for staff (camera → 「様子が変わった」 → choose → follow-up),
   as docs/guide-staff.md.
3. A checklist for me (English is fine) of things to watch during the week:
   crashes, slow steps, signs that photo matching misses, wording that confuses people.
4. A delete-all rehearsal: walk me through calling delete_person_data on the test person,
   and confirm afterwards that no rows remain.
Do not change app code in this session unless I ask.
```

---

## Bug report template (use any time)

```
Read CLAUDE.md first and keep its hard rules.

Bug: [what you did] → [what you expected] → [what happened]
Device / browser: [e.g. iPhone 13, Safari]
Error message (if any): [paste]
Screenshot: [attach]

Find the cause first and tell me before changing code. Then fix it, add a test that would have
caught it if possible, and run `npm test`.
```

---

# Working with two tools: Claude Code + Antigravity

**Split the work so they never edit the same thing at the same time.**

| Tool | Use it for |
|---|---|
| **Claude Code** (terminal) | logic, database (Supabase), migrations, logging, CSV export, tests, matching quality |
| **Antigravity** (IDE with a built-in browser) | opening `localhost`, clicking through the screens, finding UI problems, small layout/wording fixes |

**Every session, both tools:** start with `git pull`, end with `npm test` → commit → push.
Only one tool works at a time. If both must work, give each its own branch.

## A. Antigravity: open the app and check it (no code changes)

```
Read CLAUDE.md first. It has hard rules for this project (no images stored, no medical wording,
the app never says what the person feels, staff never edit records).

1. Run `git pull`, `npm install`, then `npm run dev:demo`.
2. Open http://localhost:5173/?debug=1 in your browser.
3. Walk through the PARENT flow: log in as 「保護者（はるさん）」, take a photo, fill the 3 fields, save.
   Do it 3 times. Then open 「これまでの記録」 and edit one record.
4. Log out. Walk through the STAFF flow: log in as 「職員 佐藤」, tap 「様子が変わった」,
   choose 「これが近い」, then try 「どれも当てはまらない」 and 「写真なしで探す」.
5. Report a short list: anything broken, confusing, slow, hard to tap on a phone-sized screen,
   or text that breaks the wording rules. Include screenshots and the step where it happened.

Do NOT change any code in this session. Just report.
```

## B. Antigravity: fix UI problems from the report

```
Read CLAUDE.md first and keep its hard rules.

Fix these UI problems (from the last check):
[paste the items you want fixed]

Rules:
- Only touch screens, styles and src/i18n/ja.ts. Do not change src/lib/, supabase/ or tests/.
- All UI text stays in src/i18n/ja.ts, in Japanese, simple words.
- Keep the flow: parent = photo first, then record. Staff = camera → 「様子が変わった」 → choose.
- After fixing, open http://localhost:5173 again, repeat the flow, and show me a screenshot of each fixed screen.
- Run `npm test`. Then commit with a short message and push.
```

## C. Claude Code: start of every session

```
Read CLAUDE.md first and follow its hard rules.
Run `git pull` and `npm test`. Tell me in 3 lines: what changed since last time (git log -5),
whether tests pass, and anything that looks broken. Then wait for my next instruction.
```

## D. Claude Code: matching results from my camera test

```
Read CLAUDE.md first.

I tested photo matching with ?debug=1. Results:
[for each try: the face I made → which record came first → the similarity numbers]

If the right record was not clearly first, improve src/lib/faceVector.ts (see prompt 1b ideas:
neutral baseline, weights, only blendshapes that vary). Bump FEATURES_MODEL if the vector changes.
Add unit tests that reproduce my case. Run `npm test`, commit, push.
Explain the change to me in 3–5 plain sentences.
```

Then continue with **prompt 2** (Supabase) and **prompt 3** (milestone 2) in Claude Code,
and use **A** in Antigravity after each one to check the screens.

---

# Repair round 2 (after the first walkthrough, Nov 30)

Already fixed by commit c0c03f5: retry after model error, every attempt logged with an outcome,
wording (5–8), search kept on back, 44px controls, 「どれも当てはまらない」 above results.

## R1. Antigravity or Claude Code: re-check the fixes (no code changes)

```
Read CLAUDE.md first. Run `git pull`, `npm install`, `npm run dev:demo`.
Commit c0c03f5 claims to fix these items from the last walkthrough:
1 retry after face-model error, 2 every attempt logged with an outcome, 5–8 wording,
9 whole frame visible after capture, 10 「保存しました」 hides by itself, 11 search kept after 戻る,
13 all controls ≥ 44px, 14 「どれも当てはまらない」 above the results.
Check each one on a 375×667 and a 390×844 screen and answer: fixed / not fixed / new problem.
For item 2, print window.__abilityDemo.usageLog after doing: no face, retake, choose, none fit,
and the no-photo search with a choice. Do NOT change code. Short report with screenshots.
```

## R2. Claude Code: make the first photo fast (item 12)

```
Read CLAUDE.md first and keep its hard rules (the video frame is never drawn to a canvas, saved or uploaded).

The first face reading takes ~3 s on a Mac (longer on phones) because the face model downloads
and starts on the first tap. Make it feel fast:
1. Start loading the model as soon as the user logs in (both modes), not when they tap.
2. While it is still loading, the capture button shows 「準備中…」 and is disabled;
   when ready it shows the normal label. If loading fails, show the existing error with a retry.
3. Make sure the model file is cached by the browser after the first download
   (check the response headers / service worker; do NOT cache any API responses).
4. Measure: time from page open to "ready", and first-tap time, before and after. Report both.
Keep all tests passing (`npm test`), add a unit test if you add logic. Commit and push.
```

## R3. Claude Code: minimum match score (item 4) — only after the real camera test

```
Read CLAUDE.md first. The app must only say "similar to" (近い記録) when a record really is similar.

My real-camera test with ?debug=1 (same person each time):
[for each try: face I made → records shown → their similarity numbers]
[also: faces that match NO record → the numbers shown]

Using these numbers:
1. Propose a minimum similarity below which a record is NOT shown as 近い記録. Explain the choice in 3 sentences.
2. If no record passes, show 「近い記録が見つかりませんでした」 with 「もう一度撮る」 and 「写真なしで探す」,
   and log the attempt with outcome 'no_match' (new migration 0004 that keeps all existing outcomes incl. 'retake'; do not edit old migrations).
3. If the numbers are too close together to pick a cutoff, instead improve src/lib/faceVector.ts
   (e.g. subtract the neutral resting face, re-weight head pose), bump FEATURES_MODEL, and explain.
Put the cutoff in one named constant. Add unit tests. `npm test`, commit, push.
```

## R4. Claude Code: parent form on small phones (item 15)

```
Read CLAUDE.md first. On a 375×667 screen the parent's 「保存する」 button is ~100px below the fold
after taking a photo (camera preview + message + 3 fields). Keep the flow photo-first.
Make 「保存する」 always reachable without hunting: e.g. a sticky save bar at the bottom that stays above
the on-screen keyboard, or a smaller preview in the form step. Test on 375×667 and 390×844, with the
keyboard open (iOS Safari and Android Chrome behave differently — use visualViewport if needed).
Only change screens/styles/ja.ts. `npm test`, commit, push, show screenshots.
```

## R5. Decide what counts as one "use" (pass bar a)

Every attempt is now logged. Write the rule down BEFORE the pilot, in CLAUDE.md under Pass bars.
Recommended: one use = one tap of 「様子が変わった」 or 「写真なしで探す」, whatever happened next.
Then use this prompt in Claude Code:

```
Read CLAUDE.md. Add this definition under "Pass bars": [paste the rule].
Then make the admin CSV export (milestone 2, prompt 3) count uses by exactly this rule,
and add a test with sample log rows that checks the daily count per staff member.
```
