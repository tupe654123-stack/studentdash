import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { backupFilename, exportJson, requestPersistence, shareOrDownload, triggerDownload, unreadableFilename } from './backup'
import { SAMPLE_DATA } from './sampleData'
import { parseAppData } from './validate'

describe('exportJson', () => {
  it('round trips: exported JSON parses back to the same data', () => {
    const result = parseAppData(JSON.parse(exportJson(SAMPLE_DATA)))
    expect(result.ok && result.data).toEqual(SAMPLE_DATA)
  })

  it('is pretty-printed so a person can read it', () => {
    expect(exportJson(SAMPLE_DATA)).toContain('\n  "schemaVersion": 2')
  })
})

describe('backupFilename', () => {
  it('names the file with the local date', () => {
    expect(backupFilename(new Date(2026, 10, 16, 23, 30))).toBe('studentdash-backup-2026-11-16.json')
    expect(backupFilename(new Date(2027, 0, 5))).toBe('studentdash-backup-2027-01-05.json')
  })
})

describe('unreadableFilename', () => {
  it('names the rescue copy with the local date', () => {
    expect(unreadableFilename(new Date(2026, 10, 16))).toBe('studentdash-unreadable-2026-11-16.json')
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

describe('triggerDownload', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    URL.createObjectURL = vi.fn(() => 'blob:test')
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('keeps the file URL alive for 30 seconds (a slow share sheet must not lose the file)', () => {
    triggerDownload('a.json', '{}')
    vi.advanceTimersByTime(29_999)
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test')
  })
})

describe('shareOrDownload', () => {
  const setNavigator = (share: unknown, canShare: unknown) => {
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    Object.defineProperty(navigator, 'canShare', { value: canShare, configurable: true })
  }

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:test')
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })
  afterEach(() => {
    setNavigator(undefined, undefined)
    vi.restoreAllMocks()
  })

  it('opens the share sheet with the file when the phone can share files', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    setNavigator(share, () => true)
    await shareOrDownload('a.json', '{"x":1}')
    expect(share).toHaveBeenCalledTimes(1)
    const files = share.mock.calls[0][0].files as File[]
    expect(files[0].name).toBe('a.json')
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('downloads the file when sharing files is not supported', async () => {
    const share = vi.fn()
    setNavigator(share, () => false)
    await shareOrDownload('a.json', '{}')
    expect(share).not.toHaveBeenCalled()
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
  })

  it('does nothing more when the user closes the share sheet', async () => {
    setNavigator(vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError')), () => true)
    await shareOrDownload('a.json', '{}')
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('falls back to a download when sharing fails for another reason', async () => {
    setNavigator(vi.fn().mockRejectedValue(new Error('boom')), () => true)
    await shareOrDownload('a.json', '{}')
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
  })
})
