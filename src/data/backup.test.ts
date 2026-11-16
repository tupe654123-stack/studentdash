import { afterEach, describe, expect, it } from 'vitest'
import { backupFilename, exportJson, requestPersistence } from './backup'
import { SAMPLE_DATA } from './sampleData'
import { parseAppData } from './validate'

describe('exportJson', () => {
  it('round trips: exported JSON parses back to the same data', () => {
    const result = parseAppData(JSON.parse(exportJson(SAMPLE_DATA)))
    expect(result.ok && result.data).toEqual(SAMPLE_DATA)
  })

  it('is pretty-printed so a person can read it', () => {
    expect(exportJson(SAMPLE_DATA)).toContain('\n  "schemaVersion": 1')
  })
})

describe('backupFilename', () => {
  it('names the file with the local date', () => {
    expect(backupFilename(new Date(2026, 10, 16, 23, 30))).toBe('studentdash-backup-2026-11-16.json')
    expect(backupFilename(new Date(2027, 0, 5))).toBe('studentdash-backup-2027-01-05.json')
  })
})

describe('requestPersistence', () => {
  const setStorageApi = (value: unknown) =>
    Object.defineProperty(navigator, 'storage', { value, configurable: true })

  afterEach(() => setStorageApi(undefined))

  it('resolves false when the browser has no storage API', async () => {
    setStorageApi(undefined)
    await expect(requestPersistence()).resolves.toBe(false)
  })

  it('resolves true when the browser grants persistence', async () => {
    setStorageApi({ persist: async () => true })
    await expect(requestPersistence()).resolves.toBe(true)
  })

  it('resolves false instead of throwing when persist() fails', async () => {
    setStorageApi({
      persist: async () => {
        throw new Error('nope')
      },
    })
    await expect(requestPersistence()).resolves.toBe(false)
  })
})
