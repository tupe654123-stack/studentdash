import { describe, expect, it } from 'vitest'
import { buildAssignmentIcs, buildCalendarIcs, foldLine } from './calendar'
import { d } from './fixtures'
import type { AppData } from './types'

const NOW = d(2026, 11, 16, 8, 18)

const BASE: AppData = {
  schemaVersion: 2,
  preferences: { mode: 'auto', background: 'sky', motion: 'full' },
  isSample: false,
  semester: { start: '2026-10-25', end: '2027-01-29' }, // a Sunday .. a Friday
  courses: [
    { id: 'c1', code: 'DS', name: 'מבני נתונים', color: '#6EA8FF' },
    { id: 'c2', code: 'LA', name: 'אלגברה, ליניארית; א', color: '#34D3A8' },
  ],
  meetings: [
    { courseId: 'c1', weekday: 1, start: '09:00', end: '10:30', room: '204', building: 'B' }, // Monday
    { courseId: 'c2', weekday: 0, start: '12:00', end: '13:30', room: '110', building: 'A' }, // Sunday
  ],
  exams: [
    { id: 'e1', courseId: 'c1', date: '2027-02-08', start: '09:00', room: 'TBD', building: 'C', moed: 'A' },
    { id: 'e2', courseId: 'c2', date: '2027-02-15' },
  ],
  personalEvents: [
    { id: 'p1', title: 'פגישה עם מרצה', date: '2026-11-24', start: '14:00', end: '15:00', note: 'חדר 12, קומה 2' },
    { id: 'p2', title: 'יום הולדת', date: '2026-12-01' },
  ],
  exceptions: [],
  extraClasses: [],
  breaks: [],
  assignments: [
    { id: 'a1', courseId: 'c1', title: 'תרגיל 1', due: '2026-11-23T23:59:00', done: false, source: 'manual', url: 'https://moodle.example/a1' },
    { id: 'a2', courseId: 'c1', title: 'תרגיל 0', due: '2026-11-09T23:59:00', done: true, source: 'manual' },
  ],
}

const ics = (data: AppData = BASE) => buildCalendarIcs(data, NOW)
/** The logical lines of the file (continuation lines joined back), without the line endings. */
const lines = (text: string) => text.replace(/\r\n[ \t]/g, '').split('\r\n')
const events = (text: string) => text.split('BEGIN:VEVENT\r\n').slice(1).map((block) => lines(block.split('END:VEVENT')[0]))

describe('buildCalendarIcs: file shape', () => {
  it('is a calendar with CRLF line endings, a name and the Israel time zone', () => {
    const text = ics()
    expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(text).not.toMatch(/[^\r]\n/)
    expect(lines(text)).toEqual(expect.arrayContaining(['PRODID:-//UniDash//HE', 'X-WR-CALNAME:UniDash', 'X-WR-TIMEZONE:Asia/Jerusalem']))
  })

  it('never has a line longer than 75 bytes, even with Hebrew text', () => {
    const long = { ...BASE, courses: [{ ...BASE.courses[0], name: 'קורס עם שם ארוך מאוד מאוד מאוד מאוד מאוד מאוד מאוד מאוד מאוד מאוד' }] }
    const encoder = new TextEncoder()
    for (const line of ics(long).split('\r\n')) expect(encoder.encode(line).length).toBeLessThanOrEqual(75)
  })

  it('has the same number of BEGIN and END for events and alarms', () => {
    const text = ics()
    for (const name of ['VEVENT', 'VALARM']) {
      expect(text.split(`BEGIN:${name}`).length).toBe(text.split(`END:${name}`).length)
    }
  })
})

