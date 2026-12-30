import { describe, expect, it } from 'vitest'
import { ASSIGNMENTS, COURSES, EXAMS, MEETINGS, SEMESTER } from './fixtures'
import { MAX_LIST_ITEMS } from './limits'
import { checkBreak, checkCourse, checkException, checkExam, checkExtraClass, checkMeeting, checkSemester, meetingKey } from './timetableRules'
import type { AppData, ClassMeeting, Course, Exam } from './types'

const data = (): AppData =>
  structuredClone({
    schemaVersion: 2,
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
    preferences: { mode: 'auto', background: 'sky', motion: 'full' },
  } as AppData)

const course = (overrides: Partial<Course> = {}): Course => ({ id: 'new', code: 'NW', name: 'קורס חדש', color: '#336699', ...overrides })
const meeting = (overrides: Partial<ClassMeeting> = {}): ClassMeeting => ({ courseId: 'ds', weekday: 2, start: '08:00', end: '10:00', ...overrides })
const exam = (overrides: Partial<Exam> = {}): Exam => ({ id: 'x1', courseId: 'ds', date: '2027-02-20', ...overrides })

describe('checkCourse', () => {
  it('accepts a normal course', () => {
    expect(checkCourse(data(), course())).toEqual([])
  })

  it('needs a name, a code and a colour like #RRGGBB, with sane lengths', () => {
    expect(checkCourse(data(), course({ name: '   ' }))).toContain('נא להזין שם לקורס')
    expect(checkCourse(data(), course({ code: '' }))).toContain('נא להזין קוד לקורס')
    expect(checkCourse(data(), course({ name: 'א'.repeat(201) }))).toContain('שם הקורס ארוך מדי')
    expect(checkCourse(data(), course({ code: 'x'.repeat(201) }))).toContain('הקוד ארוך מדי')
    expect(checkCourse(data(), course({ color: 'red' }))).toContain('צבע לא תקין')
  })

  it('does not allow a second course with the same id when adding, but allows editing the same one', () => {
    expect(checkCourse(data(), course({ id: 'ds' }))).toContain('כבר יש קורס עם המזהה הזה')
    expect(checkCourse(data(), course({ id: 'ds' }), { editing: true })).toEqual([])
  })

  it('stops at the maximum number of courses', () => {
    const full = data()
    full.courses = Array.from({ length: MAX_LIST_ITEMS }, (_, index) => course({ id: `c${index}` }))
    expect(checkCourse(full, course({ id: 'one-more' }))).toContain('הגעת למספר הקורסים המרבי')
  })
})

describe('checkMeeting', () => {
  it('accepts a class with or without room and building', () => {
    expect(checkMeeting(data(), meeting())).toEqual([])
    expect(checkMeeting(data(), meeting({ room: '204', building: 'B' }))).toEqual([])
  })

  it('refuses an unknown course, a day outside 0-6 and times that are not HH:mm', () => {
    expect(checkMeeting(data(), meeting({ courseId: 'nope' }))).toContain('נא לבחור קורס')
    expect(checkMeeting(data(), meeting({ weekday: 7 as 0 }))).toContain('יום לא תקין')
    expect(checkMeeting(data(), meeting({ start: '8:00' }))).toContain('שעת התחלה לא תקינה')
    expect(checkMeeting(data(), meeting({ end: '25:00' }))).toContain('שעת סיום לא תקינה')
  })

  it('needs the end to be after the start', () => {
    expect(checkMeeting(data(), meeting({ start: '10:00', end: '10:00' }))).toContain('שעת הסיום חייבת להיות אחרי ההתחלה')
    expect(checkMeeting(data(), meeting({ start: '11:00', end: '09:00' }))).toContain('שעת הסיום חייבת להיות אחרי ההתחלה')
  })

  it('refuses a building that is not A, B or C and a room that is empty or too long', () => {
    expect(checkMeeting(data(), meeting({ building: 'Z' as 'A' }))).toContain('בניין לא תקין')
    expect(checkMeeting(data(), meeting({ room: '' }))).toContain('החדר לא יכול להיות ריק')
    expect(checkMeeting(data(), meeting({ room: 'x'.repeat(201) }))).toContain('שם החדר ארוך מדי')
  })

  it('refuses a class that overlaps another class on the same day (any course), but not one on another day or back to back', () => {
    const base = data()
    const existing = base.meetings[0]
    const overlapping = meeting({ courseId: 'la', weekday: existing.weekday, start: existing.start, end: existing.end })
    expect(checkMeeting(base, overlapping)).toContain('כבר יש שיעור בשעות האלה')
    expect(checkMeeting(base, meeting({ weekday: ((existing.weekday + 1) % 7) as 0, start: existing.start, end: existing.end }))).toEqual([])
    expect(checkMeeting(base, meeting({ weekday: existing.weekday, start: existing.end, end: '12:00' }))).toEqual([])
  })

  it('when editing a class it does not collide with itself, but still collides with the others', () => {
    const base = data()
    const [first, second] = base.meetings
    expect(checkMeeting(base, { ...first, end: '11:30' }, { replacing: meetingKey(first) })).toEqual([])
    const clash = { ...first, weekday: second.weekday, start: second.start, end: second.end }
    expect(checkMeeting(base, clash, { replacing: meetingKey(first) })).toContain('כבר יש שיעור בשעות האלה')
  })

  it('stops at the maximum number of classes', () => {
    const full = data()
    full.meetings = Array.from({ length: MAX_LIST_ITEMS }, (_, index) => meeting({ weekday: (index % 7) as 0, start: '08:00', end: '09:00', courseId: 'ds' })).map((m, index) => ({ ...m, courseId: index % 2 ? 'ds' : 'la' }))
    expect(checkMeeting(full, meeting({ weekday: 5, start: '20:00', end: '21:00' }))).toContain('הגעת למספר השיעורים המרבי')
  })
})

