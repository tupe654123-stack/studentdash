import { describe, expect, it } from 'vitest'
import { d } from './fixtures'
import type { Assignment, Exam } from './types'
import { nearestUpcoming } from './upcoming'

const now = d(2026, 11, 16, 9, 0)

const exam = (date: string, start?: string): Exam => ({ id: `e-${date}`, courseId: 'ds', date, start })
const task = (id: string, due: string, done = false): Assignment => ({
  id,
  courseId: 'ds',
  title: id,
  due,
  done,
  source: 'manual',
})

describe('nearestUpcoming', () => {
  it('picks the exam when it comes before every open assignment', () => {
    const result = nearestUpcoming(
      { exams: [exam('2026-11-17')], assignments: [task('a', '2026-11-18T23:59:00')] },
      now,
    )
    expect(result).toMatchObject({ kind: 'exam', exam: { id: 'e-2026-11-17' } })
  })

  it('picks the assignment when it comes before every exam', () => {
    const result = nearestUpcoming(
      { exams: [exam('2026-11-20')], assignments: [task('a', '2026-11-17T12:00:00')] },
      now,
    )
    expect(result).toMatchObject({ kind: 'assignment', assignment: { id: 'a' } })
  })

  it('ignores done and overdue assignments', () => {
    const result = nearestUpcoming(
      {
        exams: [exam('2027-02-08')],
        assignments: [task('done', '2026-11-17T12:00:00', true), task('overdue', '2026-11-15T12:00:00')],
      },
      now,
    )
    expect(result).toMatchObject({ kind: 'exam' })
  })

  it('counts an exam that is today', () => {
    const result = nearestUpcoming({ exams: [exam('2026-11-16', '15:00')], assignments: [] }, now)
    expect(result).toMatchObject({ kind: 'exam' })
  })

  it('returns null when nothing qualifies', () => {
    expect(
      nearestUpcoming({ exams: [exam('2026-11-10')], assignments: [task('x', '2026-11-12T12:00:00')] }, now),
    ).toBeNull()
  })
})
