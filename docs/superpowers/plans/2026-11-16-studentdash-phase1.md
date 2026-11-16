# StudentDash Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the working core of StudentDash: an installable, offline, Hebrew-RTL iPhone PWA showing today's classes, courses, exams with countdown and a read/toggle task list, with import/export backup.

**Architecture:** Four layers (`domain` pure rules, `data` storage/validation/store, `ui` shared pieces, `features` screens) where a layer imports only from layers below it, enforced by eslint. All time-dependent rules take `now` as an argument. Data lives in one versioned localStorage blob.

**Tech Stack:** React + Vite + TypeScript, React Router (HashRouter), Vitest + Testing Library, CSS Modules, `@fontsource/heebo` + `@fontsource/ibm-plex-mono`, `vite-plugin-pwa`. Use latest stable versions at install time.

**Spec:** `docs/superpowers/specs/2026-11-16-architecture-design.md` (decisions), `docs/PRD.md`, `docs/DESIGN.md` (token values), `docs/ARCHITECTURE.md`, `docs/SPEC.md` (data model). Visual reference: `design-reference/Eco.dc.html`, `Assignment.dc.html`.

## Global Constraints

- Talk to the user in Hebrew, start every reply with "המשתמש". Code, comments, commit messages in English (CLAUDE.md).
- **Teaching:** every task begins with a step that explains the one new concept in plain Hebrew before any code, and ends by telling the user what he should see and which file to edit to change it.
- UI is Hebrew, `dir="rtl"` on the root; CSS logical properties only (`margin-inline-start`, `inset-inline-*`); times, room codes, building letters wrapped in `<bdi>` or `dir="ltr"`.
- Sample data is labelled "נתוני דוגמה" while `isSample` is true. Never invent timetable, rooms, exams or deadlines.
- Never ask for or store the college password; no Moodle token pasted in chat. Free to build and host; no backend.
- `weekday` 0 = Sunday (matches `Date.getDay()`); `"HH:mm"` and `YYYY-MM-DD` parse as **local** time; countdown days are **calendar days**.
- Every nav item has an icon plus a Hebrew label; 4 items: היום, קורסים, מטלות, מבחנים. Settings opens from a header gear.
- Touch targets ≥ 44×44px; animate only `transform` and `opacity`; honour `prefers-reduced-motion`.
- Real data (`data/seed.json`) is gitignored and never committed.
- Files < 800 lines, functions < 50 lines, no mutation (reducers return new objects), no `console.log`.
- Colors/fonts/radii/durations come from `docs/DESIGN.md` and live only in `src/styles/tokens.css`.
- Commit after each task, conventional commits (`feat:`, `chore:`, `test:`, `docs:`).

## Review Focus

Inputs the spec implies but task tests might miss; each is pinned by a named test in the owning task.

1. After the last class of the day / on Friday-Saturday: `nextClass` returns the next day with a class; the Today screen shows an empty state, not a crash (Tasks 3, 8).
2. Dates at semester edges: first and last day inclusive, before start, after end, no meetings left → `null` (Task 3).
3. Corrupted or old localStorage, and bad or hostile imported JSON: the app falls back to sample data, never throws, keeps a copy of the unreadable blob, and never overwrites existing good data on a failed import (Tasks 5, 6, 12).
4. Israel DST days (2026-10-25 clocks back, 2027-03-26 clocks forward): countdown days stay whole calendar days (Task 2).
5. Exam today / in the past / room `"TBD"` / missing optional `start`/`room`/`building`: renders without breaking, past exams hidden from the upcoming list (Tasks 4, 10).

---

## File Structure

```
package.json, vite.config.ts, vitest.config.ts, eslint.config.js, tsconfig*.json, index.html, .gitignore
test/setTimezone.ts
src/domain/   types.ts time.ts schedule.ts exams.ts assignments.ts upcoming.ts  (+ *.test.ts)
src/data/     migrate.ts validate.ts storage.ts backup.ts reducer.ts store.tsx sampleData.ts (+ *.test.ts)
src/hooks/    useNow.tsx
src/ui/       PillNav/ Sheet/ Countdown/ CourseCard/ SampleBadge/   (Component.tsx + Component.module.css)
src/features/ today/ courses/ tasks/ exams/ settings/
src/styles/   tokens.css global.css motion/rise.css motion/press.css
src/app/      App.tsx routes.tsx main.tsx
public/       icons (192, 512, apple-touch-icon 180)
```

