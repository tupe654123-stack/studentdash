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

  it('setPreferences changes only the given preferences and does not mutate the old state', () => {
    const state = deepFreeze(structuredClone(SAMPLE_DATA))
    const next = appReducer(state, { type: 'setPreferences', preferences: { mode: 'dark' } })
    expect(next.preferences).toEqual({ ...SAMPLE_DATA.preferences, mode: 'dark' })
    expect(next.courses).toBe(state.courses)
    expect(state.preferences.mode).toBe('auto')
  })

  it('setPreferences sanitises invalid values and drops a stale custom colour', () => {
    const custom = appReducer(SAMPLE_DATA, {
      type: 'setPreferences',
      preferences: { palette: 'custom', customColor: '#ff00aa' },
    })
    expect(custom.preferences).toMatchObject({ palette: 'custom', customColor: '#ff00aa' })
    const back = appReducer(custom, { type: 'setPreferences', preferences: { palette: 'mint' } })
    expect(back.preferences).not.toHaveProperty('customColor')
    const bad = appReducer(SAMPLE_DATA, { type: 'setPreferences', preferences: { mode: 'neon' as never } })
    expect(bad.preferences.mode).toBe('auto')
  })

  it('replaceAll swaps in the new data, including isSample', () => {
    const imported = { ...SAMPLE_DATA, isSample: false }
    expect(appReducer(SAMPLE_DATA, { type: 'replaceAll', data: imported })).toEqual(imported)
  })

  describe('manual assignments', () => {
    const fresh = { id: 'a-new', courseId: 'ds', title: 'פרויקט', due: '2026-12-01T23:59:00', done: false, source: 'manual' as const }

    it('addAssignment appends the assignment', () => {
      const next = appReducer(deepFreeze(structuredClone(SAMPLE_DATA)), { type: 'addAssignment', assignment: fresh })
      expect(next.assignments.at(-1)).toEqual(fresh)
      expect(next.assignments).toHaveLength(SAMPLE_DATA.assignments.length + 1)
    })

    it('updateAssignment changes only the given fields of that assignment', () => {
      const next = appReducer(deepFreeze(structuredClone(SAMPLE_DATA)), { type: 'updateAssignment', id: 'a1', changes: { title: 'שם חדש' } })
      expect(next.assignments[0]).toEqual({ ...SAMPLE_DATA.assignments[0], title: 'שם חדש' })
    })

    it('updateAssignment can remove the optional link by passing undefined', () => {
      const withUrl = appReducer(SAMPLE_DATA, { type: 'updateAssignment', id: 'a1', changes: { url: 'https://example.com/x' } })
      const cleared = appReducer(withUrl, { type: 'updateAssignment', id: 'a1', changes: { url: undefined } })
      expect('url' in cleared.assignments[0]).toBe(false)
    })

    it('deleteAssignment removes it', () => {
      const next = appReducer(SAMPLE_DATA, { type: 'deleteAssignment', id: 'a1' })
      expect(next.assignments.find((a) => a.id === 'a1')).toBeUndefined()
    })

    it('an unknown id changes nothing (same object)', () => {
      expect(appReducer(SAMPLE_DATA, { type: 'updateAssignment', id: 'nope', changes: { title: 'x' } })).toBe(SAMPLE_DATA)
      expect(appReducer(SAMPLE_DATA, { type: 'deleteAssignment', id: 'nope' })).toBe(SAMPLE_DATA)
    })
  })

  describe('personal events', () => {
    const event = { id: 'p1', title: 'פגישה', date: '2026-11-24', start: '14:00', end: '15:00' }

    it('add, update and delete', () => {
      const added = appReducer(deepFreeze(structuredClone(SAMPLE_DATA)), { type: 'addPersonalEvent', event })
      expect(added.personalEvents).toEqual([event])
      const updated = appReducer(added, { type: 'updatePersonalEvent', id: 'p1', changes: { title: 'פגישה חדשה' } })
      expect(updated.personalEvents[0].title).toBe('פגישה חדשה')
      const deleted = appReducer(updated, { type: 'deletePersonalEvent', id: 'p1' })
      expect(deleted.personalEvents).toEqual([])
    })

    it('an unknown id changes nothing', () => {
      expect(appReducer(SAMPLE_DATA, { type: 'deletePersonalEvent', id: 'nope' })).toBe(SAMPLE_DATA)
    })
  })
})
