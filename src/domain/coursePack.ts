// A "course pack": the courses, weekly classes, exams, semester dates and breaks of one study track and term, written so that
// it can be shared as text or published in the catalog. A pack never holds anything personal (no assignments, events, links or
// notes), and it is checked with the same rules as the app's own data, so a pack that passes can always be imported.
// Pure: no clock, no storage. Turning a pack into text is data/packText.ts; importing it into the data is packImport.ts.
import { fingerprint } from './fingerprint'
import { MAX_LIST_ITEMS, MAX_TEXT_LENGTH } from './limits'
import { checkBreak, checkCourse, checkExam, checkMeeting, checkSemester } from './timetableRules'
import type { AppData, Break, Building, ClassMeeting, Exam, Semester } from './types'

/** The biggest pack accepted, as JSON text in UTF-8 bytes. */
export const MAX_PACK_BYTES = 100_000

/** The longest list of problems reported at once (the first ones are what the person needs to see). */
const MAX_REPORTED_PROBLEMS = 10
const MAX_PACK_COURSES = 100
const MAX_PACK_EXAMS = 300
const MAX_PACK_BREAKS = 60
const MAX_GROUP_LENGTH = 40

export const PACK_TERMS = ['a', 'b', 'summer'] as const
export type PackTerm = (typeof PACK_TERMS)[number]

const KEY = /^[a-z0-9-]{1,30}$/
// Anything that looks like a web address: a scheme, "://", or a leading www.
const LINK = /(https?:|:\/\/|www\.)/i
const BUILDINGS: readonly string[] = ['A', 'B', 'C']

export interface PackCourse {
  key: string
  name: string
  code: string
  color: string
}

export interface PackMeeting {
  course: string
  weekday: ClassMeeting['weekday']
  start: string
  end: string
  room?: string
  building?: Building
  /** A practice group (for example "תרגול 2"). A student imports the classes without a group plus those of one group. */
  group?: string
}

export interface PackExam {
  course: string
  date: string
  start?: string
  room?: string
  building?: Building
  moed?: 'A' | 'B'
}

export interface CoursePack {
  v: 1
  kind: 'course-pack'
  institution: string
  track: string
  /** Year of study, 1 and up. */
  year: number
  term: PackTerm
  title: string
  /** Raised by one on every re-publish of the same pack. */
  version: number
  semester: Semester
  breaks: Break[]
  courses: PackCourse[]
  meetings: PackMeeting[]
  exams: PackExam[]
}

export type PackMeta = Pick<CoursePack, 'institution' | 'track' | 'year' | 'term' | 'title' | 'version'>

export type ParsedPack = { ok: true; pack: CoursePack } | { ok: false; errors: string[] }

const YEAR_LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט']
export const PACK_TERM_LABELS: Readonly<Record<PackTerm, string>> = { a: 'סמסטר א׳', b: 'סמסטר ב׳', summer: 'סמסטר קיץ' }

/** "שנה ב׳" for 2. */
export function packYearLabel(year: number): string {
  return `שנה ${YEAR_LETTERS[year - 1] ?? year}׳`
}

/** The title people see: "מדעי המחשב, שנה ב׳, סמסטר א׳". */
export function packTitle(meta: Pick<CoursePack, 'track' | 'year' | 'term'>): string {
  return `${meta.track}, ${packYearLabel(meta.year)}, ${PACK_TERM_LABELS[meta.term]}`
}

/** The id an import gave a course: "p<fingerprint>-<key>" (see packImport.ts). */
const IMPORTED_ID = /^p[a-z0-9]{1,7}-(.+)$/

/**
 * The key of every course, by course id. It comes from the course's own id, so it stays the same whatever else is shared,
 * added or deleted: a key that moved to another course would make a friend's update overwrite the wrong course.
 * A course that came from a pack gets its original key back, so sharing a pack onwards keeps it the same pack.
 */
function courseKeys(data: AppData): Map<string, string> {
  const keys = new Map<string, string>()
  const taken = new Set<string>()
  for (const { id } of data.courses) {
    const wanted = IMPORTED_ID.exec(id)?.[1] ?? id
    const key = KEY.test(wanted) && !taken.has(wanted) ? wanted : `k${fingerprint(id)}`
    keys.set(id, key)
    taken.add(key)
  }
  return keys
}

/**
 * The pack for the chosen courses of the user's data: only the timetable, never anything personal. Fields are copied one by
 * one, so a field added to the app's data later is not shared by accident. The label of a break is free text the user typed,
 * so only the breaks passed in `breaks` are included.
 */
