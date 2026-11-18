# Push Reminders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The installed UniDash PWA sends the user one push notification a day (default 18:00 local) listing open assignments due within the next 4 days, with assignment titles encrypted on the device so the server never sees them.

**Architecture:** The app uploads (debounced, on change and on open) every open future assignment as `{id, dueUtc, titleCipher, iv}` plus its push subscription, time zone and chosen hour to the same Cloudflare Worker that serves the site (`/api/*`). A cron (every 5 minutes) finds devices whose local hour matches and who have not been notified today, picks items due within the window, and sends ONE Web Push (VAPID, aes128gcm) whose payload is the ciphertext list; the service worker decrypts with a non-extractable AES-GCM key kept in IndexedDB and shows the digest.

**Tech Stack:** TypeScript, Vitest (jsdom, TZ Asia/Jerusalem), WebCrypto only (no new runtime deps), Cloudflare Workers + D1 + Cron, `@cloudflare/workers-types` (dev), vite-plugin-pwa `injectManifest`.

**Spec:** `docs/superpowers/specs/2026-11-18-push-reminders-design.md`

## Global Constraints

- Hebrew UI text, RTL; code, comments, commit messages in English. Every reply to the user in Hebrew starting with "המשתמש".
- Free services only. No new runtime dependencies (WebCrypto instead of a push library).
- Layers: `domain` imports nothing from upper layers; `worker/` may import `src/domain` only.
- Assignment titles NEVER reach the server in clear text, logs or DB. Max ONE push per device per local day. Never notify for a done/deleted assignment.
- Window: item is included when its local due date is at most `REMINDER_DAYS_BEFORE = 4` calendar days after the device's local today and its due time is still in the future. Default hour `DEFAULT_REMINDER_HOUR = 18`.
- NEVER run `wrangler pages ...` or wrangler auto-config; `wrangler.jsonc` is edited by hand. No deploy, `d1 create`, `secret put` or push to GitHub without the user saying yes in chat. VAPID private key is pasted by the user into his own terminal, never into chat or git.
- No CSP change needed (API is same origin). Keep `public/_headers` intact.
- TDD: failing test first, watch it fail, minimal code, then full `npx vitest run`, `npx tsc -b`, `npx oxlint`. Commit after each task.

## Review Focus

- Device in another time zone / DST day: hour match and "today" must use the device's IANA zone, not the server's.
- Cron runs twice in the same hour (every 5 minutes): must send once (`last_sent_date`), even if two invocations overlap.
- Push service returns 404/410: device and its reminders are deleted, no retry loop.
- Payload above 4 KB: cap items (12) and report `hidden` count instead of failing.
- Lost encryption key / decrypt failure: notification still shows with generic text, never throws inside the service worker.
- `/api/sync` abuse: oversized body, thousands of reminders, endpoint host not in the push-service allow-list, wrong device secret.

---

### Task 1: Pure reminder logic

**Files:**
- Create: `src/domain/reminders.ts`, `src/domain/reminders.test.ts`

**Interfaces:**
- Produces:
  - `REMINDER_DAYS_BEFORE = 4`, `DEFAULT_REMINDER_HOUR = 18`, `MAX_DIGEST_ITEMS = 12`
  - `localDateAndHour(ms: number, timeZone: string): { date: string; hour: number }` (date `YYYY-MM-DD`)
  - `isReminderHour(nowMs: number, timeZone: string, hour: number): boolean`
  - `isInWindow(dueMs: number, nowMs: number, timeZone: string): boolean`
  - `pickDigest<T extends { dueUtc: number }>(items: readonly T[], nowMs: number, timeZone: string): { shown: T[]; hidden: number }` (sorted by due, at most `MAX_DIGEST_ITEMS`)
  - `uploadableReminders(assignments: readonly Assignment[], nowMs: number): { id: string; dueUtc: number; title: string }[]` (open, future, `new Date(due).getTime()`, at most 200 earliest)
  - `digestText(entries: { title?: string; dueUtc: number }[], hidden: number, nowMs: number, timeZone: string): { title: string; body: string }`

