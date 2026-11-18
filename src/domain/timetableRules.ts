// The rules for adding or changing a course, a class or an exam. Pure functions that return a list of problems in Hebrew
// (an empty list means fine), used both by the forms (to show what is wrong) and by the reducer (so invalid data can never
// get in). They mirror what the loader (data/validate.ts) accepts: anything allowed here must load back.
import { MAX_LIST_ITEMS, MAX_TEXT_LENGTH } from './limits'
import type { AppData, ClassMeeting, Exam } from './types'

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
    const clashes = data.meetings.some(
      (other) => meetingKey(other) !== options.replacing && other.weekday === meeting.weekday && meeting.start < other.end && other.start < meeting.end,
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
