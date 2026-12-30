# UniDash (StudentDash)

A fast, good-looking **student dashboard for the phone**: what class is next and where, what is due, and how many days are left until each exam. Built as an installable, offline-capable **PWA** (React + TypeScript) with an optional **Cloudflare Worker** that sends daily reminder notifications.

The UI is in Hebrew (right-to-left); code, comments and commit messages are in English.

## Features

- **Today screen** — the next class in large type (time, room, building, time remaining) and the rest of the day.
- **Weekly timetable, courses and exams** — per-course colors and codes, exam countdowns.
- **Assignments and personal events** — add/edit manually, link the assignment PDF, check items off.
- **Calendar import / export** — import `.ics` files through a review checklist (nothing is added until you tick it; re-importing updates instead of duplicating), export your deadlines as `.ics` with alerts.
- **Course packs** — a strictly validated JSON format for sharing a timetable (no links, size-limited, timetable data only).
- **Offline first** — all data lives on the device; a service worker caches the app. Backup and restore from Settings.
- **Reminder notifications** — Web Push through a Cloudflare Worker + D1 database. Per the schema notes, the server stores only encrypted reminder text and a hash of the device secret.
- **Appearance** — light / dark / automatic, a sky that follows the real hour or one of four other backgrounds, reduced-motion modes, a canvas particle "orb" that reacts to activity, and a wider iPad layout.
- **Admin screen** — send announcements and read feedback, protected by an admin key (only its SHA-256 hash is stored on the server).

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

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm test` | run the test suite (domain, data, screens, worker) |
| `npm run lint` | lint, including the layering rule |
| `npm run build` | type-check and build to `dist/` |
| `npm run preview` | serve the production build |
| `npm run app` | build, serve and open in the browser |

The app starts with clearly labelled **sample data** (`data/seed.example.json`). To use your own timetable, create `data/seed.json` in the same format and load it from Settings → import. `data/seed.json` is git-ignored.

To try it on a phone, deploy it (below) or open the preview URL over your network, then use Safari → Share → *Add to Home Screen*.

## Deploy (optional, free tier)

The app works without any backend. The Worker is only needed for reminder notifications and the admin screen.

```bash
npm run build
npx wrangler d1 create unidash                                   # put the returned database_id in wrangler.jsonc
npx wrangler d1 execute unidash --remote --file worker/schema.sql
node scripts/generate-vapid.mjs                                  # public key -> wrangler.jsonc + src/data/pushConfig.ts
npx wrangler secret put VAPID_PRIVATE_KEY                        # private key stays a secret
node scripts/generate-admin-key.mjs                              # optional: admin screen
npx wrangler secret put ADMIN_KEY_HASH
npx wrangler deploy
```

Use your own D1 database and your own VAPID key pair — the values currently in `wrangler.jsonc` belong to the original deployment. Secrets are set with `wrangler secret put` and never live in the repository.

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

Actively developed personal project. A native SwiftUI version is a possible later phase; the PWA is the current target.
