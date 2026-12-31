import { describe, expect, it } from 'vitest'
import seed from '../../data/seed.example.json'
import { parseAppData } from './validate'

type Raw = typeof seed

/** A copy of the sample seed with one change applied, to build each invalid case. */
function changed(change: (draft: Raw) => void): unknown {
  const draft = structuredClone(seed)
  change(draft)
  return draft
}

function expectInvalid(input: unknown, fragment: string): void {
  const result = parseAppData(input)
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.errors.join('\n')).toContain(fragment)
}

describe('parseAppData: accepting good data', () => {
  it('accepts the sample seed and adds schemaVersion 2, isSample false and default preferences', () => {
    const result = parseAppData(seed)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.schemaVersion).toBe(2)
      expect(result.data.isSample).toBe(false)
      expect(result.data.preferences).toEqual({ mode: 'auto', background: 'sky', motion: 'full' })
      expect(result.data.courses).toHaveLength(3)
    }
  })

  it('keeps isSample true when the blob says so', () => {
    const result = parseAppData({ ...seed, schemaVersion: 2, isSample: true })
    expect(result.ok && result.data.isSample).toBe(true)
  })

  it('loads an old version-1 backup with default preferences and no data loss', () => {
    const result = parseAppData({ ...seed, schemaVersion: 1, isSample: false })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.schemaVersion).toBe(2)
      expect(result.data.preferences.mode).toBe('auto')
      expect(result.data.courses).toHaveLength(3)
      expect(result.data.assignments).toHaveLength(1)
    }
  })

  it('keeps valid stored preferences', () => {
    const preferences = { mode: 'dark', background: 'mist', motion: 'calm' }
    const result = parseAppData({ ...seed, schemaVersion: 2, preferences })
    expect(result.ok && result.data.preferences).toEqual(preferences)
  })

  it('falls back to defaults for garbage preferences instead of rejecting the file', () => {
    const result = parseAppData({ ...seed, schemaVersion: 2, preferences: { mode: 'neon', background: 7, motion: null } })
    expect(result.ok).toBe(true)
    expect(result.ok && result.data.preferences).toEqual({ mode: 'auto', background: 'sky', motion: 'full' })
  })
})

describe('parseAppData: rejecting bad input', () => {
  it.each([[{}], [null], ['text'], [[]], [42]])('rejects %j as the whole input', (input) => {
    expect(parseAppData(input).ok).toBe(false)
  })

  it('rejects a meeting whose courseId is not a known course', () => {
    expectInvalid(changed((d) => (d.meetings[0].courseId = 'nope')), 'courseId')
  })

  it('rejects an assignment whose courseId is not a known course', () => {
    expectInvalid(changed((d) => (d.assignments[0].courseId = 'nope')), 'courseId')
  })

  it('rejects weekday 7', () => {
    expectInvalid(changed((d) => (d.meetings[0].weekday = 7)), 'weekday')
  })

  it('rejects start time 25:00', () => {
    expectInvalid(changed((d) => (d.meetings[0].start = '25:00')), 'start')
  })

  it('rejects a meeting that starts at or after its end', () => {
    expectInvalid(
      changed((d) => {
        d.meetings[0].start = '11:00'
        d.meetings[0].end = '09:00'
      }),
      'start',
    )
  })

  it('rejects building D', () => {
    expectInvalid(changed((d) => (d.meetings[0].building = 'D')), 'building')
  })

  it('rejects a color that is not #RRGGBB', () => {
    expectInvalid(changed((d) => (d.courses[0].color = 'red')), 'color')
  })

  it('rejects the impossible date 2026-02-31', () => {
    expectInvalid(changed((d) => (d.exams[0].date = '2026-02-31')), 'date')
  })

  it('rejects a semester that ends before it starts', () => {
    expectInvalid(
      changed((d) => {
        d.semester.start = '2027-01-29'
        d.semester.end = '2026-10-25'
      }),
      'semester',
    )
  })

  it('rejects duplicate course ids', () => {
    expectInvalid(changed((d) => (d.courses[1].id = d.courses[0].id)), 'duplicate')
  })

  it('rejects a schemaVersion from the future', () => {
    expectInvalid({ ...seed, schemaVersion: 999 }, 'schemaVersion')
  })

  it('rejects a 5000-character course name', () => {
    expectInvalid(changed((d) => (d.courses[0].name = 'א'.repeat(5000))), 'name')
  })

  it('rejects a link with a line break or a space in it (it could inject lines into the exported calendar file)', () => {
    expectInvalid(changed((d) => Object.assign(d.assignments[0], { url: 'https://moodle.example/a\r\nATTENDEE:evil' })), 'url')
    expectInvalid(changed((d) => Object.assign(d.assignments[0], { pdfUrl: 'https://moodle.example/a b.pdf' })), 'pdfUrl')
  })

  it('rejects a javascript: link on an assignment', () => {
    expectInvalid(
      changed((d) => Object.assign(d.assignments[0], { url: 'javascript:alert(1)' })),
      'url',
    )
  })
})

