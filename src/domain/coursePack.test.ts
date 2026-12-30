import { describe, expect, it } from 'vitest'
import { buildCoursePack, MAX_PACK_BYTES, packTitle, parseCoursePack } from './coursePack'
import { ASSIGNMENTS, COURSES, EXAMS, MEETINGS, SEMESTER } from './fixtures'
import type { AppData } from './types'

const META = { institution: 'המכללה', track: 'מדעי המחשב', year: 2, term: 'a', title: 'מדעי המחשב, שנה ב׳, סמסטר א׳', version: 1 } as const

const DATA: AppData = {
  schemaVersion: 2,
  preferences: { mode: 'auto', background: 'silk', motion: 'full' },
  isSample: false,
  semester: SEMESTER,
  courses: COURSES,
  meetings: MEETINGS,
  exams: EXAMS,
  assignments: ASSIGNMENTS,
  personalEvents: [{ id: 'p1', title: 'ארוחת ערב עם משפחה', date: '2026-11-20' }],
  exceptions: [],
  extraClasses: [],
  breaks: [{ from: '2026-12-06', to: '2026-12-14', label: 'חנוכה' }],
}

function validPack(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(buildCoursePack(DATA, META, ['ds', 'la'], DATA.breaks)))
}

function errorsOf(raw: unknown): string[] {
  const result = parseCoursePack(raw)
  return result.ok ? [] : result.errors
}

describe('buildCoursePack', () => {
  it('holds only the chosen courses with their classes and exams, the semester and the chosen breaks', () => {
    const pack = buildCoursePack(DATA, META, ['ds', 'la'], DATA.breaks)
    expect(pack.courses.map((course) => course.name)).toEqual([COURSES[0]!.name, COURSES[1]!.name])
    expect(pack.meetings).toHaveLength(2)
    expect(pack.exams).toHaveLength(1)
    expect(pack.semester).toEqual(SEMESTER)
    expect(pack.breaks).toEqual(DATA.breaks)
  })

  it('leaves out the other courses and everything personal', () => {
    const text = JSON.stringify(buildCoursePack(DATA, META, ['ds']))
    expect(text).not.toContain(COURSES[2]!.name)
    expect(text).not.toContain('תרגיל 1')
    expect(text).not.toContain('ארוחת ערב')
  })

  it('leaves out breaks that were not chosen: their label is free text', () => {
    const data: AppData = { ...DATA, breaks: [...DATA.breaks, { from: '2026-12-20', to: '2026-12-22', label: 'ניתוח' }] }
    expect(JSON.stringify(buildCoursePack(data, META, ['ds'], DATA.breaks))).not.toContain('ניתוח')
    expect(buildCoursePack(data, META, ['ds']).breaks).toEqual([])
  })

  it('copies only known fields, so nothing added to the data later is shared by accident', () => {
    const secret = { note: 'סודי' }
    const data = {
      ...DATA,
      semester: { ...DATA.semester, ...secret },
      courses: DATA.courses.map((item) => ({ ...item, ...secret })),
      meetings: DATA.meetings.map((item) => ({ ...item, ...secret })),
      exams: DATA.exams.map((item) => ({ ...item, ...secret })),
    } as AppData
    const breaks = DATA.breaks.map((item) => ({ ...item, ...secret }))
    const meta = { ...META, ...secret }
    expect(JSON.stringify(buildCoursePack(data, meta, ['ds', 'la', 'os'], breaks))).not.toContain('סודי')
  })

  it('keeps the key of a course the same whichever courses are shared with it, also for Hebrew codes', () => {
    const data: AppData = { ...DATA, courses: [{ ...COURSES[0]!, id: 'c1', code: 'מנ' }, { ...COURSES[1]!, id: 'c2', code: 'אל' }], meetings: [], exams: [] }
    const both = buildCoursePack(data, META, ['c1', 'c2']).courses.map((course) => course.key)
    expect(buildCoursePack(data, META, ['c2']).courses[0]!.key).toBe(both[1])
    const without = { ...data, courses: data.courses.slice(1) }
    expect(buildCoursePack(without, META, ['c2']).courses[0]!.key).toBe(both[1])
  })

  it('gives a course that came from a pack its original key, and an unusual id a valid one', () => {
    const data: AppData = { ...DATA, courses: [{ ...COURSES[0]!, id: 'p1abc2d-ds' }, { ...COURSES[1]!, id: 'Algebra 1' }, { ...COURSES[2]!, id: 'ds' }], meetings: [], exams: [] }
    const pack = buildCoursePack(data, META, data.courses.map((course) => course.id))
    expect(pack.courses[0]!.key).toBe('ds')
    expect(new Set(pack.courses.map((course) => course.key)).size).toBe(3)
    expect(parseCoursePack(pack).ok).toBe(true)
  })

  it('gives every course a short plain key that its classes and exams point to', () => {
    const pack = buildCoursePack(DATA, META, ['ds', 'la'])
    expect(pack.courses.map((course) => course.key)).toEqual(['ds', 'la'])
    expect(pack.meetings.map((meeting) => meeting.course)).toEqual(['ds', 'la'])
    expect(pack.exams[0]!.course).toBe('ds')
  })

  it('produces a pack that its own checker accepts', () => {
    const result = parseCoursePack(JSON.parse(JSON.stringify(buildCoursePack(DATA, META, ['ds', 'la', 'os']))))
    expect(result.ok).toBe(true)
  })
})

