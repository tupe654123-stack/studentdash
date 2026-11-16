# StudentDash — Visual Redesign: Particle Orb, Glass, Light/Dark/Auto

Status: DRAFT, waiting for the user's approval. Nothing in `src/` changes until this is approved.
Date: 2026-11-16
Builds on: `2026-11-16-architecture-design.md` (layers, data layer) and phase 1 (13 tasks, on branch `feat/phase1`).
Reference prototype (throwaway, not shipped): `.superpowers/brainstorm/*/content/final-direction.html`. Open it to see exactly what is meant.

## 1. Intent and why

the user does not like the phase-1 look (bright rising sheet, flat colours, gold accent). He wants an app that feels modern and alive, like Apple's glass design: translucent surfaces, a calm living background, and a "thinking orb" that is always present, shows the app is working, and makes switching screens feel like everything builds itself from zero. The bottom pill navigation is the one thing he loves and it stays.

He chose, after comparing four directions: a **realistic particle-cloud orb** (a rotating 3D sphere of light points) sitting behind the content, plus a small copy of it centred above the navigation that reacts when the app is "working". He also wants the user to choose **light, dark, or automatic (follows the iPhone)**, and a colour that is not yellow (with a free colour choice).

## 2. Goals, non-goals, anti-goals

**Goals**
- Glass look in both light and dark, readable text everywhere (WCAG AA).
- One living orb system: big orb behind the content, small orb above the nav, one shared "working" state.
- "Build from zero" transitions when switching tabs (time counts up, exam days count up, rows appear one by one).
- Settings for mode (light / dark / auto), colour (5 presets + any colour), and motion (full / calm / off). Saved on the phone and included in backups.
- Battery-aware: motion settings, pause when the app is hidden, honour `prefers-reduced-motion`.
- Still modular: all new visual pieces in `ui/`, rules testable in `domain`/`data`, motion in `styles/motion/`.

**Non-goals**
- WebGL / Three.js, the Thinking Orbs library, sound, haptics, per-course colour editing UI, sky or aurora backgrounds (shown in prototypes, not chosen).
- Changing the data model of classes, exams or assignments.

**Anti-goals (failure even if it works)**
- Text hard to read over the orb or the glass.
- The phone gets warm / the battery drains because of the orb.
- The app looks like a generic glassmorphism template.
- Animations the user cannot find and edit later.

## 3. Constraints

