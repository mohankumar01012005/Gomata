# Gomata

Offline-first Android app for dairy and livestock farmers (cows, buffaloes, goats, sheep) in rural India.
Built for low-end phones and users with basic smartphone skills: big buttons, big text, works without internet,
5 languages (English, Hindi, Telugu, Tamil, Kannada).

```
gomata/
├── docs/                   RELEASE.md (Google Play, step by step), store-listing.md
├── mobile/                 React Native CLI app (TypeScript, New Architecture)
│   ├── .maestro/           End-to-end tests of the release build, on an emulator
│   ├── android/            Native Android project
│   ├── index.js            Entry (loads crypto polyfill, registers App)
│   └── src/
│       ├── App.tsx         Providers + bootstrap (open/migrate SQLite, restore session)
│       ├── config.ts       API base URL (emulator: http://10.0.2.2:4000)
│       ├── api/            axios client, auth calls, TanStack Query client
│       ├── components/     Reusable UI: buttons, number pad, chips, cards, sheets, charts, empty states…
│       ├── db/             op-sqlite + Drizzle: schema, migrations, kv store
│       ├── i18n/           i18next setup + locales/{en,hi,te,ta,kn}.json
│       ├── mandi/          Marketplace: server queries with a saved copy, posting, sale and hand-over
│       ├── navigation/     Root stack (onboarding / app) + bottom tabs
│       ├── reports/        Anonymous page counts and crash reports, sent to our own server
│       ├── repositories/   FarmRepository interface, hooks (useRows, useCommit). Swap storage here
│       ├── screens/        onboarding, today, animals, dhaana, khata, mandi, more
│       ├── store/          Zustand app store (persisted in SQLite)
│       ├── sync/           Automatic sync (outbox + server change numbers)
│       ├── testing/        Helpers for tests: SQLite in Node, phones against the real server
│       ├── theme/          Colors, spacing, font sizes, touch sizes
│       └── utils/          ids/dates, phone helpers (+ Jest tests)
├── server/                 Node.js API (Fastify + Drizzle ORM → Neon Postgres)
│   ├── drizzle/            Generated SQL migrations
│   ├── src/
│   │   ├── index.ts        Starts the HTTP server
│   │   ├── app.ts          buildApp(): plugins, JWT, routes
│   │   ├── env.ts          Env var validation
│   │   ├── db/             schema.ts, client.ts (Neon HTTP), migrate.ts
│   │   ├── mandi/          Blue tick rules, listings
│   │   └── routes/         health, auth (email + password; OTP), farm, sync, media, mandi,
│   │                       reports, legal (/privacy, /delete-account)
│   └── test/               Vitest tests (on a throwaway Postgres)
└── README.md
```

## Architecture rules

- **The mobile app never talks to Postgres and never holds database credentials.**
  It only calls our API (`server/`). Only the server connects to Neon, using `DATABASE_URL`.
- **Offline-first.** Every screen reads and writes the on-device SQLite database. The sync service
  pushes local changes and pulls server changes when there is a connection.
- **Client-generated UUIDs** for every row, so records can be created offline without conflicts.
- Every synced table has `id`, `farm_id`, `created_at`, `updated_at`, `deleted_at` (soft delete, so
  deletions also sync). Column names are identical (snake_case) in Postgres, SQLite and JSON.

## Prerequisites

| Tool | Version | Check |
| --- | --- | --- |
| Node.js | LTS (22 or 24) | `node -v` |
| JDK | 17 (`JAVA_HOME` must point to it) | `"$JAVA_HOME/bin/java" -version` |
| Android SDK | platform 37, build-tools 36+, NDK 27 | Android Studio → SDK Manager |
| Emulator / device | Android 7+ (API 24+) | `adb devices` |
| Neon account | any plan | https://console.neon.tech |

Set `ANDROID_HOME` once (Windows, PowerShell), then restart your terminal:

```powershell
[Environment]::SetEnvironmentVariable('ANDROID_HOME', "$env:LOCALAPPDATA\Android\Sdk", 'User')
```

## Environment variables (`server/.env`)

Copy `server/.env.example` to `server/.env` and fill it in. `.env` is git-ignored: never commit it.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | yes | Neon connection string (Neon console → **Connect**). Keep `?sslmode=require`. |
| `PORT` | no (4000) | HTTP port of the API. |
| `JWT_SECRET` | yes in production | Random string ≥ 32 chars used to sign login tokens. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `NODE_ENV` | no | `development` (default) enables the dev OTP stub and pretty logs. |

