import { describe, expect, it } from 'vitest'
import { SAMPLE_DATA } from './sampleData'
import { clearCorruptBlob, CORRUPT_KEY, loadAppData, readCorruptBlob, saveAppData, STORAGE_KEY } from './storage'

/** A tiny in-memory Storage. `broken` makes every call throw, like a blocked or full storage. */
function fakeStorage(initial: Record<string, string> = {}, broken = false): Storage {
  const map = new Map(Object.entries(initial))
  const guard = () => {
    if (broken) throw new Error('storage unavailable')
  }
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key) => {
      guard()
      return map.get(key) ?? null
    },
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => {
      guard()
      map.set(key, value)
    },
  }
}

describe('saveAppData refuses data the loader would refuse', () => {
  it('does not write data that would come back unreadable, and says it was not saved', () => {
    const storage = fakeStorage()
    const broken = {
      ...SAMPLE_DATA,
      assignments: [{ ...SAMPLE_DATA.assignments[0], url: 'javascript:alert(1)' }, ...SAMPLE_DATA.assignments.slice(1)],
    }
    expect(saveAppData(broken, storage)).toBe(false)
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('keeps the previous good copy when a later change cannot be saved', () => {
    const storage = fakeStorage()
    expect(saveAppData(SAMPLE_DATA, storage)).toBe(true)
    const tooMany = { ...SAMPLE_DATA, courses: Array.from({ length: 501 }, (_, index) => ({ ...SAMPLE_DATA.courses[0], id: `c${index}` })) }
    expect(saveAppData(tooMany, storage)).toBe(false)
    expect(loadAppData(storage)).toEqual(SAMPLE_DATA)
  })
})

describe('saveAppData and loadAppData', () => {
  it('round trips the data', () => {
    const storage = fakeStorage()
    expect(saveAppData(SAMPLE_DATA, storage)).toBe(true)
    expect(loadAppData(storage)).toEqual(SAMPLE_DATA)
  })

  it('returns null when nothing is stored', () => {
    expect(loadAppData(fakeStorage())).toBeNull()
  })

  it('returns null for invalid JSON, keeps a copy under CORRUPT_KEY and leaves STORAGE_KEY untouched', () => {
    const storage = fakeStorage({ [STORAGE_KEY]: 'not json{' })
    expect(loadAppData(storage)).toBeNull()
    expect(storage.getItem(CORRUPT_KEY)).toBe('not json{')
    expect(storage.getItem(STORAGE_KEY)).toBe('not json{')
  })

  it('returns null for JSON of the wrong shape and keeps a copy', () => {
    const storage = fakeStorage({ [STORAGE_KEY]: '{"x":1}' })
    expect(loadAppData(storage)).toBeNull()
    expect(storage.getItem(CORRUPT_KEY)).toBe('{"x":1}')
  })

  it('keeps the NEWEST unreadable blob: it replaces an older corrupt copy', () => {
    const storage = fakeStorage({ [STORAGE_KEY]: 'second{', [CORRUPT_KEY]: 'first{' })
    loadAppData(storage)
    expect(storage.getItem(CORRUPT_KEY)).toBe('second{')
  })

  it('returns false instead of throwing when the storage cannot be written', () => {
    expect(saveAppData(SAMPLE_DATA, fakeStorage({}, true))).toBe(false)
  })

  it('returns null instead of throwing when the storage cannot be read', () => {
    expect(loadAppData(fakeStorage({}, true))).toBeNull()
  })
})

describe('readCorruptBlob and clearCorruptBlob', () => {
  it('returns the stored unreadable blob, or null when there is none', () => {
    expect(readCorruptBlob(fakeStorage())).toBeNull()
    expect(readCorruptBlob(fakeStorage({ [CORRUPT_KEY]: 'garbage{' }))).toBe('garbage{')
  })

  it('clears the blob', () => {
    const storage = fakeStorage({ [CORRUPT_KEY]: 'garbage{' })
    clearCorruptBlob(storage)
    expect(storage.getItem(CORRUPT_KEY)).toBeNull()
  })

  it('never throws on a blocked storage', () => {
    const blocked = fakeStorage({}, true)
    expect(readCorruptBlob(blocked)).toBeNull()
    expect(() => clearCorruptBlob(blocked)).not.toThrow()
  })
})