describe('parseAppData: room and building are optional on a class', () => {
  const withoutPlace = (keys: ('room' | 'building')[]) => (d: Raw) => {
    const meeting = d.meetings[0] as Record<string, unknown>
    for (const key of keys) delete meeting[key]
  }

  it('accepts a class with no room and no building', () => {
    const result = parseAppData(changed(withoutPlace(['room', 'building'])))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.meetings[0]).not.toHaveProperty('room')
  })

  it('accepts a class with only a room, or only a building', () => {
    expect(parseAppData(changed(withoutPlace(['building']))).ok).toBe(true)
    expect(parseAppData(changed(withoutPlace(['room']))).ok).toBe(true)
  })

  it('still refuses a room or building that is present but not valid', () => {
    expectInvalid(changed((d) => Object.assign(d.meetings[0], { building: 'Z' })), 'building')
    expectInvalid(changed((d) => Object.assign(d.meetings[0], { room: '' })), 'room')
    expectInvalid(changed((d) => Object.assign(d.meetings[0], { room: 'x'.repeat(300) })), 'room')
  })
})

describe('parseAppData: one-time changes and breaks', () => {
  const add = (extra: Record<string, unknown>) => (d: Raw) => Object.assign(d, extra)
  const exception = { courseId: 'ds', weekday: 1, start: '09:00', date: '2026-11-16', kind: 'cancelled' }

  it('older data without these lists loads with empty lists', () => {
    const result = parseAppData(seed)
    expect(result.ok && result.data.exceptions).toEqual([])
    expect(result.ok && result.data.extraClasses).toEqual([])
    expect(result.ok && result.data.breaks).toEqual([])
  })

  it('accepts a cancelled class, a class moved to another room, a makeup class and a break', () => {
    const result = parseAppData(
      changed(
        add({
          exceptions: [exception, { ...exception, date: '2026-11-23', kind: 'changed', room: '301', building: 'C' }],
          extraClasses: [{ id: 'x1', courseId: 'ds', date: '2026-11-27', start: '09:00', end: '11:00', room: '204' }],
          breaks: [{ from: '2026-12-07', to: '2026-12-14', label: 'חנוכה' }],
        }),
      ),
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.exceptions).toHaveLength(2)
      expect(result.data.extraClasses[0]).toMatchObject({ id: 'x1', start: '09:00' })
      expect(result.data.breaks).toEqual([{ from: '2026-12-07', to: '2026-12-14', label: 'חנוכה' }])
    }
  })

  it('refuses a change for an unknown course, a date that does not exist or a made-up kind', () => {
    expectInvalid(changed(add({ exceptions: [{ ...exception, courseId: 'nope' }] })), 'courseId')
    expectInvalid(changed(add({ exceptions: [{ ...exception, date: '2026-11-31' }] })), 'date')
    expectInvalid(changed(add({ exceptions: [{ ...exception, kind: 'surprise' }] })), 'kind')
  })

  it('a changed class needs a new room or building', () => {
    expectInvalid(changed(add({ exceptions: [{ ...exception, kind: 'changed' }] })), 'room or building')
  })

  it('a makeup class needs times in order, and a break needs dates in order and a label', () => {
    const extra = { id: 'x1', courseId: 'ds', date: '2026-11-27', start: '11:00', end: '09:00' }
    expectInvalid(changed(add({ extraClasses: [extra] })), 'start')
    expectInvalid(changed(add({ breaks: [{ from: '2026-12-14', to: '2026-12-07', label: 'חנוכה' }] })), 'from')
    expectInvalid(changed(add({ breaks: [{ from: '2026-12-07', to: '2026-12-14', label: '' }] })), 'label')
  })

  it('refuses two makeup classes with the same id and lists past the limit', () => {
    const extra = { id: 'x1', courseId: 'ds', date: '2026-11-27', start: '09:00', end: '11:00' }
    expectInvalid(changed(add({ extraClasses: [extra, extra] })), 'extraClasses')
    expectInvalid(changed(add({ exceptions: Array.from({ length: 501 }, () => exception) })), 'exceptions')
  })
})

