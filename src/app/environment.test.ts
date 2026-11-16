import { describe, expect, it } from 'vitest'

describe('test environment', () => {
  it('runs in Israel time (UTC+2 in winter, UTC+3 in summer)', () => {
    // getTimezoneOffset() is minutes behind UTC, so Israel is negative.
    expect(new Date('2027-01-15T12:00:00').getTimezoneOffset()).toBe(-120)
    expect(new Date('2027-07-15T12:00:00').getTimezoneOffset()).toBe(-180)
  })
})
