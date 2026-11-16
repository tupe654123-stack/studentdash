// Test helper: an in-memory storage that already holds real (non-sample) data,
// built from the sample data with one change applied. Motion is OFF by default so screens show their
// final values at once; a test that wants animations sets motion in its `change` function. Used only by tests.
import { SAMPLE_DATA } from '../data/sampleData'
import { STORAGE_KEY } from '../data/storage'
import type { AppData } from '../domain/types'
import { memoryStorage } from './memoryStorage'

export function storageWith(change: (data: AppData) => AppData): Storage {
  const base = structuredClone(SAMPLE_DATA)
  const data = change({ ...base, isSample: false, preferences: { ...base.preferences, motion: 'off' } })
  return memoryStorage({ [STORAGE_KEY]: JSON.stringify(data) })
}
