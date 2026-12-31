import { describe, expect, it } from 'vitest'
import { twoSemesters } from '../testing/twoSemesters'
import { ASSIGNMENTS, COURSES, EXAMS, MEETINGS, SEMESTER } from './fixtures'
import { DEFAULT_PREFERENCES } from './preferences'
import { mergeTerms, termOfDate, termsOfDates, termsOfSemester, termView } from './terms'
import type { AppData } from './types'

const DATA = twoSemesters({
  schemaVersion: 2,
  preferences: DEFAULT_PREFERENCES,
  isSample: false,
  semester: SEMESTER,
  courses: COURSES,
  meetings: MEETINGS,
  exams: EXAMS,
  assignments: ASSIGNMENTS,
  personalEvents: [],
  exceptions: [],
  extraClasses: [],
  breaks: [],
})
const names = (data: AppData, today: string, wanted?: string) => termView(data, today, wanted).courses.map((course) => course.id)
const exams = (today: string, wanted?: string) => DATA.exams.filter(termView(DATA, today, wanted).showsExam).map((exam) => exam.id)

describe('the semester of a date', () => {
  it.each([
    ['2026-10-25', '2027-a'],
    ['2027-01-29', '2027-a'],
    ['2027-02-22', '2027-b'],
    ['2027-07-05', '2027-b'],
    ['2027-08-01', '2027-summer'],
    ['2027-10-20', '2028-a'],
  ])('%s is in %s', (date, term) => expect(termOfDate(date)).toBe(term))

  it('one late makeup class does not make a second semester, half a year of classes does', () => {
    const semesterA = ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29']
    expect(termsOfDates([...semesterA, '2027-03-28'])).toEqual(['2027-a'])
    expect(termsOfDates([...semesterA, '2027-03-14', '2027-03-21', '2027-03-28'])).toEqual(['2027-a', '2027-b'])
  })

  it('reads the dates of the weekly timetable, also when they cover the whole year', () => {
    expect(termsOfSemester({ start: '2026-10-25', end: '2027-01-29' })).toEqual(['2027-a'])
    expect(termsOfSemester({ start: '2026-10-25', end: '2027-09-10' })).toEqual(['2027-a', '2027-b', '2027-summer'])
  })
})

describe('mergeTerms', () => {
  it('keeps an earlier semester that already left the calendar, and corrects the ones it covers', () => {
    expect(mergeTerms(['2027-a'], ['2027-b'], '2027-b')).toEqual(['2027-a', '2027-b'])
    expect(mergeTerms(['2027-a'], ['2027-b'], '2027-a')).toEqual(['2027-b'])
    expect(mergeTerms(undefined, ['2027-a'], '2027-a')).toEqual(['2027-a'])
  })
})

describe('termView', () => {
  it('shows the courses of the current semester, and of the other one when asked', () => {
    expect(names(DATA, '2026-12-31')).toEqual(['ds', 'la', 'year'])
    expect(names(DATA, '2026-12-31', '2027-b')).toEqual(['net', 'year'])
    expect(names(DATA, '2026-12-31', 'nonsense')).toEqual(['ds', 'la', 'year'])
  })

  it('stays in semester A during its exams and moves on when semester B begins', () => {
    expect(termView(DATA, '2027-02-20').current).toBe('2027-a')
    expect(termView(DATA, '2027-03-07').current).toBe('2027-b')
    expect(termView(DATA, '2027-07-01').current).toBe('2027-b')
  })

  it('moves on earlier when the classes of semester B start earlier', () => {
    const early = { ...DATA, calendarClasses: [{ courseId: 'net', date: '2027-02-21', start: '10:00', end: '12:00' }] }
    expect(termView(early, '2027-02-20').current).toBe('2027-a')
    expect(termView(early, '2027-02-21').current).toBe('2027-b')
  })

  it('does not fall back to semester A in a long break of semester B, when old classes are no longer kept', () => {
    const inBreak = { ...DATA, calendarClasses: [{ courseId: 'net', date: '2027-05-02', start: '10:00', end: '12:00' }] }
    expect(termView(inBreak, '2027-04-20').current).toBe('2027-b')
  })

  it('never hides an exam of semester A that is still ahead when semester B has begun', () => {
    expect(exams('2026-12-31')).toEqual(['ds-a', 'ds-b'])
    expect(exams('2026-12-31', '2027-b')).toEqual(['net-a', 'year-b'])
    expect(exams('2027-03-10')).toEqual(['ds-b', 'net-a', 'year-b'])
    expect(exams('2027-04-07')).toEqual(['net-a', 'year-b'])
    expect(exams('2027-04-07', '2027-a')).toEqual(['ds-a', 'ds-b'])
  })

  it('every course, exam and assignment is found in one of the semesters', () => {
    const { terms } = termView(DATA, '2026-12-31')
    const views = terms.map((term) => termView(DATA, '2026-12-31', term))
    expect(new Set(views.flatMap((view) => view.courses))).toEqual(new Set(DATA.courses))
    expect(DATA.exams.every((exam) => views.some((view) => view.showsExam(exam)))).toBe(true)
    expect(DATA.assignments.every((assignment) => terms.includes(views[0]!.termOfAssignment(assignment)))).toBe(true)
  })

  it('places a course without saved semesters by its classes, then its exams, then the dates of the timetable', () => {
    const course = { id: 'new', code: 'N', name: 'חדש', color: '#F5C842' }
    const base = { ...DATA, courses: [...DATA.courses, course] }
    expect(names(base, '2026-12-31')).toContain('new')
    expect(names({ ...base, calendarClasses: [{ courseId: 'new', date: '2027-03-08', start: '08:00', end: '09:00' }] }, '2026-12-31', '2027-b')).toContain('new')
    expect(names({ ...base, exams: [{ id: 'x', courseId: 'new', date: '2027-06-20' }] }, '2026-12-31', '2027-b')).toContain('new')
    expect(names({ ...base, exams: [{ id: 'x', courseId: 'new', date: '2027-04-06' }] }, '2026-12-31')).toContain('new')
  })

  it('has one semester for data without any course', () => {
    expect(termView({ ...DATA, courses: [] }, '2026-12-31')).toMatchObject({ terms: ['2027-a'], shown: '2027-a', courses: [] })
  })

  it('adds the year to a name that appears twice', () => {
    const next = { ...DATA, courses: [...DATA.courses, { id: 'n', code: 'N', name: 'הבא', color: '#F5C842', terms: ['2028-a'] }] }
    const view = termView(next, '2027-10-20')
    expect(view.terms.map(view.label)).toEqual(['סמסטר א׳ 2027', 'סמסטר ב׳', 'סמסטר א׳ 2028'])
    expect(view.current).toBe('2028-a')
  })
})
