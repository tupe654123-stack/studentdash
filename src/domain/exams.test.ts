import { describe, expect, it } from 'vitest'
import { examDaysLeft, pastExams, upcomingExams } from './exams'
import { d } from './fixtures'
import type { Exam } from './types'

const exam = (id: string, date: string, extra: Partial<Exam> = {}): Exam => ({
  id,
  courseId: 'ds',
  date,
  ...extra,
})

describe('pastExams', () => {
  it('keeps only exams before today, the most recent first', () => {
    const exams = [exam('old', '2026-02-01'), exam('today', '2026-11-16'), exam('recent', '2026-11-15'), exam('next', '2027-02-01')]
    expect(pastExams(exams, d(2026, 11, 16, 20, 0)).map((e) => e.id)).toEqual(['recent', 'old'])
  })
})

describe('upcomingExams', () => {
  const now = d(2026, 11, 16, 20, 0)

  it('hides past exams, keeps one today, and sorts by date', () => {
    const exams = [
      exam('late', '2027-02-08'),
      exam('past', '2026-11-15'),
      exam('today', '2026-11-16'),
      exam('mid', '2027-02-01'),
    ]
    expect(upcomingExams(exams, now).map((e) => e.id)).toEqual(['today', 'mid', 'late'])
  })

  it('sorts two exams on the same day by start time, missing start first', () => {
    const exams = [
      exam('afternoon', '2027-02-01', { start: '14:00' }),
      exam('morning', '2027-02-01', { start: '09:00' }),
      exam('no-time', '2027-02-01'),
    ]
    expect(upcomingExams(exams, now).map((e) => e.id)).toEqual(['no-time', 'morning', 'afternoon'])
  })

  it('passes exams with missing optional fields or room "TBD" through unchanged', () => {
    const bare = exam('bare', '2027-02-01')
    const tbd = exam('tbd', '2027-02-02', { room: 'TBD', start: '09:00', moed: 'A' })
    expect(upcomingExams([bare, tbd], now)).toEqual([bare, tbd])
  })

  it('does not mutate the input array', () => {
    const exams = [exam('b', '2027-02-08'), exam('a', '2027-02-01')]
    upcomingExams(exams, now)
    expect(exams.map((e) => e.id)).toEqual(['b', 'a'])
  })
})

describe('examDaysLeft', () => {
  const now = d(2026, 11, 16, 20, 0)

  it('is 0 for an exam today and 1 for tomorrow', () => {
    expect(examDaysLeft(exam('x', '2026-11-16'), now)).toBe(0)
    expect(examDaysLeft(exam('x', '2026-11-17'), now)).toBe(1)
  })

  it('counts calendar days to 2027-02-08 as 84', () => {
    expect(examDaysLeft(exam('x', '2027-02-08'), now)).toBe(84)
  })
})