describe('meetingKey', () => {
  it('identifies a class by course, day and start time', () => {
    expect(meetingKey(meeting())).toBe('ds|2|08:00')
  })
})

describe('checkExam', () => {
  it('accepts an exam with just a course and a date', () => {
    expect(checkExam(data(), exam())).toEqual([])
    expect(checkExam(data(), exam({ start: '09:00', room: '301', building: 'C', moed: 'B' }))).toEqual([])
  })

  it('refuses an unknown course, a date that does not exist and a bad time, building or moed', () => {
    expect(checkExam(data(), exam({ courseId: 'nope' }))).toContain('נא לבחור קורס')
    expect(checkExam(data(), exam({ date: '2027-02-30' }))).toContain('תאריך לא תקין')
    expect(checkExam(data(), exam({ date: '' }))).toContain('תאריך לא תקין')
    expect(checkExam(data(), exam({ start: '9am' }))).toContain('שעה לא תקינה')
    expect(checkExam(data(), exam({ building: 'Z' as 'A' }))).toContain('בניין לא תקין')
    expect(checkExam(data(), exam({ moed: 'C' as 'A' }))).toContain('מועד לא תקין')
  })

  it('does not allow a second exam with the same id when adding', () => {
    const base = data()
    expect(checkExam(base, exam({ id: base.exams[0].id }))).toContain('כבר יש מבחן עם המזהה הזה')
    expect(checkExam(base, exam({ id: base.exams[0].id }), { editing: true })).toEqual([])
  })

  it('stops at the maximum number of exams', () => {
    const full = data()
    full.exams = Array.from({ length: MAX_LIST_ITEMS }, (_, index) => exam({ id: `e${index}` }))
    expect(checkExam(full, exam({ id: 'one-more' }))).toContain('הגעת למספר המבחנים המרבי')
  })
})

describe('checkSemester', () => {
  it('accepts two real dates in order, a day or a year apart', () => {
    expect(checkSemester({ start: '2027-03-08', end: '2027-03-08' })).toEqual([])
    expect(checkSemester({ start: '2027-03-08', end: '2027-06-30' })).toEqual([])
  })

  it('refuses dates that do not exist, are in the wrong order, or are more than 400 days apart', () => {
    expect(checkSemester({ start: '2027-02-30', end: '2027-06-30' })).toContain('תאריך התחלה לא תקין')
    expect(checkSemester({ start: '2027-03-08', end: '' })).toContain('תאריך סיום לא תקין')
    expect(checkSemester({ start: '2027-06-30', end: '2027-03-08' })).toContain('הסמסטר חייב להסתיים אחרי שהוא מתחיל')
    expect(checkSemester({ start: '2027-01-01', end: '2029-01-01' })).toContain('הסמסטר ארוך מדי')
  })
})

