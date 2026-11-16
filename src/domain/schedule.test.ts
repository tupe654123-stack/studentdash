import { describe, expect, it } from 'vitest'
import { d, MEETINGS, SCHEDULE } from './fixtures'
import { meetingsForDate, nextClass } from './schedule'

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
