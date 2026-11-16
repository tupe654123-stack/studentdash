// Test helper: an in-memory storage that already holds real (non-sample) data,
// built from the sample data with one change applied. Used only by tests.
import { SAMPLE_DATA } from '../data/sampleData'
import { STORAGE_KEY } from '../data/storage'
import type { AppData } from '../domain/types'
import { memoryStorage } from './memoryStorage'

export function storageWith(change: (data: AppData) => AppData): Storage {
  const data = change({ ...structuredClone(SAMPLE_DATA), isSample: false })
  return memoryStorage({ [STORAGE_KEY]: JSON.stringify(data) })
}
