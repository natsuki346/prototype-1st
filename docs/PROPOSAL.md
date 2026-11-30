# Pilot app — proposal (folders, data model, screens)

Status: milestone 1 built, then simplified to two camera screens with photo matching (see CLAUDE.md → Screens). Milestones 2–4 are planned below and the schema already has room for them.

## 1. Stack decision

**Mobile web app (PWA): Vite + React + TypeScript, Supabase (Tokyo region).**

Why PWA instead of Flutter for the pilot:

- Facility staff open a URL and "Add to Home Screen". No App Store / Play Store review before January 2027, no MDM, works on whatever tablets/phones the facility already has.
- MediaPipe Face Landmarker has an official web build (`@mediapipe/tasks-vision`) that runs fully on-device in the browser (WASM/WebGL). The photo never leaves the canvas; only the numbers are sent. That covers milestone 3.
- Fixes ship instantly during the 2-week pilot (one deploy, every device updated on next open).

Flutter stays a good option for the wearable phase (XIAO ESP32S3 Sense over BLE is easier natively). Nothing in the data model ties us to the web.

## 2. Folder structure

```
ability-pilot/
├─ CLAUDE.md                     # project brief (hard rules) for future sessions
├─ docs/PROPOSAL.md              # this file
├─ supabase/
│  ├─ migrations/
│  │  └─ 0001_init.sql           # tables, RLS, delete-all functions
│  └─ seed_pilot.sql             # template: facility, people, link parents/staff
├─ tests/
│  └─ rls.test.ts                # runs the migration on a real Postgres and checks isolation
├─ src/
│  ├─ main.tsx, App.tsx          # routes, auth gate, mode switch
│  ├─ i18n/ja.ts                 # ALL UI strings (Japanese) in one place
│  ├─ lib/
│  │  ├─ types.ts                # shared types (Person, CareRecord, Profile …)
│  │  ├─ supabase.ts             # client (env-configured)
│  │  ├─ repo.ts                 # data-access interface
│  │  ├─ repoSupabase.ts         # real backend
│  │  ├─ repoDemo.ts             # in-memory demo data (no backend, nothing persisted)
│  │  ├─ textMatch.ts            # Japanese text ranking (also the no-photo fallback in M3)
│  │  └─ textMatch.test.ts
│  ├─ components/                # Header, RecordCard, PersonPicker …
│  └─ screens/
│     ├─ LoginScreen.tsx
│     ├─ parent/ (PersonList, RecordList, RecordForm)
│     └─ staff/  (StaffHome, SignList, RecordDetail)
│  # M2 adds: lib/usageLog.ts, screens/staff/OutcomeForm.tsx, screens/admin/Export.tsx
│  # M3 adds: lib/faceFeatures.ts (MediaPipe → vector), lib/vectorMatch.ts
└─ vite.config.ts, package.json, .env.example
```

## 3. Data model

All tables live in Supabase Postgres (project region: `ap-northeast-1` Tokyo). Row-level security is on for every table.

| Table | Purpose | Key columns |
|---|---|---|
| `facilities` | One row per day-service facility | `id`, `name` |
| `profiles` | One row per login (1:1 with `auth.users`) | `id` (= auth uid), `facility_id`, `role` (`parent` / `staff` / `admin`), `display_name` |
| `people` | The people receiving care | `id`, `facility_id`, `display_name` (nickname only — no full name, birth date or diagnosis) |
| `person_guardians` | Which parent logins write for which person | `person_id`, `profile_id` |
| `records` | Parent's record of one sign | `person_id`, `facility_id` (set by trigger), `sign_text`, `meaning`, `what_helps`, `face_features real[]` (M3, numbers only), `features_model`, `created_by`, timestamps |
| `usage_log` | Pilot data (M2) | `staff_id`, `person_id`, `event_type` (`lookup` / `wish_alert`), `input_mode` (`photo` / `list` / `text`), `shown_record_ids`, `chosen_record_id`, `none_fit`, `action_text`, `helped` (`yes` / `partly` / `no`), `created_at` |

Access rules (enforced in the database, not just the UI):

- Everyone sees only their own facility.
- **Parents** see and edit records only for people they are linked to. They can't see other families.
- **Staff** read every record in their facility. **Staff can't write or edit records** — the record is always the parent's own words.
- **Admin** (the founder / facility lead) can read everything in the facility, export logs, and run delete-all.
- Staff write their own `usage_log` rows; they can update their own rows (adding the outcome after the fact).

Deleting data:

- `delete_person_data(person_id)` — removes a person, all their records, links and log rows. Callable by an admin of that facility or a linked parent.
- `delete_facility_data(facility_id)` — removes everything for a facility (end of pilot). Admin only.
- There is no storage bucket and no binary column anywhere, so there is nowhere to put an image.

## 4. Screens

One app; the mode follows the login's role (an admin can switch between modes).

**Common**
- ログイン (email + password)

**Parent mode (保護者)**
1. 記録する人を選ぶ — list of the person(s) they're linked to (skipped automatically if only one).
2. 記録一覧 — every sign recorded so far, newest first; tap to edit.
3. 記録を追加／編集 — three fields: サイン, 意味（保護者の言葉）, 助けになること. Delete button when editing. (M3 adds an optional "写真から特徴を保存" button: camera → numbers → image discarded.)

**Staff mode (職員)**
1. 利用者を選ぶ — people in the facility.
2. Home for that person: big button **「様子が変わった」**.
3. サイン一覧 — search box + list of the parent's signs, ranked by text similarity. (M3: camera first, top-3 by photo, this list as fallback.)
4. 記録を見る — one card, readable in 30 seconds: the sign, the parent's meaning, what helps, "保護者の記録" label and date. No interpretation added by the app.
   (M2 adds: 「これが近い」/「どれも当てはまらない」, what you did, did it help, and 「知らせてほしかった」.)

**Admin (M2)**
- CSV export of `usage_log`, and uses per staff member per day.

## 5. Milestone plan

1. ✅ Parent adds records; staff browse by sign (text search). Usable for the pilot on its own.
2. Logging + CSV export (table already exists).
3. Photo → MediaPipe landmarks → vector → cosine top-3; text match as fallback.
4. Family test before the facility pilot.
