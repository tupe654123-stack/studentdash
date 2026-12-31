// The rules for adding or changing a course, a class or an exam. Pure functions that return a list of problems in Hebrew
// (an empty list means fine), used both by the forms (to show what is wrong) and by the reducer (so invalid data can never
// get in). They mirror what the loader (data/validate.ts) accepts: anything allowed here must load back.
import { MAX_LIST_ITEMS, MAX_TEXT_LENGTH } from './limits'
import { termsOfCourse } from './terms'
import type { AppData, Break, ClassException, ClassMeeting, Exam, ExtraClass } from './types'

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const COLOR = /^#[0-9A-Fa-f]{6}$/
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const BUILDINGS: readonly string[] = ['A', 'B', 'C']
const MOEDS: readonly string[] = ['A', 'B']

/** A class has no id: it is told apart by its course, day and start time (also the id of its repeating calendar event). */
export function meetingKey(meeting: { courseId: string; weekday: number; start: string }): string {
  return `${meeting.courseId}|${meeting.weekday}|${meeting.start}`
}

function isRealDate(iso: string): boolean {
  const match = DATE.exec(iso)
  if (!match) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** 0 = Sunday ... 6 = Saturday, for a calendar date like "2026-11-16". */
function weekdayOf(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

/** Problems with a room text, if it is present: it may be missing, but not empty or too long. */
function roomProblems(room: string | undefined): string[] {
  if (room === undefined) return []
  if (room.trim() === '') return ['החדר לא יכול להיות ריק']
  return room.length > MAX_TEXT_LENGTH ? ['שם החדר ארוך מדי'] : []
}

/** The longest semester accepted, in days. */
const MAX_SEMESTER_DAYS = 400

export function checkSemester(semester: { start: string; end: string }): string[] {
  const problems: string[] = []
  const startOk = isRealDate(semester.start)
  const endOk = isRealDate(semester.end)
  if (!startOk) problems.push('תאריך התחלה לא תקין')
  if (!endOk) problems.push('תאריך סיום לא תקין')
  if (startOk && endOk) {
    const days = (Date.parse(`${semester.end}T00:00:00Z`) - Date.parse(`${semester.start}T00:00:00Z`)) / 86_400_000
    if (days < 0) problems.push('הסמסטר חייב להסתיים אחרי שהוא מתחיל')
    else if (days > MAX_SEMESTER_DAYS) problems.push('הסמסטר ארוך מדי')
  }
  return problems
}

export function checkCourse(data: AppData, course: { id: string; code: string; name: string; color: string }, options: { editing?: boolean } = {}): string[] {
  const problems: string[] = []
  if (course.name.trim() === '') problems.push('נא להזין שם לקורס')
  else if (course.name.length > MAX_TEXT_LENGTH) problems.push('שם הקורס ארוך מדי')
  if (course.code.trim() === '') problems.push('נא להזין קוד לקורס')
  else if (course.code.length > MAX_TEXT_LENGTH) problems.push('הקוד ארוך מדי')
  if (!COLOR.test(course.color)) problems.push('צבע לא תקין')
  if (!options.editing) {
    if (data.courses.some((existing) => existing.id === course.id)) problems.push('כבר יש קורס עם המזהה הזה')
    if (data.courses.length >= MAX_LIST_ITEMS) problems.push('הגעת למספר הקורסים המרבי')
  }
  return problems
}

/** `replacing` is the key (see meetingKey) of the class being edited, so it does not clash with itself. */
export function checkMeeting(data: AppData, meeting: ClassMeeting, options: { replacing?: string } = {}): string[] {
  const problems: string[] = []
  if (!data.courses.some((course) => course.id === meeting.courseId)) problems.push('נא לבחור קורס')
  if (!Number.isInteger(meeting.weekday) || meeting.weekday < 0 || meeting.weekday > 6) problems.push('יום לא תקין')
  const startOk = TIME.test(meeting.start)
  const endOk = TIME.test(meeting.end)
  if (!startOk) problems.push('שעת התחלה לא תקינה')
  if (!endOk) problems.push('שעת סיום לא תקינה')
  const ordered = startOk && endOk && meeting.start < meeting.end
  if (startOk && endOk && !ordered) problems.push('שעת הסיום חייבת להיות אחרי ההתחלה')
  if (meeting.building !== undefined && !BUILDINGS.includes(meeting.building)) problems.push('בניין לא תקין')
  problems.push(...roomProblems(meeting.room))
  if (ordered) {
    // Two courses of different semesters may use the same hours.
    const terms = (courseId: string) => data.courses.filter((course) => course.id === courseId).flatMap((course) => termsOfCourse(data, course))
    const own = terms(meeting.courseId)
    const sameTerm = (courseId: string) => own.length === 0 || terms(courseId).some((term) => own.includes(term))
    const clashes = data.meetings.some(
      (other) => sameTerm(other.courseId) && meetingKey(other) !== options.replacing && other.weekday === meeting.weekday && meeting.start < other.end && other.start < meeting.end,
    )
    if (clashes) problems.push('כבר יש שיעור בשעות האלה')
  }
  if (options.replacing === undefined && data.meetings.length >= MAX_LIST_ITEMS) problems.push('הגעת למספר השיעורים המרבי')
  return problems
}

export function checkExam(data: AppData, exam: Exam, options: { editing?: boolean } = {}): string[] {
  const problems: string[] = []
  if (!data.courses.some((course) => course.id === exam.courseId)) problems.push('נא לבחור קורס')
  if (!isRealDate(exam.date)) problems.push('תאריך לא תקין')
  if (exam.start !== undefined && !TIME.test(exam.start)) problems.push('שעה לא תקינה')
  if (exam.building !== undefined && !BUILDINGS.includes(exam.building)) problems.push('בניין לא תקין')
  if (exam.moed !== undefined && !MOEDS.includes(exam.moed)) problems.push('מועד לא תקין')
  problems.push(...roomProblems(exam.room))
  if (!options.editing) {
    if (data.exams.some((existing) => existing.id === exam.id)) problems.push('כבר יש מבחן עם המזהה הזה')
    if (data.exams.length >= MAX_LIST_ITEMS) problems.push('הגעת למספר המבחנים המרבי')
  }
  return problems
}

export function checkException(data: AppData, exception: ClassException): string[] {
  const problems: string[] = []
  const target = data.meetings.find((meeting) => meetingKey(meeting) === meetingKey(exception))
  if (!target) problems.push('השיעור הזה לא קיים')
  if (!isRealDate(exception.date)) problems.push('תאריך לא תקין')
  else if (target && weekdayOf(exception.date) !== exception.weekday) problems.push('התאריך לא נופל ביום של השיעור')
  if (exception.kind === 'changed' && exception.room === undefined && exception.building === undefined) problems.push('נא להזין חדר או בניין חדשים')
  if (exception.building !== undefined && !BUILDINGS.includes(exception.building)) problems.push('בניין לא תקין')
  problems.push(...roomProblems(exception.room))
  // A second change of the same class and date replaces the first, so only a new one makes the list longer.
  const replaces = data.exceptions.some((other) => meetingKey(other) === meetingKey(exception) && other.date === exception.date)
  if (!replaces && data.exceptions.length >= MAX_LIST_ITEMS) problems.push('הגעת למספר השינויים המרבי')
  return problems
}

/** A one-time extra class, for example a makeup lesson. */
export function checkExtraClass(data: AppData, extra: ExtraClass, options: { editing?: boolean } = {}): string[] {
  const problems: string[] = []
  if (!data.courses.some((course) => course.id === extra.courseId)) problems.push('נא לבחור קורס')
  if (!isRealDate(extra.date)) problems.push('תאריך לא תקין')
  const startOk = TIME.test(extra.start)
  const endOk = TIME.test(extra.end)
  if (!startOk) problems.push('שעת התחלה לא תקינה')
  if (!endOk) problems.push('שעת סיום לא תקינה')
  if (startOk && endOk && extra.start >= extra.end) problems.push('שעת הסיום חייבת להיות אחרי ההתחלה')
  if (extra.building !== undefined && !BUILDINGS.includes(extra.building)) problems.push('בניין לא תקין')
  problems.push(...roomProblems(extra.room))
  if (!options.editing) {
    if (data.extraClasses.some((existing) => existing.id === extra.id)) problems.push('כבר יש שיעור השלמה עם המזהה הזה')
    if (data.extraClasses.length >= MAX_LIST_ITEMS) problems.push('הגעת למספר שיעורי ההשלמה המרבי')
  }
  return problems
}

/** A holiday or any period without classes. */
export function checkBreak(data: AppData, period: Break): string[] {
  const problems: string[] = []
  const fromOk = isRealDate(period.from)
  const toOk = isRealDate(period.to)
  if (!fromOk) problems.push('תאריך התחלה לא תקין')
  if (!toOk) problems.push('תאריך סיום לא תקין')
  if (fromOk && toOk && period.from > period.to) problems.push('החופשה חייבת להסתיים אחרי שהיא מתחילה')
  if (period.label.trim() === '') problems.push('נא להזין שם לחופשה')
  else if (period.label.length > MAX_TEXT_LENGTH) problems.push('שם החופשה ארוך מדי')
  if (data.breaks.length >= MAX_LIST_ITEMS) problems.push('הגעת למספר החופשות המרבי')
  return problems
}
