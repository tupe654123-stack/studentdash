import { describe, expect, it } from 'vitest'
import { atTime, calendarDaysBetween, minutesUntil, parseLocalDate, startOfDay } from './time'

describe('parseLocalDate', () => {
  it('parses YYYY-MM-DD as local midnight', () => {
    const d = parseLocalDate('2026-11-16')
    expect(d.getFullYear()).toBe(2026)
    expect(d.getMonth()).toBe(10)
    expect(d.getDate()).toBe(16)
    expect(d.getHours()).toBe(0)
    expect(d.getMinutes()).toBe(0)
  })
})

describe('atTime', () => {
  it('puts an HH:mm time on the given day, in local time', () => {
    const d = atTime(parseLocalDate('2026-11-16'), '09:30')
    expect(d.getDate()).toBe(16)
    expect(d.getHours()).toBe(9)
    expect(d.getMinutes()).toBe(30)
  })
})

describe('startOfDay', () => {
  it('returns local midnight of the same calendar day', () => {
    const d = startOfDay(new Date(2026, 10, 16, 15, 45, 30))
    expect([d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()]).toEqual([16, 0, 0, 0])
  })
})

describe('calendarDaysBetween', () => {
  it('counts whole calendar days across the DST end (clocks back 2026-10-25)', () => {
    // 49 real hours, but still exactly 2 calendar days.
    expect(calendarDaysBetween(new Date(2026, 9, 24, 12), new Date(2026, 9, 26, 12))).toBe(2)
  })

  it('counts whole calendar days across the DST start (clocks forward 2027-03-26)', () => {
    expect(calendarDaysBetween(new Date(2027, 2, 25, 12), new Date(2027, 2, 28, 12))).toBe(3)
  })

  it('returns 0 for different hours of the same day', () => {
    expect(calendarDaysBetween(new Date(2026, 10, 16, 1), new Date(2026, 10, 16, 23))).toBe(0)
  })

  it('returns 1 from today 23:59 to tomorrow 00:01', () => {
    expect(calendarDaysBetween(new Date(2026, 10, 16, 23, 59), new Date(2026, 10, 17, 0, 1))).toBe(1)
  })

  it('returns a negative number for a date in the past', () => {
    expect(calendarDaysBetween(new Date(2026, 10, 16, 12), new Date(2026, 10, 13, 12))).toBe(-3)
  })
})

describe('minutesUntil', () => {
  const ten = new Date(2026, 10, 16, 10, 0)

  it('returns the whole minutes remaining', () => {
    expect(minutesUntil(ten, new Date(2026, 10, 16, 9, 18))).toBe(42)
  })

  it('rounds partial minutes up', () => {
    expect(minutesUntil(ten, new Date(2026, 10, 16, 9, 18, 30))).toBe(42)
  })

  it('never goes below 0 for a target in the past or exactly now', () => {
    expect(minutesUntil(ten, new Date(2026, 10, 16, 10, 5))).toBe(0)
    expect(minutesUntil(ten, ten)).toBe(0)
  })
})