describe('buildCalendarIcs: classes', () => {
  it('repeats each class weekly until the end of the semester, starting on the first matching weekday', () => {
    const monday = events(ics()).find((event) => event.includes('SUMMARY:מבני נתונים'))!
    expect(monday).toContain('DTSTART:20261026T090000') // the Monday after Sunday 2026-10-25
    expect(monday).toContain('DTEND:20261026T103000')
    expect(monday).toContain('RRULE:FREQ=WEEKLY;UNTIL=20270129T235959')
    expect(monday).toContain('LOCATION:כיתה 204\\, בניין B')
  })

  it('starts on the semester start itself when it already is the right weekday', () => {
    const sunday = events(ics()).find((event) => event.some((line) => line.startsWith('SUMMARY:אלגברה')))!
    expect(sunday).toContain('DTSTART:20261025T120000')
  })

  it('escapes commas and semicolons in text', () => {
    const sunday = events(ics()).find((event) => event.some((line) => line.startsWith('SUMMARY:אלגברה')))!
    expect(sunday).toContain('SUMMARY:אלגברה\\, ליניארית\\; א')
  })

  it('skips a class whose first lesson would fall after the semester ends', () => {
    const tiny: AppData = { ...BASE, semester: { start: '2026-10-25', end: '2026-10-25' } } // only a Sunday
    const summaries = events(ics(tiny)).flatMap((event) => event.filter((line) => line.startsWith('SUMMARY:')))
    expect(summaries.some((line) => line.includes('מבני נתונים') && !line.includes('מבחן') && !line.includes('הגשה'))).toBe(false)
  })

  it('gives a class a stable id, so importing the file again updates instead of duplicating', () => {
    const first = events(ics()).flat().filter((line) => line.startsWith('UID:'))
    const second = events(buildCalendarIcs(BASE, d(2026, 12, 1))).flat().filter((line) => line.startsWith('UID:'))
    expect(first.length).toBeGreaterThan(0)
    expect(second).toEqual(first)
    expect(new Set(first).size).toBe(first.length)
  })
})

describe('buildCalendarIcs: exams', () => {
  it('puts a timed exam at its start time, with the moed, and a reminder the day before', () => {
    const exam = events(ics()).find((event) => event.some((line) => line.startsWith('SUMMARY:מבחן')))!
    expect(exam).toContain('DTSTART:20270208T090000')
    expect(exam.some((line) => line.includes('מועד א'))).toBe(true)
    expect(exam).toContain('TRIGGER:-P1D')
    expect(exam.some((line) => line.startsWith('DTEND'))).toBe(false) // the length of the exam is unknown: not invented
  })

  it('makes an exam without a time an all-day event', () => {
    const exam = events(ics()).find((event) => event.includes('DTSTART;VALUE=DATE:20270215'))!
    expect(exam).toContain('DTEND;VALUE=DATE:20270216')
  })
})

