// Test helper: a year with two semesters, all invented. "ds" and "la" are semester A of the sample data; "net" is a semester B
// course known only from the college calendar; "year" is taught in both. Used only by tests.
import type { AppData, CalendarClass } from '../domain/types'

const weekly = (courseId: string, dates: string[], start: string, end: string): CalendarClass[] => dates.map((date) => ({ courseId, date, start, end, room: '101' }))

export function twoSemesters(data: AppData): AppData {
  return {
    ...data,
    semester: { start: '2026-10-25', end: '2027-01-29' },
    courses: [
      ...data.courses.filter((course) => course.id !== 'os'),
      { id: 'net', code: 'NET', name: 'רשתות (דוגמה)', color: '#4AA3FF', terms: ['2027-b'] },
      { id: 'year', code: 'EN', name: 'אנגלית (דוגמה)', color: '#B48CFF', terms: ['2027-a', '2027-b'] },
    ],
    meetings: data.meetings.filter((meeting) => meeting.courseId !== 'os'),
    calendarClasses: [
      ...weekly('year', ['2026-12-31', '2027-01-07'], '08:00', '09:00'),
      ...weekly('net', ['2027-03-07', '2027-03-14', '2027-03-21'], '10:00', '12:00'),
      ...weekly('year', ['2027-03-11', '2027-03-18'], '08:00', '09:00'),
    ],
    exams: [
      { id: 'ds-a', courseId: 'ds', date: '2027-02-08', start: '09:00', moed: 'A' },
      { id: 'ds-b', courseId: 'ds', date: '2027-04-06', start: '09:00', moed: 'B' },
      { id: 'net-a', courseId: 'net', date: '2027-06-20', start: '09:00', moed: 'A' },
      { id: 'year-b', courseId: 'year', date: '2027-06-27', start: '09:00', moed: 'A' },
    ],
    assignments: [
      { id: 'ds-late', courseId: 'ds', title: 'פרויקט מסכם', due: '2027-03-20T23:59:00', done: false, source: 'ical' },
      { id: 'net-1', courseId: 'net', title: 'תרגיל רשתות', due: '2027-03-25T23:59:00', done: false, source: 'ical' },
    ],
  }
}