describe('packTitle', () => {
  it('names the track, the year and the term', () => {
    expect(packTitle({ track: 'מדעי המחשב', year: 2, term: 'a' })).toBe('מדעי המחשב, שנה ב׳, סמסטר א׳')
  })
})

describe('parseCoursePack', () => {
  it('accepts a valid pack and returns it', () => {
    const result = parseCoursePack(validPack())
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.pack.title).toBe(META.title)
  })

  it.each([null, 'text', 42, [], undefined])('refuses a value that is not an object (%s)', (value) => {
    expect(parseCoursePack(value).ok).toBe(false)
  })

  it('refuses another kind of file or a future format version', () => {
    expect(errorsOf({ ...validPack(), kind: 'backup' }).length).toBeGreaterThan(0)
    expect(errorsOf({ ...validPack(), v: 2 }).length).toBeGreaterThan(0)
  })

  it('drops fields it does not know instead of passing them on', () => {
    const base = validPack()
    const [first, ...rest] = base.courses as object[]
    const result = parseCoursePack({ ...base, secret: 'x', courses: [{ ...first, extra: 1 }, ...rest] })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(JSON.stringify(result.pack)).not.toContain('secret')
      expect(JSON.stringify(result.pack)).not.toContain('extra')
    }
  })

  it('refuses a link anywhere in the pack', () => {
    for (const text of ['https://evil.example/x', 'http://a.b', 'ראו www.example.com']) {
      const pack = validPack()
      ;(pack.courses as { name: string }[])[0]!.name = text
      expect(errorsOf(pack).length, text).toBeGreaterThan(0)
    }
  })

  it('refuses a class of a course that is not in the pack, and a duplicate course key', () => {
    const pack = validPack()
    ;(pack.meetings as { course: string }[])[0]!.course = 'nope'
    expect(errorsOf(pack).length).toBeGreaterThan(0)
    const duplicate = validPack()
    ;(duplicate.courses as { key: string }[])[1]!.key = (duplicate.courses as { key: string }[])[0]!.key
    expect(errorsOf(duplicate).length).toBeGreaterThan(0)
  })

  it.each([
    ['a bad weekday', (p: Record<string, unknown>) => ((p.meetings as { weekday: number }[])[0]!.weekday = 9)],
    ['a bad time', (p: Record<string, unknown>) => ((p.meetings as { start: string }[])[0]!.start = '25:00')],
    ['an end before the start', (p: Record<string, unknown>) => ((p.meetings as { end: string }[])[0]!.end = '08:00')],
    ['a bad building', (p: Record<string, unknown>) => ((p.meetings as { building: string }[])[0]!.building = 'Z')],
    ['a bad colour', (p: Record<string, unknown>) => ((p.courses as { color: string }[])[0]!.color = 'red')],
    ['a bad semester', (p: Record<string, unknown>) => (p.semester = { start: '2027-01-01', end: '2026-01-01' })],
    ['a bad break', (p: Record<string, unknown>) => (p.breaks = [{ from: '2026-12-10', to: '2026-12-01', label: 'x' }])],
    ['a bad exam date', (p: Record<string, unknown>) => ((p.exams as { date: string }[])[0]!.date = '2027-02-30')],
    ['an empty title', (p: Record<string, unknown>) => (p.title = '  ')],
    ['a bad version', (p: Record<string, unknown>) => (p.version = 0)],
    ['a bad term', (p: Record<string, unknown>) => (p.term = 'winter')],
    ['a course key with capitals or spaces', (p: Record<string, unknown>) => ((p.courses as { key: string }[])[0]!.key = 'Bad Key')],
  ])('refuses %s', (_name, damage) => {
    const pack = validPack()
    damage(pack)
    expect(errorsOf(pack).length).toBeGreaterThan(0)
  })

  it('refuses too many items', () => {
    const pack = validPack()
    pack.meetings = Array.from({ length: 501 }, () => (pack.meetings as object[])[0])
    expect(errorsOf(pack).length).toBeGreaterThan(0)
  })

  it('refuses a pack that is larger than the size limit', () => {
    const pack = validPack()
    pack.title = 'א'.repeat(MAX_PACK_BYTES)
    expect(errorsOf(pack).length).toBeGreaterThan(0)
  })

  it('says what is wrong in Hebrew and shows only the first few problems', () => {
    const pack = validPack()
    pack.meetings = Array.from({ length: 40 }, () => ({ course: 'nope', weekday: 9, start: 'x', end: 'y' }))
    const errors = errorsOf(pack)
    expect(errors.length).toBeGreaterThan(0)
    expect(errors.length).toBeLessThanOrEqual(10)
  })
})
