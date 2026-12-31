import { describe, expect, it } from 'vitest'
import { SAMPLE_DATA } from '../../data/sampleData'
import type { IcsEvent } from '../../domain/icsImport'
import { MAX_USER_ITEMS } from '../../domain/limits'
import type { AppData } from '../../domain/types'
import { assignmentIdFor, buildRows, eventIdFor, groupRows, planCollegeImport, planImport } from './icsRows'

const NOW = new Date('2026-11-22T12:00:00')

function event(uid: string, summary: string): IcsEvent {
  return { uid, summary, date: '2026-12-01', start: '10:00', allDay: false, categories: [], repeats: false }
}

function dataWith(assignmentCount: number, eventCount: number): AppData {
  const data = structuredClone(SAMPLE_DATA)
  data.assignments = Array.from({ length: assignmentCount }, (_, index) => ({ ...SAMPLE_DATA.assignments[0], id: `x-${index}` }))
  data.personalEvents = Array.from({ length: eventCount }, (_, index) => ({ id: `p-${index}`, title: 'אירוע', date: '2026-12-01' }))
  return data
}

describe('planImport and the list limit', () => {
  it('adds new assignments only up to the limit, and counts the ones left out', () => {
    const data = dataWith(MAX_USER_ITEMS - 3, 0)
    const rows = buildRows(Array.from({ length: 10 }, (_, index) => event(`u${index}`, `הגשה ${index}`)), data, NOW)
    const plan = planImport(rows, data)
    expect(plan.added.assignments).toBe(3)
    expect(plan.skippedForLimit).toBe(7)
    expect(plan.actions.filter((action) => action.type === 'addAssignment')).toHaveLength(3)
  })

  it('adds new events only up to the limit', () => {
    const data = dataWith(0, MAX_USER_ITEMS - 2)
    const rows = buildRows(Array.from({ length: 5 }, (_, index) => event(`u${index}`, `פגישה ${index}`)), data, NOW)
    const plan = planImport(rows, data)
    expect(plan.added.events).toBe(2)
    expect(plan.skippedForLimit).toBe(3)
  })

  it('still updates items imported before when the list is full (updating never grows the list)', () => {
    const data = dataWith(MAX_USER_ITEMS, 0)
    data.assignments[0] = { ...data.assignments[0], id: assignmentIdFor('known'), source: 'ical' }
    const rows = buildRows([event('known', 'הגשה חדשה')], data, NOW)
    const plan = planImport(rows, data)
    expect(plan.updated).toBe(1)
    expect(plan.skippedForLimit).toBe(0)
  })

  it('a file small enough to fit skips nothing', () => {
    const data = dataWith(0, 0)
    const rows = buildRows([event('a', 'הגשה א'), event('b', 'פגישה')], data, NOW)
    expect(planImport(rows, data).skippedForLimit).toBe(0)
    expect(eventIdFor('b')).not.toBe(assignmentIdFor('b'))
  })

  it('two events of one file that get the same id are added once, never twice', () => {
    const data = dataWith(0, 0)
    const rows = buildRows([event('same', 'הגשה א'), event('same', 'הגשה א')], data, NOW)
    const plan = planImport(rows, data)
    expect(plan.actions.filter((action) => action.type === 'addAssignment')).toHaveLength(1)
  })
})

describe('assignments of the college calendar', () => {
  it('get their own name, the END of the event as the deadline, and the right course', () => {
    const data = dataWith(0, 0)
    const [course] = data.courses
    const college = { ...event('c', course.name), start: '07:00', end: '09:00', endsAt: '2026-12-01T09:00', description: 'תאריך אחרון להגשת עבודה: תרגיל 1' }
    const [row] = buildRows([college], data, NOW)
    expect(row).toMatchObject({ kind: 'assignment', college: { course: course.name }, event: { summary: 'תרגיל 1', date: '2026-12-01', start: '09:00' } })
    expect(row.event.end).toBeUndefined()
  })
})

describe('college exams in a file', () => {
  const data = dataWith(0, 0)
  const exam: IcsEvent = { ...event('exam', 'מבחן מועד 1 ציון בחינה ד"ר ישראלי ישראלה תורת הגרפים'), date: '2030-02-08', start: '09:00', end: '14:00', location: 'טרם נקבע' }
  const classes = [{ course: 'תורת הגרפים', date: '2030-01-01', start: '10:00', end: '12:00' }]

  it('shows an exam with its course, and imports it as an exam even without the classes', () => {
    const rows = buildRows([exam], data, NOW, classes)
    expect(rows[0]).toMatchObject({ event: { summary: "מבחן מועד א'" }, exam: { course: 'תורת הגרפים' }, selected: true })
    expect(groupRows(rows, '').map((group) => group.title)).toEqual(['מבחנים'])
    const { college, plan } = planCollegeImport(rows, [], data, '2026-11-22T12:00')
    expect(college.exams).toBe(1)
    expect(plan.actions).toEqual([])
  })

  it('leaves an exam of an unknown course as an ordinary row', () => {
    expect(buildRows([exam], data, NOW)[0]!.exam).toBeUndefined()
  })
})
