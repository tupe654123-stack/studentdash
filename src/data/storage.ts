// Saving to and loading from the phone's localStorage. Neither function ever throws:
// storage can be blocked (private mode), full, or hold garbage, and the app must keep working.
import type { AppData } from '../domain/types'
import { parseAppData } from './validate'

export const STORAGE_KEY = 'studentdash.data'
/** Unreadable data is copied here (once) so it is never lost, even if we fall back to sample data. */
export const CORRUPT_KEY = 'studentdash.data.corrupt'

function backingStore(storage?: Storage): Storage {
  return storage ?? window.localStorage
}

function parseStored(raw: string): AppData | null {
  try {
    const result = parseAppData(JSON.parse(raw))
    return result.ok ? result.data : null
  } catch {
    return null
  }
}

/** Returns the stored data, or null when nothing usable is stored. */
export function loadAppData(storage?: Storage): AppData | null {
  try {
    const store = backingStore(storage)
    const raw = store.getItem(STORAGE_KEY)
    if (raw === null) return null

    const data = parseStored(raw)
    if (data === null && store.getItem(CORRUPT_KEY) === null) store.setItem(CORRUPT_KEY, raw)
    return data
  } catch {
    return null
  }
}

/** Returns true when the data was saved. */
export function saveAppData(data: AppData, storage?: Storage): boolean {
  try {
    backingStore(storage).setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
