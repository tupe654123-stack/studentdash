# StudentDash — Architecture Design

Status: APPROVED by the user (2026-11-16) and implemented in phase 1. Where the build differs (oxlint instead of eslint for the layer rule, extra shared files such as `ui/format.ts`), the ledger rulings in the final report are authoritative, and `docs/ARCHITECTURE.md` describes the code as built.
Date: 2026-11-16

## 1. Intent and why

the user wants a personal student dashboard on his iPhone that is faster and nicer than the college
systems, and that he can keep working on for a long time (months, maybe years): adding screens,
changing rules, writing his own animations. So the code must be modular, readable by a student,
and cheap to change. Learning the code while it is built is an explicit goal.

The stack is already decided in `CLAUDE.md` and is not reopened here: PWA, React + Vite + TypeScript,
Hebrew RTL, data stored on the device, free hosting. This document decides **how the code is organised**.

## 2. Goals, non-goals, anti-goals

**Goals**
- A change to one rule or one screen touches one place only.
- Every concept in the code can be explained in a few plain Hebrew sentences.
- The important rules ("what is my next class", "days until exam") are tested automatically.
- Data survives app updates (versioned storage) and can be backed up by the user.
- Animations live in plain, well-named CSS/JS files that the user can author himself later.

**Non-goals**
- Backend, accounts, multi-user, App Store release, paid services (same as SPEC).
- Generic reusable component library, plugin system, theming engine.

**Anti-goals (failure even if it works)**
- Code the user cannot read or explain after a few weeks.
- A pile of libraries he must learn before he can change a colour.
- Looks like a generic template (also from SPEC).
- Real timetable or exam data accidentally published.

## 3. Approaches considered

| | A. Layers (chosen) | B. State inside components, storage per screen | C. Library stack (Redux Toolkit, TanStack Query, Tailwind, shadcn) |
|---|---|---|---|
| Start speed | Slightly slower | Fastest | Slow (setup + concepts) |
| After 2 months | Still clear | Tangled, changes break other screens | Clear but heavy for a learner |
| Look | Fully custom | Custom | Tends to look like a default template |
| Learning load | Moderate, one idea per step | Low at first, high later | Very high |

**Chosen: A.** B fails the "long-lived" goal. C fails the learning goal and the anti-template goal.
(Chosen by Claude after advisor review; the user handed over the "how" and approves it with this document.)

## 4. Architecture

### 4.1 Layers and the one dependency rule

```
features/   screens: today, courses, tasks, exams, settings
ui/         shared visual pieces: PillNav, Sheet, Countdown, CourseCard
data/       storage, import/export, validation, migration, the store
domain/     types + pure functions (no React, no browser)
styles/     tokens, global, motion/*.css
```

**Rule: a layer may import only from layers below it.** `domain` imports nothing from the app.
`data` imports `domain`. `ui` and `features` import `data` and `domain`. `features` may use `ui`; `ui` never imports `features`.
A lint rule (`no-restricted-imports`, configured in `.oxlintrc.json`) enforces this so the structure cannot silently rot.

### 4.2 Folder layout

```
src/
  domain/        types.ts, schedule.ts, exams.ts, assignments.ts, time.ts  (+ *.test.ts next to them)
  data/          storage.ts, migrate.ts, validate.ts, backup.ts, store.tsx, seed.ts
  features/
    today/ courses/ tasks/ exams/ settings/   each: Screen.tsx, parts, *.module.css
  ui/            PillNav/, Sheet/, Countdown/, CourseCard/, ...
  hooks/         useNow.ts
  styles/        tokens.css, global.css, motion/*.css
  app/           App.tsx, routes.tsx, main.tsx
docs/            SPEC.md, ARCHITECTURE.md (Hebrew, plain words), superpowers/specs/
data/            seed.example.json (committed, sample); seed.json (gitignored, real)
```

### 4.3 Domain (the "brain")

Types come from `docs/SPEC.md` unchanged. Pure functions, all take `now: Date` as an argument and never call `Date.now()` themselves:

- `meetingsForDate(meetings, semester, date)`
- `nextClass(meetings, semester, now)` returns the next meeting today or the next day that has one
- `daysUntil(date, now)` counts **calendar days** (local midnight to midnight), not 24h blocks, so DST cannot shift a countdown
- `sortAssignments(list, now)` and `isOverdue(a, now)`
- `minutesUntil(time, now)` for "in 42 minutes"

Time rules: `weekday` 0 = Sunday (matches `Date.getDay()`); `"HH:mm"` and ISO dates are parsed as **local** time.

### 4.4 Data layer

