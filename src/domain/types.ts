// The shapes of all UniDash data. Taken from docs/SPEC.md.
// If you add a field here, also add a migration step in src/data/migrate.ts.

export type Building = 'A' | 'B' | 'C'

export interface Course {
  id: string
  code: string
  name: string
  /** Hex color like "#F5C842". Becomes the CSS variable --c for this course. */
  color: string
  /** The semesters it is taught in, like "2027-a". Missing: worked out from the rest of the data. See domain/terms.ts. */
  terms?: string[]
}

export interface ClassMeeting {
  courseId: string
  /** 0 = Sunday ... 6 = Saturday (same as Date.getDay()). */
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6
  /** "HH:mm", local time. */
  start: string
  end: string
  /** Optional: a college without room codes, or a class whose room is not known yet. */
  room?: string
  /** Optional, and only the buildings of the college (A, B, C). */
  building?: Building
}

/**
 * A one-time change to one date of a repeating class (found by course, weekday and start time):
 * cancelled that day, or held in another room or building.
 */
export interface ClassException {
  courseId: string
  weekday: ClassMeeting['weekday']
  /** "HH:mm": the start of the repeating class this change applies to. */
  start: string
  /** "YYYY-MM-DD" of the day it applies to. */
  date: string
  kind: 'cancelled' | 'changed'
  /** For "changed": the new place (at least one of the two). */
  room?: string
  building?: Building
}

/** An extra one-time class, for example a makeup lesson. */
export interface ExtraClass {
  id: string
  courseId: string
  /** "YYYY-MM-DD" */
  date: string
  start: string
  end: string
  room?: string
  building?: Building
}

/** One class on one date, read from the college calendar. Each reading replaces the whole list. */
export interface CalendarClass {
  courseId: string
  /** "YYYY-MM-DD" */
  date: string
  start: string
  end: string
  /** The place as the calendar writes it. */
  room?: string
}

/** A period with no classes, for example a holiday. Both dates count. */
export interface Break {
  from: string
  to: string
  label: string
}

/** ISO dates "YYYY-MM-DD". Meetings repeat weekly inside this range, both ends included. */
export interface Semester {
  start: string
  end: string
}

export interface Exam {
  id: string
  courseId: string
  /** "YYYY-MM-DD" */
  date: string
  /** "HH:mm" */
  start?: string
  room?: string
  building?: Building
  moed?: 'A' | 'B'
}

export interface Assignment {
  id: string
  courseId: string
  title: string
  /** Local datetime like "2026-11-23T23:59:00". */
  due: string
  done: boolean
  url?: string
  pdfUrl?: string
  /** How many minutes before the due time to remind in the calendar. 0 = no reminder. Missing = the default (one day). */
  remindMinutes?: number
  source: 'manual' | 'ical'
  /** The college calendar showed a submission when it was last read. Never changes `done`: only the student marks that. */
  college?: 'submitted'
}

/** Something the user adds by hand that is not a class, exam or assignment (a meeting, a birthday...). */
export interface PersonalEvent {
  id: string
  title: string
  /** "YYYY-MM-DD" */
  date: string
  /** "HH:mm". Without a start the event lasts all day. */
  start?: string
  /** "HH:mm", only together with a start. */
  end?: string
  note?: string
}

/** Light, dark, or "auto" (follow the phone's setting). */
export type Mode = 'light' | 'dark' | 'auto'
export type BackgroundId = 'sky' | 'coral' | 'mist' | 'night'
/** How much the app moves: all animations, calmer and slower, or none (saves battery). */
export type Motion = 'full' | 'calm' | 'off'

export interface Preferences {
  mode: Mode
  /** What is behind every screen on the phone. It also decides the app's colours. */
  background: BackgroundId
  motion: Motion
}

/** Everything the app stores on the phone, as one versioned blob. */
export interface AppData {
  schemaVersion: 2
  preferences: Preferences
  /** True while showing built-in sample data ("נתוני דוגמה"). */
  isSample: boolean
  semester: Semester
  courses: Course[]
  meetings: ClassMeeting[]
  exams: Exam[]
  assignments: Assignment[]
  /** Added by hand. Older saved data has none: it loads as an empty list. */
  personalEvents: PersonalEvent[]
  /** One-time changes to repeating classes. Older saved data has none: it loads as an empty list. */
  exceptions: ClassException[]
  extraClasses: ExtraClass[]
  breaks: Break[]
  /** Present only when the college calendar was read. See domain/collegeClasses.ts. */
  calendarClasses?: CalendarClass[]
}
