# UniDash (StudentDash)

A fast, good-looking **student dashboard for the phone**: what class is next and where, what is due, and how many days are left until each exam. Built as an installable, offline-capable **PWA** (React + TypeScript) with an optional **Cloudflare Worker** that sends daily reminder notifications.

The UI is in Hebrew (right-to-left); code, comments and commit messages are in English.

![Today, courses and exams screens, showing the built-in sample data](./docs/images/screens.jpg)

*The Today, Courses and Exams screens with the built-in sample data (the "נתוני דוגמה" badge means "sample data").*

## Features

- **Today screen** — the next class in large type (time, room, building, time remaining) and the rest of the day.
- **Weekly timetable, courses and exams** — per-course colors and codes, exam countdowns.
- **Assignments and personal events** — add/edit manually, link the assignment PDF, check items off.
- **Calendar import / export** — import `.ics` files through a review checklist (nothing is added until you tick it; re-importing updates instead of duplicating), export your deadlines as `.ics` with alerts.
- **Offline first** — the timetable, assignments and exams are stored on the device; a service worker caches the app. Backup and restore from Settings.
- **Reminder notifications** — optional Web Push through a Cloudflare Worker + D1 database. Assignment titles are encrypted on the phone before upload. The server also stores what it needs to send: due times, time zone, chosen hour, the push subscription and a hash of the device secret.
- **Appearance** — light / dark / automatic, a sky that follows the real hour or one of three other backgrounds, reduced-motion modes, a canvas particle "orb" that reacts to activity, and a wider iPad layout.
- **Admin screen** — send announcements and read feedback (stored as plain text), protected by an admin key (only its SHA-256 hash is stored on the server).

## Architecture

The code is organised in layers; a layer may only import from the layers below it. `domain` is pure logic that takes the current time as a parameter, which is what makes it easy to test. The rule is enforced by `oxlint` (`npm run lint` fails if it is broken).

```mermaid
flowchart TD
    F["features/<br/>today · courses · tasks · exams · settings · admin"] --> UI["ui/<br/>PillNav, Sheet, Countdown, orb, ..."]
    UI --> D["data/<br/>storage, validate, migrate, reducer, backup, push sync"]
    D --> DM["domain/<br/>pure rules: schedule, exams, assignments, ics, course packs"]
```

At runtime there are two parts:

```mermaid
flowchart LR
    subgraph Phone["Phone (installed PWA)"]
        App["React app"] --> Store[("Local storage<br/>versioned + validated")]
        SW["Service worker<br/>offline cache + push handler"]
    end
    subgraph CF["Cloudflare Worker (unidash)"]
        Assets["Static assets (dist/)"]
        API["/api/*<br/>sync · device · feedback · admin"]
        Cron["Cron, every minute<br/>daily reminders + announcements"]
    end
    D1[("D1 database")]
    App -->|"load app"| Assets
    App -->|"reminder sync (encrypted)"| API
    API <--> D1
    Cron --> D1
    Cron -->|"Web Push"| SW
```

- **Data flow:** a single versioned document is persisted on the device. On startup `migrate` upgrades old versions and `validate` checks the data. A store holds it in memory, screens read from it and ask `domain` for derived values (next class, days to exam). Derived data is never stored.
- **Worker:** `worker/index.ts` serves the built app for every non-`/api/` request, rate-limits API calls per (hashed) client, and runs the cron job that sends push notifications.
- A deeper tour, including a "where do I change X?" table, is in [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) (Hebrew). Product requirements and design: [`docs/PRD.md`](./docs/PRD.md), [`docs/SPEC.md`](./docs/SPEC.md), [`docs/DESIGN.md`](./docs/DESIGN.md).

## Tech stack

| Area | Technology |
|---|---|
| UI | React 19, React Router, CSS modules, canvas |
| Language / build | TypeScript, Vite, `vite-plugin-pwa` (Workbox) |
| Tests / lint | Vitest, Testing Library, oxlint |
| Backend (optional) | Cloudflare Workers, D1 (SQLite), Web Push (VAPID) |

## Run it locally

You need Node.js 22.22.2 or newer in the 22.x line, or 24.15 or newer in the 24.x line.

```bash
git clone https://github.com/tupe654123-stack/studentdash.git
cd studentdash
npm ci
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm test` | run the test suite (domain, data, screens, worker) |
| `npm run lint` | lint, including the layering rule |
| `npm run build` | type-check and build to `dist/` |
| `npm run preview` | serve the production build at http://localhost:4173 (run `npm run build` first) |
| `npm run app` | build, serve and open in the browser |

The app starts with clearly labelled **sample data** (`data/seed.example.json`). To use your own timetable, create `data/seed.json` in the same format and load it from Settings → import. `data/seed.json` is git-ignored.

To look at it on a phone on the same Wi-Fi, run `npm run preview -- --host` and open the network address it prints. Installing it with offline support and notifications needs HTTPS, so deploy it (below) and then use Safari → Share → *Add to Home Screen*.

## Deploy (optional, free tier)

The app works without any backend. The Worker is only needed for reminder notifications and the admin screen.

```bash
npx wrangler@4 d1 create unidash                    # put the returned database_id in wrangler.jsonc
npx wrangler@4 d1 execute unidash --remote --file worker/schema.sql
node scripts/generate-vapid.mjs                     # public key -> wrangler.jsonc + src/data/pushConfig.ts
npx wrangler@4 secret put VAPID_PRIVATE_KEY         # paste the private key here only
node scripts/generate-admin-key.mjs                 # optional: admin screen
npx wrangler@4 secret put ADMIN_KEY_HASH            # optional: paste the hash, not the key
npm run build                                       # after the public key is in place
npx wrangler@4 deploy --dry-run                     # check the bundle without publishing
npx wrangler@4 deploy
```

In `wrangler.jsonc`, also set `VAPID_SUBJECT` to your own contact address. Use your own D1 database and your own VAPID key pair — the values currently in `wrangler.jsonc` belong to the original deployment. Secrets are set with `wrangler secret put` and never live in the repository.

In this repository, GitHub Actions runs lint, tests and the build on every pull request. A merge to `main` also deploys (see [`ci-cd.yml`](./.github/workflows/ci-cd.yml)).

## Project layout

```
src/
  domain/      pure rules + tests (schedule, exams, assignments, ics, course packs)
  data/        storage, validation, migrations, reducer, backup, push sync
  features/    screens: today, courses, tasks, exams, settings, admin
  ui/          shared components and the particle orb
  styles/      design tokens and motion
  app/         shell and routes
worker/        Cloudflare Worker: API, cron, web push, D1 repository, schema
scripts/       key generators for VAPID and the admin key
docs/          PRD, spec, design, architecture, plans
```

## Status

Actively developed personal project. In progress: setting up a semester inside the app (adding courses, classes and exams by form) and importing shared course packs. The rules and the validated pack format are in `src/domain/` with tests, but there is no screen for them yet, so today a timetable is loaded from a JSON file.

Open review findings are listed in [`docs/REVIEW-2026-11-18.md`](./docs/REVIEW-2026-11-18.md) (Hebrew). A native SwiftUI version is a possible later phase; the PWA is the current target.

## License

[MIT](./LICENSE)