- [ ] **Step 1: Write failing tests** (`reminders.test.ts`): `isInWindow` true for due 2026-11-26 23:59 vs now 2026-11-22 18:00 (4 days), false for 11-27 (5 days), false when already past; DST day 2026-10-25 still resolves the right local date; `isReminderHour` true at 18:00:30 Jerusalem and false at 17:59 and at 19:00; same instant is hour 11 in `America/New_York`; `pickDigest` sorts, drops out-of-window, caps at 12 with `hidden` count; `uploadableReminders` skips done and past; `digestText` for 1 item with title -> body `תרגיל 2 — מחר 23:59`, without title -> generic line `יש לך הגשות בקרוב`, title line `UniDash: 2 הגשות בימים הקרובים` (singular `UniDash: הגשה בימים הקרובים`), `ועוד 3` appended when hidden > 0, relative day words `היום`, `מחר`, `בעוד N ימים`.
- [ ] **Step 2: Run** `npx vitest run src/domain/reminders.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the signatures above in `src/domain/reminders.ts` using `Intl.DateTimeFormat('en-CA', { timeZone, hour12: false, ... }).formatToParts` for local parts; day difference via `Date.UTC` of the two local dates.
- [ ] **Step 4: Run** the same command — Expected: PASS; then full `npx vitest run` green.
- [ ] **Step 5: Commit** `feat: pure reminder window and digest logic`

### Task 2: Title encryption on the device

**Files:**
- Create: `src/data/reminderCrypto.ts`, `src/data/reminderCrypto.test.ts`

**Interfaces:**
- Consumes: none.
- Produces:
  - `generateTitleKey(): Promise<CryptoKey>` (AES-GCM 256, `extractable: false`, usages encrypt/decrypt)
  - `encryptTitle(key: CryptoKey, title: string): Promise<{ cipher: string; iv: string }>` (base64url)
  - `decryptTitle(key: CryptoKey, cipher: string, iv: string): Promise<string | undefined>` (undefined on any failure)
  - `interface KeyStore { load(): Promise<CryptoKey | undefined>; save(key: CryptoKey): Promise<void> }`
  - `idbKeyStore(): KeyStore` (IndexedDB `unidash-reminders` / store `keys` / id `title-key`)
  - `getOrCreateKey(store: KeyStore): Promise<CryptoKey>`

- [ ] **Step 1: Write failing tests:** round trip of a Hebrew title; two encryptions of the same title differ (random iv); wrong key returns `undefined`; corrupted cipher returns `undefined`; `generateTitleKey().extractable` is false and `crypto.subtle.exportKey` rejects; `getOrCreateKey` creates once and reuses (in-memory `KeyStore` fake).
- [ ] **Step 2: Run** `npx vitest run src/data/reminderCrypto.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** with `crypto.subtle`; `idbKeyStore` is a thin wrapper (not unit-tested; covered on the phone).
- [ ] **Step 4: Run** tests — Expected: PASS; full suite green.
- [ ] **Step 5: Commit** `feat: device-side title encryption for reminders`

### Task 3: Web Push sending (VAPID + aes128gcm)

**Files:**
- Create: `worker/webpush.ts`, `worker/webpush.test.ts`

**Interfaces:**
- Produces:
  - `interface PushSubscriptionInput { endpoint: string; p256dh: string; auth: string }` (base64url)
  - `encryptPayload(payload: Uint8Array, sub: PushSubscriptionInput, options?: { salt?: Uint8Array; ephemeral?: CryptoKeyPair }): Promise<Uint8Array>` (RFC 8291 aes128gcm body incl. header)
  - `vapidAuthorization(endpoint: string, subject: string, publicKey: string, privateKey: string, nowSeconds: number): Promise<string>` (`vapid t=<jwt>, k=<publicKey>`; JWT ES256, `exp` = now + 12 h, `aud` = endpoint origin)
  - `sendPush(sub, payload: Uint8Array, vapid: { subject: string; publicKey: string; privateKey: string }, fetchImpl: typeof fetch, nowSeconds: number): Promise<'ok' | 'gone' | 'retry'>` (201/200 → ok; 404/410 → gone; anything else → retry; headers `Content-Encoding: aes128gcm`, `TTL: 43200`, `Urgency: normal`)
  - `isAllowedPushEndpoint(endpoint: string): boolean` (https and host `web.push.apple.com`, `*.push.apple.com`, `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.notify.windows.com`)