export function buildCoursePack(data: AppData, meta: PackMeta, courseIds: readonly string[], breaks: readonly Break[] = []): CoursePack {
  const chosen = data.courses.filter((course) => courseIds.includes(course.id))
  const chosenIds = new Set(chosen.map((course) => course.id))
  const keys = courseKeys(data)
  const keyOf = (courseId: string): string => keys.get(courseId)!

  return {
    v: 1,
    kind: 'course-pack',
    institution: meta.institution,
    track: meta.track,
    year: meta.year,
    term: meta.term,
    title: meta.title,
    version: meta.version,
    semester: { start: data.semester.start, end: data.semester.end },
    breaks: breaks.map((item) => ({ from: item.from, to: item.to, label: item.label })),
    courses: chosen.map((course) => ({ key: keyOf(course.id), name: course.name, code: course.code, color: course.color })),
    meetings: data.meetings.filter((item) => chosenIds.has(item.courseId)).map(packMeeting(keyOf)),
    exams: data.exams.filter((item) => chosenIds.has(item.courseId)).map(packExam(keyOf)),
  }
}

const packMeeting =
  (keyOf: (courseId: string) => string) =>
  (item: ClassMeeting): PackMeeting => ({
    course: keyOf(item.courseId),
    weekday: item.weekday,
    start: item.start,
    end: item.end,
    ...(item.room !== undefined && { room: item.room }),
    ...(item.building !== undefined && { building: item.building }),
  })

const packExam =
  (keyOf: (courseId: string) => string) =>
  (item: Exam): PackExam => ({
    course: keyOf(item.courseId),
    date: item.date,
    ...(item.start !== undefined && { start: item.start }),
    ...(item.room !== undefined && { room: item.room }),
    ...(item.building !== undefined && { building: item.building }),
    ...(item.moed !== undefined && { moed: item.moed }),
  })

// ---------- checking ----------

type Raw = Record<string, unknown>

const isObject = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value)

class Problems {
  readonly list: string[] = []
  add(message: string): void {
    if (this.list.length < MAX_REPORTED_PROBLEMS) this.list.push(message)
  }
}

/** A required text: not empty, not too long, no link. */
function text(raw: Raw, field: string, where: string, problems: Problems): string {
  const value = raw[field]
  if (typeof value !== 'string' || value.trim() === '') {
    problems.add(`${where}: חסר ${field}`)
    return ''
  }
  if (value.length > MAX_TEXT_LENGTH) problems.add(`${where}: ${field} ארוך מדי`)
  if (LINK.test(value)) problems.add(`${where}: חבילה לא יכולה להכיל קישורים`)
  return value
}

/** An optional text (room): missing is fine, a wrong type or a link is not. */
function optionalText(raw: Raw, field: string, where: string, problems: Problems): string | undefined {
  if (raw[field] === undefined) return undefined
  const value = raw[field]
  if (typeof value !== 'string') {
    problems.add(`${where}: ${field} לא תקין`)
    return undefined
  }
  if (LINK.test(value)) problems.add(`${where}: חבילה לא יכולה להכיל קישורים`)
  return value
}

function building(raw: Raw, where: string, problems: Problems): Building | undefined {
  const value = raw.building
  if (value === undefined) return undefined
  if (typeof value !== 'string' || !BUILDINGS.includes(value)) {
    problems.add(`${where}: בניין לא תקין`)
    return undefined
  }
  return value as Building
}

function list(raw: Raw, field: string, max: number, problems: Problems): Raw[] {
  const value = raw[field]
  if (!Array.isArray(value)) {
    problems.add(`חסרה רשימה: ${field}`)
    return []
  }
  if (value.length > max) {
    problems.add(`יותר מדי פריטים ב-${field}`)
    return []
  }
  return value.filter((item): item is Raw => {
    const ok = isObject(item)
    if (!ok) problems.add(`פריט לא תקין ב-${field}`)
    return ok
  })
}

/** The fields of the pack itself (not the lists). Wrong ones are reported; `pack` is only used when there are no problems. */
function header(raw: Raw, problems: Problems): Omit<CoursePack, 'semester' | 'breaks' | 'courses' | 'meetings' | 'exams'> {
  if (raw.kind !== 'course-pack') problems.add('זה לא קובץ של חבילת קורסים')
  if (raw.v !== 1) problems.add('גרסת החבילה לא נתמכת')
  const year = raw.year
  if (typeof year !== 'number' || !Number.isInteger(year) || year < 1 || year > 9) problems.add('שנת הלימוד לא תקינה')
  const term = raw.term
  if (typeof term !== 'string' || !PACK_TERMS.includes(term as PackTerm)) problems.add('הסמסטר לא תקין')
  const version = raw.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) problems.add('מספר הגרסה לא תקין')
  return {
    v: 1,
    kind: 'course-pack',
    institution: text(raw, 'institution', 'חבילה', problems),
    track: text(raw, 'track', 'חבילה', problems),
    year: year as number,
    term: term as PackTerm,
    title: text(raw, 'title', 'חבילה', problems),
    version: version as number,
  }
}

/** The pack as a plain data object, so the app's own rules (timetableRules) can check each item. */
function asData(pack: Omit<CoursePack, 'exams'> & { exams: PackExam[] }): AppData {
  return {
    schemaVersion: 2,
    preferences: { mode: 'auto', background: 'sky', motion: 'full' },
    isSample: false,
    semester: pack.semester,
    courses: pack.courses.map((course) => ({ id: course.key, code: course.code, name: course.name, color: course.color })),
    meetings: [],
    exams: [],
    assignments: [],
    personalEvents: [],
    exceptions: [],
    extraClasses: [],
    breaks: [],
  }
}

