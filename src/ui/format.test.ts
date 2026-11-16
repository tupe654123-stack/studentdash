import { describe, expect, it } from 'vitest'
import { d } from '../domain/fixtures'
import {
  formatDateHeading,
  formatDaysLeft,
  formatMinutes,
  weekdayName,
  weekdayNameByIndex,
  weekdayShort,
} from './format'

describe('formatMinutes', () => {
  it.each([
    [1, 'דקה'],
    [2, '2 דקות'],
    [42, '42 דקות'],
    [60, 'שעה'],
    [61, 'שעה ודקה'],
    [120, 'שעתיים'],
    [125, 'שעתיים ו-5 דקות'],
    [180, '3 שעות'],
    [185, '3 שעות ו-5 דקות'],
  ])('formats %i minutes as "%s"', (minutes, expected) => {
    expect(formatMinutes(minutes)).toBe(expected)
  })
})

describe('formatDaysLeft', () => {
  it.each([
    [0, 'היום'],
    [1, 'מחר'],
    [7, 'בעוד 7 ימים'],
    [84, 'בעוד 84 ימים'],
    [-1, 'אתמול'],
    [-3, 'לפני 3 ימים'],
  ])('formats %i days as "%s"', (days, expected) => {
    expect(formatDaysLeft(days)).toBe(expected)
  })
})

describe('weekdayName and formatDateHeading', () => {
  it('names Monday 2026-11-16', () => {
    expect(weekdayName(d(2026, 11, 16))).toBe('יום שני')
  })

  it('gives the short weekday without the word "יום"', () => {
    expect(weekdayShort(d(2026, 11, 16))).toBe('שני')
  })

  it('names weekdays by index, 0 = Sunday', () => {
    expect(weekdayNameByIndex(0)).toBe('יום ראשון')
    expect(weekdayNameByIndex(1)).toBe('יום שני')
    expect(weekdayNameByIndex(6)).toBe('יום שבת')
  })

  it('formats the date heading like the mockup', () => {
    expect(formatDateHeading(d(2026, 11, 16))).toBe('יום שני, 16 בנובמבר')
  })
})
