import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import seed from '../../../data/seed.example.json'
import { exportJson } from '../../data/backup'
import { SAMPLE_DATA } from '../../data/sampleData'
import { STORAGE_KEY } from '../../data/storage'
import { d } from '../../domain/fixtures'
import { memoryStorage } from '../../testing/memoryStorage'
import { renderScreen } from '../../testing/renderScreen'
import { storageWith } from '../../testing/storageWith'
import { SettingsScreen } from './SettingsScreen'

const now = d(2026, 11, 16, 8, 18)
const realData = JSON.stringify({ ...seed, courses: [{ ...seed.courses[0], name: 'קורס אמיתי' }, ...seed.courses.slice(1)] })

function setup(storage: Storage = memoryStorage()) {
  const download = vi.fn()
  const persist = vi.fn().mockResolvedValue(true)
  renderScreen(<SettingsScreen download={download} persist={persist} />, { now, storage })
  return { download, persist, storage }
}

/** pasting with userEvent treats { and [ as special keys, so set the text with paste(). */
async function pasteImport(text: string) {
  await userEvent.click(screen.getByLabelText('הדבקת נתונים'))
  await userEvent.paste(text)
  await userEvent.click(screen.getByRole('button', { name: 'טען נתונים' }))
}

describe('SettingsScreen: status and backup', () => {
  it('says the data is sample data, and personal data once real data is loaded', () => {
    setup()
    expect(screen.getByText('מצב הנתונים: נתוני דוגמה')).toBeInTheDocument()
  })

  it('shows "נתונים אישיים" for real data', () => {
    renderScreen(<SettingsScreen download={vi.fn()} persist={vi.fn().mockResolvedValue(true)} />, {
      now,
      storage: storageWith((data) => data),
    })
    expect(screen.getByText('מצב הנתונים: נתונים אישיים')).toBeInTheDocument()
  })

  it('asks the browser to keep the storage, once, when opened', () => {
    const { persist } = setup()
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('exports a backup file with the current data', async () => {
    const { download } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'ייצוא גיבוי' }))
    expect(download).toHaveBeenCalledWith('studentdash-backup-2026-11-16.json', exportJson(SAMPLE_DATA))
  })
})

describe('SettingsScreen: import', () => {
  it('loads pasted valid data, saves it and marks it as personal', async () => {
    const { storage } = setup()
    await pasteImport(realData)

    expect(screen.getByRole('status')).toHaveTextContent('הנתונים נטענו')
    expect(screen.getByText('מצב הנתונים: נתונים אישיים')).toBeInTheDocument()
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')
    expect(saved.isSample).toBe(false)
    expect(saved.courses[0].name).toBe('קורס אמיתי')
  })

  it('loads a chosen file', async () => {
    const { storage } = setup()
    const file = new File([realData], 'backup.json', { type: 'application/json' })
    await userEvent.upload(screen.getByLabelText('בחירת קובץ גיבוי'), file)

    expect(await screen.findByText('הנתונים נטענו')).toBeInTheDocument()
    expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}').courses[0].name).toBe('קורס אמיתי')
  })

  it('shows an error and changes nothing for data of the wrong shape', async () => {
    const { storage } = setup()
    await pasteImport('{"x":1}')

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByText('מצב הנתונים: נתוני דוגמה')).toBeInTheDocument()
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('shows an error for text that is not JSON', async () => {
    setup()
    await pasteImport('this is not json')
    expect(screen.getByRole('alert')).toHaveTextContent('JSON')
  })

  it('is not polluted by hostile prototype JSON', async () => {
    setup()
    await pasteImport('{"__proto__":{"polluted":true}}')
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('refuses a huge input without trying to parse it', async () => {
    setup()
    await pasteImport('x'.repeat(1_000_001))
    expect(screen.getByRole('alert')).toHaveTextContent('גדול מדי')
  })

  it('keeps the load button disabled while nothing is pasted', () => {
    setup()
    expect(screen.getByRole('button', { name: 'טען נתונים' })).toBeDisabled()
  })

  it('keeps previous good data after a failed import', async () => {
    const storage = storageWith((data) => data)
    setup(storage)
    const before = storage.getItem(STORAGE_KEY)
    await pasteImport('{"courses":"nope"}')
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(storage.getItem(STORAGE_KEY)).toBe(before)
  })
})
