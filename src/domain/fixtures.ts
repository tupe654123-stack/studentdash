// Shared test data for domain tests. It mirrors data/seed.example.json (sample data, not real).
import type { Assignment, ClassMeeting, Course, Exam, Semester } from './types'

/** Shorthand for a local Date: d(2026, 11, 16, 9, 30) is 16 Nov 2026 09:30. Month is 1-12. */
export function d(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  return new Date(year, month - 1, day, hour, minute)
}

export const SEMESTER: Semester = { start: '2026-10-25', end: '2027-01-29' }

export const COURSES: Course[] = [
  { id: 'ds', code: 'DS', name: 'מבני נתונים (דוגמה)', color: '#F5C842' },
  { id: 'la', code: 'LA', name: 'אלגברה לינארית (דוגמה)', color: '#35D6B7' },
  { id: 'os', code: 'OS', name: 'מערכות הפעלה (דוגמה)', color: '#4AA3FF' },
]

export const MEETINGS: ClassMeeting[] = [
  { courseId: 'ds', weekday: 1, start: '09:00', end: '11:00', room: '204', building: 'B' },
  { courseId: 'la', weekday: 1, start: '12:00', end: '14:00', room: '110', building: 'A' },
  { courseId: 'os', weekday: 3, start: '10:00', end: '12:00', room: '301', building: 'C' },
]

export const EXAMS: Exam[] = [
  { id: 'e1', courseId: 'ds', date: '2027-02-08', start: '09:00', room: 'TBD', moed: 'A' },
]

export const ASSIGNMENTS: Assignment[] = [
  { id: 'a1', courseId: 'ds', title: 'תרגיל 1 (דוגמה)', due: '2026-11-23T23:59:00', done: false, source: 'manual' },
]

export const SCHEDULE = { semester: SEMESTER, meetings: MEETINGS }
