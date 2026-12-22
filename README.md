# Gomata

Offline-first Android app for dairy and livestock farmers (cows, buffaloes, goats, sheep) in rural India.
Built for low-end phones and users with basic smartphone skills: big buttons, big text, works without internet,
5 languages (English, Hindi, Telugu, Tamil, Kannada).

```
gomata/
├── mobile/                 React Native CLI app (TypeScript, New Architecture)
│   ├── android/            Native Android project
│   ├── index.js            Entry (loads crypto polyfill, registers App)
│   └── src/
│       ├── App.tsx         Providers + bootstrap (open/migrate SQLite, restore session)
│       ├── config.ts       API base URL (emulator: http://10.0.2.2:4000)
│       ├── api/            axios client, auth calls, TanStack Query client
│       ├── components/     BigButton, BigInput, Screen, Icon, LanguageList…
│       ├── db/             op-sqlite + Drizzle: schema, migrations, kv store
│       ├── i18n/           i18next setup + locales/{en,hi,te,ta,kn}.json
│       ├── navigation/     Root stack (onboarding / app) + bottom tabs
│       ├── screens/        onboarding/ (Language, Phone, OTP), tabs/, More
│       ├── store/          Zustand app store (persisted in SQLite)
│       ├── sync/           Offline sync service (push / pull by updated_at)
│       ├── theme/          Colors, spacing, font sizes, touch sizes
│       └── utils/          ids/dates, phone helpers (+ Jest tests)
├── server/                 Node.js API (Fastify + Drizzle ORM → Neon Postgres)
│   ├── drizzle/            Generated SQL migrations
│   ├── src/
│   │   ├── index.ts        Starts the HTTP server
│   │   ├── app.ts          buildApp(): plugins, JWT, routes
│   │   ├── env.ts          Env var validation
│   │   ├── db/             schema.ts, client.ts (Neon HTTP), migrate.ts
│   │   └── routes/         health.ts, auth.ts (dev OTP stub), sync.ts
│   └── test/               Vitest tests (/health, auth stub)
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
| `npm test` | Vitest: `/health` and auth stub tests (no database needed) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:generate` | Create a new SQL migration from `src/db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations to Neon |
| `npm run db:studio` | Browse the database with Drizzle Studio |

### API (Phase 1)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | Runs `SELECT 1` on Neon → `{ status: "ok", db: "connected" }` (503 if not) |
| POST | `/auth/request-otp` | `{ phone }`. **Dev stub:** no SMS, OTP is always `123456` and is printed in the server console. Disabled in production until real SMS is added. |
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
- First run: **Language → Phone number → OTP `123456` → Today tab.**

| Script | What it does |
| --- | --- |
| `npm start` | Metro bundler (`npm start -- --reset-cache` after changing babel/metro config) |
| `npm run android` | Build and install the debug app |
| `npm test` | Jest unit tests |
| `npm run lint` / `npm run format` | ESLint / Prettier |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run db:generate` | Create a new on-device SQLite migration from `src/db/schema.ts` |
| `npm run android:clean` | `gradlew clean` (do this after adding native libraries) |

### Mobile stack

- React Native CLI 0.89 (New Architecture, Hermes), TypeScript strict, `@/` → `src/` path alias
- React Navigation 7: bottom tabs **Today, Animals, Khata, Mandi**, plus **More** from the header button
- `@op-engineering/op-sqlite` + Drizzle ORM for the local database. Drizzle 0.45's built-in op-sqlite
  driver targets an older op-sqlite API, so we connect through Drizzle's `sqlite-proxy` driver
  (`src/db/client.ts`) and apply drizzle-kit migrations with a small runner (`src/db/migrate.ts`).
- Zustand (app state, persisted in SQLite), TanStack Query (server calls), axios
- i18next + react-i18next: `en`, `hi`, `te`, `ta`, `kn`. All five files currently contain English text;
  translators only need to edit the JSON values.
- `@react-native-vector-icons/material-design-icons` (the new per-family package; the old
  `react-native-vector-icons` package is deprecated)

## Changing the database schema

The server schema (`server/src/db/schema.ts`) and the mobile schema (`mobile/src/db/schema.ts`) must
stay in step for synced tables (same table and column names):

1. Edit both schema files.
2. `cd server && npm run db:generate && npm run db:migrate`
3. `cd mobile && npm run db:generate` (the app applies it on next launch)
4. If you add a table, add it to `syncTables` in **both** files.

## Sync design (skeleton)

1. Every local write sets `updated_at = now()`. Deletes set `deleted_at` instead of removing the row.
2. **Push:** rows with `updated_at > last_pushed_at` go to `POST /sync/push`. The server keeps the newer version (last-write-wins).
3. **Pull:** `GET /sync/pull?since=last_pulled_at`. Rows are upserted locally, again newest wins.
   The returned `server_time` becomes the next `since`.
4. Planned next: server-assigned change sequence (removes reliance on device clocks), background sync
   on reconnect, per-field conflict handling.

## Not done yet (by design)

Real SMS OTP, feature screens (animals, milk, khata, mandi), photo upload, background sync, release
signing, and secure token storage (Android Keystore).
