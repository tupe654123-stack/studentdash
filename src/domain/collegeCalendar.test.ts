import { describe, expect, it } from 'vitest'
import { collegeIcs } from '../testing/collegeIcs'
import { DEFAULT_PREFERENCES } from './preferences'
import { applyCollegeAssignments, collegeAssignments, collegeDeadline, findCourse } from './collegeCalendar'
import { ASSIGNMENTS, MEETINGS, SEMESTER } from './fixtures'
import { parseIcs } from './icsImport'
import { MAX_USER_ITEMS } from './limits'
import type { AppData, Course } from './types'

const NOW = '2026-11-22T12:00'
const read = (...events: Parameters<typeof collegeIcs>) => collegeAssignments(parseIcs(collegeIcs(...events)).events)
const course = (id: string, name: string): Course => ({ id, code: id, name, color: '#F5C842' })

function dataWith(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 2,
    preferences: DEFAULT_PREFERENCES,
    isSample: false,
    semester: SEMESTER,
    courses: [course('prog', 'מבוא לתכנות')],
    meetings: [],
    exams: [],
    assignments: [],
    personalEvents: [],
    exceptions: [],
    extraClasses: [],
    breaks: [],
    ...overrides,
  }
}

describe('collegeDeadline', () => {
  it('takes the course without the lecturer, the name of the assignment, and the END of the event as the deadline', () => {
    expect(read({ title: 'תרגיל 1' })).toEqual([expect.objectContaining({ course: 'מבוא לתכנות', title: 'תרגיל 1', due: '2026-12-01T09:00:00' })])
  })

  it('keeps the right day when the event ends after midnight', () => {
    const { events } = parseIcs(
      'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a\r\nSUMMARY:אלגוריתמים\r\nDTSTART:20261201T230000\r\nDTEND:20261202T010000\r\nDESCRIPTION:תאריך אחרון להגשת עבודה: פרויקט\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n',
    )
    expect(collegeDeadline(events[0])?.due).toBe('2026-12-02T01:00:00')
  })

  it('is undefined for a class or an exam', () => {
    const base = { uid: 'a', date: '2026-12-01', start: '09:00', allDay: false, categories: [], repeats: false }
    expect(collegeDeadline({ ...base, summary: 'מבוא לתכנות', description: 'חדר 12' })).toBeUndefined()
    expect(collegeDeadline({ ...base, summary: 'בחינה במבוא לתכנות' })).toBeUndefined()
  })

  it.each([
    ['תרגיל 2.מועד אחרון להגשה עבר', 'תרגיל 2'], // a real line of the college's file
    ['תרגיל 2.ניתן להגיש את המטלה', 'תרגיל 2'],
    ['תרגיל 2.1 חלק ב. ניתן להגיש את המטלה', 'תרגיל 2.1 חלק ב'],
    ['תרגיל 2.{{AssignmentCanBeSubmitted}}', 'תרגיל 2'], // the college's site leaves such marks unfilled
    ['תרגיל 2 — חלק א.{{ReferenceNumber}}: 12. שעה 10:30', 'תרגיל 2 — חלק א'],
    ['תרגיל 2', 'תרגיל 2'],
  ])('keeps the status out of the name: %s', (text, title) => {
    const event = { uid: 'a', date: '2026-12-01', start: '07:00', endsAt: '2026-12-01T09:00', allDay: false, categories: [], repeats: false, summary: 'מבוא לתכנות' }
    expect(collegeDeadline({ ...event, description: `תאריך אחרון להגשת עבודה: ${text}` })).toMatchObject({ title, due: '2026-12-01T09:00:00' })
  })

  it('keeps the course and the deadline when the name cannot be read', () => {
    const event = { uid: 'a', date: '2026-12-01', start: '07:00', endsAt: '2026-12-01T09:00', allDay: false, categories: [], repeats: false, summary: 'מבוא לתכנות ד"ר ישראלה ישראלי' }
    const expected = { course: 'מבוא לתכנות', title: 'מטלה להגשה', due: '2026-12-01T09:00:00', nameless: true }
    for (const description of ['תאריך אחרון להגשת עבודה:\nניתן להגיש את המטלה', 'תאריך אחרון להגשת עבודה: ניתן להגיש את המטלה', 'מועד אחרון להגשה עבר', 'ניתן להגיש את המטלה']) {
      expect(collegeDeadline({ ...event, description })).toMatchObject(expected)
    }
    expect(collegeDeadline({ ...event, summary: 'תאריך אחרון להגשת עבודה: תרגיל 1' })).toMatchObject({ course: 'קורס לא ידוע', title: 'תרגיל 1' })
  })

  it('keeps both deadlines when an assignment is listed twice', () => {
    const found = read({ title: 'תרגיל 1', day: '20261201' }, { title: 'תרגיל 1', day: '20261208' })
    expect(found.map((item) => item.due)).toEqual(['2026-12-01T09:00:00', '2026-12-08T09:00:00'])
  })
})