describe('checkException', () => {
  // The sample class: data structures, Mondays (weekday 1) 09:00-11:00. 2026-11-16 is a Monday.
  const cancel = { courseId: 'ds', weekday: 1 as const, start: '09:00', date: '2026-11-16', kind: 'cancelled' as const }

  it('accepts cancelling a class on a day it happens, or moving it to another room', () => {
    expect(checkException(data(), cancel)).toEqual([])
    expect(checkException(data(), { ...cancel, kind: 'changed', room: '301' })).toEqual([])
    expect(checkException(data(), { ...cancel, kind: 'changed', building: 'C' })).toEqual([])
  })

  it('refuses a class that does not exist, or a date that is not that weekday', () => {
    expect(checkException(data(), { ...cancel, start: '15:00' })).toContain('השיעור הזה לא קיים')
    expect(checkException(data(), { ...cancel, date: '2026-11-17' })).toContain('התאריך לא נופל ביום של השיעור')
    expect(checkException(data(), { ...cancel, date: '2026-02-30' })).toContain('תאריך לא תקין')
  })

  it('a changed class needs a new room or building, and a valid one', () => {
    expect(checkException(data(), { ...cancel, kind: 'changed' })).toContain('נא להזין חדר או בניין חדשים')
    expect(checkException(data(), { ...cancel, kind: 'changed', building: 'Z' as 'A' })).toContain('בניין לא תקין')
    expect(checkException(data(), { ...cancel, kind: 'changed', room: '' })).toContain('החדר לא יכול להיות ריק')
  })

  it('refuses a new change when the list is full (the loader would refuse it), but still allows replacing one', () => {
    const base = data()
    base.exceptions = Array.from({ length: MAX_LIST_ITEMS }, () => cancel)
    expect(checkException(base, { ...cancel, date: '2026-11-23' })).toContain('הגעת למספר השינויים המרבי')
    expect(checkException(base, { ...cancel, kind: 'changed', room: '301' })).toEqual([])
  })
})

describe('checkExtraClass', () => {
  const extra = { id: 'x1', courseId: 'ds', date: '2026-11-27', start: '09:00', end: '11:00' }

  it('accepts a makeup class with or without a place', () => {
    expect(checkExtraClass(data(), extra)).toEqual([])
    expect(checkExtraClass(data(), { ...extra, room: '204', building: 'B' })).toEqual([])
  })

  it('refuses an unknown course, a missing date, times out of order or a bad place', () => {
    expect(checkExtraClass(data(), { ...extra, courseId: 'nope' })).toContain('נא לבחור קורס')
    expect(checkExtraClass(data(), { ...extra, date: '' })).toContain('תאריך לא תקין')
    expect(checkExtraClass(data(), { ...extra, start: '12:00' })).toContain('שעת הסיום חייבת להיות אחרי ההתחלה')
    expect(checkExtraClass(data(), { ...extra, building: 'Z' as 'A' })).toContain('בניין לא תקין')
  })

  it('refuses a second makeup class with the same id when adding', () => {
    const base = data()
    base.extraClasses = [extra]
    expect(checkExtraClass(base, extra)).toContain('כבר יש שיעור השלמה עם המזהה הזה')
    expect(checkExtraClass(base, extra, { editing: true })).toEqual([])
  })
})

describe('checkBreak', () => {
  it('accepts dates in order with a label', () => {
    expect(checkBreak(data(), { from: '2026-12-07', to: '2026-12-14', label: 'חנוכה' })).toEqual([])
    expect(checkBreak(data(), { from: '2026-12-07', to: '2026-12-07', label: 'יום שביתה' })).toEqual([])
  })

  it('refuses dates out of order or that do not exist, and an empty or long label', () => {
    expect(checkBreak(data(), { from: '2026-12-14', to: '2026-12-07', label: 'חנוכה' })).toContain('החופשה חייבת להסתיים אחרי שהיא מתחילה')
    expect(checkBreak(data(), { from: '2026-12-32', to: '2026-12-07', label: 'חנוכה' })).toContain('תאריך התחלה לא תקין')
    expect(checkBreak(data(), { from: '2026-12-07', to: '2026-12-14', label: '  ' })).toContain('נא להזין שם לחופשה')
    expect(checkBreak(data(), { from: '2026-12-07', to: '2026-12-14', label: 'א'.repeat(201) })).toContain('שם החופשה ארוך מדי')
  })
})