describe('buildCalendarIcs: one-time changes, makeup classes and breaks', () => {
  const monday = (text: string) => events(text).find((event) => event.includes('SUMMARY:מבני נתונים') && event.some((line) => line.startsWith('RRULE')))!
  const withChanges = (extra: Partial<AppData>): AppData => ({ ...BASE, ...extra })

  it('a class without changes has no EXDATE', () => {
    expect(monday(ics()).some((line) => line.startsWith('EXDATE'))).toBe(false)
  })

  it('a cancelled date is left out of the repeating class (EXDATE at the class start time)', () => {
    const text = ics(withChanges({ exceptions: [{ courseId: 'c1', weekday: 1, start: '09:00', date: '2026-11-16', kind: 'cancelled' }] }))
    expect(monday(text)).toContain('EXDATE:20261116T090000')
  })

  it('several left-out dates are listed together, in date order', () => {
    const text = ics(
      withChanges({
        exceptions: [
          { courseId: 'c1', weekday: 1, start: '09:00', date: '2026-11-23', kind: 'cancelled' },
          { courseId: 'c1', weekday: 1, start: '09:00', date: '2026-11-16', kind: 'cancelled' },
        ],
      }),
    )
    expect(monday(text)).toContain('EXDATE:20261116T090000,20261123T090000')
  })

  it('a class moved to another room is left out of the repeating class and added once with the new place', () => {
    const text = ics(withChanges({ exceptions: [{ courseId: 'c1', weekday: 1, start: '09:00', date: '2026-11-16', kind: 'changed', room: '301' }] }))
    expect(monday(text)).toContain('EXDATE:20261116T090000')
    const moved = events(text).find((event) => event.includes('DTSTART:20261116T090000'))!
    expect(moved).toContain('SUMMARY:מבני נתונים')
    expect(moved).toContain('DTEND:20261116T103000')
    expect(moved).toContain('LOCATION:כיתה 301\\, בניין B')
    expect(moved.some((line) => line.startsWith('RRULE'))).toBe(false)
  })

  it('every class day inside a break is left out, and days of the break outside the semester are ignored', () => {
    const text = ics(withChanges({ breaks: [{ from: '2026-12-06', to: '2026-12-14', label: 'חנוכה' }] }))
    expect(monday(text)).toContain('EXDATE:20261207T090000,20261214T090000')
    const sunday = events(text).find((event) => event.includes('SUMMARY:אלגברה\\, ליניארית\\; א'))!
    expect(sunday).toContain('EXDATE:20261206T120000,20261213T120000')
    const outside = ics(withChanges({ breaks: [{ from: '2025-01-01', to: '2025-01-31', label: 'שנה שעברה' }, { from: '2027-03-01', to: '2027-03-31', label: 'אחרי הסמסטר' }] }))
    expect(monday(outside).some((line) => line.startsWith('EXDATE'))).toBe(false)
  })

  it('a makeup class is its own one-time event with its place', () => {
    const text = ics(withChanges({ extraClasses: [{ id: 'x1', courseId: 'c1', date: '2026-11-27', start: '09:00', end: '11:00', room: '204', building: 'B' }] }))
    const makeup = events(text).find((event) => event.includes('UID:extra-x1@studentdash'))!
    expect(makeup).toContain('SUMMARY:מבני נתונים')
    expect(makeup).toContain('DTSTART:20261127T090000')
    expect(makeup).toContain('DTEND:20261127T110000')
    expect(makeup).toContain('LOCATION:כיתה 204\\, בניין B')
  })

  it('the single-assignment file holds no makeup classes', () => {
    const data = withChanges({ extraClasses: [{ id: 'x1', courseId: 'c1', date: '2026-11-27', start: '09:00', end: '11:00' }] })
    const text = buildAssignmentIcs(data, { ...data.assignments[0]! }, NOW)
    expect(text).not.toContain('extra-x1')
  })

  it('still never has a line longer than 75 bytes', () => {
    const many = withChanges({ breaks: [{ from: '2026-11-01', to: '2027-01-20', label: 'חופשה ארוכה' }] })
    const encoder = new TextEncoder()
    for (const line of ics(many).split('\r\n')) expect(encoder.encode(line).length).toBeLessThanOrEqual(75)
  })
})

describe('buildCalendarIcs: assignments', () => {
  it('adds open assignments at their due time with the link, and skips done ones', () => {
    const text = ics()
    const open = events(text).find((event) => event.some((line) => line.startsWith('SUMMARY:הגשה: תרגיל 1')))!
    expect(open).toContain('DTSTART:20261123T235900')
    expect(open).toContain('URL:https://moodle.example/a1')
    expect(open).toContain('TRIGGER:-P1D')
    expect(text).not.toContain('תרגיל 0')
  })
})

describe('buildCalendarIcs: stamps', () => {
  it('stamps every event with the time of export in UTC', () => {
    const stamps = events(ics()).flat().filter((line) => line.startsWith('DTSTAMP:'))
    expect(stamps.length).toBe(events(ics()).length)
    for (const stamp of stamps) expect(stamp).toMatch(/^DTSTAMP:\d{8}T\d{6}Z$/)
  })

  it('exports an empty calendar (no events) when there is nothing to add', () => {
    const empty = { ...BASE, meetings: [], exams: [], assignments: [], personalEvents: [], exceptions: [], extraClasses: [], breaks: [] }
    expect(events(ics(empty))).toHaveLength(0)
    expect(ics(empty)).toContain('BEGIN:VCALENDAR')
  })
})