---

### Task 1: Project skeleton, tooling, layer rule

**Files:** Create all root config files above, `src/app/main.tsx`, `src/app/App.tsx`, `src/styles/global.css`, `test/setTimezone.ts`, `.gitignore` (must list `node_modules`, `dist`, `data/seed.json`, `graphify-out`). Modify: `docs/ARCHITECTURE.md` (note commands).

**Interfaces:** Produces npm scripts `dev`, `build`, `test` (vitest run), `lint`; test env timezone `Asia/Jerusalem` via `vitest.config.ts` `test.globalSetup: ['./test/setTimezone.ts']` (sets `process.env.TZ`).

- [ ] **Step 1: Explain (Hebrew):** what Vite/React/TypeScript are, what `npm run dev` does, why we have layers.
- [ ] **Step 2:** `git init`; scaffold Vite React-TS into the repo root without overwriting `docs/`, `data/`, `design-reference/`, `CLAUDE.md`; install deps (React Router, Vitest, @testing-library/react, jsdom, @fontsource packages, eslint).
- [ ] **Step 3:** `index.html`: `lang="he" dir="rtl"`, `viewport-fit=cover`, title "StudentDash". `App.tsx` renders a Hebrew `<h1>` and a `<bdi>`-wrapped time.
- [ ] **Step 4: Layer rule in `eslint.config.js`** using `no-restricted-imports` per folder: `src/domain/**` may not import `react*`, `../data`, `../ui`, `../features`, `../hooks`, `../app`; `src/data/**` may not import `../ui`, `../features`, `../app`; `src/ui/**` may not import `../features`, `../app`.
- [ ] **Step 5: Verify the rule bites:** temporarily add `import 'react'` to a file in `src/domain/`; run `npm run lint`; Expected: error citing no-restricted-imports; remove the line.
- [ ] **Step 6: Verify:** `npm run dev` shows the Hebrew heading right-aligned; `npm test` passes with a trivial test asserting `new Date().getTimezoneOffset()` matches Asia/Jerusalem for a winter date (`new Date('2027-01-15T12:00:00').getTimezoneOffset() === -120`); `npm run build` succeeds.
- [ ] **Step 7: Commit** `chore: scaffold vite react ts with layer lint rule`

---

### Task 2: Domain types and time helpers

**Files:** Create `src/domain/types.ts`, `src/domain/time.ts`; Test `src/domain/time.test.ts`.

**Interfaces — Produces:**
- `types.ts`: `Building`, `Course`, `ClassMeeting`, `Semester`, `Exam`, `Assignment` exactly as `docs/SPEC.md`; plus `AppData = { schemaVersion: 1; isSample: boolean; semester: Semester; courses: Course[]; meetings: ClassMeeting[]; exams: Exam[]; assignments: Assignment[] }`.
- `time.ts`: `parseLocalDate(iso: string): Date` (local midnight of `YYYY-MM-DD`); `atTime(day: Date, hhmm: string): Date`; `startOfDay(d: Date): Date`; `calendarDaysBetween(from: Date, to: Date): number` (whole local calendar days, may be negative); `minutesUntil(target: Date, now: Date): number` (`Math.ceil` of remaining minutes, never below 0).

- [ ] **Step 1: Explain (Hebrew):** what a "pure function" is and why `now` is a parameter.
- [ ] **Step 2: Write failing tests** (all with `TZ=Asia/Jerusalem`):
  - `parseLocalDate('2026-11-16')` → `getFullYear()===2026, getMonth()===10, getDate()===16, getHours()===0`.
  - `atTime(parseLocalDate('2026-11-16'), '09:30')` → hours 9, minutes 30.
  - `calendarDaysBetween` across DST end: from `2026-10-24T12:00` to `2026-10-26T12:00` → `2` (naive hours/24 would give 2.04).
  - across DST start: from `2027-03-25T12:00` to `2027-03-28T12:00` → `3`.
  - same day different hours → `0`; tomorrow 00:01 from today 23:59 → `1`; past date → negative.
  - `minutesUntil(10:00, 09:18)` → `42`; `minutesUntil(10:00, 09:18:30)` → `42`; target in the past → `0`.
