// The shapes of all StudentDash data. Taken from docs/SPEC.md.
// If you add a field here, also add a migration step in src/data/migrate.ts.

export type Building = 'A' | 'B' | 'C'

export interface Course {
  id: string
  code: string
  name: string
  /** Hex color like "#F5C842". Becomes the CSS variable --c for this course. */
  color: string
}

export interface ClassMeeting {
  courseId: string
  /** 0 = Sunday ... 6 = Saturday (same as Date.getDay()). */
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6
  /** "HH:mm", local time. */
  start: string
  end: string
  room: string
  building: Building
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
  source: 'manual' | 'ical'
}

/** Everything the app stores on the phone, as one versioned blob. */
export interface AppData {
  schemaVersion: 1
  /** True while showing built-in sample data ("נתוני דוגמה"). */
  isSample: boolean
  semester: Semester
  courses: Course[]
  meetings: ClassMeeting[]
  exams: Exam[]
  assignments: Assignment[]
}
