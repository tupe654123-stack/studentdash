import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import seed from '../../../data/seed.example.json'
import { exportJson } from '../../data/backup'
import { SAMPLE_DATA } from '../../data/sampleData'
import { CORRUPT_KEY, STORAGE_KEY } from '../../data/storage'
import { d } from '../../domain/fixtures'
import type { AppData } from '../../domain/types'
import { useActivity } from '../../hooks/useActivity'
import { memoryStorage } from '../../testing/memoryStorage'
import { renderScreen } from '../../testing/renderScreen'
import { ThinkingOrb } from '../../ui/orb/ThinkingOrb'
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

/** Presses a row of the settings screen; its window opens. */
const open = (row: string) => userEvent.click(screen.getByRole('button', { name: row }))

/** pasting with userEvent treats { and [ as special keys, so set the text with paste(). */
async function pasteImport(text: string) {
  if (!screen.queryByRole('dialog')) await open('ייבוא נתונים')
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

describe('SettingsScreen: import keeps the look', () => {
  const darkSunset = (data: AppData) => ({ ...data, preferences: { ...data.preferences, mode: 'dark' as const, background: 'mist' as const } })

  it('importing a file without preferences (seed, old backup) keeps the chosen look', async () => {
    const storage = storageWith(darkSunset)
    setup(storage)
    await pasteImport(realData)
    expect(savedPreferences(storage)).toMatchObject({ mode: 'dark', background: 'mist' })
  })

  it('importing a backup that has preferences restores them', async () => {
    const storage = storageWith(darkSunset)
    setup(storage)
    const backup = JSON.parse(exportJson({ ...SAMPLE_DATA, isSample: false, preferences: { ...SAMPLE_DATA.preferences, mode: 'light' } }))
    await pasteImport(JSON.stringify(backup))
    expect(savedPreferences(storage).mode).toBe('light')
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
    await open('ייבוא נתונים')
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

  it('keeps the load button disabled while nothing is pasted', async () => {
    setup()
    await open('ייבוא נתונים')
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

const savedPreferences = (storage: Storage) => JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}').preferences

describe('SettingsScreen: calendar export', () => {
  it('exports the schedule, exams and assignments as a .ics file', async () => {
    const { download } = setup()
    await open('ייצוא ליומן')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ייצוא ליומן' }))
    expect(download).toHaveBeenCalledTimes(1)
    const [filename, text] = download.mock.calls[0]
    expect(filename).toBe('studentdash-calendar-2026-11-16.ics')
    expect(text).toContain('BEGIN:VCALENDAR')
    expect(text).toContain('RRULE:FREQ=WEEKLY')
  })

  it('says the iPhone Calendar app opens the file and lets you choose iCloud or Google', async () => {
    setup()
    await open('ייצוא ליומן')
    expect(screen.getByText(/היומן של האייפון/)).toBeInTheDocument()
    expect(screen.getByText(/Google/)).toBeInTheDocument()
  })

  it('warns that sample data is what would be exported', async () => {
    setup()
    await open('ייצוא ליומן')
    expect(screen.getByText(/נתוני דוגמה/, { selector: 'p[data-sample-note]' })).toBeInTheDocument()
  })

  it('shows no sample warning for real data', async () => {
    setup(storageWith((data) => data))
    await open('ייצוא ליומן')
    expect(document.querySelector('[data-sample-note]')).toBeNull()
  })
})

describe('SettingsScreen: appearance', () => {
  it('"כהה" sets the dark theme on the page and saves the choice', async () => {
    const { storage } = setup()
    await userEvent.click(screen.getByRole('radio', { name: 'כהה' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.getByRole('radio', { name: 'כהה' })).toBeChecked()
    expect(savedPreferences(storage).mode).toBe('dark')
  })

  it('"בהיר" sets the light theme', async () => {
    setup()
    await userEvent.click(screen.getByRole('radio', { name: 'בהיר' }))
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('offers four backgrounds, starting with the sky, and applies a choice at once', async () => {
    const { storage } = setup()
    const choices = within(screen.getByRole('radiogroup', { name: 'רקע' }))
    expect(choices.getAllByRole('radio')).toHaveLength(4)
    expect(choices.getByRole('radio', { name: 'שמיים' })).toBeChecked()

    await userEvent.click(choices.getByRole('radio', { name: 'אלמוג' }))
    expect(choices.getByRole('radio', { name: 'אלמוג' })).toBeChecked()
    expect(savedPreferences(storage).background).toBe('coral')
    expect(document.documentElement.style.getPropertyValue('--p1')).toBe('#ff7a70')
  })

  it('the night background turns the app dark and keeps the light/dark choice for later', async () => {
    const { storage } = setup()
    await userEvent.click(screen.getByRole('radio', { name: 'בהיר' }))
    await userEvent.click(screen.getByRole('radio', { name: 'לילה' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(savedPreferences(storage)).toMatchObject({ mode: 'light', background: 'night' })

    await userEvent.click(screen.getByRole('radio', { name: 'ערפל' }))
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('offers three motion levels and saves the choice', async () => {
    const { storage } = setup()
    await userEvent.click(screen.getByRole('radio', { name: 'רגועה' }))
    expect(savedPreferences(storage).motion).toBe('calm')
  })
})

describe('SettingsScreen: motion off stops the orb', () => {
  let queue: Map<number, FrameRequestCallback>
  beforeEach(() => {
    let id = 0
    queue = new Map()
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      queue.set(++id, cb)
      return id
    })
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => queue.delete(handle))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('"כבויה" requests no more frames', async () => {
    renderScreen(
      <>
        <SettingsScreen download={vi.fn()} persist={vi.fn().mockResolvedValue(true)} />
        <ThinkingOrb variant="backdrop" reactive={false} />
      </>,
      { now, preferences: { motion: 'full' } },
    )
    expect(queue.size).toBe(1)
    await userEvent.click(screen.getByRole('radio', { name: 'כבויה' }))
    expect(queue.size).toBe(0)
  })
})

describe('SettingsScreen: storage health', () => {
  /** A storage that reads fine but refuses every write, like a full or blocked phone storage. */
  function fullStorage(): Storage {
    const storage = memoryStorage()
    storage.setItem = () => {
      throw new Error('quota')
    }
    return storage
  }

  it('shows a failed-save alert when a change cannot be saved', async () => {
    setup(fullStorage())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'כהה' }))
    expect(screen.getByRole('alert')).toHaveTextContent('השמירה נכשלה. ייצא גיבוי עכשיו')
  })

  it('does not claim the import succeeded when it could not be saved', async () => {
    setup(fullStorage())
    await pasteImport(realData)
    expect(await screen.findByRole('alert')).toHaveTextContent('השמירה נכשלה')
    expect(screen.queryByText('הנתונים נטענו')).not.toBeInTheDocument()
  })

  it('offers the unreadable data as a download', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: 'garbage{' })
    const { download } = setup(storage)
    await userEvent.click(screen.getByRole('button', { name: 'הורד את הנתונים שלא נקראו' }))
    expect(download).toHaveBeenCalledWith(expect.stringMatching(/^studentdash-unreadable-.*\.json$/), 'garbage{')
  })

  it('"הסתר" only hides the notice: the rescue copy stays in the phone', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: 'garbage{' })
    setup(storage)
    await userEvent.click(screen.getByRole('button', { name: 'הסתר' }))
    expect(screen.queryByRole('button', { name: 'הורד את הנתונים שלא נקראו' })).not.toBeInTheDocument()
    expect(storage.getItem(CORRUPT_KEY)).toBe('garbage{')
  })

  it('deletes the rescue copy only after the user confirms', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: 'garbage{' })
    setup(storage)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await userEvent.click(screen.getByRole('button', { name: 'מחק את העותק' }))
    expect(storage.getItem(CORRUPT_KEY)).toBe('garbage{')
    await userEvent.click(screen.getByRole('button', { name: 'מחק את העותק' }))
    expect(storage.getItem(CORRUPT_KEY)).toBeNull()
    expect(screen.queryByRole('button', { name: 'מחק את העותק' })).not.toBeInTheDocument()
    confirm.mockRestore()
  })

  it('shows no rescue notice when nothing was unreadable', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'הורד את הנתונים שלא נקראו' })).not.toBeInTheDocument()
  })

  it('marks the app as working while a backup is being prepared, so the small orb reacts', async () => {
    let finish: () => void = () => {}
    const slowDownload = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    function WorkingProbe() {
      return <output aria-label="working">{String(useActivity().working)}</output>
    }
    renderScreen(
      <>
        <SettingsScreen download={slowDownload} persist={vi.fn().mockResolvedValue(true)} />
        <WorkingProbe />
      </>,
      { now },
    )
    expect(screen.getByLabelText('working')).toHaveTextContent('false')
    await userEvent.click(screen.getByRole('button', { name: 'ייצוא גיבוי' }))
    expect(screen.getByLabelText('working')).toHaveTextContent('true')
    finish()
  })
})
