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
  it('accepts the sample seed and adds schemaVersion 1 with isSample false', () => {
    const result = parseAppData(seed)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.schemaVersion).toBe(1)
      expect(result.data.isSample).toBe(false)
      expect(result.data.courses).toHaveLength(3)
    }
  })

  it('keeps isSample true when the blob says so', () => {
    const result = parseAppData({ ...seed, schemaVersion: 1, isSample: true })
    expect(result.ok && result.data.isSample).toBe(true)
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

  it('rejects a javascript: link on an assignment', () => {
    expectInvalid(
      changed((d) => Object.assign(d.assignments[0], { url: 'javascript:alert(1)' })),
      'url',
    )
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
