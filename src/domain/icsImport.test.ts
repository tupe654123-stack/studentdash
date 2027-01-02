import { describe, expect, it } from 'vitest'
import { buildCalendarIcs } from './calendar'
import { d } from './fixtures'
import { guessKind, parseIcs } from './icsImport'
import type { AppData } from './types'

const wrap = (...events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events.flatMap((e) => ['BEGIN:VEVENT', e, 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n')

describe('parseIcs: reading events', () => {
  it('reads a timed event with local time, a text description and a location', () => {
    const { events } = parseIcs(wrap('UID:a1@x\r\nSUMMARY:פגישה\r\nDTSTART:20261124T140000\r\nDTEND:20261124T150000\r\nLOCATION:חדר 12\r\nDESCRIPTION:הערה'))
    expect(events).toEqual([
      expect.objectContaining({ uid: 'a1@x', summary: 'פגישה', date: '2026-11-24', start: '14:00', end: '15:00', location: 'חדר 12', description: 'הערה', allDay: false }),
    ])
  })

  it('ignores an end time that is before the start on the same day (the saved data would be refused when the app opens)', () => {
    const { events } = parseIcs(wrap('UID:bad\r\nSUMMARY:x\r\nDTSTART:20261124T140000\r\nDTEND:20261124T130000'))
    expect(events[0]).toMatchObject({ date: '2026-11-24', start: '14:00' })
    expect(events[0].end).toBeUndefined()
  })

  it('keeps the exact end of an event that ends on the next day', () => {
    const { events } = parseIcs(wrap('UID:n\r\nSUMMARY:x\r\nDTSTART:20261124T230000\r\nDTEND:20261125T010000'))
    expect(events[0].endsAt).toBe('2026-11-25T01:00')
    const [backwards] = parseIcs(wrap('UID:n\r\nSUMMARY:x\r\nDTSTART:20261124T230000\r\nDTEND:20261124T010000')).events
    expect(backwards.endsAt).toBeUndefined()
  })

  it('leaves out an event the calendar marks as cancelled, without counting it as unreadable', () => {
    const result = parseIcs(wrap('UID:a\r\nSUMMARY:x\r\nDTSTART:20261124T140000\r\nSTATUS:CANCELLED', 'UID:b\r\nSUMMARY:y\r\nDTSTART:20261124T140000\r\nSTATUS:CONFIRMED'))
    expect(result).toMatchObject({ skipped: 0, events: [{ summary: 'y' }] })
  })

  it('refuses a file that was cut in the middle of an event', () => {
    const whole = wrap('UID:a\r\nSUMMARY:x\r\nDTSTART:20261124T140000', 'UID:b\r\nSUMMARY:y\r\nDTSTART:20261125T140000')
    expect(parseIcs(whole.slice(0, whole.indexOf('20261125')))).toEqual({ events: [], skipped: 0, error: 'הקובץ נקטע באמצע' })
  })

  it('reads an all-day event (VALUE=DATE) without times', () => {
    const { events } = parseIcs(wrap('UID:b\r\nSUMMARY:יום הולדת\r\nDTSTART;VALUE=DATE:20261201\r\nDTEND;VALUE=DATE:20261202'))
    expect(events[0]).toMatchObject({ date: '2026-12-01', allDay: true })
    expect(events[0].start).toBeUndefined()
  })

  it('converts UTC times (Z) to the device local time, like Google Calendar files need', () => {
    const { events } = parseIcs(wrap('UID:c\r\nSUMMARY:x\r\nDTSTART:20261124T120000Z'))
    const local = new Date(Date.UTC(2026, 10, 24, 12, 0))
    const pad = (n: number) => String(n).padStart(2, '0')
    expect(events[0].start).toBe(`${pad(local.getHours())}:${pad(local.getMinutes())}`)
    expect(events[0].date).toBe(`${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}`)
  })

  it('keeps the wall-clock time of an event that names a time zone (TZID)', () => {
    const { events } = parseIcs(wrap('UID:d\r\nSUMMARY:x\r\nDTSTART;TZID=Asia/Jerusalem:20261124T090000'))
    expect(events[0]).toMatchObject({ date: '2026-11-24', start: '09:00' })
  })

  it('joins folded lines and unescapes text', () => {
    const text = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:e', 'SUMMARY:אל', ' גברה\\, ליניארית\\; א', 'DTSTART:20261124T090000', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
    expect(parseIcs(text).events[0].summary).toBe('אלגברה, ליניארית; א')
  })

  it('reads a link, categories (the course name in Moodle files) and notes a weekly repeat', () => {
    const { events } = parseIcs(wrap('UID:f\r\nSUMMARY:x\r\nDTSTART:20261124T090000\r\nURL:https://moodle.example/a\r\nCATEGORIES:מבני נתונים,קורס\r\nRRULE:FREQ=WEEKLY;UNTIL=20270129T235959'))
    expect(events[0]).toMatchObject({ url: 'https://moodle.example/a', categories: ['מבני נתונים', 'קורס'], repeats: true })
  })

  it('skips events without a start date and reports how many were skipped', () => {
    const result = parseIcs(wrap('UID:g\r\nSUMMARY:no date', 'UID:h\r\nSUMMARY:ok\r\nDTSTART:20261124T090000'))
    expect(result.events.map((e) => e.summary)).toEqual(['ok'])
    expect(result.skipped).toBe(1)
  })

  it('never throws on garbage and returns no events', () => {
    for (const text of ['', 'hello', 'BEGIN:VEVENT\r\nDTSTART:zzz\r\nEND:VEVENT', '{"json":true}']) {
      expect(() => parseIcs(text)).not.toThrow()
      expect(parseIcs(text).events).toEqual([])
    }
  })

  it('refuses a file with too many events or too big', () => {
    const many = wrap(...Array.from({ length: 2001 }, (_, i) => `UID:${i}\r\nSUMMARY:x\r\nDTSTART:20261124T090000`))
    expect(parseIcs(many).error).toMatch(/יותר מדי/)
    expect(parseIcs('x'.repeat(3_000_001)).error).toMatch(/גדול/)
  })

  it('reads back what UniDash itself exports (a round trip)', () => {
    const data: AppData = {
      schemaVersion: 2, preferences: { mode: 'auto', background: 'sky', motion: 'full' }, isSample: false,
      semester: { start: '2026-11-09', end: '2027-01-28' },
      courses: [{ id: 'ds', code: 'DS', name: 'מבני נתונים', color: '#6EA8FF' }],
      meetings: [], exams: [],
      assignments: [{ id: 'a1', courseId: 'ds', title: 'תרגיל 1', due: '2026-11-23T23:59:00', done: false, source: 'manual', url: 'https://moodle.example/a1' }],
      personalEvents: [{ id: 'p1', title: 'פגישה', date: '2026-11-24', start: '14:00', end: '15:00' }],
      exceptions: [],
      extraClasses: [],
      breaks: [],
    }
    const { events } = parseIcs(buildCalendarIcs(data, d(2026, 11, 16, 8, 0)))
    expect(events.map((e) => e.summary).sort()).toEqual(['הגשה: תרגיל 1', 'פגישה'])
    expect(events.find((e) => e.summary === 'פגישה')).toMatchObject({ date: '2026-11-24', start: '14:00', end: '15:00' })
  })
})

describe('guessKind', () => {
  it.each([
    ['תאריך אחרון להגשת עבודה: תרגיל 1', 'assignment'],
    ['Assignment 2 is due', 'assignment'],
    ['הגשה: פרויקט', 'assignment'],
    ['מבחן מועד 1', 'event'],
    ['פגישה עם חברים', 'event'],
  ])('"%s" is guessed as %s', (summary, kind) => {
    expect(guessKind(summary)).toBe(kind)
  })
})
