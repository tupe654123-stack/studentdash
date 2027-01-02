import { describe, expect, it } from 'vitest'
import { classEventsIcs, collegeIcs, withEvents } from '../testing/collegeIcs'
import { applyCollegeCalendar, classEvents, readCollegeCalendar } from './collegeClasses'
import { d, SEMESTER } from './fixtures'
import { parseIcs } from './icsImport'
import { DEFAULT_PREFERENCES } from './preferences'
import { meetingsForDate, nextClass } from './schedule'
import type { AppData } from './types'

const NOW = '2026-11-22T12:00' // a Sunday
const ALGO = 'אלגוריתמים ד"ר ישראלה ישראלי'
const MONDAYS = ['20261123', '20261130', '20261207']

const calendar = (...events: string[]) => readCollegeCalendar(parseIcs(withEvents(collegeIcs(), events)).events)

function dataWith(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 2,
    preferences: DEFAULT_PREFERENCES,
    isSample: false,
    semester: SEMESTER,
    courses: [{ id: 'algo', code: 'AL', name: 'אלגוריתמים', color: '#F5C842' }],
    meetings: [{ courseId: 'algo', weekday: 1, start: '10:00', end: '12:00', room: '204', building: 'B' }],
    exams: [],
    assignments: [],
    personalEvents: [],
    exceptions: [],
    extraClasses: [],
    breaks: [],
    ...overrides,
  }
}