export function parseCoursePack(raw: unknown): ParsedPack {
  const problems = new Problems()
  if (!isObject(raw)) return { ok: false, errors: ['זה לא קובץ של חבילת קורסים'] }
  if (new TextEncoder().encode(JSON.stringify(raw)).length > MAX_PACK_BYTES) return { ok: false, errors: ['החבילה גדולה מדי'] }

  const head = header(raw, problems)
  const semesterRaw = isObject(raw.semester) ? raw.semester : {}
  const semester: Semester = { start: String(semesterRaw.start ?? ''), end: String(semesterRaw.end ?? '') }
  for (const problem of checkSemester(semester)) problems.add(`סמסטר: ${problem}`)

  const courses: PackCourse[] = list(raw, 'courses', MAX_PACK_COURSES, problems).map((item, index) => ({
    key: text(item, 'key', `קורס ${index + 1}`, problems),
    name: text(item, 'name', `קורס ${index + 1}`, problems),
    code: text(item, 'code', `קורס ${index + 1}`, problems),
    color: typeof item.color === 'string' ? item.color : '',
  }))
  const keys = new Set<string>()
  courses.forEach((course, index) => {
    const where = `קורס ${index + 1}`
    if (!KEY.test(course.key)) problems.add(`${where}: מזהה הקורס חייב להיות באותיות אנגליות קטנות, מספרים ומקפים`)
    if (keys.has(course.key)) problems.add(`${where}: מזהה הקורס מופיע פעמיים`)
    keys.add(course.key)
  })
  const base = asData({ ...head, semester, breaks: [], courses, meetings: [], exams: [] })
  courses.forEach((course, index) => {
    for (const problem of checkCourse(base, { id: course.key, code: course.code, name: course.name, color: course.color }, { editing: true })) {
      problems.add(`קורס ${index + 1}: ${problem}`)
    }
  })

  const meetings: PackMeeting[] = list(raw, 'meetings', MAX_LIST_ITEMS, problems).map((item, index) => {
    const where = `שיעור ${index + 1}`
    const meeting: PackMeeting = {
      course: String(item.course ?? ''),
      weekday: item.weekday as ClassMeeting['weekday'],
      start: String(item.start ?? ''),
      end: String(item.end ?? ''),
    }
    const room = optionalText(item, 'room', where, problems)
    const place = building(item, where, problems)
    const group = optionalText(item, 'group', where, problems)
    if (group !== undefined && (group.trim() === '' || group.length > MAX_GROUP_LENGTH)) problems.add(`${where}: שם הקבוצה לא תקין`)
    if (!keys.has(meeting.course)) problems.add(`${where}: הקורס לא נמצא בחבילה`)
    for (const problem of checkMeeting(base, { courseId: meeting.course, weekday: meeting.weekday, start: meeting.start, end: meeting.end, room, building: place }, { replacing: 'pack' })) {
      if (problem !== 'נא לבחור קורס') problems.add(`${where}: ${problem}`)
    }
    return { ...meeting, ...(room !== undefined && { room }), ...(place !== undefined && { building: place }), ...(group !== undefined && { group }) }
  })

  const exams: PackExam[] = list(raw, 'exams', MAX_PACK_EXAMS, problems).map((item, index) => {
    const where = `מבחן ${index + 1}`
    const room = optionalText(item, 'room', where, problems)
    const place = building(item, where, problems)
    const exam: PackExam = {
      course: String(item.course ?? ''),
      date: String(item.date ?? ''),
      ...(typeof item.start === 'string' && { start: item.start }),
      ...(room !== undefined && { room }),
      ...(place !== undefined && { building: place }),
      ...(typeof item.moed === 'string' && { moed: item.moed as 'A' | 'B' }),
    }
    if (!keys.has(exam.course)) problems.add(`${where}: הקורס לא נמצא בחבילה`)
    for (const problem of checkExam(base, { id: `pack-${index}`, courseId: exam.course, date: exam.date, start: exam.start, room, building: place, moed: exam.moed }, { editing: true })) {
      if (problem !== 'נא לבחור קורס') problems.add(`${where}: ${problem}`)
    }
    return exam
  })

  const breaks: Break[] = list(raw, 'breaks', MAX_PACK_BREAKS, problems).map((item, index) => {
    const period: Break = { from: String(item.from ?? ''), to: String(item.to ?? ''), label: String(item.label ?? '') }
    for (const problem of checkBreak(base, period)) problems.add(`חופשה ${index + 1}: ${problem}`)
    if (LINK.test(period.label)) problems.add(`חופשה ${index + 1}: חבילה לא יכולה להכיל קישורים`)
    return period
  })

  if (problems.list.length > 0) return { ok: false, errors: problems.list }
  return { ok: true, pack: { ...head, semester, breaks, courses, meetings, exams } }
}