- Layers and the import rule from the architecture spec stay (`.oxlintrc.json` enforces them).
- Free, no paid service; offline PWA must keep working; Hebrew RTL, logical CSS properties only.
- No new runtime dependency (canvas 2D + CSS only).
- Animate only `transform`/`opacity` in CSS (canvas drawing is the one exception, because it is one bitmap).
- iOS Safari 16.4+ (iOS 27 on the user's phone): `backdrop-filter`, `color-mix()`, `@property` available; every use has a safe fallback.

## 4. Approaches considered

**Orb rendering**

| | A. CSS-only "Siri" sphere | B. Canvas 2D particle sphere (chosen) | C. Thinking Orbs library | D. WebGL / Three.js |
|---|---|---|---|---|
| Look | Soft, cartoon-ish (the user: "too drawn") | Realistic, alive, what the user chose | Only sizes 20 and 64, nine fixed states, licence not stated on its page | Most realistic |
| Battery / size | Cheapest | Moderate, controllable | Unknown | Heaviest, large dependency |
| Editable by the user | Yes | Yes (plain functions) | No | Hard |

**Chosen: B.** C is out because of the unknown licence and fixed sizes; D because of weight; A because he disliked it.

**Layout**: orb behind the hero at moderate size (about 230px canvas, partly off-screen), small orb above the nav. (A large orb behind everything and a ring were rejected as "too big" / not wanted.)

## 5. Design

### 5.1 Preferences (data layer)

New stored object, part of the existing versioned blob:

```ts
interface Preferences {
  mode: 'light' | 'dark' | 'auto'          // default 'auto'
  palette: 'ocean' | 'sunset' | 'mint' | 'violet' | 'graphite' | 'custom'  // default 'ocean'
  customColor?: string                      // "#RRGGBB", only when palette === 'custom'
  motion: 'full' | 'calm' | 'off'           // default 'full'
}
```

- `AppData.schemaVersion` becomes **2**, with `preferences: Preferences`. `migrate()` gets its first real step: v1 → v2 adds the defaults. Old backups (v1) still import. `validate.ts` validates `preferences` (enum values, colour regex); unknown values fall back to defaults instead of rejecting the whole file.
- Reducer actions: `setPreferences(partial)`. Preferences are saved like any other change and are exported in backups. Importing a backup restores them.
- `SAMPLE_DATA` gets default preferences.

### 5.2 Theme and palette (tokens)

- `domain/theme.ts` (pure): `resolveTheme(mode, systemPrefersDark): 'light' | 'dark'`; `paletteColors(preferences): [p1, p2, p3]` (preset table; for `custom`, p1 = chosen colour, p2 = hue +42°, p3 = hue -38°, saturation/lightness as in the prototype's `hsl` helper).
- A small provider in `hooks/` (`useAppearance`) listens to `matchMedia('(prefers-color-scheme: dark)')`, sets `data-theme="light|dark"` and the CSS variables `--p1 --p2 --p3` on the root element, and updates `<meta name="theme-color">`.
- `styles/tokens.css` gets two value sets selected by `[data-theme]` (dark and light, values from the prototype: dark bg `#05060a`, light bg `#f2f0ed`, glass fills, hairline borders, nav fill, muted text, kicker colour via `color-mix` of `--p1`). The current `prefers-color-scheme` media block is replaced by the attribute. Gold `--color-accent` is removed; `--p1..p3` replace it.
- Default palette "ocean": `#5b8cff`, `#7a5cff`, `#22d3ee`. Other presets from the prototype (sunset, mint, violet, graphite).
- **Course colours stay data** (user-defined). The sample data's course colours change to cool tones so nothing yellow shows by default (`data/seed.example.json`).

### 5.3 The orb

`ui/orb/` (no dependency on `features/`):

- `orbMath.ts` (pure, unit-tested): `fibonacciSphere(n)`, `rotate`, `project`, `displacement(point, t, activity)`; all take time and activity as arguments (no clock inside).
- `paintOrb.ts`: `paintOrb(ctx, size, points, t, activity, colors, theme, dotScale)`. Dark theme: additive blending (`lighter`), glow; light theme: `source-over` with darkened colours (formula in the prototype). Reuses preallocated arrays (no per-frame allocation).
- `ThinkingOrb.tsx`: `<ThinkingOrb size="backdrop" | "dock" />` renders a `<canvas aria-hidden="true">`, registers with the shared clock.
- `orbClock.ts`: **one** `requestAnimationFrame` loop for all orbs; stops when `document.hidden`, when `motion === 'off'`, and when no orb is mounted. `calm` = half speed and 30 fps; `off` = a single still frame. Canvas pixel ratio capped at 2.
- Particle counts: 560 (backdrop), 150 (dock). `activity` (0..1) eases toward 1 while working (faster rotation, stronger displacement).
- **Only the dock orb reacts to the working state.** The backdrop orb keeps its calm idle motion at all times (the user's feedback on the demo).
- **The backdrop orb never sits under text.** It is smaller (about 190px canvas) and placed in the top-left corner area, clear of the clock digits (which are right-aligned in RTL and start about 130px from the left edge). Text is always painted above it. It is **faint and translucent**: opacity about 0.38 in the dark theme, 0.30 in the light theme, and about 0.22 on screens other than Today (the user: "weaker transparency behind"). These values are tokens (`--orb-backdrop-opacity`, `--orb-backdrop-opacity-away`). It never reacts to menu actions or the working state, so even a partial overlap cannot hide letters. Verified by screenshots on Today in both themes at 390×844 and 375×667.

### 5.4 Activity ("working") state

- `hooks/useActivity.tsx`: context with `begin(label)` / `end()` and the current `{ working: boolean, label: string }`. Screens and actions call it: a route change calls `begin(...)` for about **450 ms** (the demo's 900-1000 ms felt too long and too continuous); Settings import/export call it too (labels in Hebrew). The status chip is shown only when an activity lasts longer than about 600 ms, so quick tab changes just pulse the orb without text.
- Working-state speed: the dock orb's `activity` eases in fast (about 0.12 per frame), the border sweep around the pill takes about 1.2 s per turn (demo: 2.2 s), and the orb scale-up is quicker. Constants live in one named place (`ui/orb/orbTiming.ts`) so the user can tune them.
- `ui/OrbDock/`: the small orb centred exactly above the nav (flex centre, same centre as the pill), a glass status chip above it (`role="status"`, `aria-live="polite"`) and a soft glow under it.
- `ui/PillNav`: while `working`, a light sweep runs around the pill border (`conic-gradient` with `@property --ang`; if `@property` is unsupported the sweep is simply skipped).
- `ui/OrbBackdrop/`: the big orb behind the content. On Today it sits behind the hero; on other routes it moves slightly away and fades to about 50 % (CSS transform/opacity transition).

### 5.5 "Build from zero" transitions

- `ui/Reveal/`: `<Reveal index={n}>` wraps an element and plays the pop-in (translateY 28px, scale .94, blur 6px → 0) with a stagger of about 0.11 s × index, only when its route mounts (keyed by route), not on every re-render.
- `hooks/useCountUp(target, ms)`: ease-out counter (used for the Today time and minutes, and exam days). With `motion` `calm` the duration halves; with `off` it jumps to the final value.
- Motion CSS stays in `styles/motion/` with comments for the user (`rise.css` becomes `reveal.css`; `press.css` keeps transform-only feedback, hover effects guarded with `@media (hover: hover)`).
- `prefers-reduced-motion: reduce` behaves like `motion: 'off'` when the user did not choose explicitly.

### 5.6 Glass look

- Surfaces use tokens: fill, 1px border, inner top highlight, soft shadow, `backdrop-filter: blur(28px) saturate(170%)`.
- Fallbacks: `@supports not (backdrop-filter: blur(1px))` and `prefers-reduced-transparency: reduce` → nearly opaque fill.
- Background: two soft radial washes from `--p1`/`--p3` plus a static grain overlay (SVG data URI, 7 % overlay).
- Today: the rising bright sheet becomes a glass sheet. Courses cards: tinted glass gradient from the course colour. Rows: glass rows. Text colours via tokens; checked for AA contrast on glass over the orb in both themes.
- Gear icon: a real gear (replaces the sun-like icon the review flagged).
- **Navigation icons stay exactly as built in phase 1** (the hand-drawn outline SVG icons in `PillNav`). The inline demo used a different icon set and the user preferred the original, so no icon font is introduced anywhere.
- **Light-theme legibility rule:** no text may overlap other text or sit on a busy area. Text colours use tokens with AA contrast against the glass fill; glass rows get a more opaque fill in light mode; clock digits, titles and chips are always above every orb layer; the backdrop orb is clear of text (see 5.3). A screenshot check of every screen in the light theme at 390×844 and 375×667 is part of "done".

### 5.7 Settings

Three cards: **מראה** (segmented בהיר / כהה / אוטומטי with a one-line explanation), **צבע** (five swatches and a colour input), **תנועה** (מלאה / רגועה / כבויה, with "חוסכות סוללה"). Existing import/export cards stay below. Every change applies immediately and is saved.

### 5.8 Review findings folded in

The phase-1 final review's Important items are fixed in the same effort because they touch the same files (see the ledger): failed-save warning, preserving and exposing a corrupt blob, safer backup export, `SampleBadge` on every data screen with readable contrast, real gear icon, hero shows the date for classes a week or more away, `.press` only on tappable rows with hover guard, course cards no longer clipped when pressed.

### 5.9 Performance budget and testing

- Budget: at most two animating canvases; no allocation per frame; frame cost under about 4 ms on desktop Chrome; verified with a Chrome performance trace, then felt on the real iPhone.
- Unit tests: `orbMath` (sphere has n points on radius 1, rotation preserves length, displacement is 0 at activity 0 and bounded), `resolveTheme`, `paletteColors` (presets and custom), `migrate` v1→v2, `validate` preferences, reducer `setPreferences`, `useCountUp` (fake timers, `off` jumps), `orbClock` (starts/stops, hidden pauses), `Reveal` (no animation class when motion is `off`).
- Component tests: Settings changes the mode and the root `data-theme` / CSS variables update; `OrbDock` is centred (structure) and announces status text.
- Manual / visual: both themes at 390×844 and 375×667, Lighthouse accessibility, Chrome performance trace; real iPhone (install, light/dark, status bar, tap hover, export).

## 6. What is left to the builder

Exact easing numbers (take them from the prototype), particle count tuning after the performance trace, exact glass opacity values per theme after contrast checks, copy for status labels.

## 7. Risks and open items

1. **iOS status bar in light mode.** `black-translucent` gives light status-bar text; on the light theme that is unreadable. Options: switch to `default` (follows system) or draw a top scrim. Cannot be decided without the real phone.
2. **Battery.** The orb is the main cost; mitigated by calm/off, hidden-pause, small dock orb. Measure on the phone.
3. **Old iPhones and `backdrop-filter`.** Fallbacks exist; the user's iOS 27 phone is not an issue.
4. **Legibility over the orb on Today in dark mode** (clock digits overlap the cloud). If it hurts reading, move the cloud left/up or lower its opacity behind the digits.
5. **Real data and hosting** (GitHub account, hosting choice, real timetable) are still needed before an iPhone install test.

## 8. Calls Claude made (the user: please check)

1. Preferences live **inside the versioned data blob** (schema v2 + migration), not in a separate storage key. Reason: one backup, one migration path, and it exercises the migration system we built.
2. Default mode is `auto`, default palette `ocean`, default motion `full`.
3. A **motion** setting (full / calm / off) was added; it was not requested. Reason: battery.
4. Course colours in sample data become cool tones; the gold accent token is removed.
5. The orb is plain canvas 2D, not a library.
6. The phase-1 review fixes are done together with the redesign, not separately.
7. The prototype's four-screen content stays as the structure of the real screens (no new screens).
8. `rise.css` is renamed to `reveal.css` and `press.css` loses its non-transform transitions (also fixes the review's constraint finding).

## 9. Suggested build order (for the implementation plan)

1. Preferences: types, schema v2, migrate, validate, reducer, tests.
2. Theme and palette: `domain/theme.ts`, tokens for both themes, `useAppearance`, removal of the gold accent, sample data colours.
3. Orb engine: `orbMath`, `paintOrb`, `orbClock`, `ThinkingOrb`, tests.
4. Activity state, `OrbDock`, `OrbBackdrop`, nav sweep.
5. Reveal and count-up transitions on all screens.
6. Glass restyle of Today, Courses, Tasks, Exams and shared pieces; review UI fixes (sample badge, press, clipping, hero date, gear).
7. Settings: appearance, colour, motion; storage-health fixes (failed save, corrupt blob rescue, safer export).
8. Verification: both themes, Lighthouse, performance trace, docs (`ARCHITECTURE.md`, `DESIGN.md` updated or superseded).
