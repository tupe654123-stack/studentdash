# StudentDash Redesign (Particle Orb, Glass, Light/Dark/Auto) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the finished phase-1 app a glass look with a living particle-cloud orb, a light/dark/auto appearance setting (plus colour and motion settings), "build from zero" screen transitions, and fix the phase-1 review's Important findings.

**Architecture:** Same four layers. New pure rules in `domain/` (preferences, theme, palette). Preferences live inside the versioned data blob (schema v2 with the app's first real migration). A canvas-2D orb engine in `ui/orb/` with one shared animation clock. Activity ("working") context drives only the small dock orb and the nav border sweep.

**Tech Stack:** React + Vite + TypeScript (existing), canvas 2D, CSS custom properties. **No new runtime dependency.**

**Spec:** `docs/superpowers/specs/2026-11-16-particle-orb-redesign-design.md` (decisions; includes the final feedback on the demo), plus `docs/superpowers/specs/2026-11-16-architecture-design.md`, `docs/ARCHITECTURE.md`. Visual reference (throwaway prototypes, not shipped): `.superpowers/brainstorm/*/content/final-direction.html`. Review findings: ledger `.superpowers/sdd/2026-11-16-studentdash-phase1/progress.md` (lines starting `Final:`).

## Global Constraints

- Talk to the user in Hebrew, start every reply with "המשתמש". Code, comments, commit messages in English.
- **Teaching:** every task begins with a step that explains the one new concept in plain Hebrew before any code, and ends by telling the user what he should see and which file to edit to change it.
- Layer rule stays (`.oxlintrc.json`): `domain` imports nothing from the app; `data` may not import `ui`/`features`/`app`; `ui` may not import `features`/`app`.
- UI Hebrew RTL, logical CSS properties only; times, rooms, building letters in `<bdi>`; touch targets ≥ 44px.
- **No new runtime dependency**; canvas 2D + CSS only. No icon font: **navigation icons stay exactly as they are in `PillNav`** (hand-drawn SVG).
- CSS animations only `transform`/`opacity` (the canvas bitmap is the one exception); honour `prefers-reduced-motion`; all colours, radii, durations come from `src/styles/tokens.css` (no literal hex in component CSS).
- **Only the dock orb reacts to the working state or to menu actions.** The backdrop orb is always calm, smaller (~190px canvas), clear of text, and **faint**: opacity tokens `--orb-backdrop-opacity` = 0.38 (dark) / 0.30 (light) and `--orb-backdrop-opacity-away` = 0.22 for screens other than Today.
- Working state lasts ~450ms on route change; the status chip shows only for activities longer than ~600ms; timing constants live in `src/ui/orb/orbTiming.ts`.
- Light theme: no text overlaps other text; AA contrast on glass; every screen checked by screenshot at 390×844 and 375×667 in both themes.
- Real data (`data/seed.json`) never committed; no push to GitHub without the user's explicit yes; no merge of branches without his answer.
- Files < 800 lines, functions < 50 lines, no mutation, no `console.log`; commit after each task (conventional commits); work on a new branch `feat/redesign` cut from `feat/phase1`.

## Review Focus

1. **Old data survives the schema bump:** a stored v1 blob, an old backup file and the hand-written seed shape all load into v2 with default preferences and no data loss; an invalid preference value falls back to its default instead of rejecting the file (Task 1).
2. **Auto mode and colour input:** `auto` follows the phone's setting live (no reload); an invalid custom colour is ignored; changing a preference applies immediately and is saved (Tasks 2, 7).
3. **Motion off / reduced motion:** no animation frames run, no pop-in, counters jump to the final value, the clock stops when the tab is hidden and when the last orb unmounts (no leaked loops) (Tasks 3, 5).
4. **Light-theme legibility:** nothing overlaps text; glass rows stay readable over the orb (Task 6, screenshot step).
5. **Storage failures are visible and recoverable:** a failed save warns the user; an unreadable blob can be downloaded from Settings and the newest unreadable blob is the one kept (Task 7).

---

## File Structure

```
src/domain/    preferences.ts theme.ts (+ tests); types.ts (Preferences, AppData v2)
src/data/      migrate.ts validate.ts reducer.ts sampleData.ts storage.ts store.tsx backup.ts (modified)
src/hooks/     useAppearance.tsx useActivity.tsx useCountUp.ts
src/ui/orb/    orbMath.ts paintOrb.ts orbClock.ts orbTiming.ts ThinkingOrb.tsx (+ tests)
src/ui/        OrbDock/ OrbBackdrop/ Reveal/ (new); PillNav Sheet ListRow CourseCard SampleBadge (modified)
src/styles/    tokens.css (rewritten for [data-theme]); motion/reveal.css (replaces rise.css); motion/press.css
src/features/  today courses tasks exams settings (restyled; settings gains cards)
data/          seed.example.json (cool course colours)
```

---

### Task 1: Preferences in the data layer (schema v2)

**Files:** Create `src/domain/preferences.ts`; Modify `src/domain/types.ts`, `src/data/migrate.ts`, `src/data/validate.ts`, `src/data/reducer.ts`, `src/data/sampleData.ts`, `data/seed.example.json`, existing tests that assert `schemaVersion: 1` (`migrate.test.ts`, `validate.test.ts`, `storage.test.ts`, `reducer.test.ts`, `store.test.tsx`, `backup.test.ts`); Test `src/domain/preferences.test.ts`, extended data tests.

**Interfaces — Produces:**
- `types.ts`: `type Mode = 'light'|'dark'|'auto'`; `type PaletteId = 'ocean'|'sunset'|'mint'|'violet'|'graphite'|'custom'`; `type Motion = 'full'|'calm'|'off'`; `interface Preferences { mode: Mode; palette: PaletteId; customColor?: string; motion: Motion }`; `AppData.schemaVersion: 2` and `AppData.preferences: Preferences`.
- `preferences.ts`: `DEFAULT_PREFERENCES: Preferences` (`auto`, `ocean`, `full`); `sanitizePreferences(input: unknown): Preferences` (each field falls back to its default when missing or invalid; `customColor` kept only if `^#[0-9A-Fa-f]{6}$` and palette is `custom`).
- `migrate.ts`: `CURRENT_SCHEMA_VERSION = 2`; `migrate(raw)` upgrades v1 → v2 by adding `preferences: DEFAULT_PREFERENCES` (seed shape without `schemaVersion` is treated as v1 first).
- `reducer.ts`: `Action` gains `{ type: 'setPreferences'; preferences: Partial<Preferences> }` (result passed through `sanitizePreferences`).

- [ ] **Step 1: Explain (Hebrew):** what a "migration" is and why we version the saved data (this is the first real one).
- [ ] **Step 2: Write failing tests:**
  - `sanitizePreferences({})` equals defaults; `{mode:'neon'}` → mode `auto`; `{palette:'custom', customColor:'#12ab34'}` keeps the colour; `{palette:'custom', customColor:'red'}` → colour dropped (palette `custom` falls back to `ocean`); `{palette:'ocean', customColor:'#123456'}` → colour dropped.
  - `migrate`: a v1 blob gets `schemaVersion: 2` and default preferences, other fields untouched; the seed shape (no `schemaVersion`) also ends as v2; a v2 blob is unchanged; version 999 is returned untouched.
  - `parseAppData`: old v1 backup parses ok with default preferences; v2 with `preferences.mode:'dark'` keeps it; v2 with garbage preferences parses ok with defaults (not rejected); `schemaVersion: 999` still rejected. Review Focus 1.
  - reducer `setPreferences({mode:'dark'})` changes only mode and keeps other preferences; invalid values sanitised; previous state not mutated.
  - Update existing expectations from `schemaVersion: 1` to `2`.
- [ ] **Step 3: Run** `npx vitest run src/domain src/data` — Expected: FAIL.
- [ ] **Step 4: Implement** the types, `preferences.ts`, migration step, validation call (`sanitizePreferences(raw.preferences)` inside `parseAppData`), reducer case, `SAMPLE_DATA` default preferences, and change `data/seed.example.json` course colours to cool tones (`#6ea8ff`, `#34d3a8`, `#c084fc`).
- [ ] **Step 5: Run** `npm test && npm run lint && npx tsc -b` — Expected: all green.
- [ ] **Step 6: Commit** `feat(data): add preferences and schema v2 migration`

---

### Task 2: Theme, palette and appearance application

**Files:** Create `src/domain/theme.ts`, `src/hooks/useAppearance.tsx`; Rewrite `src/styles/tokens.css`; Modify `src/app/App.tsx`, `src/styles/global.css`, `index.html` (theme-color meta default); Test `src/domain/theme.test.ts`, `src/hooks/useAppearance.test.tsx`.

**Interfaces — Consumes:** `Preferences`. **Produces:**
- `theme.ts`: `resolveTheme(mode: Mode, systemPrefersDark: boolean): 'light'|'dark'`; `PALETTES: Record<Exclude<PaletteId,'custom'>, [string,string,string]>` (ocean `#5b8cff #7a5cff #22d3ee`; sunset `#ff6b8b #a855f7 #ff8a5c`; mint `#34d399 #22d3ee #6366f1`; violet `#a78bfa #f472b6 #60a5fa`; graphite `#d6dae3 #8b93a5 #5a6275`); `paletteColors(p: Preferences): [string,string,string]` (custom: p1 = colour, p2 = hue+42° `hsl(…,78%,62%)`, p3 = hue−38° `hsl(…,80%,58%)`); `THEME_COLOR: Record<'light'|'dark', string>` (`#f2f0ed` / `#05060a`).
- `useAppearance.tsx`: `AppearanceProvider({children})` reading preferences from `useAppData()` and `matchMedia('(prefers-color-scheme: dark)')`; sets `document.documentElement.dataset.theme`, CSS variables `--p1 --p2 --p3`, and `<meta name="theme-color">`; `useAppearance(): { theme: 'light'|'dark'; colors: [string,string,string]; motion: Motion; reducedMotion: boolean }` (`reducedMotion` is true when `motion === 'off'`, or when the user left motion at default `full` and the system asks for reduced motion → effective motion `off`).
- `tokens.css`: `:root` keeps non-colour tokens; `[data-theme='dark']` and `[data-theme='light']` blocks define `--bg --ink --muted --glass --glass-border --glass-hi --nav --shadow --kick` with the prototype values (dark bg `#05060a`, ink `#f4f5f8`; light bg `#f2f0ed`, ink `#16181f`; glass fills `rgba(255,255,255,.07)` dark / `.74` light; borders `.16` / `.95`); `--p1..--p3` default to ocean; the gold `--color-accent` token is removed; old names (`--screen-bg`, `--sheet-bg`, `--row-bg`, `--nav-*` …) stay as aliases of the new ones until Task 6 restyles their users.

- [ ] **Step 1: Explain (Hebrew):** how one attribute (`data-theme`) switches the whole look, and what "auto" follows.
- [ ] **Step 2: Write failing tests:** `resolveTheme('light', true)` → `light`; `('dark', false)` → `dark`; `('auto', true)` → `dark`; `('auto', false)` → `light`. `paletteColors` returns the ocean triple for default; sunset triple for `sunset`; for `{palette:'custom', customColor:'#5b8cff'}` returns p1 `#5b8cff` and two other valid `#RRGGBB` colours different from p1; custom with missing colour falls back to ocean. Hook: with a mocked `matchMedia` and sample data `auto`, root gets `data-theme="light"`; flipping the mocked media query to dark updates it without remount; setting preference `light` ignores the media query; CSS variables `--p1` equals the palette first colour; `<meta name="theme-color">` content matches `THEME_COLOR[theme]`. Review Focus 2.
- [ ] **Step 3: Run** the two test files — Expected: FAIL.
- [ ] **Step 4: Implement** `theme.ts`, `useAppearance.tsx`, wrap `App` (`AppearanceProvider` inside `AppDataProvider`), rewrite tokens, fix global CSS to the new variables.
- [ ] **Step 5: Run** `npm test && npm run lint && npx tsc -b`; **verify visually** with `npm run dev`: app still renders in both `data-theme` values (toggle the attribute in devtools); nothing yellow remains as an accent.
- [ ] **Step 6: Commit** `feat(theme): add light/dark/auto theme and palette application`

---

### Task 3: Orb engine (math, painter, clock, component)

**Files:** Create `src/ui/orb/orbMath.ts`, `paintOrb.ts`, `orbClock.ts`, `orbTiming.ts`, `ThinkingOrb.tsx`, `ThinkingOrb.module.css`; Test `orbMath.test.ts`, `orbClock.test.ts`, `ThinkingOrb.test.tsx`.

**Interfaces — Consumes:** `useAppearance()` (theme, colors, motion). **Produces:**
- `orbTiming.ts`: `ORB_TIMING = { workEase: 0.12, idleSpin: 0.35, workSpin: 1.25, routeWorkMs: 450, statusAfterMs: 600, sweepSeconds: 1.2, calmFps: 30 } as const`.
- `orbMath.ts`: `interface SpherePoint { x:number; y:number; z:number; theta:number; phi:number }`; `fibonacciSphere(n: number): SpherePoint[]` (all points at distance 1 from origin); `displacement(p: SpherePoint, t: number, activity: number): number` (radial factor; exactly `1 + 0.05·sin(3θ+5φ+1.1t)` at `activity` 0 and bounded within `[0.7, 1.35]` for activity 0..1); `projectPoint(p, t, activity, spin: number): { x:number; y:number; depth:number }` (x, y in about −1.4..1.4, depth 0..1).
- `paintOrb.ts`: `paintOrb(ctx: CanvasRenderingContext2D, o: { size: number; points: SpherePoint[]; t: number; activity: number; colors: [string,string,string]; theme: 'light'|'dark'; dotScale: number; spin: number }): void` — dark: additive blending; light: `source-over` with colours darkened ×0.72 toward `#161a30` and lower alpha; no allocations inside the loop.
- `orbClock.ts`: `subscribeOrbClock(cb: (seconds: number) => void, opts?: { fps?: number }): () => void` (one shared `requestAnimationFrame` loop; starts with the first subscriber, stops with the last); `setClockMotion(m: Motion)`; behaviour: `off` → the loop never runs (callbacks get one still frame at subscribe), `calm` → capped at `ORB_TIMING.calmFps` and half speed, hidden document pauses and resumes.
- `ThinkingOrb.tsx`: `ThinkingOrb({ variant, reactive }: { variant: 'backdrop' | 'dock'; reactive: boolean })` — `<canvas aria-hidden="true">`; pixel ratio capped at 2; backdrop uses 560 points / dot scale 2.1, dock 150 / 1.7; `reactive` reads `useActivity()` (Task 4) — until then a prop-less default of activity 0.

- [ ] **Step 1: Explain (Hebrew):** how a flat canvas fakes a 3D sphere (points on a sphere, rotate, project, bigger when closer).
- [ ] **Step 2: Write failing tests:** `fibonacciSphere(560)` has length 560 and every point's `x²+y²+z²` is within 1e-9 of 1; `displacement(p, t, 0)` equals the formula; for 200 random `t` and activity in {0, .5, 1} the result stays in `[0.7, 1.35]`; `projectPoint` depth always within 0..1. Clock: with a fake `requestAnimationFrame`, first subscribe starts the loop and unsubscribing the last stops it (no pending frame left); two subscribers share one frame request; `setClockMotion('off')` → no frame requested but the callback received exactly one call; `calm` calls the callback no more often than every 33ms; hiding the document (`visibilitychange`) stops requesting frames and showing resumes. Component: renders one `canvas` with `aria-hidden="true"`; unmount unsubscribes (loop stops). Review Focus 3.
- [ ] **Step 3: Run** `npx vitest run src/ui/orb` — Expected: FAIL.
- [ ] **Step 4: Implement** the files (math constants from the prototype `final-direction.html`: rotation `ay = t·(spin)`, tilt `0.45`, perspective `k = 1/(1 − z·0.3)`).
- [ ] **Step 5: Run** tests, lint, tsc; **verify visually:** temporarily mount `<ThinkingOrb variant="backdrop"/>` in `App`, see a rotating cloud in dark and light (remove the temporary mount).
- [ ] **Step 6: Commit** `feat(orb): add particle orb engine and shared clock`

---

### Task 4: Activity state, dock orb, backdrop orb, nav sweep

**Files:** Create `src/hooks/useActivity.tsx`, `src/ui/OrbDock/OrbDock.tsx` + `.module.css`, `src/ui/OrbBackdrop/OrbBackdrop.tsx` + `.module.css`; Modify `src/ui/PillNav/PillNav.tsx` + `.module.css`, `src/app/Shell.tsx`, `src/ui/orb/ThinkingOrb.tsx` (wire `reactive`); Test `useActivity.test.tsx`, `OrbDock.test.tsx`, `OrbBackdrop.test.tsx`, `PillNav.test.tsx` (extend), `src/app/App.test.tsx` (extend).

**Interfaces — Produces:**
- `useActivity.tsx`: `ActivityProvider({children})`; `useActivity(): { working: boolean; label: string; begin: (label: string, minMs?: number) => () => void }` (`begin` returns an `end` function; overlapping activities are counted, `working` stays true until all ended and at least `minMs` passed, default `ORB_TIMING.routeWorkMs`); `useRouteActivity(): void` (calls `begin` on every location change with labels `בונה את היום` / `טוען קורסים` / `מסדר מטלות` / `בונה את לוח המבחנים` / `טוען הגדרות`).
- `OrbDock({})`: small orb centred exactly over the nav centre (a flex row whose only child is the orb; the status chip is positioned absolutely above it), a glow beam under it, status chip with `role="status"` shown only when `working` has lasted longer than `ORB_TIMING.statusAfterMs`.
- `OrbBackdrop({})`: the big orb, `reactive={false}` always; moves slightly away on routes other than `/` (CSS transform/opacity transition); placed top-left, ~190px, `pointer-events: none`, below all content in z-order; opacity from the tokens `--orb-backdrop-opacity` (0.38 dark / 0.30 light) and `--orb-backdrop-opacity-away` (0.22) defined in `tokens.css`.
- `PillNav`: root element gets `data-working="true|false"`; CSS `@property --ang` conic-gradient border sweep (`ORB_TIMING.sweepSeconds` per turn) visible while working; if unsupported it is simply absent.

- [ ] **Step 1: Explain (Hebrew):** what a React Context is ("a notice board any component can read") and why the working state lives there.
- [ ] **Step 2: Write failing tests:** `begin('x')` makes `working` true and `label` `x`; after `end()` and the minimum duration it is false (fake timers); two overlapping `begin` calls keep `working` true until both ended; `useRouteActivity` fires on navigation from `/` to `/exams` with label `בונה את לוח המבחנים`. `OrbDock`: no status chip for a 300ms activity, chip with the label for an activity longer than 600ms, `role="status"`; the orb is the only visible child in the centred row (structure check). `OrbBackdrop`: renders a canvas whose orb is non-reactive (does not change when `working` becomes true — assert the prop passed or a `data-reactive="false"` attribute) and has class/attribute `away` on `/tasks` but not on `/`. `PillNav` has `data-working="true"` while an activity runs. App test: navigating tabs never throws and the dock exists once.
- [ ] **Step 3–4:** run (FAIL), implement, wire `Shell` (`ActivityProvider` around the shell, `OrbBackdrop` behind `main`, `OrbDock` above `PillNav`).
- [ ] **Step 5: Run** tests; **verify visually** (dark and light, 390×844): the dock orb is exactly centred over the pill, tab switches pulse only the small orb, the big orb does not change, the border light runs ~1.2s.
- [ ] **Step 6: Commit** `feat(orb): add activity state, dock orb, backdrop orb and nav sweep`

---

### Task 5: "Build from zero" transitions

**Files:** Create `src/ui/Reveal/Reveal.tsx` + `.module.css`, `src/hooks/useCountUp.ts`, `src/styles/motion/reveal.css` (replaces `rise.css`, delete `rise.css`); Modify `src/ui/Sheet/Sheet.tsx`, `src/ui/Countdown/Countdown.tsx`, `src/features/today/TodayScreen.tsx`, `src/features/courses/CoursesScreen.tsx`, `CourseDetailScreen.tsx`, `src/features/tasks/TasksScreen.tsx`, `src/features/exams/ExamsScreen.tsx`, `src/features/settings/SettingsScreen.tsx`, `src/app/main.tsx` (import `reveal.css`); Test `Reveal.test.tsx`, `useCountUp.test.tsx`, screen tests adjusted.

**Interfaces — Produces:**
- `Reveal({ index = 0, children, as: Tag = 'div' })`: plays the pop-in (translateY 28px, scale .94, blur 6px → none, 650ms, delay `0.08s + index·0.11s`) once on mount (screens are keyed by route, so it replays on every tab change); with effective motion `off` renders children with no animation class; `calm` halves distances and doubles speed.
- `useCountUp(target: number, opts?: { ms?: number; delayMs?: number }): number`: ease-out-quart count from 0 to `target` (default 1000ms); effective motion `off` returns `target` immediately; `calm` halves `ms`; re-running only when `target` changes.
- `Countdown` uses `useCountUp` for the number of days; Today uses it for the clock (`useCountUp(minutesOfDay, {ms: 1100, delayMs: 250})` formatted `HH:mm`) and for "בעוד N דקות".

- [ ] **Step 1: Explain (Hebrew):** easing ("starts fast, ends gently") and why animations are tied to the screen appearing.
- [ ] **Step 2: Write failing tests:** `useCountUp(84)` starts at 0, after 500ms is strictly between 0 and 84, after 1100ms equals 84 (fake timers + fake rAF); with motion `off` it returns 84 on the first render; `Reveal` with motion `full` has the reveal class and a `--d` delay equal to `0.08 + index*0.11` seconds; with `off` it has no animation class; Exams screen first render shows `0` days then `84` (fake timers); Today clock ends at the correct `HH:mm` of the next class; reduced-motion system setting with default motion behaves as `off`. Review Focus 3.
- [ ] **Step 3–4:** run (FAIL), implement, apply `Reveal` to hero parts, sheets and rows (index order top to bottom), keep existing screen tests green (they use a frozen clock: count-ups must still show final values when motion is `off`; the test helper `renderScreen` sets motion `off` through sample preferences).
- [ ] **Step 5: Run** tests, lint, tsc; **verify visually:** tab switching builds each screen from zero, counters count up; Settings → motion `off` shows screens instantly.
- [ ] **Step 6: Commit** `feat(motion): add build-from-zero reveal and count-up transitions`

---

### Task 6: Glass restyle and the review's UI fixes

**Files:** Modify `src/styles/tokens.css`, `src/styles/motion/press.css`, `src/ui/Sheet/Sheet.module.css`, `src/ui/ListRow/ListRow.tsx` + `.module.css`, `src/ui/CourseCard/CourseCard.tsx` + `.module.css`, `src/ui/SampleBadge/SampleBadge.module.css`, `src/ui/PillNav/PillNav.module.css` (colours/shadow to tokens, icons untouched), `src/app/Shell.tsx` (real gear icon), `src/features/today/TodayScreen.tsx` + `useToday.ts` + `.module.css`, `src/features/courses/*`, `src/features/tasks/TasksScreen.module.css`, `src/features/exams/ExamsScreen.module.css`, `src/features/settings/SettingsScreen.module.css`; Test extended screen tests.

**Interfaces:** `ListRow({ color, children, as?, pressable = false })` (press feedback opt-in). `useToday().next.whenLabel` for a class **7 or more days away** is the date, e.g. `יום שני, 26 באוקטובר` (`formatDateHeading`); fewer days keep today's wording.

Fix list (each with a test, Review Focus 4 and the review's Important 4–8):
- Glass tokens used by Sheet, rows, chips, cards, nav (fill, 1px border, inner highlight, shadow, blur); `@supports not (backdrop-filter: blur(1px))` and `@media (prefers-reduced-transparency: reduce)` → nearly opaque fill; light theme rows more opaque.
- `CoursesScreen` renders `SampleBadge` while `isSample`; `SampleBadge` text uses `--muted` (≥ 4.5:1 on its background).
- Real gear path in `Shell.tsx` (outline gear, 24×24 viewBox, same stroke style as nav icons).
- `.press` only on `pressable` rows (course detail rows, today rows and exam rows are not pressable; tasks rows keep their checkbox, not press); hover effects inside `@media (hover: hover)`; `press.css` animates `transform` only (border/shadow changes removed); `will-change` removed from static rows.
- Courses list: the 22px side gutter moves inside the scroller as `padding-inline` so a pressed card is never clipped.
- Literal colours/radii moved into tokens (`--success` for the Settings success text, `--radius-control` 14px, `--radius-chip`, building-box border via `--glass-border`); task link `min-height: 44px`; course code in task rows `white-space: nowrap; flex: none`.
- Background: two radial washes from `--p1`/`--p3` plus a static grain overlay (SVG data URI at ~7% overlay) on the app root.

- [ ] **Step 1: Explain (Hebrew):** what "glass" is in CSS (translucent fill + blur of what is behind + a thin bright edge) and why light mode needs a more opaque fill.
- [ ] **Step 2: Write failing tests:** Courses screen "labels sample data" (`נתוני דוגמה`); with now `2026-09-01 08:00` the Today hero contains `26 באוקטובר`; with now `2026-11-16 08:18` it still says `בעוד 42 דקות`; a Today row and an exam row render without the press class, a `pressable` `ListRow` renders with it; Tasks rows show the course code in an element with `white-space: nowrap` (class check) — keep behavioural tests green.
- [ ] **Step 3–4:** run (FAIL), restyle and implement.
- [ ] **Step 5: Verify (mandatory):** `npm run dev`, then screenshots of Today, Courses, Course detail, Tasks, Exams, Settings in **both themes at 390×844 and 375×667** (browser pane resize + colorScheme). Confirm: no overlapping text, backdrop orb clear of the clock, rows readable, nothing clipped when pressed. Fix anything found, rerun tests.
- [ ] **Step 6: Run** `npm test && npm run lint && npx tsc -b && npm run build`; **Commit** `feat(ui): glass restyle and review fixes`

---

### Task 7: Settings (appearance, colour, motion) and storage health

**Files:** Modify `src/features/settings/SettingsScreen.tsx` (split into `AppearanceCard.tsx`, `ImportCard.tsx`, `BackupCard.tsx`, `StorageHealthNotice.tsx` in the same folder to keep functions under 50 lines) + `.module.css`, `src/data/store.tsx`, `src/data/storage.ts`, `src/data/backup.ts`; Test `SettingsScreen.test.tsx`, `store.test.tsx`, `storage.test.ts`, `backup.test.ts`.

**Interfaces — Produces:**
- Settings cards: **מראה** (segmented בהיר / כהה / אוטומטי + one-line explanation), **צבע** (five swatches with `aria-label` names + `<input type="color">` for a custom colour), **תנועה** (מלאה / רגועה / כבויה + "חוסכות סוללה"); each choice dispatches `setPreferences` and applies immediately.
- `store.tsx`: context value gains `saveFailed: boolean` (set when `saveAppData` returns false, cleared on the next successful save).
- `storage.ts`: `loadAppData` keeps the **newest** unreadable blob in `CORRUPT_KEY` (overwrites an older one); new `readCorruptBlob(storage?: Storage): string | null` and `clearCorruptBlob(storage?: Storage): void`.
- `backup.ts`: `triggerDownload` revokes the blob URL after 30 000 ms (not 0); new `shareOrDownload(filename: string, text: string): Promise<void>` that uses `navigator.share({ files: [...] })` when `navigator.canShare?.({ files })` is true and otherwise `triggerDownload`; Settings export uses it by default (prop `download` stays injectable for tests).
- `StorageHealthNotice`: `role="alert"` Hebrew warning when `saveFailed` ("השמירה נכשלה. ייצא גיבוי עכשיו"); when `readCorruptBlob()` is non-null, a notice with a button "הורד את הנתונים שלא נקראו" that downloads the blob and an option to dismiss it (`clearCorruptBlob`).
- Import success/failure and export call `begin()` from `useActivity` so the dock orb works during them.

- [ ] **Step 1: Explain (Hebrew):** why saving can fail on a phone (full or blocked storage) and why a rescue copy matters.
- [ ] **Step 2: Write failing tests:** choosing "כהה" sets `data-theme="dark"` on the root and the saved blob's `preferences.mode`; choosing a swatch updates `--p1`; picking custom colour `#ff00aa` makes palette `custom`; "כבויה" stops the orb clock (no frame requested) — Review Focus 2; with a Storage whose `setItem` throws, toggling an assignment shows the failed-save alert and Settings import does not claim success without it (Review Focus 5); storage holding an old `CORRUPT_KEY` value and a new garbage `STORAGE_KEY` ends with the **new** garbage in `CORRUPT_KEY`; Settings shows the rescue button when a corrupt blob exists and clicking it calls the injected download with that text; `triggerDownload` does not revoke before 30 s (fake timers); `shareOrDownload` calls `navigator.share` when `canShare` is true and `download` otherwise.
- [ ] **Step 3–4:** run (FAIL), implement and split the Settings component into the cards listed.
- [ ] **Step 5: Run** tests, lint, tsc; **verify visually** (both themes): the three new cards, changing mode/colour/motion applies instantly.
- [ ] **Step 6: Commit** `feat(settings): add appearance, colour and motion settings and storage health notices`

---

### Task 8: Verification and documentation

**Files:** Modify `docs/ARCHITECTURE.md` (new folders `ui/orb`, `OrbDock`, `OrbBackdrop`, `Reveal`, hooks, theme/preferences in the "change X → file Y" table, new "מראה" section), `docs/DESIGN.md` (mark the phase-1 look as superseded; document tokens, glass, orb rules, motion constants), `docs/PRD.md` (appearance settings), `.superpowers` ledger not needed.

- [ ] **Step 1:** `npm test && npm run lint && npx tsc -b && npm run build` — Expected: all green; report test count.
- [ ] **Step 2: Performance:** serve `npm run build && npm run preview`, run a Chrome performance trace (chrome-devtools MCP) for 10 seconds on Today in dark theme with motion `full`; Expected: no long tasks from the orb, frame cost under ~4 ms; with motion `off` no animation frames; report the numbers. If the budget is missed, lower the particle counts in `ThinkingOrb.tsx` and re-measure.
- [ ] **Step 3: Quality:** Lighthouse mobile (Accessibility and Best Practices) on the built app in both themes — Expected: 100 / 100 (report what differs).
- [ ] **Step 4:** offline check as in phase 1 (service worker active, app loads with the preview server stopped).
- [ ] **Step 5:** update the docs listed above; `git add -A && git commit -m "docs: document the redesign"`.
- [ ] **Step 6 (needs the user):** ask for the real timetable and GitHub hosting choice; test on the real iPhone (install, light/dark, the status bar in light mode, tap hover, export). Not automated.

---

## Self-review notes

- Spec coverage: preferences/schema v2 (T1), theme/palette/auto (T2), orb engine/clock/battery (T3), activity/dock/backdrop/nav sweep with the "only the dock reacts", 450ms and 600ms rules (T4), build-from-zero transitions and motion preference (T5), glass look, light-theme legibility, review Important 4–8 (T6), settings cards and review Important 1–3 (T7), performance/Lighthouse/docs (T8). Out of scope as in the spec: Thinking Orbs library, WebGL, sky/aurora backgrounds, icon fonts.
- Types used across tasks match: `Mode`, `PaletteId`, `Motion`, `Preferences`, `DEFAULT_PREFERENCES`, `sanitizePreferences`, `resolveTheme`, `paletteColors`, `useAppearance`, `ORB_TIMING`, `subscribeOrbClock`, `setClockMotion`, `ThinkingOrb`, `useActivity`, `Reveal`, `useCountUp`.
- Calls made in this plan: new branch `feat/redesign` from `feat/phase1`; the `renderScreen` test helper uses motion `off` preferences so existing screen tests stay deterministic; Settings is split into small card components; timing constants in `orbTiming.ts`.
