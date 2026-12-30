import { describe, expect, it } from 'vitest'
import type { CoursePack } from './coursePack'
import { groupsOf, packCourseId, planPackImport, type PackSelection } from './packImport'
import { ASSIGNMENTS, COURSES, MEETINGS, SEMESTER } from './fixtures'
import { meetingKey } from './timetableRules'
import type { AppData } from './types'

const PACK: CoursePack = {
  v: 1,
  kind: 'course-pack',
  institution: 'המכללה',
  track: 'מדעי המחשב',
  year: 2,
  term: 'a',
  title: 'מדעי המחשב, שנה ב׳, סמסטר א׳',
  version: 1,
  semester: { start: '2026-10-25', end: '2027-01-29' },
  breaks: [{ from: '2026-12-06', to: '2026-12-14', label: 'חנוכה' }],
  courses: [
    { key: 'ds', name: 'מבני נתונים', code: 'DS', color: '#F5C842' },
    { key: 'la', name: 'אלגברה לינארית', code: 'LA', color: '#35D6B7' },
  ],
  meetings: [
    { course: 'ds', weekday: 1, start: '09:00', end: '11:00', room: '204', building: 'B' },
    { course: 'ds', weekday: 3, start: '14:00', end: '16:00', room: '12', group: 'תרגול 1' },
    { course: 'ds', weekday: 3, start: '14:00', end: '16:00', room: '13', group: 'תרגול 2' },
    { course: 'la', weekday: 2, start: '12:00', end: '14:00' },
  ],
  exams: [{ course: 'ds', date: '2027-02-08', start: '09:00', moed: 'A' }],
}

const SAMPLE: AppData = {
  schemaVersion: 2,
  preferences: { mode: 'auto', background: 'silk', motion: 'full' },
  isSample: true,
  semester: SEMESTER,
  courses: COURSES,
  meetings: MEETINGS,
  exams: [],
  assignments: ASSIGNMENTS,
  personalEvents: [],
  exceptions: [],
  extraClasses: [],
  breaks: [],
}

// Real data of a student: one course of their own, nothing that clashes with the pack.
const REAL: AppData = {
  ...SAMPLE,
  isSample: false,
  courses: [{ id: 'my', code: 'MY', name: 'קורס שלי', color: '#FF7A8A' }],
  meetings: [{ courseId: 'my', weekday: 4, start: '08:00', end: '09:00', room: '1', building: 'A' }],
  assignments: [{ id: 'a1', courseId: 'my', title: 'תרגיל שלי', due: '2026-11-23T23:59:00', done: false, source: 'manual' }],
}

const ALL: PackSelection = { courseKeys: ['ds', 'la'], groups: { ds: 'תרגול 1' } }

function imported(data: AppData, selection = ALL): AppData {
  const plan = planPackImport(data, PACK, selection)
  if (!plan.ok) throw new Error(plan.problems.join(' | '))
  return plan.data
}

describe('packCourseId', () => {
  it('is the same every time for the same pack and course, and differs between tracks and terms', () => {
    expect(packCourseId(PACK, 'ds')).toBe(packCourseId({ ...PACK, version: 5, title: 'x' }, 'ds'))
    expect(packCourseId(PACK, 'ds')).not.toBe(packCourseId({ ...PACK, term: 'b' }, 'ds'))
    expect(packCourseId(PACK, 'ds')).not.toBe(packCourseId({ ...PACK, track: 'הנדסה' }, 'ds'))
    expect(packCourseId(PACK, 'ds')).not.toBe(packCourseId(PACK, 'la'))
  })
})

describe('groupsOf', () => {
  it('lists the groups of a course, and none for a course without groups', () => {
    expect(groupsOf(PACK, 'ds')).toEqual(['תרגול 1', 'תרגול 2'])
    expect(groupsOf(PACK, 'la')).toEqual([])
  })
})