The mobile app has no secrets. Its API URL lives in `mobile/src/config.ts`.

## Run the server

```bash
cd server
npm install
cp .env.example .env        # then paste your Neon DATABASE_URL into .env
npm run db:migrate          # create all tables on Neon
npm run dev                 # http://localhost:4000 (auto-restarts on changes)
curl http://localhost:4000/health
# → {"status":"ok","db":"connected"}
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the API with `tsx watch` |
| `npm run build` / `npm start` | Compile to `dist/` / run the compiled build |
| `npm test` | Vitest: all routes on a throwaway Postgres inside the test (no database needed) |
| `npm run reports` | Crashes and most used pages of the last days |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:generate` | Create a new SQL migration from `src/db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations to Neon |
| `npm run db:studio` | Browse the database with Drizzle Studio |

### API (Phase 1)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | Runs `SELECT 1` on Neon → `{ status: "ok", db: "connected" }` (503 if not) |
| POST | `/auth/register` | `{ name, email, password, language? }` → 201 `{ token, user, farm }`. Creates the user, a farm and an owner membership. Password: 8–128 characters, stored as a scrypt hash. Errors: `invalid_email`, `weak_password`, `email_taken` (409). |
| POST | `/auth/login` | `{ email, password }` → `{ token, user, farm }`. Email is case-insensitive. Wrong email or password → 401 `invalid_credentials` (same answer for both). 10 failures in 15 min → 429 `too_many_attempts`. |
| POST | `/auth/request-otp` | Phone login, **not used by the app yet.** `{ phone }`. **Dev stub:** no SMS, OTP is always `123456` and is printed in the server console. Disabled in production until real SMS is added. |
| POST | `/auth/verify-otp` | `{ phone, otp, language? }` → `{ token, user, farm }`. First login creates the user, a farm and an owner membership. |
| POST | `/sync/push` | Auth. `{ changes: { [table]: Row[] } }`. Upserts rows; a row only replaces the stored one if its `updated_at` is newer. |
| GET | `/sync/pull?since=<ISO or ms>` | Auth. Rows changed after `since` for the user's farms → `{ changes, server_time, has_more }`. |

## Run the mobile app

```bash
cd mobile
npm install
npm start                    # terminal 1: Metro bundler
npm run android              # terminal 2: build + install on the running emulator
```

- The Android emulator reaches your computer's `localhost` as **`10.0.2.2`**, so the app uses
  `http://10.0.2.2:4000`. On a physical phone, change `DEV_API_URL` in `src/config.ts` to your PC's
  LAN IP (e.g. `http://192.168.1.20:4000`).
- Plain `http://` is allowed **only in debug builds** (`usesCleartextTraffic` in
  `android/app/build.gradle`). Release builds are HTTPS-only.
- On Android 17 (API 37), debug builds ask for **Nearby devices / local network** permission on first
  launch. React Native's debug library adds it so the app can reach Metro and the local API.
  Tap **Allow**. Release builds do not request it.
- First run: **Language → Log in or Create account (email + password) → Name and farm → Animal count → Today tab.**
- Debug builds open the app with any email and password when the server is off, to check the screens on their own. Release builds always need the server.
- Phone + OTP login is planned; its screens (`PhoneScreen`, `OtpScreen`) and server routes are kept but not in the navigator.
  Release builds always need the server.

