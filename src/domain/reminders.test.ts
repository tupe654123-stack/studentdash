import { describe, expect, it } from 'vitest'
import type { Assignment } from './types'
import {
  DEFAULT_REMINDER_HOUR,
  MAX_DIGEST_ITEMS,
  REMINDER_DAYS_BEFORE,
  digestText,
  isInWindow,
  REMINDER_CATCH_UP_HOURS,
  isReminderTime,
  localDateAndHour,
  parsePushMessage,
  parseReminderPayload,
  pickDigest,
  uploadableReminders,
} from './reminders'

const JERUSALEM = 'Asia/Jerusalem'
/** A local (Jerusalem, see test/setTimezone.ts) time as epoch milliseconds. */
const at = (iso: string): number => new Date(iso).getTime()

function assignment(id: string, due: string, done = false): Assignment {
  return { id, courseId: 'c', title: `Title ${id}`, due, done, source: 'manual' }
}

describe('constants', () => {
  it('remind from 4 days before, by default at 18:00', () => {
    expect(REMINDER_DAYS_BEFORE).toBe(4)
    expect(DEFAULT_REMINDER_HOUR).toBe(18)
  })
})

describe('localDateAndHour', () => {
  it('reads the date and hour in the given time zone, not the computer’s', () => {
    const instant = at('2026-11-22T18:00:30')
    expect(localDateAndHour(instant, JERUSALEM)).toEqual({ date: '2026-11-22', hour: 18 })
    expect(localDateAndHour(instant, 'America/New_York')).toEqual({ date: '2026-11-22', hour: 11 })
  })

  it('handles the day the clocks go back (2026-10-25)', () => {
    expect(localDateAndHour(at('2026-10-25T23:30:00'), JERUSALEM)).toEqual({ date: '2026-10-25', hour: 23 })
  })
})

describe('isReminderTime', () => {
  it('is true from the chosen local hour until a little later, so a late run still sends', () => {
    expect(REMINDER_CATCH_UP_HOURS).toBe(2)
    expect(isReminderTime(new Date('2026-11-22T18:00:30').getTime(), JERUSALEM, 18)).toBe(true)
    expect(isReminderTime(new Date('2026-11-22T19:59:59').getTime(), JERUSALEM, 18)).toBe(true)
    expect(isReminderTime(new Date('2026-11-22T17:59:00').getTime(), JERUSALEM, 18)).toBe(false)
    expect(isReminderTime(new Date('2026-11-22T20:00:00').getTime(), JERUSALEM, 18)).toBe(false)
  })

  it('never runs into the next day: the last hour of the day only counts itself', () => {
    expect(isReminderTime(new Date('2026-11-22T23:30:00').getTime(), JERUSALEM, 23)).toBe(true)
    expect(isReminderTime(new Date('2026-11-23T00:30:00').getTime(), JERUSALEM, 23)).toBe(false)
  })

  it('uses the device’s zone: the same instant is not 18:00 in New York', () => {
    expect(isReminderTime(new Date('2026-11-22T18:00:30').getTime(), 'America/New_York', 18)).toBe(false)
  })
})

describe('isInWindow', () => {
  const now = at('2026-11-22T18:00:00')

  it('includes a due date exactly 4 calendar days ahead', () => {
    expect(isInWindow(at('2026-11-26T23:59:00'), now, JERUSALEM)).toBe(true)
  })

  it('excludes 5 days ahead', () => {
    expect(isInWindow(at('2026-11-27T00:30:00'), now, JERUSALEM)).toBe(false)
  })

  it('includes later today but not a time that has already passed', () => {
    expect(isInWindow(at('2026-11-22T23:59:00'), now, JERUSALEM)).toBe(true)
    expect(isInWindow(at('2026-11-22T09:00:00'), now, JERUSALEM)).toBe(false)
  })

  it('counts calendar days across the daylight-saving change', () => {
    // Clocks go back on 2026-10-25: 4 calendar days after the 22nd is the 26th.
    const early = at('2026-10-22T18:00:00')
    expect(isInWindow(at('2026-10-26T23:59:00'), early, JERUSALEM)).toBe(true)
    expect(isInWindow(at('2026-10-27T00:30:00'), early, JERUSALEM)).toBe(false)
  })
})

describe('pickDigest', () => {
  const now = at('2026-11-22T18:00:00')

  it('keeps only in-window items, sorted by due time', () => {
    const items = [
      { id: 'late', dueUtc: at('2026-11-25T10:00:00') },
      { id: 'far', dueUtc: at('2026-12-30T10:00:00') },
      { id: 'soon', dueUtc: at('2026-11-23T10:00:00') },
      { id: 'past', dueUtc: at('2026-11-20T10:00:00') },
    ]
    const { shown, hidden } = pickDigest(items, now, JERUSALEM)
    expect(shown.map((item) => item.id)).toEqual(['soon', 'late'])
    expect(hidden).toBe(0)
  })

  it('caps the list and reports how many were left out', () => {
    const items = Array.from({ length: MAX_DIGEST_ITEMS + 3 }, (_, index) => ({
      id: `a${index}`,
      dueUtc: at('2026-11-24T10:00:00') + index * 60_000,
    }))
    const { shown, hidden } = pickDigest(items, now, JERUSALEM)
    expect(shown).toHaveLength(MAX_DIGEST_ITEMS)
    expect(hidden).toBe(3)
  })

  it('returns nothing when nothing is in the window', () => {
    expect(pickDigest([{ dueUtc: at('2026-12-30T10:00:00') }], now, JERUSALEM)).toEqual({ shown: [], hidden: 0 })
  })
})

