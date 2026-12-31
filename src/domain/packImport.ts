// Puts the chosen courses of a course pack into the student's data. Pure: it returns new data (or the list of problems) and
// never changes what it was given. The rules the student's own forms use (timetableRules) are used here too, so an import can
// never save something the loader would refuse.
//
// Imported courses get a stable id derived from the pack (institution, track, year, term) and the course key, so importing the
// same pack again (or a newer version of it) UPDATES the same courses instead of making copies. What belongs to the pack is
// replaced on update (the course's classes and the exams that came from the pack); what the student added by hand stays
// (assignments, their own exams, the colour they chose).
import type { CoursePack, PackCourse } from './coursePack'
import { fingerprint } from './fingerprint'
import { termsOfSemester } from './terms'
import { checkBreak, checkCourse, checkExam, checkMeeting, meetingKey } from './timetableRules'
import type { AppData, Break, ClassMeeting, Course, Exam } from './types'

export interface PackSelection {
  /** The keys (CoursePack.courses[].key) of the courses to import. */
  courseKeys: readonly string[]
  /** For a course that has practice groups: the group the student attends, by course key. */
  groups: Readonly<Record<string, string>>
  /** Also take the semester dates of the pack. Sample data always does; real data keeps its own dates unless this is true. */
  useSemester?: boolean
}

export interface PackImportSummary {
  /** Courses that were new to the student's data. */
  added: number
  /** Courses that were already there (from an earlier import) and were refreshed. */
  updated: number
  meetings: number
  exams: number
}

export type PackImportPlan = { ok: true; data: AppData; summary: PackImportSummary } | { ok: false; problems: string[] }

/** The id of a pack's course in the student's data. The same for every version of the same track and term. */
export function packCourseId(pack: Pick<CoursePack, 'institution' | 'track' | 'year' | 'term'> & Partial<CoursePack>, key: string): string {
  return `p${fingerprint(`${pack.institution}|${pack.track}|${pack.year}|${pack.term}`)}-${key}`
}

/** The practice groups a course of the pack has, in order of appearance. */
export function groupsOf(pack: CoursePack, key: string): string[] {
  const groups: string[] = []
  for (const meeting of pack.meetings) {
    if (meeting.course === key && meeting.group !== undefined && !groups.includes(meeting.group)) groups.push(meeting.group)
  }
  return groups
}

const sameBreak = (a: Break, b: Break): boolean => a.from === b.from && a.to === b.to

/** The data a pack import starts from: sample data is thrown away completely, real data is kept. */
function startingPoint(data: AppData, pack: CoursePack): AppData {
  if (!data.isSample) return data
  return { ...data, isSample: false, semester: pack.semester, courses: [], meetings: [], exams: [], assignments: [], personalEvents: [], exceptions: [], extraClasses: [], breaks: [] }
}

function selectionProblems(pack: CoursePack, selection: PackSelection): string[] {
  if (selection.courseKeys.length === 0) return ['נא לבחור לפחות קורס אחד']
  const problems: string[] = []
  for (const key of selection.courseKeys) {
    const course = pack.courses.find((item) => item.key === key)
    if (!course) {
      problems.push('הקורס שנבחר לא נמצא בחבילה')
      continue
    }
    const groups = groupsOf(pack, key)
    if (groups.length > 0 && !groups.includes(selection.groups[key] ?? '')) problems.push(`נא לבחור קבוצה לקורס ${course.name}`)
  }
  return problems
}

/**
 * Puts the pack's part of one course (its entry, classes and pack exams) in `data` and reports what is wrong.
 * The caller has already taken out the course's old classes.
 */
function withCourse(data: AppData, pack: CoursePack, course: PackCourse, group: string | undefined, problems: string[]): AppData {
  const id = packCourseId(pack, course.key)
  const existing = data.courses.find((item) => item.id === id)
  const entry: Course = { id, code: course.code, name: course.name, color: existing?.color ?? course.color, terms: termsOfSemester(pack.semester) }
  for (const problem of checkCourse(data, entry, { editing: existing !== undefined })) problems.push(`${course.name}: ${problem}`)

  let working: AppData = {
    ...data,
    courses: existing ? data.courses.map((item) => (item.id === id ? entry : item)) : [...data.courses, entry],
    exams: data.exams.filter((item) => !item.id.startsWith(`${id}-e`)),
  }

  for (const item of pack.meetings) {
    if (item.course !== course.key || (item.group !== undefined && item.group !== group)) continue
    const meeting: ClassMeeting = { courseId: id, weekday: item.weekday, start: item.start, end: item.end, ...(item.room !== undefined && { room: item.room }), ...(item.building !== undefined && { building: item.building }) }
    for (const problem of checkMeeting(working, meeting)) problems.push(`${course.name}: ${problem}`)
    working = { ...working, meetings: [...working.meetings, meeting] }
  }

  pack.exams
    .filter((item) => item.course === course.key)
    .forEach((item, index) => {
      const exam: Exam = { id: `${id}-e${index}`, courseId: id, date: item.date, ...(item.start !== undefined && { start: item.start }), ...(item.room !== undefined && { room: item.room }), ...(item.building !== undefined && { building: item.building }), ...(item.moed !== undefined && { moed: item.moed }) }
      for (const problem of checkExam(working, exam)) problems.push(`${course.name}: ${problem}`)
      working = { ...working, exams: [...working.exams, exam] }
    })

  return working
}

export function planPackImport(data: AppData, pack: CoursePack, selection: PackSelection): PackImportPlan {
  const early = selectionProblems(pack, selection)
  if (early.length > 0) return { ok: false, problems: early }

  const problems: string[] = []
  const start = startingPoint(data, pack)
  const ids = new Set(selection.courseKeys.map((key) => packCourseId(pack, key)))
  // The old classes of every chosen course go first: an update may move one course into the hours another one just left.
  let working: AppData = {
    ...start,
    ...(selection.useSemester && { semester: { ...pack.semester } }),
    meetings: start.meetings.filter((item) => !ids.has(item.courseId)),
  }
  let added = 0
  let updated = 0
  for (const key of selection.courseKeys) {
    const course = pack.courses.find((item) => item.key === key)!
    if (start.courses.some((item) => item.id === packCourseId(pack, key))) updated += 1
    else added += 1
    working = withCourse(working, pack, course, selection.groups[key], problems)
  }

  for (const period of pack.breaks) {
    if (working.breaks.some((item) => sameBreak(item, period))) continue
    for (const problem of checkBreak(working, period)) problems.push(`${period.label}: ${problem}`)
    working = { ...working, breaks: [...working.breaks, period] }
  }
  if (problems.length > 0) return { ok: false, problems: [...new Set(problems)] }

  const classKeys = new Set(working.meetings.map(meetingKey))
  const data2: AppData = { ...working, exceptions: working.exceptions.filter((item) => classKeys.has(meetingKey(item))) }
  return {
    ok: true,
    data: data2,
    summary: { added, updated, meetings: data2.meetings.filter((item) => ids.has(item.courseId)).length, exams: data2.exams.filter((item) => ids.has(item.courseId)).length },
  }
}
