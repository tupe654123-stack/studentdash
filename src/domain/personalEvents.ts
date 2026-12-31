import { calendarDaysBetween, parseLocalDate } from './time'
import type { PersonalEvent } from './types'

/** Soonest first: by date, then by start time (events without a time come first on their day). */
function sortEvents(events: readonly PersonalEvent[]): PersonalEvent[] {
  return [...events].sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? '').localeCompare(b.start ?? ''))
}

const sameEvent = (a: PersonalEvent, b: PersonalEvent): boolean =>
  a.title === b.title && a.start === b.start && a.end === b.end && a.note === b.note

/**
 * The college calendar writes a week-long event as one event for each day. Here the same event on days in a row becomes one run
 * (a list of its days, in order), so it can be shown as one line. Everything else is a run of one day.
 */
export function eventRuns(events: readonly PersonalEvent[]): PersonalEvent[][] {
  const runs: PersonalEvent[][] = []
  for (const event of sortEvents(events)) {
    const run = runs.find((days) => {
      const last = days[days.length - 1]!
      return sameEvent(last, event) && calendarDaysBetween(parseLocalDate(last.date), parseLocalDate(event.date)) === 1
    })
    if (run) run.push(event)
    else runs.push([event])
  }
  return runs
}