- [ ] **Step 3: Run** `npx vitest run src/domain/time.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 4: Implement** the five functions in `time.ts` (build dates with the `new Date(y, m, d, h, min)` constructor; compute day difference from `Date.UTC` of the local y/m/d, never from elapsed ms) and the types in `types.ts`.
- [ ] **Step 5: Run** the same command — Expected: PASS.
- [ ] **Step 6: Commit** `feat(domain): add types and local-time helpers`

---

### Task 3: Schedule rules (meetings for a day, next class)

**Files:** Create `src/domain/schedule.ts`; Test `src/domain/schedule.test.ts`; shared fixture `src/domain/fixtures.ts` (the three sample meetings from `data/seed.example.json`: ds Mon 09:00–11:00 room 204 B; la Mon 12:00–14:00 room 110 A; os Wed 10:00–12:00 room 301 C; semester `2026-10-25`..`2027-01-29`).

**Interfaces — Consumes:** `AppData`, `ClassMeeting`, time helpers. **Produces:**
- `meetingsForDate(data: Pick<AppData,'meetings'|'semester'>, date: Date): ClassMeeting[]` — meetings whose `weekday` equals `date.getDay()` and date is within the semester (both ends inclusive), sorted by `start`.
- `nextClass(data: Pick<AppData,'meetings'|'semester'>, now: Date): { meeting: ClassMeeting; startsAt: Date } | null` — first meeting whose start is strictly after `now`; searches forward day by day to semester end; `null` if none.

- [ ] **Step 1: Explain (Hebrew):** how a week-repeating schedule becomes concrete dates.
- [ ] **Step 2: Write failing tests** (names = assertions):
  - `meetingsForDate Monday 2026-11-16` → ids `[ds, la]` in time order.
  - `...Friday 2026-11-20 and Saturday 2026-11-21` → `[]`. *(Review Focus 1)*
  - `semester start day inclusive`: semester `2026-11-16`..`2026-11-30` includes Monday 2026-11-16; `end day inclusive` includes Monday 2026-11-30; Monday 2026-12-07 → `[]`; Monday 2026-10-19 with the sample semester → `[]`. *(Focus 2)*
  - `nextClass Mon 08:00` → ds, startsAt Mon 2026-11-16 09:00.
  - `nextClass Mon 10:00 (ds in progress)` → la 12:00 (hero shows the next not-yet-started class).
  - `nextClass Mon 14:00` → os Wed 2026-11-18 10:00. `after Wed 12:00` → ds Mon 2026-11-23 09:00. `exactly at 09:00 Mon` → la (strictly after).
  - `before semester start (2026-10-20)` → ds Mon 2026-10-26 09:00.
  - `Thu 2027-01-28 00:00` → `null` (no meeting left before semester end 2027-01-29). *(Focus 2)*
  - empty meetings → `null`.
- [ ] **Step 3: Run** `npx vitest run src/domain/schedule.test.ts` — Expected: FAIL.
- [ ] **Step 4: Implement** both functions; `nextClass` loops over at most 8 days after `startOfDay(now)` bounded by the semester end (a week-repeat schedule cannot need more) and uses `meetingsForDate`.
- [ ] **Step 5: Run** — Expected: PASS. Run `npm run lint` — Expected: clean.
- [ ] **Step 6: Commit** `feat(domain): add meetingsForDate and nextClass`

---

### Task 4: Exams, assignments, nearest-upcoming rules

**Files:** Create `src/domain/exams.ts`, `src/domain/assignments.ts`, `src/domain/upcoming.ts`; Tests next to each.

**Interfaces — Produces:**
- `upcomingExams(exams: Exam[], now: Date): Exam[]` — exams dated today or later, ascending by date then `start`.
- `examDaysLeft(exam: Exam, now: Date): number` — `calendarDaysBetween(now, parseLocalDate(exam.date))`.
- `isOverdue(a: Assignment, now: Date): boolean` — `!a.done && due < now`.
- `sortAssignments(list: Assignment[], now: Date): Assignment[]` — open ones first ascending by `due` (overdue naturally first), then done ones ascending by `due`; does not mutate input.
- `nearestUpcoming(data: Pick<AppData,'exams'|'assignments'>, now: Date): { kind: 'exam'; exam: Exam } | { kind: 'assignment'; assignment: Assignment } | null` — earliest of upcoming exams (by `date`+`start ?? '00:00'`) and not-done, not-overdue assignments.

- [ ] **Step 1: Explain (Hebrew):** immutability — "returns a new list, doesn't change the old one".
- [ ] **Step 2: Write failing tests:**
  - `upcomingExams hides past, keeps today, sorts` with dates `2026-11-15`, `2026-11-16`, `2027-02-08`, `2027-02-01` and now `2026-11-16T20:00` → `[2026-11-16, 2027-02-01, 2027-02-08]`. *(Focus 5)*
  - `examDaysLeft today → 0, tomorrow → 1, 2027-02-08 from 2026-11-16 → 84`.
  - exam with no `start`/`room`/`building` and `room: "TBD"` passes through unchanged. *(Focus 5)*
  - `isOverdue`: due 2026-11-15T23:59 now 2026-11-16 → true; done → false; due in future → false.
  - `sortAssignments` ordering (overdue, soon, later, done) and `input array is not mutated` (assert same order and identity afterwards).
  - `nearestUpcoming` picks the exam when it is earlier, the assignment when earlier, ignores done/overdue assignments, returns `null` when nothing qualifies.
- [ ] **Step 3: Run** `npx vitest run src/domain` — Expected: FAIL for new files.
- [ ] **Step 4: Implement** the functions (`[...list].sort(...)`).
- [ ] **Step 5: Run** `npx vitest run src/domain` — Expected: all PASS.
- [ ] **Step 6: Commit** `feat(domain): add exam, assignment and upcoming rules`

---

### Task 5: Migration and validation of incoming data

**Files:** Create `src/data/migrate.ts`, `src/data/validate.ts`; Test `src/data/validate.test.ts`, `src/data/migrate.test.ts`.

**Interfaces — Produces:**
- `parseAppData(input: unknown): { ok: true; data: AppData } | { ok: false; errors: string[] }` — single entry point for anything entering the app (seed file, backup JSON, localStorage). Accepts the seed shape (no `schemaVersion`, treated as v1 with `isSample: false`) and the blob shape; runs `migrate` then `validate`.
- `migrate(raw: unknown): unknown` — upgrades by `schemaVersion` step; v1 is current (identity); unknown higher versions are returned unchanged and rejected by validation with a clear error.
- `CURRENT_SCHEMA_VERSION = 1` exported from `migrate.ts`.

Validation rules (hand-written, no library): object shape; `courses[].id/code/name` non-empty strings, `color` matches `^#[0-9A-Fa-f]{6}$`; `meetings[].courseId` references an existing course, `weekday` integer 0–6, `start`/`end` match `^([01]\d|2[0-3]):[0-5]\d$` and `start < end`, `building` ∈ `A|B|C`; dates match `^\d{4}-\d{2}-\d{2}$` and are real dates; semester `start <= end`; exam/assignment `courseId` exists; assignment `due` is a valid local datetime; ids unique per collection. Unknown extra keys are dropped; string fields are length-capped at 200 chars.