- [ ] **Step 1: Write failing tests:** `encryptPayload` reproduces the RFC 8291 Appendix A example (use the RFC's fixed salt, ephemeral key, subscriber keys, auth secret and expected body; if the vector cannot be wired, instead decrypt the output with the subscriber private key inside the test and compare plaintext); payload over 4078 bytes throws; `vapidAuthorization` JWT header/claims decode correctly and its signature verifies with the public key; `sendPush` maps 201→ok, 410→gone, 500→retry and sends the right headers (fetch spy); `isAllowedPushEndpoint` accepts the hosts above, rejects `http://`, `https://evil.example`, `https://web.push.apple.com.evil.example`, and `https://localhost`.
- [ ] **Step 2: Run** `npx vitest run worker/webpush.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** with WebCrypto only (ECDH P-256, HKDF-SHA256, AES-128-GCM, ECDSA P-256 SHA-256 with raw-to-JWK import of the VAPID keys). Add `worker/**` to the vitest `include` if needed.
- [ ] **Step 4: Run** tests — Expected: PASS; full suite green.
- [ ] **Step 5: Commit** `feat: Web Push encryption and VAPID signing for the worker`

### Task 4: Worker API, storage interface and cron

**Files:**
- Create: `worker/schema.sql`, `worker/types.ts`, `worker/repository.ts`, `worker/api.ts`, `worker/cron.ts`, `worker/index.ts`, `worker/api.test.ts`, `worker/cron.test.ts`, `worker/tsconfig.json`
- Modify: `package.json` (devDependency `@cloudflare/workers-types`), root `tsconfig.json` (add reference), `wrangler.jsonc`

**Interfaces:**
- Consumes: Task 1 (`isReminderHour`, `isInWindow`, `pickDigest`, `localDateAndHour`), Task 3 (`sendPush`, `isAllowedPushEndpoint`).
- Produces:
  - `interface Repository { upsertDevice(device: DeviceRow): Promise<void>; replaceReminders(deviceId: string, reminders: ReminderRow[]): Promise<void>; findDevice(deviceId: string): Promise<DeviceRow | undefined>; deleteDevice(deviceId: string): Promise<void>; dueDevices(limit: number): Promise<DeviceRow[]>; remindersFor(deviceId: string): Promise<ReminderRow[]>; markSent(deviceId: string, localDate: string): Promise<void> }` plus `d1Repository(db: D1Database): Repository` and an in-memory `memoryRepository()` used by tests
  - `handleApi(request: Request, repo: Repository, now: number): Promise<Response>` for `POST /api/sync` and `DELETE /api/device`
  - `runCron(repo: Repository, env: { vapidSubject; vapidPublicKey; vapidPrivateKey }, fetchImpl: typeof fetch, now: number, batch?: number): Promise<{ sent: number; removed: number; skipped: number }>` (default `batch = 15`)
  - Body of `POST /api/sync`: `{ deviceId: string(32+ hex); secret: string(32+ chars); subscription: {endpoint,p256dh,auth}; timeZone: string; hour: 0..23; reminders: {id: string; dueUtc: number; cipher: string; iv: string}[] }`; device secret stored as SHA-256 hash; first sync creates the device, later syncs must present the same secret (401 otherwise).
  - Push payload JSON: `{ v: 1, items: [{ d: dueUtc, c: cipher, i: iv }], hidden: number }`.

- [ ] **Step 1: Write failing tests (`api.test.ts`):** valid sync stores device and reminders; second sync replaces them; wrong secret → 401 and nothing changes; body over 64 KB → 413; more than 200 reminders → 400; endpoint not allow-listed → 400; invalid time zone (`Intl` throws) → 400; hour 24 → 400; `DELETE /api/device` with right secret removes device and reminders; unknown route → 404; non-JSON → 400; per-device rate limit: 31st sync within one hour → 429.
- [ ] **Step 2: Write failing tests (`cron.test.ts`):** device at its hour with a reminder due in 2 days gets exactly one push and `markSent`; second `runCron` in the same local day sends nothing; device in another zone whose hour has not arrived is skipped; no in-window reminders → no push and no `markSent`; push `gone` → device deleted; push `retry` → not marked sent; batch limit respected (20 due devices, batch 15 → 15 sent); payload never contains a plaintext title (assert on the pushed bytes' decrypted JSON keys: only `v`, `items` (`d`, `c`, `i`), `hidden`).
- [ ] **Step 3: Run** `npx vitest run worker` — Expected: FAIL.
- [ ] **Step 4: Implement** the handlers with the signatures above; `worker/index.ts` exports `{ fetch, scheduled }`: `/api/*` → `handleApi`, everything else → `env.ASSETS.fetch(request)`; `scheduled` → `runCron(...)`. `schema.sql`: tables `devices(id TEXT PRIMARY KEY, endpoint, p256dh, auth, time_zone, hour INTEGER, secret_hash, last_sent_date TEXT, sync_window_start INTEGER, sync_count INTEGER, updated_at INTEGER)` and `reminders(device_id, id, due_utc INTEGER, cipher, iv, PRIMARY KEY(device_id, id))`, index on `devices(hour)`. `wrangler.jsonc`: add `main: "worker/index.ts"`, `assets.binding: "ASSETS"` with `run_worker_first: ["/api/*"]`, `triggers.crons: ["*/5 * * * *"]`, `vars.VAPID_PUBLIC_KEY`, `vars.VAPID_SUBJECT`, and the `d1_databases` entry (left out until the user approves `wrangler d1 create`).
- [ ] **Step 5: Run** `npx vitest run`, `npx tsc -b` (including `worker/tsconfig.json`), `npx oxlint` — Expected: all green.
- [ ] **Step 6: Commit** `feat: reminders worker (sync API, D1 repository, cron sender)`

### Task 5: App side — sync, service worker push, settings card

**Files:**
- Create: `src/data/pushSync.ts`, `src/data/pushSync.test.ts`, `src/sw.ts`, `src/sw.test.ts`, `src/features/settings/ReminderCard.tsx`, `src/features/settings/ReminderCard.test.tsx`
- Modify: `vite.config.ts` (switch VitePWA to `strategies: 'injectManifest'`, `srcDir: 'src'`, `filename: 'sw.ts'`, keep manifest and `registerType: 'autoUpdate'`), `src/features/settings/SettingsScreen.tsx` (render `<ReminderCard revealIndex={…} />` before `IcsImportCard`), `tsconfig.app.json` (WebWorker lib for `sw.ts` via a separate `tsconfig.sw.json` if needed)

**Interfaces:**
- Consumes: Tasks 1–2; Task 4 request body shape.
- Produces:
  - `interface ReminderSettings { enabled: boolean; hour: number; deviceId: string; secret: string }` stored in localStorage key `unidash.reminders` (not in `AppData`; no schema bump)
  - `loadReminderSettings(storage?: Storage): ReminderSettings` / `saveReminderSettings(settings, storage?)`
  - `buildSyncBody(settings, subscription: PushSubscriptionJSON, assignments, key: CryptoKey, nowMs: number, timeZone: string): Promise<SyncBody>`
  - `enableReminders(deps): Promise<'enabled' | 'denied' | 'unsupported'>` (permission request → `pushManager.subscribe` with the public VAPID key → first sync) and `disableReminders(deps): Promise<void>` (unsubscribe + `DELETE /api/device`), `syncReminders(deps): Promise<void>` (no-op when disabled; debounced 2 s by the caller)
  - `handlePush(event data: unknown, key: CryptoKey | undefined, nowMs: number, timeZone: string): Promise<{ title: string; body: string }>` in `src/sw.ts` helpers (exported for tests); the SW `push` listener always calls `showNotification` (iOS requires it), `notificationclick` focuses/opens the Tasks screen.

- [ ] **Step 1: Write failing tests:** `buildSyncBody` encrypts titles (no title substring appears in `JSON.stringify(body)`), skips done assignments, includes `timeZone` and `hour`; `enableReminders` returns `denied` when permission is denied and `unsupported` when `PushManager`/`Notification` is missing, and never calls the network in either case; `syncReminders` does nothing when disabled; `handlePush` with a valid key returns the decrypted digest text, with `undefined` key or corrupted cipher returns the generic text and does not throw; `ReminderCard` shows an enable button when off, a status line plus hour select and a disable button when on, shows the install hint (`כדי לקבל התראות צריך להתקין את האפליקציה למסך הבית`) when unsupported, and the hour select saves the choice.
- [ ] **Step 2: Run** `npx vitest run src/data/pushSync.test.ts src/sw.test.ts src/features/settings/ReminderCard.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** as specified; wire `syncReminders` to run (debounced) when `AppData.assignments` changes and on app start, via a small hook in `app/Shell.tsx` or `data/store.tsx`; Hebrew copy kept short; permission is requested only from the button's click handler.
- [ ] **Step 4: Run** full `npx vitest run`, `npx tsc -b`, `npx oxlint`, `npm run build` — Expected: green; `dist/sw.js` exists and still precaches the app (`precache N entries` in build output).
- [ ] **Step 5: Commit** `feat: reminder settings, encrypted sync and push handling in the service worker`

### Task 6: Docs, security pass and release steps

**Files:**
- Modify: `docs/ARCHITECTURE.md` (new section 13: reminders, what the server sees, limits, how to deploy), `public/_headers` only if a check shows a need (expected: no change)
- Create: `scripts/generate-vapid.mjs` (prints a VAPID public/private pair; nothing is written to disk)

- [ ] **Step 1: Self-review against Review Focus and the security checklist** (input validation, SSRF allow-list, secret hashing, no plaintext titles anywhere, rate limiting, no secrets in git); run the `security-review` skill on `worker/` and `src/data/pushSync.ts`; fix CRITICAL/HIGH findings test-first.
- [ ] **Step 2: Update docs** and the project memory (`project-unidash-status.md`) with the deploy sequence below.
- [ ] **Step 3: Commit** `docs: reminders architecture and release steps`
- [ ] **Step 4: Ask the user for approval, then (each step only on a yes):** (a) `npx wrangler d1 create unidash` and put the returned id in `wrangler.jsonc`; (b) `npx wrangler d1 execute unidash --remote --file worker/schema.sql`; (c) `node scripts/generate-vapid.mjs`, public key into `wrangler.jsonc` vars, private key pasted by the user into `npx wrangler secret put VAPID_PRIVATE_KEY` in his own terminal; (d) `npm run build` then `npx wrangler deploy`; (e) on the iPhone: restart the app, Settings → turn on reminders, allow notifications, then temporarily set the hour to the next full hour to see the first notification.
