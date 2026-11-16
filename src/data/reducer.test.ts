import { describe, expect, it } from 'vitest'
import { appReducer } from './reducer'
import { SAMPLE_DATA } from './sampleData'

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

describe('appReducer', () => {
  it('toggleAssignment flips done on that assignment only', () => {
    const state = deepFreeze(structuredClone(SAMPLE_DATA))
    const next = appReducer(state, { type: 'toggleAssignment', id: 'a1' })
    expect(next.assignments[0].done).toBe(true)
    expect(appReducer(next, { type: 'toggleAssignment', id: 'a1' }).assignments[0].done).toBe(false)
  })

  it('does not mutate the previous state', () => {
    const state = deepFreeze(structuredClone(SAMPLE_DATA))
    expect(() => appReducer(state, { type: 'toggleAssignment', id: 'a1' })).not.toThrow()
    expect(state.assignments[0].done).toBe(false)
  })

  it('returns the very same state object for an unknown id', () => {
    expect(appReducer(SAMPLE_DATA, { type: 'toggleAssignment', id: 'nope' })).toBe(SAMPLE_DATA)
  })

  it('replaceAll swaps in the new data, including isSample', () => {
    const imported = { ...SAMPLE_DATA, isSample: false }
    expect(appReducer(SAMPLE_DATA, { type: 'replaceAll', data: imported })).toEqual(imported)
  })
})
