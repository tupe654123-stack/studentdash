// Pure time helpers. Nothing here reads the clock: callers pass `now` in.
// All dates and "HH:mm" strings are treated as LOCAL time (Israel time on the user's phone).

const MS_PER_DAY = 24 * 60 * 60 * 1000
const MS_PER_MINUTE = 60 * 1000

/** "2026-11-16" -> local midnight of that day. */
export function parseLocalDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** Puts an "HH:mm" time on the given day (local time). */
export function atTime(day: Date, hhmm: string): Date {
  const [hours, minutes] = hhmm.split(':').map(Number)
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes)
}

/** Local midnight of the same calendar day. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/**
 * Whole local calendar days from `from` to `to` (negative if `to` is earlier).
 * Counts calendar days, not 24-hour blocks, so daylight-saving changes
 * (a 23- or 25-hour day) can never shift a countdown by one.
 */
export function calendarDaysBetween(from: Date, to: Date): number {
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate())
  return Math.round((toUtc - fromUtc) / MS_PER_DAY)
}

/** Minutes remaining until `target`, rounded up, never below 0. */
export function minutesUntil(target: Date, now: Date): number {
  return Math.max(0, Math.ceil((target.getTime() - now.getTime()) / MS_PER_MINUTE))
}