| Script | What it does |
| --- | --- |
| `npm start` | Metro bundler (`npm start -- --reset-cache` after changing babel/metro config) |
| `npm run android` | Build and install the debug app |
| `npm test` | Jest: unit tests, screens on real SQLite, and phones against the real server |
| `maestro test .maestro` | End-to-end flows on an emulator, see [docs/RELEASE.md](docs/RELEASE.md#end-to-end-tests) |
| `npm run release:check` | What is still missing for Google Play |
| `npm run lint` / `npm run format` | ESLint / Prettier |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run db:generate` | Create a new on-device SQLite migration from `src/db/schema.ts` |
| `npm run android:clean` | `gradlew clean` (do this after adding native libraries) |

### Where data lives

- **Farm records** (animals, milk, breeding, health, money, udhaar, feed, customers, bills, reminders) are saved
  in SQLite on the phone first and synced to the server. Screens read and write them through `FarmRepository`
  (`src/repositories/types.ts`).
- **Mandi** (listings, chats, reports, hand-over of a sold animal's record) lives only on the server, because the
  blue tick must not be something a phone can give itself. The phone keeps the last answer to show without internet.

### Mandi rules

- **Blue tick** (`server/src/mandi/verify.ts`, shown on the phone by `eligibility` in `src/utils/animals.ts`; keep
  both in step): milk written for the 30 days up to yesterday with at most 2 days missed, a vaccination record, a
  breeding record and a milking video. An entry written more than 2 days late does not count.
- The tick pauses when the records no longer fit and comes back by itself. Reports from 3 different people take it
  away, from 5 they hide the listing. There is no screen to review reports yet.
- After a sale the buyer can take over the health and breeding record. Milk diary, costs and vet names stay with
  the seller.

### Help pages

- The guides are texts: `help.steps_<name>` in the locale files, one step per line. Button names come from their own
  keys (`$t(milk.add)`), so a guide always matches the app. Add a guide in `src/screens/more/guides.ts`.
- "Listen" uses the voice of the phone, also without internet (`SpeechModule.kt`, `src/specs/NativeSpeech.ts`). A text
  that is not translated yet is read with the English voice.
- "Call us" appears once `supportPhone` is set in `src/config.ts`.
- The version is set in one place, `mobile/package.json`.
- If a native module of our own is not found after pulling, delete `android/app/.cxx` and build again: the old build
  cache may not know it yet.

### Mobile stack

- React Native CLI 0.89 (New Architecture, Hermes), TypeScript strict, `@/` → `src/` path alias
- React Navigation 7: bottom tabs **Today, Animals, Khata, Mandi**, plus **More** from the header button
- `@op-engineering/op-sqlite` + Drizzle ORM for the local database. Drizzle 0.45's built-in op-sqlite
  driver targets an older op-sqlite API, so we connect through Drizzle's `sqlite-proxy` driver
  (`src/db/client.ts`) and apply drizzle-kit migrations with a small runner (`src/db/migrate.ts`).
- Zustand (app state, persisted in SQLite), TanStack Query (server calls), axios
- i18next + react-i18next: `en`, `hi`, `te`, `ta`, `kn`. A test checks that no text, placeholder or button name is
  missing. Breeds, feeds and illnesses are stored in English and translated when shown (`src/i18n/names.ts`).
  hi, te, ta and kn still need a check by native speakers.
- `@react-native-vector-icons/material-design-icons` (the new per-family package; the old
  `react-native-vector-icons` package is deprecated)

## Changing the database schema

The server schema (`server/src/db/schema.ts`) and the mobile schema (`mobile/src/db/schema.ts`) must
stay in step for synced tables (same table and column names):

1. Edit both schema files.
2. `cd server && npm run db:generate && npm run db:migrate`
3. `cd mobile && npm run db:generate` (the app applies it on next launch)
4. If you add a table, add it to `syncTables` in **both** files.

## Sync design

1. SQLite triggers put every local change in an outbox. Deletes set `deleted_at` instead of removing the row.
2. **Push:** the outbox goes to `POST /sync/push`. When two phones changed the same row, the newest `updated_at` wins.
3. **Pull:** `GET /sync/pull` gives everything after the last change number (`sync_seq`) this phone has seen, so it
   does not depend on the clocks of the phones.
4. It runs by itself after changes, when the internet comes back and when the app opens. Photos are uploaded first.

## Contributing

- Work on a branch (`feat/...`, `fix/...`, `docs/...`, `ci/...`) and open a pull request into `main`.
- `main` is protected: no direct pushes or force pushes, and a PR can merge only when CI is green and
  the branch is up to date with `main`.
- CI (`.github/workflows/ci.yml`) runs on every PR:
  - **Server:** typecheck, Vitest, build.
  - **Mobile:** typecheck, ESLint, Prettier check, Jest.
  - **Android:** debug APK build (x86_64 only, to keep it fast). The APK is attached to the run for 7 days
    (Actions tab → run → Artifacts).

  Run the same commands locally before pushing.
- Dependabot opens weekly grouped PRs for minor and patch updates. React Native and TypeScript upgrades are done by hand.

## Not done yet (by design)

Forgot password (needs an email service), a company that sends the SMS codes (`server/src/sms.ts`), online storage for photos and videos (now in a folder of the
server), notifications for chat messages while the app is closed (needs a push service), a screen to review reported
listings, and blocking a person or reporting a chat.
