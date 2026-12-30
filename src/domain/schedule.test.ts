import { describe, expect, it } from 'vitest'
import { d, MEETINGS, SCHEDULE } from './fixtures'
import { meetingsForDate, nextClass, remainingDates } from './schedule'
import type { Break, ClassException, ExtraClass } from './types'

const ids = (list: { courseId: string }[]) => list.map((m) => m.courseId)

describe('meetingsForDate', () => {
  it('returns Monday 2026-11-16 meetings in time order', () => {
    expect(ids(meetingsForDate(SCHEDULE, d(2026, 11, 16)))).toEqual(['ds', 'la'])
  })

  it('sorts by start time even if the input is unsorted', () => {
    const reversed = { ...SCHEDULE, meetings: [...MEETINGS].reverse() }
    expect(ids(meetingsForDate(reversed, d(2026, 11, 16)))).toEqual(['ds', 'la'])
  })

  it('returns Wednesday 2026-11-18 meetings', () => {
    expect(ids(meetingsForDate(SCHEDULE, d(2026, 11, 18)))).toEqual(['os'])
  })

  it('returns nothing on Friday 2026-11-20 and Saturday 2026-11-21', () => {
    expect(meetingsForDate(SCHEDULE, d(2026, 11, 20))).toEqual([])
    expect(meetingsForDate(SCHEDULE, d(2026, 11, 21))).toEqual([])
  })

  it('includes the semester first and last day, and excludes days outside it', () => {
    const short = { ...SCHEDULE, semester: { start: '2026-11-16', end: '2026-11-30' } }
    expect(meetingsForDate(short, d(2026, 11, 16))).toHaveLength(2) // first day, Monday
    expect(meetingsForDate(short, d(2026, 11, 30))).toHaveLength(2) // last day, Monday
    expect(meetingsForDate(short, d(2026, 12, 7))).toEqual([]) // Monday after the end
    expect(meetingsForDate(SCHEDULE, d(2026, 10, 19))).toEqual([]) // Monday before the start
  })
})

describe('nextClass', () => {
  it('on Monday 08:00 returns DS at 09:00 the same day', () => {
    const next = nextClass(SCHEDULE, d(2026, 11, 16, 8, 0))
    expect(next?.meeting.courseId).toBe('ds')
    expect(next?.startsAt).toEqual(d(2026, 11, 16, 9, 0))
  })

  it('while DS is in progress (Monday 10:00) returns LA at 12:00', () => {
    const next = nextClass(SCHEDULE, d(2026, 11, 16, 10, 0))
    expect(next?.meeting.courseId).toBe('la')
    expect(next?.startsAt).toEqual(d(2026, 11, 16, 12, 0))
  })

  it('exactly at 09:00 Monday the class has started, so LA is next', () => {
    expect(nextClass(SCHEDULE, d(2026, 11, 16, 9, 0))?.meeting.courseId).toBe('la')
  })

  it('on Monday 14:00 returns OS on Wednesday 2026-11-18 at 10:00', () => {
    const next = nextClass(SCHEDULE, d(2026, 11, 16, 14, 0))
    expect(next?.meeting.courseId).toBe('os')
    expect(next?.startsAt).toEqual(d(2026, 11, 18, 10, 0))
  })

  it('after the last class of the week returns Monday of next week', () => {
    const next = nextClass(SCHEDULE, d(2026, 11, 18, 12, 0))
    expect(next?.meeting.courseId).toBe('ds')
    expect(next?.startsAt).toEqual(d(2026, 11, 23, 9, 0))
  })

  it('on a Friday returns the next Monday class', () => {
    const next = nextClass(SCHEDULE, d(2026, 11, 20, 10, 0))
    expect(next?.startsAt).toEqual(d(2026, 11, 23, 9, 0))
  })

  it('before the semester starts returns the first class of the semester', () => {
    expect(nextClass(SCHEDULE, d(2026, 10, 20, 8, 0))?.startsAt).toEqual(d(2026, 10, 26, 9, 0))
    expect(nextClass(SCHEDULE, d(2026, 9, 1, 8, 0))?.startsAt).toEqual(d(2026, 10, 26, 9, 0))
  })

  it('returns null when no class is left before the semester ends', () => {
    // Semester ends Friday 2027-01-29; Monday 2027-02-01 is outside it.
    expect(nextClass(SCHEDULE, d(2027, 1, 28, 0, 0))).toBeNull()
  })

  it('returns null when there are no meetings at all', () => {
    expect(nextClass({ ...SCHEDULE, meetings: [] }, d(2026, 11, 16, 8, 0))).toBeNull()
  })
})