describe('readCollegeCalendar: classes', () => {
  it('takes repeating events as classes, with the course, the time and the place', () => {
    const { classes } = calendar(...classEventsIcs(ALGO, MONDAYS, '100000', '120000', ['LOCATION:חדר 204 בניין B']))
    expect(classes).toHaveLength(3)
    expect(classes[0]).toEqual({ course: 'אלגוריתמים', date: '2026-11-23', start: '10:00', end: '12:00', room: '204 בניין B' })
  })

  it('adds a single makeup class of a course that has weekly ones, but not other single events, exams, or long and all-day ones', () => {
    const { classes } = calendar(
      ...classEventsIcs(ALGO, MONDAYS),
      ...classEventsIcs(ALGO, ['20261126'], '160000', '180000'),
      ...classEventsIcs('יום פתוח', ['20261126']),
      ...classEventsIcs('בחינה באלגוריתמים', ['20270201', '20270208']),
      ...classEventsIcs('חופשה', ['20261207', '20261214'], '000000', '233000'),
    )
    expect(classes.map((item) => item.date)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07', '2026-11-26'])
  })

  it('in the college\'s own file only events with a kind of meeting are classes, and a cancelled one is not', () => {
    const mark = (state: string) => ['LOCATION:כיתת מחשבים-422 (B) בניין B- קמפוס', `DESCRIPTION:סוג מפגש: תרגיל חדר לימוד: (${state}) קורס`]
    const { classes } = calendar(
      ...classEventsIcs(ALGO, MONDAYS.slice(0, 2), '100000', '120000', mark('מתקיים')),
      ...classEventsIcs(ALGO, MONDAYS.slice(2), '100000', '120000', mark('בוטל')),
      ...classEventsIcs('אירוע של המכללה', MONDAYS, '090000', '140000', ['DESCRIPTION:הרצאת אורח']),
    )
    expect(classes.map((item) => [item.course, item.date, item.room])).toEqual([
      ['אלגוריתמים', '2026-11-23', '422 (B)'],
      ['אלגוריתמים', '2026-11-30', '422 (B)'],
    ])
  })

  it('never takes a deadline as a class, also when it repeats', () => {
    const events = parseIcs(collegeIcs({ title: 'א', day: '20261201' }, { title: 'ב', day: '20261208' })).events
    expect(readCollegeCalendar(events)).toMatchObject({ assignments: { length: 2 }, classes: [] })
  })

  it('in a calendar of unknown origin only a title with a lecturer or a known course counts', () => {
    const { events } = parseIcs(withEvents(collegeIcs(), [...classEventsIcs('חדר כושר', MONDAYS), ...classEventsIcs('אלגוריתמים', MONDAYS, '140000', '160000'), ...classEventsIcs('סדנה ד"ר כהן', MONDAYS, '170000', '180000')]))
    expect([...classEvents(events, dataWith().courses)].map((event) => event.start)).not.toContain('10:00')
    expect(classEvents(events, dataWith().courses).size).toBe(6)
  })
})

describe('applyCollegeCalendar: classes', () => {
  const on = (data: AppData, day: number, month = 11) => meetingsForDate(data, d(2026, month, day)).map((item) => `${item.courseId} ${item.start} ${item.room ?? ''}`)

  it('shows a moved class on its new date and not on the old one, and keeps the weekly timetable itself', () => {
    const start = dataWith()
    const { data, classes } = applyCollegeCalendar(start, calendar(...classEventsIcs(ALGO, ['20261123', '20261207']), ...classEventsIcs(ALGO, ['20261202'], '160000', '180000')), NOW)
    expect(classes).toBe(3)
    expect(on(data, 23)).toEqual(['algo 10:00 204']) // the calendar names no room, so the usual one stays
    expect(on(data, 30)).toEqual([])
    expect(on(data, 2, 12)).toEqual(['algo 16:00 '])
    expect(on(data, 14, 12)).toEqual(['algo 10:00 204']) // after the calendar's last date the weekly timetable is back
    expect(data.meetings).toBe(start.meetings)
    expect(nextClass(data, d(2026, 11, 24))?.startsAt).toEqual(d(2026, 12, 2, 16))
  })

  it('respects a cancellation the student entered, and shows a makeup class typed by hand only once', () => {
    const start = dataWith({
      exceptions: [{ courseId: 'algo', weekday: 1, start: '10:00', date: '2026-11-23', kind: 'cancelled' }],
      extraClasses: [{ id: 'x', courseId: 'algo', date: '2026-12-02', start: '16:00', end: '18:00' }],
    })
    const { data } = applyCollegeCalendar(start, calendar(...classEventsIcs(ALGO, ['20261123', '20261130']), ...classEventsIcs(ALGO, ['20261202'], '160000', '180000')), NOW)
    expect(on(data, 23)).toEqual([])
    expect(on(data, 2, 12)).toHaveLength(1)
  })

  it('replaces the previous reading, changes nothing when it is the same, and keeps it when a reading has no classes', () => {
    const first = applyCollegeCalendar(dataWith(), calendar(...classEventsIcs(ALGO, MONDAYS)), NOW).data
    expect(applyCollegeCalendar(first, calendar(...classEventsIcs(ALGO, MONDAYS)), NOW).data).toBe(first)
    expect(applyCollegeCalendar(first, { assignments: [], classes: [], exams: [] }, NOW).data).toBe(first)
    expect(applyCollegeCalendar(first, calendar(...classEventsIcs(ALGO, MONDAYS.slice(0, 2))), NOW).data.calendarClasses).toHaveLength(2)
  })

  it('recognises a course the student named differently by its hours, also for its assignments', () => {
    const start = dataWith({ courses: [{ ...dataWith().courses[0], name: 'אלגו' }] })
    const found = readCollegeCalendar(parseIcs(withEvents(collegeIcs({ course: ALGO, title: 'תרגיל 1' }), classEventsIcs(ALGO, MONDAYS))).events)
    const { data } = applyCollegeCalendar(start, found, NOW)
    expect(data.courses).toEqual([{ ...start.courses[0], terms: ['2027-a'] }])
    expect(data.assignments[0]).toMatchObject({ courseId: 'algo', title: 'תרגיל 1' })
  })

  it('puts a project into the renamed course also after its classes have ended, and after the dates moved to the next semester', () => {
    const spring = classEventsIcs('רשתות ד"ר ישראלה ישראלי', ['20270308', '20270315'])
    const start = dataWith({ courses: [{ ...dataWith().courses[0], name: 'אלגו' }] })
    const autumn = (...titles: [string, string][]) =>
      readCollegeCalendar(parseIcs(withEvents(collegeIcs(...titles.map(([title, day]) => ({ course: ALGO, title, day }))), [...classEventsIcs(ALGO, MONDAYS), ...spring])).events)
    const first = applyCollegeCalendar(start, autumn(['תרגיל 1', '20261201']), NOW).data
    const project = autumn(['תרגיל 1', '20261201'], ['פרויקט', '20270220'])
    for (const semester of [first.semester, { start: '2027-03-07', end: '2027-06-09' }]) {
      const { data } = applyCollegeCalendar({ ...first, semester }, project, '2027-02-10T12:00')
      expect(data.courses.map((course) => course.name)).toEqual(['אלגו', 'רשתות'])
      expect(data.assignments.at(-1)).toMatchObject({ courseId: 'algo', title: 'פרויקט' })
    }
  })

  it('creates a missing course, and replaces the sample data', () => {
    const found = calendar(...classEventsIcs('סדנה ד"ר כהן', MONDAYS, '170000', '180000'))
    expect(applyCollegeCalendar(dataWith(), found, NOW).data.courses.map((item) => item.name)).toEqual(['אלגוריתמים', 'סדנה'])
    const { data } = applyCollegeCalendar(dataWith({ isSample: true }), found, NOW)
    expect(data).toMatchObject({ isSample: false, meetings: [], semester: { start: '2026-11-23', end: '2026-12-07' }, courses: [{ name: 'סדנה' }] })
  })

  it('ignores a calendar whose classes are all over', () => {
    const start = dataWith()
    expect(applyCollegeCalendar(start, calendar(...classEventsIcs(ALGO, ['20261109', '20261116'])), NOW).data).toBe(start)
  })
})

describe('applyCollegeCalendar: semesters', () => {
  const SPRING = ['20270308', '20270315', '20270322']
  const year = calendar(...classEventsIcs(ALGO, MONDAYS), ...classEventsIcs('רשתות ד"ר ישראלה ישראלי', SPRING))

  it('saves the semester of every course, and keeps it when its classes have left the calendar', () => {
    const { data } = applyCollegeCalendar(dataWith(), year, NOW)
    expect(data.courses.map((course) => course.terms)).toEqual([['2027-a'], ['2027-b']])
    const later = applyCollegeCalendar(data, calendar(...classEventsIcs('רשתות ד"ר ישראלה ישראלי', SPRING)), '2027-03-07T08:00').data
    expect(later.courses.map((course) => course.terms)).toEqual([['2027-a'], ['2027-b']])
  })

  it('reading the same calendar again changes nothing', () => {
    const { data } = applyCollegeCalendar(dataWith(), year, NOW)
    expect(applyCollegeCalendar(data, year, NOW).data).toBe(data)
  })

  it('replacing the sample takes the dates of one semester, not of the whole year', () => {
    expect(applyCollegeCalendar(dataWith({ isSample: true }), year, NOW).data.semester).toEqual({ start: '2026-11-23', end: '2026-12-07' })
  })

  it('weekly classes of semester A do not come back when the dates are moved to semester B', () => {
    const { data } = applyCollegeCalendar(dataWith(), year, NOW)
    const moved = { ...data, semester: { start: '2027-03-07', end: '2027-06-09' } }
    expect(meetingsForDate(moved, d(2027, 3, 29))).toEqual([])
    expect(meetingsForDate({ ...moved, courses: data.courses.map(({ terms: _terms, ...course }) => course) }, d(2027, 3, 29))).toHaveLength(1)
  })
})
