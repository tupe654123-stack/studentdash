import { describe, expect, it } from 'vitest'
import { d } from './fixtures'
import type { Assignment, Exam } from './types'
import { comingUp } from './upcoming'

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

describe('comingUp', () => {
  it('picks the exam when it comes before every open assignment', () => {
    const result = comingUp(
      { exams: [exam('2026-11-17')], assignments: [task('a', '2026-11-18T23:59:00')] },
      now,
    )
    expect(result[0]).toMatchObject({ kind: 'exam', exam: { id: 'e-2026-11-17' } })
  })

  it('picks the assignment when it comes before every exam', () => {
    const result = comingUp(
      { exams: [exam('2026-11-20')], assignments: [task('a', '2026-11-17T12:00:00')] },
      now,
    )
    expect(result[0]).toMatchObject({ kind: 'assignment', assignment: { id: 'a' } })
  })

  it('ignores done and overdue assignments', () => {
    const result = comingUp(
      {
        exams: [exam('2027-02-08')],
        assignments: [task('done', '2026-11-17T12:00:00', true), task('overdue', '2026-11-15T12:00:00')],
      },
      now,
    )
    expect(result[0]).toMatchObject({ kind: 'exam' })
  })

  it('counts an exam that is today', () => {
    const result = comingUp({ exams: [exam('2026-11-16', '15:00')], assignments: [] }, now)
    expect(result[0]).toMatchObject({ kind: 'exam' })
  })

  it('is empty when nothing qualifies', () => {
    expect(
      comingUp({ exams: [exam('2026-11-10')], assignments: [task('x', '2026-11-12T12:00:00')] }, now),
    ).toEqual([])
  })

  it('gives three at most, and keeps a place for the nearest exam', () => {
    const assignments = ['17', '18', '19', '20'].map((day) => task(day, `2026-11-${day}T12:00:00`))
    const result = comingUp({ exams: [exam('2027-02-08'), exam('2027-02-10')], assignments }, now)
    expect(result.map((item) => (item.kind === 'exam' ? item.exam.id : item.assignment.id))).toEqual(['17', '18', 'e-2027-02-08'])
  })

  it('keeps an assignment that was marked a moment ago', () => {
    const data = { exams: [], assignments: [task('a', '2026-11-17T12:00:00', true)] }
    expect(comingUp(data, now)).toEqual([])
    expect(comingUp(data, now, ['a'])).toHaveLength(1)
  })
})