describe('one-time changes, makeup classes and breaks', () => {
  // Mondays 09:00 data structures and 12:00 algebra; Wednesday 10:00 operating systems. 2026-11-16 is a Monday.
  const cancelDs: ClassException = { courseId: 'ds', weekday: 1, start: '09:00', date: '2026-11-16', kind: 'cancelled' }
  const withExtras = (extra: { exceptions?: ClassException[]; extraClasses?: ExtraClass[]; breaks?: Break[] }) => ({ ...SCHEDULE, ...extra })

  it('a cancelled class is missing on that date only', () => {
    const timetable = withExtras({ exceptions: [cancelDs] })
    expect(ids(meetingsForDate(timetable, d(2026, 11, 16)))).toEqual(['la'])
    expect(ids(meetingsForDate(timetable, d(2026, 11, 23)))).toEqual(['ds', 'la'])
  })

  it('a class held somewhere else keeps its times but gets the new room and building (only the parts that were given)', () => {
    const roomOnly = withExtras({ exceptions: [{ ...cancelDs, kind: 'changed', room: '301' }] })
    const [first] = meetingsForDate(roomOnly, d(2026, 11, 16))
    expect(first).toMatchObject({ courseId: 'ds', start: '09:00', end: '11:00', room: '301', building: 'B' })
    const buildingOnly = withExtras({ exceptions: [{ ...cancelDs, kind: 'changed', building: 'C' }] })
    expect(meetingsForDate(buildingOnly, d(2026, 11, 16))[0]).toMatchObject({ room: '204', building: 'C' })
    expect(meetingsForDate(roomOnly, d(2026, 11, 23))[0]).toMatchObject({ room: '204', building: 'B' })
  })

  it('a break removes the regular classes on every day of it (both ends count) and they come back after', () => {
    const timetable = withExtras({ breaks: [{ from: '2026-11-16', to: '2026-11-23', label: 'חופשה' }] })
    expect(meetingsForDate(timetable, d(2026, 11, 16))).toEqual([])
    expect(meetingsForDate(timetable, d(2026, 11, 18))).toEqual([])
    expect(meetingsForDate(timetable, d(2026, 11, 23))).toEqual([])
    expect(ids(meetingsForDate(timetable, d(2026, 11, 30)))).toEqual(['ds', 'la'])
  })

  it('a makeup class appears on its date, in time order, even during a break or outside the semester', () => {
    const makeup: ExtraClass = { id: 'x1', courseId: 'os', date: '2026-11-16', start: '10:00', end: '11:00', room: '5' }
    const timetable = withExtras({ extraClasses: [makeup] })
    expect(ids(meetingsForDate(timetable, d(2026, 11, 16)))).toEqual(['ds', 'os', 'la'])
    expect(meetingsForDate(timetable, d(2026, 11, 16))[1]).toMatchObject({ weekday: 1, start: '10:00', end: '11:00', room: '5' })
    const inBreak = withExtras({ extraClasses: [makeup], breaks: [{ from: '2026-11-10', to: '2026-11-20', label: 'חופשה' }] })
    expect(ids(meetingsForDate(inBreak, d(2026, 11, 16)))).toEqual(['os'])
    const outside = withExtras({ extraClasses: [{ ...makeup, date: '2027-03-01' }] })
    expect(ids(meetingsForDate(outside, d(2027, 3, 1)))).toEqual(['os'])
  })

  it('nextClass skips a cancelled class, and finds a class after a break longer than a week', () => {
    const cancelled = withExtras({ exceptions: [cancelDs] })
    expect(nextClass(cancelled, d(2026, 11, 16, 8, 0))?.meeting.courseId).toBe('la')
    const longBreak = withExtras({ breaks: [{ from: '2026-11-16', to: '2026-11-29', label: 'חופשה ארוכה' }] })
    const next = nextClass(longBreak, d(2026, 11, 16, 8, 0))
    expect(next?.meeting.courseId).toBe('ds')
    expect(next?.startsAt).toEqual(d(2026, 11, 30, 9, 0))
  })

  it('nextClass returns a makeup class that comes before the next regular class', () => {
    const timetable = withExtras({ extraClasses: [{ id: 'x1', courseId: 'os', date: '2026-11-17', start: '08:00', end: '09:00' }] })
    expect(nextClass(timetable, d(2026, 11, 16, 15, 0))?.meeting.courseId).toBe('os')
  })

  it('nextClass is null when nothing is left in the semester', () => {
    expect(nextClass(SCHEDULE, d(2027, 2, 1, 8, 0))).toBeNull()
  })
})


describe('remainingDates', () => {
  const [ds] = MEETINGS // Mondays 09:00-11:00; the semester ends on Friday 2027-01-29

  it('lists the class days from today to the end of the semester', () => {
    expect(remainingDates(SCHEDULE, ds, d(2027, 1, 6))).toEqual(['2027-01-11', '2027-01-18', '2027-01-25'])
  })

  it('includes today until the class ends', () => {
    expect(remainingDates(SCHEDULE, ds, d(2027, 1, 18, 10, 59))).toEqual(['2027-01-18', '2027-01-25'])
    expect(remainingDates(SCHEDULE, ds, d(2027, 1, 18, 11, 0))).toEqual(['2027-01-25'])
  })

  it('skips breaks but keeps a cancelled date, so it can be changed again', () => {
    const breaks: Break[] = [{ from: '2027-01-10', to: '2027-01-12', label: 'חופשה' }]
    const exceptions: ClassException[] = [{ courseId: 'ds', weekday: 1, start: '09:00', date: '2027-01-18', kind: 'cancelled' }]
    expect(remainingDates({ ...SCHEDULE, breaks, exceptions }, ds, d(2027, 1, 6))).toEqual(['2027-01-18', '2027-01-25'])
  })

  it('starts at the semester start before it, and is empty after it', () => {
    expect(remainingDates(SCHEDULE, ds, d(2026, 9, 1))[0]).toBe('2026-10-26')
    expect(remainingDates(SCHEDULE, ds, d(2027, 3, 1))).toEqual([])
  })
})