describe('planPackImport', () => {
  it('replaces the sample data completely and takes the pack dates', () => {
    const next = imported(SAMPLE)
    expect(next.isSample).toBe(false)
    expect(next.courses.map((course) => course.name)).toEqual(['מבני נתונים', 'אלגברה לינארית'])
    expect(next.assignments).toEqual([])
    expect(next.semester).toEqual(PACK.semester)
    expect(next.breaks).toEqual(PACK.breaks)
  })

  it('keeps the existing courses, assignments and semester of real data and only adds the pack', () => {
    const next = imported(REAL)
    expect(next.courses).toHaveLength(3)
    expect(next.assignments).toEqual(REAL.assignments)
    expect(next.semester).toEqual(SEMESTER)
  })

  it('takes only the chosen group together with the classes that have no group', () => {
    const next = imported(SAMPLE)
    const ds = next.meetings.filter((meeting) => meeting.courseId === packCourseId(PACK, 'ds'))
    expect(ds.map((meeting) => meeting.room)).toEqual(['204', '12'])
  })

  it('needs a group for a course that has groups', () => {
    const plan = planPackImport(SAMPLE, PACK, { courseKeys: ['ds'], groups: {} })
    expect(plan.ok).toBe(false)
    const wrong = planPackImport(SAMPLE, PACK, { courseKeys: ['ds'], groups: { ds: 'תרגול 9' } })
    expect(wrong.ok).toBe(false)
  })

  it('imports only the chosen courses, and refuses a course that is not in the pack', () => {
    const next = imported(SAMPLE, { courseKeys: ['la'], groups: {} })
    expect(next.courses).toHaveLength(1)
    expect(planPackImport(SAMPLE, PACK, { courseKeys: ['zz'], groups: {} }).ok).toBe(false)
    expect(planPackImport(SAMPLE, PACK, { courseKeys: [], groups: {} }).ok).toBe(false)
  })

  it('importing the same pack again changes nothing, instead of doubling it', () => {
    const once = imported(REAL)
    expect(imported(once)).toEqual(once)
  })

  it('an updated pack replaces the old classes and exams of its courses and keeps the colour the student chose', () => {
    const once = imported(REAL)
    const recoloured = { ...once, courses: once.courses.map((course) => (course.id === packCourseId(PACK, 'ds') ? { ...course, color: '#112233' } : course)) }
    const updated: CoursePack = {
      ...PACK,
      version: 2,
      meetings: PACK.meetings.map((meeting) => (meeting.course === 'ds' && meeting.weekday === 1 ? { ...meeting, room: '999' } : meeting)),
      exams: [],
    }
    const plan = planPackImport(recoloured, updated, ALL)
    if (!plan.ok) throw new Error(plan.problems.join())
    const ds = plan.data.courses.find((course) => course.id === packCourseId(PACK, 'ds'))!
    expect(ds.color).toBe('#112233')
    expect(plan.data.meetings.filter((meeting) => meeting.room === '999')).toHaveLength(1)
    expect(plan.data.meetings.filter((meeting) => meeting.courseId === ds.id)).toHaveLength(2)
    expect(plan.data.exams.filter((exam) => exam.courseId === ds.id)).toHaveLength(0)
  })

  it('does not touch a student exam or assignment of an imported course', () => {
    const once = imported(REAL)
    const id = packCourseId(PACK, 'ds')
    const mine = { ...once, exams: [...once.exams, { id: 'mine', courseId: id, date: '2027-03-01' }], assignments: [...once.assignments, { id: 'a9', courseId: id, title: 'שלי', due: '2026-12-01T10:00:00', done: false, source: 'manual' as const }] }
    const next = imported(mine)
    expect(next.exams.some((exam) => exam.id === 'mine')).toBe(true)
    expect(next.assignments.some((assignment) => assignment.id === 'a9')).toBe(true)
  })

  it('drops one-time changes of a class that the updated pack no longer has', () => {
    const once = imported(REAL)
    const id = packCourseId(PACK, 'ds')
    const withChange: AppData = { ...once, exceptions: [{ courseId: id, weekday: 1, start: '09:00', date: '2026-11-02', kind: 'cancelled' }] }
    const moved: CoursePack = { ...PACK, meetings: PACK.meetings.map((meeting) => (meeting.course === 'ds' && meeting.weekday === 1 ? { ...meeting, start: '10:00', end: '12:00' } : meeting)) }
    const plan = planPackImport(withChange, moved, ALL)
    if (!plan.ok) throw new Error(plan.problems.join())
    expect(plan.data.exceptions).toEqual([])
    const kept = planPackImport(withChange, PACK, ALL)
    if (!kept.ok) throw new Error(kept.problems.join())
    expect(kept.data.exceptions).toHaveLength(1)
  })

  it('refuses a class that clashes with a class of another course and says which', () => {
    const clash: AppData = { ...REAL, meetings: [...REAL.meetings, { courseId: 'my', weekday: 2, start: '12:30', end: '13:30', room: '1', building: 'A' }] }
    const plan = planPackImport(clash, PACK, ALL)
    expect(plan.ok).toBe(false)
    if (!plan.ok) expect(plan.problems.join(' ')).toContain('אלגברה לינארית')
  })

  it('lets an update move one course into the hours another course just left', () => {
    const once = imported(REAL)
    const swapped: CoursePack = {
      ...PACK,
      meetings: [
        { course: 'ds', weekday: 2, start: '12:00', end: '14:00' },
        { course: 'la', weekday: 1, start: '09:00', end: '11:00' },
      ],
    }
    expect(planPackImport(once, swapped, { courseKeys: ['ds', 'la'], groups: {} }).ok).toBe(true)
  })

  it('takes the pack dates over real ones only when asked to', () => {
    const pack: CoursePack = { ...PACK, semester: { start: '2027-02-21', end: '2027-06-25' } }
    const plan = planPackImport(REAL, pack, { ...ALL, useSemester: true })
    if (!plan.ok) throw new Error(plan.problems.join())
    expect(plan.data.semester).toEqual(pack.semester)
  })

  it('does not change the data it was given', () => {
    const before = JSON.stringify(REAL)
    imported(REAL)
    expect(JSON.stringify(REAL)).toBe(before)
  })

  it('every class of the result has a unique key', () => {
    const keys = imported(SAMPLE).meetings.map(meetingKey)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('tells how much was added and how much was updated', () => {
    const first = planPackImport(REAL, PACK, ALL)
    if (!first.ok) throw new Error('first')
    expect(first.summary).toMatchObject({ added: 2, updated: 0 })
    const again = planPackImport(first.data, PACK, ALL)
    if (!again.ok) throw new Error('again')
    expect(again.summary).toMatchObject({ added: 0, updated: 2 })
  })
})