- **One storage blob** in `localStorage` under one key, shape `{ schemaVersion: number, ...data }`.
- `migrate(blob)` upgrades old versions step by step (v1→v2→...). Written from day one even though only v1 exists, because shapes will change.
- `validate(unknown)` checks anything entering the app (seed import, JSON import, later iCal) before it is accepted. Hand-written checks, no library, until the checks get painful.
- **Store:** React Context + `useReducer`. Actions like `toggleAssignment`, `addAssignment`, `importData`. Derived values (next class, counts) are computed, never stored.
- **Backup:** Settings has "export JSON" and "import JSON" in phase 1. The app calls `navigator.storage.persist()` to reduce the chance Safari evicts the data.
- localStorage is enough for phase 1 (small data). IndexedDB only if data outgrows it.

### 4.5 Features and UI

Each feature folder owns its screen and parts. Screens read from the store through small hooks and render; they contain almost no logic (logic lives in `domain`). `useNow()` is the single clock: one timer, ticks every minute, drives all countdowns.

### 4.6 Navigation and routing

React Router with **HashRouter** (GitHub Pages returns 404 on deep-link refresh otherwise). Vite `base` and the service-worker scope match the hosting path. Four tabs from SPEC (Today, Courses, Tasks, Exams) in the floating pill, every item icon + Hebrew label; Settings opens from a gear in the header. (The mockup shows 3 tabs; SPEC says 4. Following SPEC.)

### 4.7 Styling and motion

- CSS Modules per component, plus global `tokens.css` holding colours, radii, spacing, durations; light/dark via `prefers-color-scheme`.
- Per-course colour comes from data and is passed as a CSS variable (`--c`), as in the mockup.
- `styles/motion/*.css` holds named, commented animations (`press.css`, `rise.css`, `orb.css`). Honour `prefers-reduced-motion`.
- RTL: `dir="rtl"` on the root, **logical properties** (`margin-inline-start`, `inset-inline`), and times / room codes wrapped in `<bdi>` or `dir="ltr"`.
- Fonts: Heebo + IBM Plex Mono (as the mockup), self-hosted so it works offline.
- Animate only `transform` and `opacity`.

### 4.8 PWA and iPhone specifics

`vite-plugin-pwa` (manifest, icons, service worker, offline). Plus: `apple-touch-icon`, `viewport-fit=cover`, and `env(safe-area-inset-bottom)` so the floating pill clears the home indicator.

### 4.9 Testing

- **Domain:** test-first (Vitest), thorough. This is where tests earn their keep.
- **Data:** tests for `migrate`, `validate`, import/export round trip.
- **UI/features:** light — a few smoke tests; verified visually in the browser and on the phone.
- Coverage target: high on `domain` and `data`, not a blanket 80% over presentational code (a deliberate, stated deviation from the global rule, because blanket coverage on a one-person UI project buys little).

## 5. How we work together (teaching mechanics)

- the user chose: **Claude writes the code and explains it.**
- Work is cut into small steps, each about one commit. Each step introduces **one** new concept, explained in plain Hebrew *before* the code and summarised after ("what changed, why, how to change it yourself").
- After each step: run it (`npm run dev`), check it, tell the user in Hebrew what he should see.
- `docs/ARCHITECTURE.md` (Hebrew, no jargon) maps the layers and says "to change X, edit file Y". Updated as the code grows.
- Planned first steps (refined in the implementation plan): 1) project skeleton + RTL + tokens; 2) domain types + `nextClass` with tests; 3) store + seed; 4) Today screen; 5) pill navigation; then Courses, Exams, Tasks, Settings (import/export), PWA install.

## 6. Mapping to build phases

- **Phase 1 (core):** layers, domain, data (incl. backup), Today / Courses / Exams screens, PWA install, offline.
- **Phase 2:** Tasks with manual add + PDF link, then iCal import (new file in `data/`, nothing else changes), `.ics` export.
- **Phase 3:** orb, press animations, day/night polish in `styles/motion/`.

## 7. Calls Claude made (the user: please check these)

1. Sample data is shown, labelled "נתוני דוגמה", until real data is imported.
2. **Real data is not committed to the repo.** `data/seed.json` is gitignored and the user loads it on the phone via Settings → Import (file picker or paste). This protects his timetable if the repo/site is public. If he prefers a private repo with bundled data, it is a small change.
3. JSON export/import is in phase 1, not later.
4. 4 tabs (SPEC) rather than 3 (mockup); Settings via a header gear.
5. Hand-written validation instead of a schema library; revisit if it gets painful.
6. No Tailwind, no Redux, no query library.
7. Coverage is concentrated on `domain` and `data` instead of 80% everywhere.
8. The storage blob carries an `isSample: boolean` flag; the "נתוני דוגמה" label shows while it is true, and a successful real import sets it to false.
9. The store writes to storage after every change (data is tiny); fonts are self-hosted instead of loaded from Google Fonts so the app works offline.

## 8. Still open (needs the user, does not block the design)

- Real timetable, exams, semester dates (SPEC open items).
- Does he have a GitHub account; hosting choice (GitHub Pages vs Cloudflare Pages). Asked later, before the PWA step.
- Whether Moodle offers calendar export (phase 2).