describe('findCourse', () => {
  it('ignores punctuation, and otherwise prefers the longest course name the text starts with', () => {
    const courses = [course('a', 'חשבון'), course('b', "חשבון ב'")]
    expect(findCourse(courses, 'חשבון ב')?.id).toBe('b')
    expect(findCourse(courses, "חשבון ב' קבוצה 3")?.id).toBe('b')
    expect(findCourse(courses, 'חשבונאות')).toBeUndefined()
  })
})

describe('applyCollegeAssignments', () => {
  it('adds a new assignment to the right course', () => {
    const { data, added } = applyCollegeAssignments(dataWith(), read({ title: 'תרגיל 1' }), NOW)
    expect(added).toBe(1)
    expect(data.assignments).toEqual([expect.objectContaining({ courseId: 'prog', title: 'תרגיל 1', due: '2026-12-01T09:00:00', done: false })])
  })

  it('changes nothing (the same object) when read again', () => {
    const first = applyCollegeAssignments(dataWith(), read({ title: 'תרגיל 1' }), NOW).data
    const again = applyCollegeAssignments(first, read({ title: 'תרגיל 1' }), NOW)
    expect(again).toEqual({ data: first, added: 0, updated: 0, past: 0, missed: 0 })
    expect(again.data).toBe(first)
  })

  it('moves a postponed deadline but never touches "done"', () => {
    const first = applyCollegeAssignments(dataWith(), read({ title: 'תרגיל 1' }), NOW).data
    const finished = { ...first, assignments: first.assignments.map((item) => ({ ...item, done: true })) }
    const { data, updated } = applyCollegeAssignments(finished, read({ title: 'תרגיל 1', day: '20261208' }), NOW)
    expect(updated).toBe(1)
    expect(data.assignments).toEqual([expect.objectContaining({ due: '2026-12-08T09:00:00', done: true })])
  })

  it('does not duplicate an assignment that was typed by hand or came from another source', () => {
    const manual = { id: 'manual', courseId: 'prog', title: 'תרגיל  1.', due: '2026-12-01T23:59:00', done: true, source: 'manual' as const }
    const { data, added } = applyCollegeAssignments(dataWith({ assignments: [manual] }), read({ title: 'תרגיל 1' }), NOW)
    expect(added).toBe(0)
    expect(data.assignments).toEqual([{ ...manual, due: '2026-12-01T09:00:00' }])
  })

  it('leaves out what is already past, and keeps what is no longer in the calendar', () => {
    const first = applyCollegeAssignments(dataWith(), read({ title: 'תרגיל 1' }), NOW).data
    const { data } = applyCollegeAssignments(first, read({ title: 'ישן', day: '20261101' }), NOW)
    expect(data.assignments.map((item) => item.title)).toEqual(['תרגיל 1'])
  })

  it('creates a course that is missing, once', () => {
    const { data } = applyCollegeAssignments(dataWith(), read({ course: 'סדנה חדשה', title: 'א' }, { course: 'סדנה חדשה', title: 'ב' }), NOW)
    expect(data.courses.map((item) => item.name)).toEqual(['מבוא לתכנות', 'סדנה חדשה'])
    expect(new Set(data.assignments.map((item) => item.courseId)).size).toBe(1)
  })

  it('replaces the sample data only when there is something to show', () => {
    const sample = dataWith({ isSample: true, meetings: MEETINGS, assignments: ASSIGNMENTS })
    expect(applyCollegeAssignments(sample, read({ title: 'ישן', day: '20261101' }), NOW).data).toBe(sample)
    const { data } = applyCollegeAssignments(sample, read({ title: 'תרגיל 1' }), NOW)
    expect(data).toMatchObject({ isSample: false, meetings: [], assignments: { length: 1 }, courses: { length: 1 } })
  })

  it('keeps nameless assignments of one course apart by deadline, without copying one that is already there', () => {
    const nameless = (day: string) => ({ key: `x|?${day}`, course: 'מבוא לתכנות', title: 'מטלה להגשה', due: `${day}T09:00:00`, nameless: true as const })
    const manual = { id: 'manual', courseId: 'prog', title: 'שם שלי', due: '2026-12-01T09:00:00', done: true, source: 'manual' as const }
    const found = [nameless('2026-12-01'), nameless('2026-12-08'), nameless('2026-12-15')]
    const first = applyCollegeAssignments(dataWith({ assignments: [manual] }), found, NOW)
    expect(first.added).toBe(2)
    expect(first.data.assignments[0]).toEqual(manual)
    expect(applyCollegeAssignments(first.data, found, NOW).data).toBe(first.data)
  })

  it('notes what the calendar says about a submission, but never marks an assignment itself', () => {
    const submitted = read({ title: 'תרגיל 1.{{ReferenceNumber}}: 1234567. הציון:88' })
    expect(submitted).toMatchObject([{ title: 'תרגיל 1', submitted: true }])
    expect(JSON.stringify(submitted)).not.toMatch(/1234567|88/)
    const typed = { id: 'manual', courseId: 'prog', title: 'תרגיל 1', due: '2026-12-01T09:00:00', done: false, source: 'manual' as const }
    const { data, updated } = applyCollegeAssignments(dataWith({ assignments: [typed] }), submitted, NOW)
    expect(updated).toBe(0)
    expect(data.assignments).toEqual([{ ...typed, college: 'submitted' }])
    const open = applyCollegeAssignments(dataWith({ assignments: [{ ...typed, done: true }] }), read({ title: 'תרגיל 1' }), NOW).data
    expect(open.assignments).toEqual([{ ...typed, done: true }])
  })

  it('does not hide a new assignment behind a done one that only has the same name', () => {
    const old = { id: 'manual', courseId: 'prog', title: 'תרגיל 1', due: '2026-10-20T23:59:00', done: true, source: 'manual' as const }
    const { data, added } = applyCollegeAssignments(dataWith({ assignments: [old] }), read({ title: 'תרגיל 1' }), NOW)
    expect(added).toBe(1)
    expect(data.assignments).toMatchObject([old, { due: '2026-12-01T09:00:00', done: false }])
    expect(applyCollegeAssignments(data, read({ title: 'תרגיל 1' }), NOW).data).toBe(data)
  })

  it('keeps two assignments of one course with the same name and different deadlines', () => {
    const both = read({ title: 'תרגיל 1' }, { title: 'תרגיל 1', day: '20261215' })
    const first = applyCollegeAssignments(dataWith(), both, NOW)
    expect(first.data.assignments.map((item) => item.due.slice(0, 10))).toEqual(['2026-12-01', '2026-12-15'])
    expect(applyCollegeAssignments(first.data, both, NOW).data).toBe(first.data)
  })

  it('never lets a new assignment take the place of a submitted one with the same name', () => {
    const first = applyCollegeAssignments(dataWith(), read({ title: 'תרגיל 1' }), NOW).data
    const submitted = { ...first, assignments: first.assignments.map((item) => ({ ...item, done: true })) }
    const both = read({ title: 'תרגיל 1' }, { title: 'תרגיל 1', day: '20261215' })
    for (const now of [NOW, '2026-12-03T12:00']) {
      const { data, added } = applyCollegeAssignments(submitted, both, now)
      expect(added).toBe(1)
      expect(data.assignments).toMatchObject([
        { due: '2026-12-01T09:00:00', done: true },
        { due: '2026-12-15T09:00:00', done: false },
      ])
      expect(applyCollegeAssignments(data, both, now).data).toBe(data)
      // The later one is postponed: it moves, and the submitted one does not.
      const moved = applyCollegeAssignments(data, read({ title: 'תרגיל 1' }, { title: 'תרגיל 1', day: '20261220' }), now).data
      expect(moved.assignments.map((item) => [item.due.slice(0, 10), item.done])).toEqual([['2026-12-01', true], ['2026-12-20', false]])
      // The earlier one leaves the calendar: nothing moves.
      expect(applyCollegeAssignments(data, read({ title: 'תרגיל 1', day: '20261215' }), now).data).toBe(data)
    }
  })

  it('takes the same item once when a list holds it twice without its own key', () => {
    const [item] = read({ title: 'תרגיל 1' })
    const later = { ...item, due: '2026-12-15T09:00:00' }
    const { data } = applyCollegeAssignments(dataWith(), [item, item, later, later], NOW)
    expect(data.assignments.map((row) => row.due.slice(0, 10))).toEqual(['2026-12-01', '2026-12-15'])
    expect(new Set(data.assignments.map((row) => row.id)).size).toBe(2)
  })

  it('does not take an unfilled mark for a submission', () => {
    expect(read({ title: 'תרגיל 2.{{AssignmentCanBeSubmitted}}' })[0]).not.toHaveProperty('submitted')
    expect(read({ title: 'תרגיל 2.{{ReferenceNumber}}: ' })[0]).not.toHaveProperty('submitted')
  })

  it('stops at the list limit', () => {
    const full = Array.from({ length: MAX_USER_ITEMS }, (_, index) => ({ id: `x${index}`, courseId: 'prog', title: `t${index}`, due: '2026-12-01T09:00:00', done: false, source: 'manual' as const }))
    expect(applyCollegeAssignments(dataWith({ assignments: full }), read({ title: 'תרגיל 1' }), NOW)).toMatchObject({ added: 0, missed: 1 })
  })
})