describe('uploadableReminders', () => {
  const now = at('2026-11-22T18:00:00')

  it('skips finished and past assignments and converts the due time to epoch milliseconds', () => {
    const result = uploadableReminders(
      [assignment('open', '2026-11-23T23:59:00'), assignment('done', '2026-11-24T23:59:00', true), assignment('past', '2026-11-20T23:59:00')],
      now,
    )
    expect(result).toEqual([{ id: 'open', dueUtc: at('2026-11-23T23:59:00'), title: 'Title open' }])
  })

  it('keeps at most the 200 earliest', () => {
    const many = Array.from({ length: 205 }, (_, index) => assignment(`a${index}`, `2027-01-${String((index % 28) + 1).padStart(2, '0')}T12:00:00`))
    const result = uploadableReminders(many, now)
    expect(result).toHaveLength(200)
    const times = result.map((item) => item.dueUtc)
    expect(times).toEqual([...times].sort((a, b) => a - b))
  })
})

describe('digestText', () => {
  const now = at('2026-11-22T18:00:00')

  it('one titled item: singular headline and "tomorrow 23:59" line', () => {
    expect(digestText([{ title: 'תרגיל 2', dueUtc: at('2026-11-23T23:59:00') }], 0, now, JERUSALEM)).toEqual({
      title: 'הגשה בימים הקרובים',
      body: 'תרגיל 2 — מחר 23:59',
    })
  })

  it('several items: plural headline with the count, one line each, relative day words', () => {
    const result = digestText(
      [
        { title: 'א', dueUtc: at('2026-11-22T23:00:00') },
        { title: 'ב', dueUtc: at('2026-11-25T08:30:00') },
      ],
      0,
      now,
      JERUSALEM,
    )
    expect(result.title).toBe('2 הגשות בימים הקרובים')
    expect(result.body).toBe('א — היום 23:00\nב — בעוד 3 ימים 08:30')
  })

  it('an item whose title could not be decrypted still shows a generic line', () => {
    expect(digestText([{ dueUtc: at('2026-11-23T23:59:00') }], 0, now, JERUSALEM).body).toBe('הגשה — מחר 23:59')
  })

  it('adds "and N more" when some items were left out', () => {
    const result = digestText([{ title: 'א', dueUtc: at('2026-11-23T10:00:00') }], 3, now, JERUSALEM)
    expect(result.body.split('\n').at(-1)).toBe('ועוד 3')
    expect(result.title).toBe('4 הגשות בימים הקרובים')
  })

  it('with no entries at all, falls back to a generic message', () => {
    expect(digestText([], 0, now, JERUSALEM)).toEqual({ title: 'UniDash', body: 'יש לך הגשות בקרוב' })
  })
})

describe('parseReminderPayload', () => {
  const item = { d: at('2026-11-23T23:59:00'), c: 'Y2lwaGVy', i: 'aXZpdml2aXZpdml2' }

  it('accepts the message the server sends', () => {
    expect(parseReminderPayload({ v: 1, items: [item], hidden: 2 })).toEqual({ v: 1, items: [item], hidden: 2 })
  })

  it('rejects anything else instead of guessing', () => {
    expect(parseReminderPayload(undefined)).toBeUndefined()
    expect(parseReminderPayload('text')).toBeUndefined()
    expect(parseReminderPayload({ v: 2, items: [item], hidden: 0 })).toBeUndefined()
    expect(parseReminderPayload({ v: 1, items: 'x', hidden: 0 })).toBeUndefined()
    expect(parseReminderPayload({ v: 1, items: [{ ...item, d: 'soon' }], hidden: 0 })).toBeUndefined()
    expect(parseReminderPayload({ v: 1, items: [{ d: 1, c: 'x' }], hidden: 0 })).toBeUndefined()
    expect(parseReminderPayload({ v: 1, items: [item], hidden: -1 })).toBeUndefined()
    expect(parseReminderPayload({ v: 1, items: [item], hidden: 1.5 })).toBeUndefined()
  })

  it('rejects a list longer than a notification can show', () => {
    const tooMany = Array.from({ length: MAX_DIGEST_ITEMS + 1 }, () => item)
    expect(parseReminderPayload({ v: 1, items: tooMany, hidden: 0 })).toBeUndefined()
  })
})

describe('parsePushMessage', () => {
  const item = { d: 1_800_000_000_000, c: 'Y2lwaGVy', i: 'aXZpdml2aXZpdml2' }

  it('a message without a kind is a daily reminder (the format used until now)', () => {
    expect(parsePushMessage({ v: 1, items: [item], hidden: 0 })).toEqual({ kind: 'reminders', payload: { v: 1, items: [item], hidden: 0 } })
  })

  it('reads an announcement from the developer and a test message', () => {
    expect(parsePushMessage({ v: 1, kind: 'announcement', title: 'גרסה חדשה', body: 'יש עדכון' })).toEqual({ kind: 'announcement', title: 'גרסה חדשה', body: 'יש עדכון' })
    expect(parsePushMessage({ v: 1, kind: 'test' })).toEqual({ kind: 'test' })
  })

  it('rejects an announcement without text, with text that is too long, or of an unknown kind', () => {
    expect(parsePushMessage({ v: 1, kind: 'announcement', title: '', body: 'x' })).toBeUndefined()
    expect(parsePushMessage({ v: 1, kind: 'announcement', title: 'x', body: 'y'.repeat(300) })).toBeUndefined()
    expect(parsePushMessage({ v: 1, kind: 'announcement', title: 5, body: 'x' })).toBeUndefined()
    expect(parsePushMessage({ v: 1, kind: 'surprise' })).toBeUndefined()
    expect(parsePushMessage(null)).toBeUndefined()
  })
})

