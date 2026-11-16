import { describe, expect, it } from 'vitest'
import { isOverdue, sortAssignments } from './assignments'
import { d } from './fixtures'
import type { Assignment } from './types'

const task = (id: string, due: string, done = false): Assignment => ({
  id,
  courseId: 'ds',
  title: id,
  due,
  done,
  source: 'manual',
})

describe('isOverdue', () => {
  const now = d(2026, 11, 16, 9, 0)

  it('is true for an open assignment whose due time has passed', () => {
    expect(isOverdue(task('a', '2026-11-15T23:59:00'), now)).toBe(true)
  })

  it('is false for a done assignment, even if its due time has passed', () => {
    expect(isOverdue(task('a', '2026-11-15T23:59:00', true), now)).toBe(false)
  })

  it('is false for an open assignment due in the future', () => {
    expect(isOverdue(task('a', '2026-11-16T23:59:00'), now)).toBe(false)
  })
})

describe('sortAssignments', () => {
  const list = [
    task('later', '2026-11-30T23:59:00'),
    task('done-late', '2026-11-20T23:59:00', true),
    task('overdue', '2026-11-15T23:59:00'),
    task('done-early', '2026-11-10T23:59:00', true),
    task('soon', '2026-11-17T23:59:00'),
  ]

  it('puts open assignments first by due date (overdue first), then done ones by due date', () => {
    expect(sortAssignments(list).map((a) => a.id)).toEqual([
      'overdue',
      'soon',
      'later',
      'done-early',
      'done-late',
    ])
  })

  it('does not mutate the input array', () => {
    const before = list.map((a) => a.id)
    const sorted = sortAssignments(list)
    expect(list.map((a) => a.id)).toEqual(before)
    expect(sorted).not.toBe(list)
  })
})
