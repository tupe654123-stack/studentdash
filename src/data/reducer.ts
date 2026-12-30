// The one place where app data changes. Pure: it returns a NEW state, never edits the old one.
// To add a new kind of change (say "add assignment"), add a case to Action and to appReducer.
import { applyCollegeCalendar, type CollegeCalendar } from '../domain/collegeClasses'
import { sanitizePreferences } from '../domain/preferences'
import { checkBreak, checkCourse, checkException, checkExam, checkExtraClass, checkMeeting, checkSemester, meetingKey } from '../domain/timetableRules'
import type { AppData, Assignment, Break, ClassException, ClassMeeting, Course, Exam, ExtraClass, PersonalEvent, Preferences, Semester } from '../domain/types'

export type Action =
  | { type: 'toggleAssignment'; id: string }
  | { type: 'replaceAll'; data: AppData }
  | { type: 'setPreferences'; preferences: Partial<Preferences> }
  | { type: 'addAssignment'; assignment: Assignment }
  /** A key set to `undefined` removes that optional field (for example the link). */
  | { type: 'updateAssignment'; id: string; changes: Partial<Omit<Assignment, 'id'>> }
  | { type: 'deleteAssignment'; id: string }
  /** The assignments and classes just read from the college calendar. `now` is the local time, "YYYY-MM-DDTHH:mm". Never touches "done". */
  | { type: 'syncCalendar'; found: CollegeCalendar; now: string }
  | { type: 'addPersonalEvent'; event: PersonalEvent }
  | { type: 'updatePersonalEvent'; id: string; changes: Partial<Omit<PersonalEvent, 'id'>> }
  | { type: 'deletePersonalEvent'; id: string }
  /** The rules of domain/timetableRules.ts decide: an invalid change leaves the data exactly as it was. */
  | { type: 'addCourse'; course: Course }
  | { type: 'updateCourse'; id: string; changes: Partial<Omit<Course, 'id'>> }
  /** Also removes the course's classes, exams and assignments. */
  | { type: 'deleteCourse'; id: string }
  | { type: 'addMeeting'; meeting: ClassMeeting }
  /** `key` is meetingKey(...) of the class to change. A key set to `undefined` removes that optional field (the room). */
  | { type: 'updateMeeting'; key: string; changes: Partial<ClassMeeting> }
  | { type: 'deleteMeeting'; key: string }
  | { type: 'addExam'; exam: Exam }
  | { type: 'updateExam'; id: string; changes: Partial<Omit<Exam, 'id'>> }
  | { type: 'deleteExam'; id: string }
  | { type: 'setSemester'; semester: Semester }
  /** Cancels or moves one date of a repeating class. A second change for the same class and date replaces the first. */
  | { type: 'addException'; exception: ClassException }
  | { type: 'deleteException'; courseId: string; weekday: ClassMeeting['weekday']; start: string; date: string }
  | { type: 'addExtraClass'; extraClass: ExtraClass }
  | { type: 'deleteExtraClass'; id: string }
  | { type: 'addBreak'; break: Break }
  | { type: 'deleteBreak'; from: string; to: string }

/** A copy of `item` with `changes` applied; keys whose new value is undefined are dropped. */
function applyChanges<T extends object>(item: T, changes: Partial<T>): T {
  return Object.fromEntries(Object.entries({ ...item, ...changes }).filter(([, value]) => value !== undefined)) as T
}

