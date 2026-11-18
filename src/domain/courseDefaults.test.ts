import { describe, expect, it } from 'vitest'
import { COURSE_COLORS, nextCourseColor, suggestCourseCode, suggestCourseId } from './courseDefaults'

const colorFormat = /^#[0-9A-Fa-f]{6}$/

describe('COURSE_COLORS', () => {
  it('has several distinct colours in the format the loader accepts', () => {
    expect(COURSE_COLORS.length).toBeGreaterThanOrEqual(8)
    expect(new Set(COURSE_COLORS.map((color) => color.toLowerCase())).size).toBe(COURSE_COLORS.length)
    for (const color of COURSE_COLORS) expect(color).toMatch(colorFormat)
  })
})

describe('nextCourseColor', () => {
  it('starts with the first colour when there are no courses', () => {
    expect(nextCourseColor([])).toBe(COURSE_COLORS[0])
  })

  it('skips colours already used, ignoring letter case', () => {
    const used = [{ color: COURSE_COLORS[0]!.toLowerCase() }, { color: COURSE_COLORS[1]! }]
    expect(nextCourseColor(used)).toBe(COURSE_COLORS[2])
  })

  it('starts over when every colour is used, so it never returns nothing', () => {
    const all = COURSE_COLORS.map((color) => ({ color }))
    expect(COURSE_COLORS).toContain(nextCourseColor(all))
    expect(nextCourseColor([...all, { color: COURSE_COLORS[0]! }])).toBe(COURSE_COLORS[1])
  })
})

describe('suggestCourseCode', () => {
  it('uses the capital initials of English words', () => {
    expect(suggestCourseCode('Data Structures', [])).toBe('DS')
  })

  it('uses the first letters of Hebrew words', () => {
    expect(suggestCourseCode('מבני נתונים', [])).toBe('מנ')
  })

  it('uses at most four letters', () => {
    expect(suggestCourseCode('Introduction To Computer Science And Logic', [])).toHaveLength(4)
  })

  it('takes the first letters of a single word', () => {
    expect(suggestCourseCode('Calculus', [])).toBe('CAL')
  })

  it('adds a number when the code is already taken, in any letter case', () => {
    expect(suggestCourseCode('Data Structures', ['ds'])).toBe('DS2')
    expect(suggestCourseCode('Data Structures', ['DS', 'DS2'])).toBe('DS3')
  })

  it('ignores digits and punctuation and falls back to a neutral code for a name with no letters', () => {
    expect(suggestCourseCode('  101 -- ', [])).toBe('C')
    expect(suggestCourseCode('', [])).toBe('C')
  })
})

describe('suggestCourseId', () => {
  it('is a short lowercase word from the code when it is English', () => {
    expect(suggestCourseId('DS', [])).toBe('ds')
  })

  it('numbers a code written in Hebrew, since ids stay plain ASCII', () => {
    expect(suggestCourseId('מנ', [])).toBe('c1')
    expect(suggestCourseId('מנ', ['c1'])).toBe('c2')
  })

  it('never repeats an existing id', () => {
    expect(suggestCourseId('DS', ['ds'])).toBe('ds2')
    expect(suggestCourseId('DS', ['ds', 'ds2'])).toBe('ds3')
  })
})
