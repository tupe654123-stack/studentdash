// Finds the exams inside the college's own calendar file and puts them into the student's data.
// Such an event is titled "מבחן מועד 1 ציון בחינה - <kind> <lecturer> <course>". Nothing separates the lecturer from the course, so
// the course is recognised by a name that is already known: one the same file uses for classes or assignments, or the student's own.
// Pure: no clock, no storage, no network.
import { createCourse, emptied, hash, plain, roomOf } from './collegeCalendar'
import type { IcsEvent } from './icsImport'
import { checkExam } from './timetableRules'
import type { AppData, Exam } from './types'

export interface CollegeExam {
  /** The whole title in a plain form; it ends with the course. */
  text: string
  /** The course, when the calendar itself names it elsewhere. */
  course?: string
  /** The sitting as the college writes it: "1", "2". */
  sitting: string
  /** "YYYY-MM-DD" */
  date: string
  start?: string
  /** Missing until the college decides on one. */
  room?: string
}

const TITLE = /^\s*(?:מבחן|בחינה)\s+מועד\s+([\p{L}\p{N}]+)/u
const CANCELLED = /\((?:בוטל|מבוטל|לא מתקיים)\)/
const MOEDS: Record<string, Exam['moed']> = { '1': 'A', א: 'A', '2': 'B', ב: 'B' }

/** The longest of the names that the title ends with, as a whole word or words. */
function nameAtEnd(text: string, names: Iterable<string>): string | undefined {
  return [...names].filter((name) => plain(name) !== '' && text.endsWith(` ${plain(name)}`)).sort((a, b) => plain(b).length - plain(a).length)[0]
}

/** The exam an event stands for, or undefined for anything else. `names` are the courses the calendar names elsewhere. */
export function collegeExam(event: IcsEvent, names: Iterable<string>): CollegeExam | undefined {
  const sitting = TITLE.exec(event.summary)?.[1]
  if (sitting === undefined || CANCELLED.test(`${event.summary} ${event.description ?? ''}`)) return undefined
  const text = plain(event.summary)
  const course = nameAtEnd(text, names)
  const room = roomOf(event)
  return { text, ...(course !== undefined && { course }), sitting, date: event.date, ...(event.start && { start: event.start }), ...(room && { room }) }
}

/** The title shown for an exam before it is imported. */
export function examTitle({ sitting }: CollegeExam): string {
  const moed = MOEDS[sitting]
  return `מבחן מועד ${moed === undefined ? sitting : moed === 'A' ? "א'" : "ב'"}`
}

/**
 * Adds the exams that are not in the data yet and updates the ones that changed. `today` is "YYYY-MM-DD"; `knownCourse` finds the
 * student's course by the calendar's name for it.
 *   - An exam is the same one by its course and sitting, so a new date moves it. One typed by hand is recognised by course and date, or
 *     course and sitting. It keeps its own hour and room, unless the date moved or the calendar has a room.
 *   - A new exam that is already past is left out, and an exam that is no longer in the calendar stays.
 *   - An exam whose course nobody named is left out: guessing would put the lecturer's name into the course.
 */
export function applyCollegeExams(
  data: AppData,
  found: readonly CollegeExam[],
  today: string,
  knownCourse: (data: AppData, name: string) => string | undefined,
): { data: AppData; exams: number } {
  let working = data
  if (data.isSample) {
    if (!found.some((item) => item.course !== undefined && item.date >= today)) return { data, exams: 0 }
    working = emptied(data)
  }
  let exams = 0
  const seen = new Map<string, number>()
  const items = [...found].sort((a, b) => a.date.localeCompare(b.date)).flatMap((item) => {
    const name = item.course ?? nameAtEnd(item.text, working.courses.map((course) => course.name))
    if (name === undefined) return []
    const slot = `${plain(name)}|${item.sitting}`
    const earlier = seen.get(slot) ?? 0
    seen.set(slot, earlier + 1)
    // Two exams of one sitting (two parts) are two exams.
    return [{ item, name, id: `e-cal-${hash(earlier === 0 ? slot : `${slot}|${earlier}`)}` }]
  })
  // An exam stands for one of the calendar only. Compared by whole id: an exam from elsewhere may also be called "e-cal-a".
  const taken = new Set(items.map(({ id }) => id))
  for (const { item, name, id } of items) {
    const moed = MOEDS[item.sitting]
    const byId = working.exams.find((exam) => exam.id === id)
    let courseId = byId?.courseId ?? knownCourse(working, name)
    const free = working.exams.filter((exam) => exam.courseId === courseId && !taken.has(exam.id))
    const sameDay = free.find((exam) => exam.date === item.date && (exam.moed === undefined || exam.moed === moed))
    if (byId && sameDay) {
      // An earlier version added a copy next to the student's own exam. The student's one stays.
      working = { ...working, exams: working.exams.filter((exam) => exam !== byId) }
      exams += 1
    }
    const existing = sameDay ?? byId ?? free.find((exam) => exam.date === item.date) ?? free.find((exam) => moed !== undefined && exam.moed === moed)
    if (existing) {
      taken.add(existing.id)
      const next = updated(existing, item, moed, existing.id === id)
      if (JSON.stringify(next) === JSON.stringify(existing) || checkExam(working, next, { editing: true }).length > 0) continue
      working = { ...working, exams: working.exams.map((exam) => (exam === existing ? next : exam)) }
      exams += 1
      continue
    }
    if (item.date < today) continue
    if (courseId === undefined) {
      const created = createCourse(working, name)
      if (!created) continue
      working = { ...working, courses: [...working.courses, created] }
      courseId = created.id
    }
    const exam: Exam = { id, courseId, date: item.date, ...(item.start && { start: item.start }), ...(item.room && { room: item.room }), ...(moed && { moed }) }
    if (checkExam(working, exam).length > 0) continue
    working = { ...working, exams: [...working.exams, exam] }
    exams += 1
  }
  return { data: working, exams }
}

/** `own` = the exam came from the calendar, so its hour follows the calendar too. */
function updated(exam: Exam, item: CollegeExam, moed: Exam['moed'], own: boolean): Exam {
  const moved = exam.date !== item.date
  const next: Exam = { ...exam, date: item.date }
  if (item.start && (moved || exam.start === undefined || own)) next.start = item.start
  if (item.room ? item.room !== exam.room : moved) {
    // The building belongs to the old room.
    delete next.room
    delete next.building
    if (item.room) next.room = item.room
  }
  if (moed && exam.moed === undefined) next.moed = moed
  return next
}