export function appReducer(state: AppData, action: Action): AppData {
  switch (action.type) {
    case 'toggleAssignment': {
      if (!state.assignments.some((assignment) => assignment.id === action.id)) return state
      return {
        ...state,
        assignments: state.assignments.map((assignment) =>
          assignment.id === action.id ? { ...assignment, done: !assignment.done } : assignment,
        ),
      }
    }
    case 'setPreferences':
      // Merge, then sanitise: invalid values are replaced and a stale custom colour is dropped.
      return { ...state, preferences: sanitizePreferences({ ...state.preferences, ...action.preferences }) }
    case 'addAssignment':
      return { ...state, assignments: [...state.assignments, action.assignment] }
    case 'updateAssignment': {
      if (!state.assignments.some((a) => a.id === action.id)) return state
      return { ...state, assignments: state.assignments.map((a) => (a.id === action.id ? applyChanges<Assignment>(a, action.changes) : a)) }
    }
    case 'deleteAssignment': {
      if (!state.assignments.some((a) => a.id === action.id)) return state
      return { ...state, assignments: state.assignments.filter((a) => a.id !== action.id) }
    }
    case 'syncCalendar':
      return applyCollegeCalendar(state, action.found, action.now).data
    case 'addPersonalEvent':
      return { ...state, personalEvents: [...state.personalEvents, action.event] }
    case 'updatePersonalEvent': {
      if (!state.personalEvents.some((e) => e.id === action.id)) return state
      return { ...state, personalEvents: state.personalEvents.map((e) => (e.id === action.id ? applyChanges<PersonalEvent>(e, action.changes) : e)) }
    }
    case 'deletePersonalEvent': {
      if (!state.personalEvents.some((e) => e.id === action.id)) return state
      return { ...state, personalEvents: state.personalEvents.filter((e) => e.id !== action.id) }
    }
    case 'addCourse':
      return checkCourse(state, action.course).length === 0 ? { ...state, courses: [...state.courses, action.course] } : state
    case 'updateCourse': {
      const current = state.courses.find((course) => course.id === action.id)
      if (!current) return state
      const next = { ...applyChanges<Course>(current, action.changes), id: current.id }
      if (checkCourse(state, next, { editing: true }).length > 0) return state
      return { ...state, courses: state.courses.map((course) => (course.id === action.id ? next : course)) }
    }
    case 'deleteCourse': {
      if (!state.courses.some((course) => course.id === action.id)) return state
      return {
        ...state,
        courses: state.courses.filter((course) => course.id !== action.id),
        meetings: state.meetings.filter((meeting) => meeting.courseId !== action.id),
        exams: state.exams.filter((exam) => exam.courseId !== action.id),
        assignments: state.assignments.filter((assignment) => assignment.courseId !== action.id),
        exceptions: state.exceptions.filter((exception) => exception.courseId !== action.id),
        extraClasses: state.extraClasses.filter((extra) => extra.courseId !== action.id),
        ...(state.calendarClasses && { calendarClasses: state.calendarClasses.filter((item) => item.courseId !== action.id) }),
      }
    }
    case 'addMeeting':
      return checkMeeting(state, action.meeting).length === 0 ? { ...state, meetings: [...state.meetings, action.meeting] } : state
    case 'updateMeeting': {
      const current = state.meetings.find((meeting) => meetingKey(meeting) === action.key)
      if (!current) return state
      const next = applyChanges<ClassMeeting>(current, action.changes)
      if (checkMeeting(state, next, { replacing: action.key }).length > 0) return state
      // Moving the class to another slot makes its one-time changes meaningless: they belonged to the old slot.
      const exceptions = meetingKey(next) === action.key ? state.exceptions : state.exceptions.filter((exception) => meetingKey(exception) !== action.key)
      return { ...state, exceptions, meetings: state.meetings.map((meeting) => (meetingKey(meeting) === action.key ? next : meeting)) }
    }
    case 'deleteMeeting': {
      if (!state.meetings.some((meeting) => meetingKey(meeting) === action.key)) return state
      return {
        ...state,
        meetings: state.meetings.filter((meeting) => meetingKey(meeting) !== action.key),
        exceptions: state.exceptions.filter((exception) => meetingKey(exception) !== action.key),
      }
    }
    case 'addExam':
      return checkExam(state, action.exam).length === 0 ? { ...state, exams: [...state.exams, action.exam] } : state
    case 'updateExam': {
      const current = state.exams.find((exam) => exam.id === action.id)
      if (!current) return state
      const next = { ...applyChanges<Exam>(current, action.changes), id: current.id }
      if (checkExam(state, next, { editing: true }).length > 0) return state
      return { ...state, exams: state.exams.map((exam) => (exam.id === action.id ? next : exam)) }
    }
    case 'deleteExam': {
      if (!state.exams.some((exam) => exam.id === action.id)) return state
      return { ...state, exams: state.exams.filter((exam) => exam.id !== action.id) }
    }
    case 'setSemester':
      return checkSemester(action.semester).length === 0 ? { ...state, semester: action.semester } : state
    case 'addException': {
      if (checkException(state, action.exception).length > 0) return state
      const { exception } = action
      const others = state.exceptions.filter((existing) => !(meetingKey(existing) === meetingKey(exception) && existing.date === exception.date))
      return { ...state, exceptions: [...others, exception] }
    }
    case 'deleteException': {
      const key = meetingKey(action)
      const remaining = state.exceptions.filter((existing) => !(meetingKey(existing) === key && existing.date === action.date))
      return remaining.length === state.exceptions.length ? state : { ...state, exceptions: remaining }
    }
    case 'addExtraClass':
      return checkExtraClass(state, action.extraClass).length === 0 ? { ...state, extraClasses: [...state.extraClasses, action.extraClass] } : state
    case 'deleteExtraClass': {
      if (!state.extraClasses.some((extra) => extra.id === action.id)) return state
      return { ...state, extraClasses: state.extraClasses.filter((extra) => extra.id !== action.id) }
    }
    case 'addBreak':
      return checkBreak(state, action.break).length === 0 ? { ...state, breaks: [...state.breaks, action.break] } : state
    case 'deleteBreak': {
      const remaining = state.breaks.filter((period) => !(period.from === action.from && period.to === action.to))
      return remaining.length === state.breaks.length ? state : { ...state, breaks: remaining }
    }
    case 'replaceAll':
      return action.data
  }
}
