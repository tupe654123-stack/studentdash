import { describe, expect, it } from 'vitest'
import { meetingKey } from '../domain/timetableRules'
import { appReducer } from './reducer'
import { SAMPLE_DATA } from './sampleData'
import { parseAppData } from './validate'

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

describe('appReducer', () => {
  it('toggleAssignment flips done on that assignment only', () => {
    const state = deepFreeze(structuredClone(SAMPLE_DATA))
    const next = appReducer(state, { type: 'toggleAssignment', id: 'a1' })
    expect(next.assignments[0].done).toBe(true)
    expect(appReducer(next, { type: 'toggleAssignment', id: 'a1' }).assignments[0].done).toBe(false)
  })

  it('does not mutate the previous state', () => {
    const state = deepFreeze(structuredClone(SAMPLE_DATA))
    expect(() => appReducer(state, { type: 'toggleAssignment', id: 'a1' })).not.toThrow()
    expect(state.assignments[0].done).toBe(false)
  })

  it('returns the very same state object for an unknown id', () => {
    expect(appReducer(SAMPLE_DATA, { type: 'toggleAssignment', id: 'nope' })).toBe(SAMPLE_DATA)
  })

  it('setPreferences changes only the given preferences and does not mutate the old state', () => {
    const state = deepFreeze(structuredClone(SAMPLE_DATA))
    const next = appReducer(state, { type: 'setPreferences', preferences: { mode: 'dark' } })
    expect(next.preferences).toEqual({ ...SAMPLE_DATA.preferences, mode: 'dark' })
    expect(next.courses).toBe(state.courses)
    expect(state.preferences.mode).toBe('auto')
  })

  it('setPreferences sanitises invalid values and drops a stale custom colour', () => {
    const custom = appReducer(SAMPLE_DATA, {
      type: 'setPreferences',
      preferences: { palette: 'custom', customColor: '#ff00aa' },
    })
    expect(custom.preferences).toMatchObject({ palette: 'custom', customColor: '#ff00aa' })
    const back = appReducer(custom, { type: 'setPreferences', preferences: { palette: 'mint' } })
    expect(back.preferences).not.toHaveProperty('customColor')
    const bad = appReducer(SAMPLE_DATA, { type: 'setPreferences', preferences: { mode: 'neon' as never } })
    expect(bad.preferences.mode).toBe('auto')
  })

  it('replaceAll swaps in the new data, including isSample', () => {
    const imported = { ...SAMPLE_DATA, isSample: false }
    expect(appReducer(SAMPLE_DATA, { type: 'replaceAll', data: imported })).toEqual(imported)
  })

  describe('manual assignments', () => {
    const fresh = { id: 'a-new', courseId: 'ds', title: 'פרויקט', due: '2026-12-01T23:59:00', done: false, source: 'manual' as const }

    it('addAssignment appends the assignment', () => {
      const next = appReducer(deepFreeze(structuredClone(SAMPLE_DATA)), { type: 'addAssignment', assignment: fresh })
      expect(next.assignments.at(-1)).toEqual(fresh)
      expect(next.assignments).toHaveLength(SAMPLE_DATA.assignments.length + 1)
    })

    it('updateAssignment changes only the given fields of that assignment', () => {
      const next = appReducer(deepFreeze(structuredClone(SAMPLE_DATA)), { type: 'updateAssignment', id: 'a1', changes: { title: 'שם חדש' } })
      expect(next.assignments[0]).toEqual({ ...SAMPLE_DATA.assignments[0], title: 'שם חדש' })
    })

    it('updateAssignment can remove the optional link by passing undefined', () => {
      const withUrl = appReducer(SAMPLE_DATA, { type: 'updateAssignment', id: 'a1', changes: { url: 'https://example.com/x' } })
      const cleared = appReducer(withUrl, { type: 'updateAssignment', id: 'a1', changes: { url: undefined } })
      expect('url' in cleared.assignments[0]).toBe(false)
    })

    it('deleteAssignment removes it', () => {
      const next = appReducer(SAMPLE_DATA, { type: 'deleteAssignment', id: 'a1' })
      expect(next.assignments.find((a) => a.id === 'a1')).toBeUndefined()
    })

    it('an unknown id changes nothing (same object)', () => {
      expect(appReducer(SAMPLE_DATA, { type: 'updateAssignment', id: 'nope', changes: { title: 'x' } })).toBe(SAMPLE_DATA)
      expect(appReducer(SAMPLE_DATA, { type: 'deleteAssignment', id: 'nope' })).toBe(SAMPLE_DATA)
    })
  })

  describe('personal events', () => {
    const event = { id: 'p1', title: 'פגישה', date: '2026-11-24', start: '14:00', end: '15:00' }

    it('add, update and delete', () => {
      const added = appReducer(deepFreeze(structuredClone(SAMPLE_DATA)), { type: 'addPersonalEvent', event })
      expect(added.personalEvents).toEqual([event])
      const updated = appReducer(added, { type: 'updatePersonalEvent', id: 'p1', changes: { title: 'פגישה חדשה' } })
      expect(updated.personalEvents[0].title).toBe('פגישה חדשה')
      const deleted = appReducer(updated, { type: 'deletePersonalEvent', id: 'p1' })
      expect(deleted.personalEvents).toEqual([])
    })

    it('an unknown id changes nothing', () => {
      expect(appReducer(SAMPLE_DATA, { type: 'deletePersonalEvent', id: 'nope' })).toBe(SAMPLE_DATA)
    })
  })

  describe('courses', () => {
    const fresh = () => deepFreeze(structuredClone(SAMPLE_DATA))
    const newCourse = { id: 'net', code: 'NT', name: 'רשתות', color: '#AA5500' }

    it('addCourse adds a valid course and ignores an invalid or duplicate one', () => {
      const state = fresh()
      expect(appReducer(state, { type: 'addCourse', course: newCourse }).courses.at(-1)).toEqual(newCourse)
      expect(appReducer(state, { type: 'addCourse', course: { ...newCourse, name: '  ' } })).toBe(state)
      expect(appReducer(state, { type: 'addCourse', course: { ...newCourse, id: 'ds' } })).toBe(state)
    })

    it('updateCourse changes a course, keeps its id, and ignores unknown ids and invalid changes', () => {
      const state = fresh()
      const next = appReducer(state, { type: 'updateCourse', id: 'ds', changes: { name: 'מבנים', color: '#112233' } })
      expect(next.courses[0]).toMatchObject({ id: 'ds', name: 'מבנים', color: '#112233' })
      expect(appReducer(state, { type: 'updateCourse', id: 'nope', changes: { name: 'x' } })).toBe(state)
      expect(appReducer(state, { type: 'updateCourse', id: 'ds', changes: { color: 'red' } })).toBe(state)
    })

    it('deleteCourse removes the course and everything that belongs to it, and nothing else', () => {
      const state = fresh()
      const next = appReducer(state, { type: 'deleteCourse', id: 'ds' })
      expect(next.courses.map((c) => c.id)).not.toContain('ds')
      expect(next.meetings.some((m) => m.courseId === 'ds')).toBe(false)
      expect(next.exams.some((e) => e.courseId === 'ds')).toBe(false)
      expect(next.assignments.some((a) => a.courseId === 'ds')).toBe(false)
      expect(next.meetings.length).toBe(state.meetings.filter((m) => m.courseId !== 'ds').length)
      expect(next.courses.length).toBe(state.courses.length - 1)
      expect(appReducer(state, { type: 'deleteCourse', id: 'nope' })).toBe(state)
    })
  })

  describe('classes', () => {
    const fresh = () => deepFreeze(structuredClone(SAMPLE_DATA))
    const tuesday = { courseId: 'ds', weekday: 2 as const, start: '08:00', end: '10:00' }

    it('addMeeting adds a class (room and building are optional) and refuses a clash or bad times', () => {
      const state = fresh()
      expect(appReducer(state, { type: 'addMeeting', meeting: tuesday }).meetings.at(-1)).toEqual(tuesday)
      const clash = { ...tuesday, weekday: state.meetings[0].weekday, start: state.meetings[0].start }
      expect(appReducer(state, { type: 'addMeeting', meeting: clash })).toBe(state)
      expect(appReducer(state, { type: 'addMeeting', meeting: { ...tuesday, end: '07:00' } })).toBe(state)
      expect(appReducer(state, { type: 'addMeeting', meeting: { ...tuesday, courseId: 'nope' } })).toBe(state)
    })

    it('updateMeeting changes a class found by its key, can move it, and can remove the room with undefined', () => {
      const state = fresh()
      const first = state.meetings[0]
      const key = meetingKey(first)
      const longer = appReducer(state, { type: 'updateMeeting', key, changes: { end: '11:30' } })
      expect(longer.meetings[0].end).toBe('11:30')
      const moved = appReducer(state, { type: 'updateMeeting', key, changes: { weekday: 2, start: '15:00', end: '17:00' } })
      expect(moved.meetings.some((m) => meetingKey(m) === key)).toBe(false)
      expect(moved.meetings.some((m) => m.weekday === 2 && m.start === '15:00')).toBe(true)
      const noRoom = appReducer(state, { type: 'updateMeeting', key, changes: { room: undefined } })
      expect(noRoom.meetings[0]).not.toHaveProperty('room')
    })

    it('updateMeeting refuses a change that would clash with another class, or an unknown key', () => {
      const state = fresh()
      const [first, second] = state.meetings
      const key = meetingKey(first)
      expect(appReducer(state, { type: 'updateMeeting', key, changes: { weekday: second.weekday, start: second.start, end: second.end } })).toBe(state)
      expect(appReducer(state, { type: 'updateMeeting', key: 'nope|1|00:00', changes: { end: '11:30' } })).toBe(state)
    })

    it('deleteMeeting removes the class with that key only', () => {
      const state = fresh()
      const next = appReducer(state, { type: 'deleteMeeting', key: meetingKey(state.meetings[0]) })
      expect(next.meetings).toHaveLength(state.meetings.length - 1)
      expect(appReducer(state, { type: 'deleteMeeting', key: 'nope|1|00:00' })).toBe(state)
    })
  })

  describe('exams', () => {
    const fresh = () => deepFreeze(structuredClone(SAMPLE_DATA))
    const exam = { id: 'x9', courseId: 'la', date: '2027-02-20', moed: 'A' as const }

    it('addExam, updateExam and deleteExam work, and refuse invalid input', () => {
      const state = fresh()
      const added = appReducer(state, { type: 'addExam', exam })
      expect(added.exams.at(-1)).toEqual(exam)
      expect(appReducer(state, { type: 'addExam', exam: { ...exam, date: '2027-02-30' } })).toBe(state)
      const changed = appReducer(added, { type: 'updateExam', id: 'x9', changes: { start: '09:00', moed: undefined } })
      expect(changed.exams.at(-1)).toMatchObject({ id: 'x9', start: '09:00' })
      expect(changed.exams.at(-1)).not.toHaveProperty('moed')
      expect(appReducer(added, { type: 'updateExam', id: 'x9', changes: { date: 'nope' } })).toBe(added)
      expect(appReducer(added, { type: 'deleteExam', id: 'x9' }).exams.some((e) => e.id === 'x9')).toBe(false)
      expect(appReducer(state, { type: 'deleteExam', id: 'nope' })).toBe(state)
    })
  })

  describe('semester', () => {
    it('setSemester sets real dates in order, and refuses anything else', () => {
      const state = deepFreeze(structuredClone(SAMPLE_DATA))
      expect(appReducer(state, { type: 'setSemester', semester: { start: '2027-03-08', end: '2027-06-30' } }).semester).toEqual({ start: '2027-03-08', end: '2027-06-30' })
      expect(appReducer(state, { type: 'setSemester', semester: { start: '2027-06-30', end: '2027-03-08' } })).toBe(state)
      expect(appReducer(state, { type: 'setSemester', semester: { start: '2027-02-30', end: '2027-06-30' } })).toBe(state)
      expect(appReducer(state, { type: 'setSemester', semester: { start: '2027-01-01', end: '2029-01-01' } })).toBe(state)
    })
  })

  describe('one-time changes and breaks', () => {
    const fresh = () => deepFreeze(structuredClone(SAMPLE_DATA))
    const cancel = { courseId: 'ds', weekday: 1 as const, start: '09:00', date: '2026-11-16', kind: 'cancelled' as const }

    it('addException cancels a class on a date, and a second one for the same class and date replaces the first', () => {
      const state = fresh()
      const once = appReducer(state, { type: 'addException', exception: cancel })
      expect(once.exceptions).toEqual([cancel])
      const moved = { ...cancel, kind: 'changed' as const, room: '301' }
      const twice = appReducer(once, { type: 'addException', exception: moved })
      expect(twice.exceptions).toEqual([moved])
      expect(appReducer(state, { type: 'addException', exception: { ...cancel, date: '2026-11-17' } })).toBe(state)
    })

    it('deleteException puts the class back for that date', () => {
      const state = appReducer(fresh(), { type: 'addException', exception: cancel })
      expect(appReducer(state, { type: 'deleteException', courseId: 'ds', weekday: 1, start: '09:00', date: '2026-11-16' }).exceptions).toEqual([])
    })

    it('addExtraClass and deleteExtraClass, with the rules', () => {
      const state = fresh()
      const extra = { id: 'x1', courseId: 'ds', date: '2026-11-27', start: '09:00', end: '11:00' }
      const added = appReducer(state, { type: 'addExtraClass', extraClass: extra })
      expect(added.extraClasses).toEqual([extra])
      expect(appReducer(state, { type: 'addExtraClass', extraClass: { ...extra, end: '08:00' } })).toBe(state)
      expect(appReducer(added, { type: 'deleteExtraClass', id: 'x1' }).extraClasses).toEqual([])
    })

    it('addBreak and deleteBreak', () => {
      const state = fresh()
      const holiday = { from: '2026-12-07', to: '2026-12-14', label: 'חנוכה' }
      const added = appReducer(state, { type: 'addBreak', break: holiday })
      expect(added.breaks).toEqual([holiday])
      expect(appReducer(state, { type: 'addBreak', break: { ...holiday, to: '2026-12-01' } })).toBe(state)
      expect(appReducer(added, { type: 'deleteBreak', from: '2026-12-07', to: '2026-12-14' }).breaks).toEqual([])
    })

    it('deleting a class removes its one-time changes, and deleting a course removes its makeup classes too', () => {
      const withChanges = appReducer(
        appReducer(fresh(), { type: 'addException', exception: cancel }),
        { type: 'addExtraClass', extraClass: { id: 'x1', courseId: 'ds', date: '2026-11-27', start: '09:00', end: '11:00' } },
      )
      expect(appReducer(withChanges, { type: 'deleteMeeting', key: 'ds|1|09:00' }).exceptions).toEqual([])
      const noCourse = appReducer(withChanges, { type: 'deleteCourse', id: 'ds' })
      expect(noCourse.exceptions).toEqual([])
      expect(noCourse.extraClasses).toEqual([])
    })

    it('moving a class to another slot drops the changes that belonged to the old slot, but changing only its room keeps them', () => {
      const withChange = appReducer(fresh(), { type: 'addException', exception: cancel })
      expect(appReducer(withChange, { type: 'updateMeeting', key: 'ds|1|09:00', changes: { room: '999' } }).exceptions).toEqual([cancel])
      expect(appReducer(withChange, { type: 'updateMeeting', key: 'ds|1|09:00', changes: { weekday: 2, start: '15:00', end: '17:00' } }).exceptions).toEqual([])
    })
  })

  describe('syncCalendar', () => {
    it('adds the college assignments and leaves data that loads again', () => {
      const found = [{ key: 'סדנה|פרויקט', course: 'סדנה', title: 'פרויקט', due: '2026-12-01T09:00:00' }]
      const classes = [{ course: 'סדנה', date: '2026-11-25', start: '10:00', end: '12:00', room: '204 B' }]
      const exams = [{ text: 'מבחן מועד 1 סדנה', course: 'סדנה', sitting: '1', date: '2027-02-08', start: '09:00' }]
      const action = { type: 'syncCalendar', found: { assignments: found, classes, exams }, now: '2026-11-22T12:00' } as const
      for (const start of [SAMPLE_DATA, { ...SAMPLE_DATA, isSample: false }]) {
        const synced = appReducer(start, action)
        expect(synced.assignments).toContainEqual(expect.objectContaining({ title: 'פרויקט', due: '2026-12-01T09:00:00', done: false }))
        const course = synced.courses.find((item) => item.name === 'סדנה')!
        expect(synced.calendarClasses).toEqual([{ courseId: course.id, date: '2026-11-25', start: '10:00', end: '12:00', room: '204 B' }])
        expect(parseAppData(JSON.parse(JSON.stringify(synced)))).toMatchObject({ ok: true, data: { calendarClasses: synced.calendarClasses } })
        expect(appReducer(synced, { type: 'deleteCourse', id: course.id }).calendarClasses).toEqual([])
        expect(parseAppData(JSON.parse(JSON.stringify(synced))).ok).toBe(true)
        expect(appReducer(synced, action)).toBe(synced)
      }
    })
  })
})
