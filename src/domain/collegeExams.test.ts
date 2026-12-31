import { describe, expect, it } from 'vitest'
import { classEventsIcs, collegeIcs, withEvents } from '../testing/collegeIcs'
import { applyCollegeCalendar, readCollegeCalendar } from './collegeClasses'
import { SEMESTER } from './fixtures'
import { parseIcs } from './icsImport'
import { DEFAULT_PREFERENCES } from './preferences'
import type { AppData, Exam } from './types'

const NOW = '2026-11-22T12:00'
const CLASSES = classEventsIcs('אלגוריתמים ד"ר ישראלה ישראלי', ['20261123', '20261130', '20261207'])

function examIcs(sitting: number, day: string, { room = 'טרם נקבע', course = 'אלגוריתמים', kind = ' - בחינה פרונטלית בקמפוס' } = {}): string {
  const title = `מבחן מועד ${sitting} ציון בחינה${kind}`
  return ['BEGIN:VEVENT', `UID:exam-${course}-${sitting}-${day}`, `SUMMARY:${title} ד"ר ישראלי כהן ישראלה ${course}`, `DTSTART:${day}T090000`, `DTEND:${day}T140000`, `LOCATION:${room}`, `DESCRIPTION:${title}.חדר לימוד : .רשום למבחן`, 'END:VEVENT'].join('\r\n')
}

const read = (...events: string[]) => readCollegeCalendar(parseIcs(withEvents(collegeIcs(), [...CLASSES, ...events])).events)

function dataWith(exams: Exam[] = [], overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 2, preferences: DEFAULT_PREFERENCES, isSample: false, semester: SEMESTER,
    courses: [{ id: 'algo', code: 'AL', name: 'אלגוריתמים', color: '#F5C842' }],
    meetings: [{ courseId: 'algo', weekday: 1, start: '10:00', end: '12:00' }],
    exams, assignments: [], personalEvents: [], exceptions: [], extraClasses: [], breaks: [],
    ...overrides,
  }
}

const sync = (data: AppData, ...events: string[]) => applyCollegeCalendar(data, read(...events), NOW)

describe('exams of the college calendar', () => {
  it('adds both sittings to the right course, without a room that is not decided', () => {
    const { data, exams } = sync(dataWith(), examIcs(1, '20270208', { kind: '' }), examIcs(2, '20270314'))
    expect(exams).toBe(2)
    expect(data.exams).toEqual([
      { id: expect.any(String), courseId: 'algo', date: '2027-02-08', start: '09:00', moed: 'A' },
      { id: expect.any(String), courseId: 'algo', date: '2027-03-14', start: '09:00', moed: 'B' },
    ])
    expect(data.courses.filter((course) => course.name.includes('ישראל'))).toEqual([])
  })

  it('changes nothing when the same calendar is read again', () => {
    const first = sync(dataWith(), examIcs(1, '20270208')).data
    const again = sync(first, examIcs(1, '20270208'))
    expect(again.exams).toBe(0)
    expect(again.data).toBe(first)
  })

  it('updates the date and the room of the same exam', () => {
    const first = sync(dataWith(), examIcs(1, '20270208')).data
    const { data, exams } = sync(first, examIcs(1, '20270210', { room: 'כיתת מחשבים-422 (B) בניין B- קמפוס' }))
    expect(exams).toBe(1)
    expect(data.exams).toEqual([{ ...first.exams[0], date: '2027-02-10', room: '422 (B)' }])
  })

  it('does not repeat an exam typed by hand, and keeps its hour and room', () => {
    const typed: Exam = { id: 'mine', courseId: 'algo', date: '2027-02-08', start: '10:30', room: '12', building: 'A' }
    expect(sync(dataWith([typed]), examIcs(1, '20270208')).data.exams).toEqual([{ ...typed, moed: 'A' }])
  })

  it('recognises an exam from elsewhere whose id looks like one of the calendar', () => {
    const older: Exam = { id: 'e-cal-a', courseId: 'algo', date: '2027-02-08', start: '09:00', moed: 'A' }
    const data = dataWith([older])
    expect(sync(data, examIcs(1, '20270208')).data.exams).toEqual([older])
  })

  it('removes a copy that was added next to the exam of the student, and keeps what the student wrote', () => {
    const older: Exam = { id: 'e-cal-a', courseId: 'algo', date: '2027-02-08', start: '10:30', room: '12', moed: 'A' }
    const copy = sync(dataWith(), examIcs(1, '20270208'), examIcs(2, '20270314')).data.exams
    const healed = sync(dataWith([older, ...copy]), examIcs(1, '20270208'), examIcs(2, '20270314'))
    expect(healed.data.exams).toEqual([older, copy[1]])
    expect(sync(healed.data, examIcs(1, '20270208'), examIcs(2, '20270314')).data).toBe(healed.data)
  })

  it('moves a typed exam of the same sitting, and drops the room of the old date', () => {
    const typed: Exam = { id: 'mine', courseId: 'algo', date: '2027-02-01', start: '10:30', room: '12', building: 'A', moed: 'A' }
    expect(sync(dataWith([typed]), examIcs(1, '20270208')).data.exams).toEqual([{ id: 'mine', courseId: 'algo', date: '2027-02-08', start: '09:00', moed: 'A' }])
  })

  it('finds a course the student calls by another name, also after its classes have ended', () => {
    const renamed = dataWith([], { courses: [{ id: 'algo', code: 'AL', name: 'אלגו', color: '#F5C842' }] })
    const { data } = applyCollegeCalendar(renamed, read(examIcs(1, '20270208')), '2027-02-01T12:00')
    expect(data.courses).toHaveLength(1)
    expect(data.exams).toMatchObject([{ courseId: 'algo', date: '2027-02-08' }])
  })

  it("recognises the student's own course, and leaves out an exam of a course nobody named", () => {
    const more = dataWith([], { courses: [...dataWith().courses, { id: 'logic', code: 'LO', name: 'לוגיקה', color: '#7FB3FF' }] })
    const events = [examIcs(1, '20270208', { course: 'לוגיקה' }), examIcs(1, '20270209', { course: 'פיזיקה' })]
    expect(sync(more, ...events).data.exams).toMatchObject([{ courseId: 'logic' }])
    expect(sync(dataWith(), ...events).data.exams).toEqual([])
  })

  it('chooses the longest course name', () => {
    const more = dataWith([], { courses: [...dataWith().courses, { id: 'adv', code: 'AD', name: 'מבוא לאלגוריתמים', color: '#7FB3FF' }, { id: 'long', code: 'LG', name: 'מבנים אלגוריתמים', color: '#7FB3FF' }] })
    const events = classEventsIcs('מבנים אלגוריתמים ד"ר ישראלה ישראלי', ['20261124', '20261201'])
    expect(sync(more, ...events, examIcs(1, '20270208', { course: 'מבנים אלגוריתמים' })).data.exams).toMatchObject([{ courseId: 'long' }])
  })

  it('leaves out a new exam that is past, and keeps one that left the calendar', () => {
    expect(sync(dataWith(), examIcs(1, '20261101')).data.exams).toEqual([])
    const first = sync(dataWith(), examIcs(1, '20270208')).data
    expect(sync(first).data.exams).toEqual(first.exams)
  })
})