describe('parseAppData: list sizes', () => {
  const manyAssignments = (count: number) => (d: Raw) => {
    d.assignments = Array.from({ length: count }, (_, index) => ({ ...d.assignments[0], id: `bulk-${index}` }))
  }
  const manyEvents = (count: number) => (d: Raw) => {
    Object.assign(d, { personalEvents: Array.from({ length: count }, (_, index) => ({ id: `ev-${index}`, title: 'אירוע', date: '2026-12-01' })) })
  }

  it('accepts a big personal calendar: 1000 assignments and 1000 personal events', () => {
    expect(parseAppData(changed(manyAssignments(1000))).ok).toBe(true)
    expect(parseAppData(changed(manyEvents(1000))).ok).toBe(true)
  })

  it('still refuses lists past the limit', () => {
    expectInvalid(changed(manyAssignments(1001)), 'assignments')
    expectInvalid(changed(manyEvents(1001)), 'personalEvents')
  })

  it('keeps the smaller limit for courses, meetings and exams', () => {
    expectInvalid(changed((d) => (d.courses = Array.from({ length: 501 }, (_, index) => ({ ...d.courses[0], id: `c${index}` })))), 'courses')
  })
})

describe('parseAppData: hostile input', () => {
  it('drops unknown keys at every level', () => {
    const input = changed((d) => {
      Object.assign(d, { evil: 1 })
      Object.assign(d.courses[0], { evil: 1 })
    })
    const result = parseAppData(input)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data).not.toHaveProperty('evil')
      expect(result.data.courses[0]).not.toHaveProperty('evil')
    }
  })

  it('does not pollute Object.prototype or keep a __proto__ key', () => {
    const hostile = JSON.parse(JSON.stringify(seed).replace('{', '{"__proto__":{"polluted":true},'))
    const result = parseAppData(hostile)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    if (result.ok) {
      expect(Object.prototype.hasOwnProperty.call(result.data, '__proto__')).toBe(false)
    }
  })
})

describe('parseAppData: personal events', () => {
  const event = { id: 'p1', title: 'פגישה עם מרצה', date: '2026-11-24', start: '14:00', end: '15:00', note: 'חדר 12' }

  it('loads old data without personalEvents as an empty list (nothing is lost, nothing is required)', () => {
    const result = parseAppData(seed)
    expect(result.ok && result.data.personalEvents).toEqual([])
  })

  it('accepts a personal event, with or without times and note', () => {
    const result = parseAppData({ ...seed, personalEvents: [event, { id: 'p2', title: 'יום הולדת', date: '2026-12-01' }] })
    expect(result.ok && result.data.personalEvents).toEqual([event, { id: 'p2', title: 'יום הולדת', date: '2026-12-01' }])
  })

  it.each([
    ['no title', { ...event, title: '' }],
    ['a date that does not exist', { ...event, date: '2026-02-31' }],
    ['a bad time', { ...event, start: '25:00' }],
    ['an end before the start', { ...event, start: '15:00', end: '14:00' }],
    ['an end without a start', { id: 'p3', title: 'x', date: '2026-11-24', end: '15:00' }],
  ])('rejects %s', (_name, bad) => {
    expect(parseAppData({ ...seed, personalEvents: [bad] }).ok).toBe(false)
  })

  it('rejects duplicate ids', () => {
    expect(parseAppData({ ...seed, personalEvents: [event, { ...event }] }).ok).toBe(false)
  })
})

describe('parseAppData: assignment reminders', () => {
  const withReminder = (remindMinutes: unknown) => ({
    ...seed,
    assignments: [{ ...seed.assignments[0], remindMinutes }],
  })

  it.each([0, 60, 180, 1440, 43200])('accepts a reminder of %s minutes before (0 = no reminder)', (minutes) => {
    const result = parseAppData(withReminder(minutes))
    expect(result.ok && result.data.assignments[0].remindMinutes).toBe(minutes)
  })

  it.each([-5, 1.5, '60', null, 43201, Number.NaN])('rejects the reminder value %s', (bad) => {
    expect(parseAppData(withReminder(bad)).ok).toBe(false)
  })

  it('treats a missing reminder as "default" (no field)', () => {
    const result = parseAppData(seed)
    expect(result.ok && 'remindMinutes' in result.data.assignments[0]).toBe(false)
  })
})

describe('the semesters of a course', () => {
  const load = (terms: unknown) => {
    const result = parseAppData({ semester: { start: '2026-10-25', end: '2027-01-29' }, courses: [{ id: 'x', code: 'X', name: 'X', color: '#F5C842', terms }], meetings: [], exams: [], assignments: [] })
    return result.ok ? result.data.courses[0] : undefined
  }

  it('are kept, and a bad value is dropped without refusing the data', () => {
    expect(load(['2027-a', '2027-b'])?.terms).toEqual(['2027-a', '2027-b'])
    expect(load(['soon', 7])).toEqual({ id: 'x', code: 'X', name: 'X', color: '#F5C842' })
    expect(load('2027-a')).toBeDefined()
  })
})
