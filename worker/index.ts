// The one Cloudflare Worker behind <your-worker>.workers.dev:
//   - requests to /api/* go to the reminders API (api.ts),
//   - everything else is the app itself, served from the built files (the ASSETS binding),
//   - the cron trigger (every minute) sends the daily notifications (cron.ts).
import { handleAdmin } from './admin'
import { MAX_API_REQUESTS_PER_HOUR, clientKeyFor, handleApi, rateLimited } from './api'
import { calendarKeyFrom, handleCalendar, runCalendarCheck } from './calendar'
import { isCleanupTime, runAnnouncements, runCleanup, runCron } from './cron'
import { d1Repository, ensureCalendarTable, type Repository } from './repository'
import type { Env } from './types'

interface ScheduleContext {
  waitUntil(promise: Promise<unknown>): void
}

function serverError(): Response {
  return new Response(JSON.stringify({ error: 'Server error' }), {
    status: 500,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}

/** Counts this request against the client's hourly allowance. If the counter itself breaks, the request goes through (and is logged). */
async function withinAllowance(repo: Repository, client: string, now: number): Promise<boolean> {
  try {
    return await repo.hitRateLimit(`api:${client}`, now, 60 * 60 * 1000, MAX_API_REQUESTS_PER_HOUR)
  } catch (error) {
    console.error('Rate limiter failed:', error instanceof Error ? error.message : 'unknown error')
    return true
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    try {
      await ensureCalendarTable(env.DB)
      const repo = d1Repository(env.DB)
      const now = Date.now()
      const client = await clientKeyFor(request, now, env.RATE_LIMIT_SALT)
      if (!(await withinAllowance(repo, client, now))) return rateLimited()
      if (new URL(request.url).pathname.startsWith('/api/admin')) {
        const vapid = { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY }
        return await handleAdmin(request, repo, now, client, { adminKeyHash: env.ADMIN_KEY_HASH, vapid, fetchImpl: fetch })
      }
      if (new URL(request.url).pathname.startsWith('/api/calendar/')) {
        return await handleCalendar(request, repo, now, client, { calendarKey: await calendarKeyFrom(env.VAPID_PRIVATE_KEY), fetchImpl: (input, init) => fetch(input, init) })
      }
      return await handleApi(request, repo, now, client)
    } catch (error) {
      // The details go to the server log only (never the request body, which holds the device secret).
      console.error('Reminders API failed:', error instanceof Error ? error.message : 'unknown error')
      return serverError()
    }
  },

  async scheduled(_event: unknown, env: Env, context: ScheduleContext): Promise<void> {
    if (!env.VAPID_PRIVATE_KEY || !env.VAPID_PUBLIC_KEY) {
      console.error('Reminders cron skipped: the VAPID keys are not configured')
      return
    }
    const vapid = { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY }
    const repo = d1Repository(env.DB)
    const now = Date.now()
    context.waitUntil(
      (async () => {
        await ensureCalendarTable(env.DB)
        if (isCleanupTime(now)) {
          const removed = await runCleanup(repo, now)
          if (removed > 0) console.info('Reminders cleanup removed phones:', removed)
        }
        await repo.setMeta('cron_last_run', String(now))
        const result = await runCron(repo, vapid, fetch, now)
        if (result.sent + result.removed + result.retried > 0) console.info('Reminders cron:', JSON.stringify(result))
        else {
          const announced = await runAnnouncements(repo, vapid, fetch, now)
          if (announced.sent + announced.removed + announced.retried > 0) console.info('Announcements:', JSON.stringify(announced))
          // One calendar per run, and only in a quiet minute: the free plan gives each run little processor time.
          else {
            const calendarKey = await calendarKeyFrom(env.VAPID_PRIVATE_KEY)
            const outcome = calendarKey ? await runCalendarCheck(repo, calendarKey, vapid, fetch, now) : 'idle'
            if (outcome === 'sent' || outcome === 'failed') console.info('Calendar check:', outcome)
          }
        }
      })().catch((error: unknown) => console.error('Reminders cron failed:', error instanceof Error ? error.message : 'unknown error')),
    )
  },
}