- [ ] **Step 1: Explain (Hebrew):** "never trust data from outside" and what a schema version is for.
- [ ] **Step 2: Write failing tests:** the sample from `data/seed.example.json` parses ok and gets `schemaVersion: 1`; `{}`, `null`, `"text"`, `[]` → `ok:false`; meeting with `courseId` that doesn't exist → error mentioning `courseId`; `weekday: 7`, `start: "25:00"`, `start >= end`, `building: "D"`, `color: "red"`, date `2026-02-31` each → `ok:false`; `schemaVersion: 999` → `ok:false` with error mentioning version; duplicate ids → `ok:false`; extra key `__proto__`/`evil` is not present on the result; a 5,000-character course name → `ok:false`. *(Focus 3)*
- [ ] **Step 3: Run** `npx vitest run src/data` — Expected: FAIL.
- [ ] **Step 4: Implement** `migrate.ts` and `validate.ts` (collect all errors into the array, don't stop at the first).
- [ ] **Step 5: Run** — Expected: PASS.
- [ ] **Step 6: Commit** `feat(data): add migration and validation`

---

### Task 6: Storage, sample data, reducer, store, clock

**Files:** Create `src/data/storage.ts`, `src/data/sampleData.ts`, `src/data/reducer.ts`, `src/data/store.tsx`, `src/hooks/useNow.tsx`; Tests `storage.test.ts`, `reducer.test.ts`, `src/hooks/useNow.test.tsx`.

**Interfaces — Consumes:** `parseAppData`, `AppData`. **Produces:**
- `storage.ts`: `STORAGE_KEY = 'studentdash.data'`, `CORRUPT_KEY = 'studentdash.data.corrupt'`; `loadAppData(storage?: Storage): AppData | null` (null when missing; when present but unparseable/invalid, copies the raw string to `CORRUPT_KEY` once and returns null); `saveAppData(data: AppData, storage?: Storage): boolean` (false if quota/exception, never throws).
- `sampleData.ts`: `SAMPLE_DATA: AppData` (content of `data/seed.example.json` plus `schemaVersion: 1`, `isSample: true`; imported as JSON module).
- `reducer.ts`: `type Action = { type: 'toggleAssignment'; id: string } | { type: 'replaceAll'; data: AppData }`; `appReducer(state: AppData, action: Action): AppData` (pure; unknown id → same state object; `replaceAll` forces `isSample` from the payload).
- `store.tsx`: `AppDataProvider({ children, storage? })` (initial state = `loadAppData() ?? SAMPLE_DATA`; saves after every change via effect); `useAppData(): { data: AppData; dispatch: (a: Action) => void }`.
- `useNow.tsx`: `NowProvider({ value?: Date, children })`; `useNow(): Date` — with no `value` it updates every 60 000 ms and on `visibilitychange` to visible; with `value` it is constant (for tests).

- [ ] **Step 1: Explain (Hebrew):** localStorage, React Context, reducer ("one place where all changes happen").
- [ ] **Step 2: Write failing tests:** `saveAppData then loadAppData round trips`; `load returns null when empty`; `load with invalid JSON returns null and stores the raw text under CORRUPT_KEY and leaves STORAGE_KEY untouched`; `save returns false when storage.setItem throws` (fake Storage); `toggleAssignment flips done on that id only and does not mutate the previous state` (`Object.freeze` deep); `unknown id returns the same reference`; `replaceAll swaps data`; provider test: with an empty fake storage the first render shows sample data (`isSample === true`), with a corrupt blob it also falls back without throwing *(Focus 3)*; `useNow` with fake timers advances after 60 000 ms and `NowProvider value` stays fixed.
- [ ] **Step 3: Run** `npx vitest run src/data src/hooks` — Expected: FAIL.
- [ ] **Step 4: Implement** the files above. `tsconfig` needs `resolveJsonModule`.
- [ ] **Step 5: Run** — Expected: PASS; `npm run lint` clean (data does not import ui/features).
- [ ] **Step 6: Commit** `feat(data): add storage, reducer, store and clock hook`

---

### Task 7: Styles, app shell, navigation

**Files:** Create `src/styles/tokens.css`, `src/styles/motion/rise.css`, `src/styles/motion/press.css`, `src/ui/PillNav/PillNav.tsx` + `.module.css`, `src/ui/Sheet/Sheet.tsx` + `.module.css`, `src/ui/SampleBadge/SampleBadge.tsx`, `src/app/routes.tsx`; Modify `src/app/App.tsx`, `src/styles/global.css`, `src/app/main.tsx` (import fonts and styles); Test `src/ui/PillNav/PillNav.test.tsx`.

**Interfaces — Produces:**
- `tokens.css`: every value from the `docs/DESIGN.md` tables as CSS custom properties (`--color-bg-dark`, `--color-surface-light`, `--color-ink`, `--color-ink-muted`, `--color-accent`, `--color-urgent`, radii `--radius-sheet/card/row/pill`, durations `--dur-press/rise`, `--ease-ui`); light/dark via `@media (prefers-color-scheme)`; fonts families `--font-ui` (Heebo), `--font-mono` (IBM Plex Mono).
- `motion/press.css`: `.press` class — hover/active `transform: scale(var(--press-scale, 1.03))`, border/glow from `--c`; `motion/rise.css`: `@keyframes rise` + `.rise` (550ms, from `translateY(46px)`, opacity 0); both disabled under `prefers-reduced-motion`. Every rule commented for the user.
- `PillNav()` — four `NavLink`s: `/` "היום", `/courses` "קורסים", `/tasks` "מטלות", `/exams` "מבחנים", each with an inline SVG icon (icons from `design-reference/Eco.dc.html`, plus an exam icon) and always-visible label; active item expands; fixed bottom with `padding-bottom: calc(28px + env(safe-area-inset-bottom))`; `aria-current` on the active link.
- `Sheet({ children, topOffset?: number })` — light rising sheet with 38×4px handle, uses `.rise`.
- `SampleBadge()` — renders "נתוני דוגמה" only when `useAppData().data.isSample`.
- `routes.tsx`: `HashRouter` routes `/`, `/courses`, `/courses/:id`, `/tasks`, `/exams`, `/settings`; placeholders render the screen name until later tasks. Header gear `NavLink` to `/settings` with `aria-label="הגדרות"`.

- [ ] **Step 1: Explain (Hebrew):** CSS variables as "one place for colors", CSS Modules, why `#` routes.
- [ ] **Step 2: Write failing test:** `PillNav renders four links with labels היום, קורסים, מטלות, מבחנים and marks the current route with aria-current="page"` (MemoryRouter at `/exams`).
- [ ] **Step 3: Run** `npx vitest run src/ui` — Expected: FAIL.
- [ ] **Step 4: Implement** the files above following `docs/DESIGN.md` §2–§6.
- [ ] **Step 5: Run** tests — PASS. **Verify visually** (`npm run dev`, browser at 390×844): floating pill clears the bottom, labels visible, switching tabs changes the URL hash, no horizontal scroll.
- [ ] **Step 6: Commit** `feat(ui): add design tokens, motion files, pill navigation and shell`

---

### Task 8: Today screen

**Files:** Create `src/features/today/TodayScreen.tsx` + `.module.css`, `src/features/today/useToday.ts`, `src/ui/Countdown/Countdown.tsx`; Test `src/features/today/TodayScreen.test.tsx`; Modify `routes.tsx`.

**Interfaces — Consumes:** `useAppData`, `useNow`, `meetingsForDate`, `nextClass`, `nearestUpcoming`, `minutesUntil`, `calendarDaysBetween`. **Produces:**
- `useToday(): { greetingDate: string; next: ReturnType<typeof nextClass>; todayMeetings: Array<{ meeting: ClassMeeting; course: Course }>; nearest: ReturnType<typeof nearestUpcoming> }` (all derived from store + `useNow`, nothing stored).
- `Countdown({ target, now, unit }: { target: Date; now: Date; unit: 'minutes' | 'hours' | 'days' })` — mono, urgent color when `< 24h`.

Layout per `docs/DESIGN.md` §5/§7: dark hero (weekday + date line, "השיעור הבא, בעוד N דקות" / "מחר"/weekday when not today, 68px mono time, course name, chips "כיתה 204" and "בניין B" in `<bdi>`), rising Sheet with today's rows (color bar, start/end, course, room, building box), nearest-upcoming strip, `SampleBadge`.

- [ ] **Step 1: Explain (Hebrew):** "screens don't calculate, they ask the domain".
- [ ] **Step 2: Write failing tests** (fixed `NowProvider`, sample data): Monday 2026-11-16 08:18 → text `בעוד 42 דקות`, `09:00`, `מבני נתונים` course name, `כיתה 204`, `בניין B`, and two rows (09:00, 12:00); Monday 15:00 → hero shows os on Wednesday and the list shows an "אין עוד שיעורים היום" message; Friday 2026-11-20 10:00 → empty-state text "אין שיעורים היום" and hero shows next Monday's class, no crash *(Focus 1)*; `isSample` shows "נתוני דוגמה".
- [ ] **Step 3: Run** `npx vitest run src/features/today` — Expected: FAIL.
- [ ] **Step 4: Implement** per the layout; sample course names come from data, not hardcoded.
- [ ] **Step 5: Run** — PASS. **Verify visually** against `design-reference/Eco.dc.html` (home tab) at 390×844; tell the user what to compare.
- [ ] **Step 6: Commit** `feat(today): add today screen with next-class hero`

---

### Task 9: Courses screens

**Files:** Create `src/features/courses/CoursesScreen.tsx`, `CourseDetailScreen.tsx`, `.module.css`, `src/ui/CourseCard/CourseCard.tsx`; Test `CoursesScreen.test.tsx`; Modify `routes.tsx`.

**Interfaces — Produces:** `CourseCard({ course, subtitle, chip }: { course: Course; subtitle: string; chip: string })` — filled with `course.color` via `style={{ '--c': course.color }}`, `.press` scale 1.04. Chip shows the nearest exam/assignment for the course ("מבחן בעוד 84 ימים" / "מטלה אחת" / empty). Detail screen at `/courses/:id` lists meetings (weekday name, times, room, building), the course's exams and assignments; unknown id shows "קורס לא נמצא" with a link back.

- [ ] **Step 1: Explain (Hebrew):** passing a color as a CSS variable.
- [ ] **Step 2: Write failing tests:** three cards render with codes DS, LA, OS in order; clicking DS navigates to `/courses/ds` and shows its meeting "יום שני 09:00–11:00"; `/courses/nope` shows "קורס לא נמצא".
- [ ] **Step 3: Run** — FAIL. **Step 4: Implement.** **Step 5: Run** — PASS; verify visually vs the mockup's courses tab.
- [ ] **Step 6: Commit** `feat(courses): add courses list and course detail`

---

### Task 10: Exams screen

**Files:** Create `src/features/exams/ExamsScreen.tsx` + `.module.css`; Test `ExamsScreen.test.tsx`; Modify `routes.tsx`.

**Interfaces — Consumes:** `upcomingExams`, `examDaysLeft`, `Countdown`. Rows: course color bar + code, large days-left number (mono; "היום" for 0, "מחר" for 1), date, optional `start`, optional room/building (omit parts that are missing), `moed` label "מועד א׳/ב׳". Empty state "אין מבחנים קרובים". Styled in the same language as the Tasks list (`docs/DESIGN.md` §7; the user approves the look when he sees it).

- [ ] **Step 1: Explain (Hebrew):** calendar days vs 24-hour blocks.
- [ ] **Step 2: Write failing tests:** sample exam 2027-02-08 on 2026-11-16 shows `84`; exam dated today shows "היום"; exam without `start`/`room`/`building` renders without "undefined"; past exam not listed; room `TBD` renders as given *(Focus 5)*; no exams → empty state.
- [ ] **Step 3–5:** run (FAIL), implement, run (PASS), visual check.
- [ ] **Step 6: Commit** `feat(exams): add exams screen with day countdown`

---

### Task 11: Tasks screen (read + check off)

Scope note (call made in this plan): phase 1 shows existing assignments and lets the user toggle done; add/edit, PDF links and iCal import are phase 2.

**Files:** Create `src/features/tasks/TasksScreen.tsx` + `.module.css`; Test `TasksScreen.test.tsx`; Modify `routes.tsx`.

**Interfaces — Consumes:** `sortAssignments`, `isOverdue`, `dispatch({ type: 'toggleAssignment', id })`. Row per `design-reference/Eco.dc.html` tasks tab: 44px checkbox button with `aria-label` "סמן כהוגש"/"סמן כלא הוגש", course code, title (line-through when done), due text ("מחר, 23:59"/"בעוד N ימים"/"באיחור") in urgent color when `< 48h` or overdue; subtitle "N מטלות פתוחות" / "הכול הוגש".

- [ ] **Step 1: Explain (Hebrew):** how a click becomes an action → reducer → saved state → redraw.
- [ ] **Step 2: Write failing tests:** sample assignment listed with its course code; clicking the checkbox marks it done (line-through class, subtitle "הכול הוגש") and the change is saved to the fake storage; overdue assignment shows "באיחור"; list empty → "אין מטלות".
- [ ] **Step 3–5:** run (FAIL), implement, run (PASS), visual check.
- [ ] **Step 6: Commit** `feat(tasks): add task list with check-off`

---

### Task 12: Settings — import, export, persistence

**Files:** Create `src/data/backup.ts`, `src/features/settings/SettingsScreen.tsx` + `.module.css`; Test `src/data/backup.test.ts`, `SettingsScreen.test.tsx`; Modify `routes.tsx`.

**Interfaces — Produces:**
- `backup.ts`: `exportJson(data: AppData): string` (pretty-printed JSON of the blob); `triggerDownload(filename: string, text: string): void` (Blob + temporary `<a download>`; file name `studentdash-backup-YYYY-MM-DD.json`); `requestPersistence(): Promise<boolean>` (calls `navigator.storage?.persist?.()`, `false` when unavailable, never throws).
- Settings screen: "ייצוא גיבוי" button; "ייבוא" via file input (`accept="application/json"`) **and** a paste textarea; both feed `parseAppData`; on success dispatch `replaceAll` and show "הנתונים נטענו"; on failure show the error list in Hebrew-labelled box and change nothing *(Focus 3)*. Shows data status ("נתוני דוגמה" or "נתונים אישיים"). Calls `requestPersistence()` once on mount. Theme follows the system (no toggle in phase 1; call made in this plan).

- [ ] **Step 1: Explain (Hebrew):** why backup matters (Safari can erase browser storage) and what a failed import must not do.
- [ ] **Step 2: Write failing tests:** `exportJson then parseAppData round-trips equal`; `requestPersistence resolves false when navigator.storage is undefined`; screen: pasting valid seed JSON replaces data and sets `isSample` false; pasting `{"x":1}` shows an error and the previous data is still present; pasting prototype-pollution JSON (`{"__proto__":{"polluted":true}}`) leaves `({}).polluted` undefined *(Focus 3)*; clicking export calls the download helper with the JSON of current data.
- [ ] **Step 3–5:** run (FAIL), implement, run (PASS); manual check: import the real-format file and see Today change.
- [ ] **Step 6: Commit** `feat(settings): add backup export, import and persistence request`

---

### Task 13: PWA, icons, offline, docs

**Files:** Modify `vite.config.ts` (add `vite-plugin-pwa`), `index.html`; Create `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png` (180×180; all three are the gold orb `#F5C842` radial gradient on `#0D0E11`, drawn once as an SVG and exported to PNG), `public/manifest` via plugin config; Modify `docs/ARCHITECTURE.md` (final folder map, commands, update "change X → file Y" table).

**Interfaces — Produces:** manifest `name: "StudentDash"`, `lang: "he"`, `dir: "rtl"`, `display: "standalone"`, `background_color` and `theme_color: "#0D0E11"`, `start_url` and `scope` relative to Vite `base` (set `base: './'`); service worker precaches the built app (`registerType: 'autoUpdate'`); `index.html` has `<link rel="apple-touch-icon">`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style=black-translucent`.

- [ ] **Step 1: Explain (Hebrew):** what a PWA and a service worker are, why updates use `autoUpdate`.
- [ ] **Step 2:** configure plugin and meta tags; create icons.
- [ ] **Step 3: Verify:** `npm run build && npm run preview`; in the browser pane check manifest loads, service worker registered, and with the network offline (devtools) a reload still renders Today; run Lighthouse PWA/performance audit and report the numbers.
- [ ] **Step 4:** `npm run lint && npm test && npm run build` — Expected: all green.
- [ ] **Step 5: Commit** `feat(pwa): add manifest, icons and offline support`
- [ ] **Step 6 (with the user):** ask whether he has a GitHub account; walk through hosting (GitHub Pages or Cloudflare Pages) and "Add to Home Screen" on the iPhone; this step needs his answers and is not automated.

---

## Self-review notes

- Spec coverage: layers + lint (T1), domain rules (T2–T4), versioned storage + validation + backup (T5, T6, T12), store/clock (T6), routing/tokens/motion/PillNav/RTL (T7), Today/Courses/Exams/Tasks (T8–T11), PWA/iPhone specifics (T13), teaching + ARCHITECTURE.md (every task, T13). Phase 2 (add/edit tasks, iCal, .ics) and phase 3 (orb, polish) are intentionally out of this plan.
- Calls made in this plan: Tasks tab shows read + toggle in phase 1 so the 4-item nav is complete; theme follows system (no toggle) in phase 1; hero shows the next not-yet-started class (no "current class" state).
- Types used across tasks match Task 2/5/6 definitions: `AppData`, `parseAppData`, `appReducer`/`Action`, `useAppData`, `useNow`/`NowProvider`, `nextClass`, `meetingsForDate`, `upcomingExams`, `examDaysLeft`, `sortAssignments`, `isOverdue`, `nearestUpcoming`.