describe('foldLine', () => {
  it('leaves a short line alone', () => {
    expect(foldLine('SUMMARY:hi')).toBe('SUMMARY:hi')
  })

  it('folds a long ASCII line at 75 bytes with a leading space on the continuation', () => {
    const folded = foldLine('X'.repeat(160)).split('\r\n')
    expect(folded[0]).toHaveLength(75)
    expect(folded[1].startsWith(' ')).toBe(true)
    expect(folded.join('').replace(/ /g, '')).toBe('X'.repeat(160))
  })

  it('never cuts a Hebrew letter in the middle', () => {
    const text = 'SUMMARY:' + 'א'.repeat(80)
    const rejoined = foldLine(text).split('\r\n').map((part, index) => (index === 0 ? part : part.slice(1))).join('')
    expect(rejoined).toBe(text)
  })
})

describe('buildCalendarIcs: personal events', () => {
  it('adds a timed personal event with its start, end and note', () => {
    const event = events(ics()).find((e) => e.some((line) => line.startsWith('SUMMARY:פגישה עם מרצה')))!
    expect(event).toContain('DTSTART:20261124T140000')
    expect(event).toContain('DTEND:20261124T150000')
    expect(event).toContain('DESCRIPTION:חדר 12\\, קומה 2')
    expect(event.some((line) => line.startsWith('UID:event-p1@'))).toBe(true)
  })

  it('makes a personal event without a time an all-day event', () => {
    const event = events(ics()).find((e) => e.some((line) => line.startsWith('SUMMARY:יום הולדת')))!
    expect(event).toContain('DTSTART;VALUE=DATE:20261201')
    expect(event).toContain('DTEND;VALUE=DATE:20261202')
  })
})

describe('reminders on assignments', () => {
  const triggerOf = (remindMinutes?: number) => {
    const data = { ...BASE, assignments: [{ ...BASE.assignments[0], ...(remindMinutes === undefined ? {} : { remindMinutes }) }] }
    const event = events(ics(data)).find((e) => e.some((line) => line.startsWith('SUMMARY:הגשה')))!
    return event.filter((line) => line.startsWith('TRIGGER:'))
  }

  it('uses the chosen time before the due date', () => {
    expect(triggerOf(180)).toEqual(['TRIGGER:-PT3H'])
    expect(triggerOf(60)).toEqual(['TRIGGER:-PT1H'])
    expect(triggerOf(2880)).toEqual(['TRIGGER:-P2D'])
    expect(triggerOf(10080)).toEqual(['TRIGGER:-P7D'])
    expect(triggerOf(45)).toEqual(['TRIGGER:-PT45M'])
  })

  it('adds no reminder at all when the user chose "no reminder" (0)', () => {
    expect(triggerOf(0)).toEqual([])
  })

  it('keeps the old default of one day before when nothing was chosen', () => {
    expect(triggerOf(undefined)).toEqual(['TRIGGER:-P1D'])
  })
})

describe('buildAssignmentIcs', () => {
  it('makes a calendar file with just that assignment (so one task can be added to the Calendar app)', () => {
    const text = buildAssignmentIcs(BASE, BASE.assignments[0], NOW)
    const found = events(text)
    expect(found).toHaveLength(1)
    expect(found[0]).toContain('DTSTART:20261123T235900')
    expect(found[0]).toContain('TRIGGER:-P1D')
    expect(text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
  })

  it('returns an empty calendar for an assignment whose course is unknown', () => {
    const lost = { ...BASE.assignments[0], courseId: 'nope' }
    expect(events(buildAssignmentIcs(BASE, lost, NOW))).toHaveLength(0)
  })
})
