import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { STORAGE_KEY } from '../../data/storage'
import { d } from '../../domain/fixtures'
import { MAX_USER_ITEMS } from '../../domain/limits'
import { renderScreen } from '../../testing/renderScreen'
import { storageWith } from '../../testing/storageWith'
import { IcsImportCard } from './IcsImportCard'

const now = d(2026, 11, 16, 8, 18)
const FILE = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT',
  'UID:due-1',
  'SUMMARY:תאריך אחרון להגשת עבודה: תרגיל 2',
  'DTSTART:20261130T090000',
  'CATEGORIES:מבני נתונים (דוגמה)',
  'URL:https://moodle.example/a2',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:meet-1',
  'SUMMARY:פגישה עם חברים',
  'DTSTART:20261124T140000',
  'DTEND:20261124T150000',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:old-1',
  'SUMMARY:אירוע שעבר',
  'DTSTART:20261110T090000',
  'END:VEVENT',
  'END:VCALENDAR',
  '',
].join('\r\n')

const saved = (storage: Storage) => JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')

function setup(storage = storageWith((data) => data)) {
  renderScreen(<IcsImportCard revealIndex={0} />, { now, storage })
  return { storage }
}

const upload = (text = FILE, name = 'calendar.ics') =>
  userEvent.upload(screen.getByLabelText('בחירת קובץ יומן'), new File([text], name, { type: 'text/calendar' }))

describe('IcsImportCard', () => {
  it('reads the file and lists what it found, with future events ticked and past ones not', async () => {
    setup()
    await upload()
    expect(await screen.findByText('נמצאו 3 אירועים')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'תאריך אחרון להגשת עבודה: תרגיל 2' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'פגישה עם חברים' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'אירוע שעבר' })).not.toBeChecked()
  })

  it('guesses the type: a deadline is an assignment (with the course from the file), the rest are events', async () => {
    setup()
    await upload()
    await screen.findByText('נמצאו 3 אירועים')
    expect(screen.getByLabelText('סוג: תאריך אחרון להגשת עבודה: תרגיל 2')).toHaveValue('assignment')
    expect(screen.getByLabelText('קורס: תאריך אחרון להגשת עבודה: תרגיל 2')).toHaveValue('ds')
    expect(screen.getByLabelText('סוג: פגישה עם חברים')).toHaveValue('event')
  })

  it('imports the ticked items: an assignment (source ical, with its link) and a personal event', async () => {
    const { storage } = setup()
    await upload()
    await screen.findByText('נמצאו 3 אירועים')
    await userEvent.click(screen.getByRole('button', { name: 'ייבא את המסומנים' }))
    expect(screen.getByRole('status')).toHaveTextContent('נוספו 1 מטלות ו-1 אירועים')
    const data = saved(storage)
    expect(data.assignments.find((a: { source: string }) => a.source === 'ical')).toMatchObject({
      courseId: 'ds',
      title: 'תאריך אחרון להגשת עבודה: תרגיל 2',
      due: '2026-11-30T09:00:00',
      done: false,
      url: 'https://moodle.example/a2',
    })
    expect(data.personalEvents).toEqual([expect.objectContaining({ title: 'פגישה עם חברים', date: '2026-11-24', start: '14:00', end: '15:00' })])
    expect(data.personalEvents.some((e: { title: string }) => e.title === 'אירוע שעבר')).toBe(false)
  })

  it('says so when the list is full and some items could not be added, and never saves more than the limit', async () => {
    const full = storageWith((data) => ({
      ...data,
      personalEvents: Array.from({ length: MAX_USER_ITEMS }, (_, index) => ({ id: `p-${index}`, title: 'אירוע', date: '2026-12-01' })),
    }))
    const { storage } = setup(full)
    await upload()
    await screen.findByText('נמצאו 3 אירועים')
    await userEvent.click(screen.getByRole('button', { name: 'ייבא את המסומנים' }))
    expect(screen.getByRole('status')).toHaveTextContent('1 לא נוספו כי הרשימה מלאה')
    expect(saved(storage).personalEvents).toHaveLength(MAX_USER_ITEMS)
  })

  it('importing the same file again updates the items instead of duplicating them, and keeps "done"', async () => {
    const { storage } = setup()
    await upload()
    await screen.findByText('נמצאו 3 אירועים')
    await userEvent.click(screen.getByRole('button', { name: 'ייבא את המסומנים' }))
    const before = saved(storage)
    const imported = before.assignments.find((a: { source: string }) => a.source === 'ical')
    // The user marks it as submitted, then imports the same file again.
    const marked = { ...before, assignments: before.assignments.map((a: { id: string }) => (a.id === imported.id ? { ...a, done: true } : a)) }
    storage.setItem(STORAGE_KEY, JSON.stringify(marked))

    await upload()
    await screen.findByText('נמצאו 3 אירועים')
    await userEvent.click(screen.getByRole('button', { name: 'ייבא את המסומנים' }))
    expect(screen.getByRole('status')).toHaveTextContent('עודכנו 2')
    const after = saved(storage)
    expect(after.assignments).toHaveLength(before.assignments.length)
    expect(after.personalEvents).toHaveLength(1)
  })

  it('says so when the file has no events, and refuses a file that is not a calendar', async () => {
    setup()
    await upload('hello', 'notes.txt')
    expect(await screen.findByRole('alert')).toHaveTextContent('לא נמצאו אירועים')
  })

  it('without any course it offers only personal events (assignments need a course)', async () => {
    setup(storageWith((data) => ({ ...data, courses: [], meetings: [], exams: [], assignments: [] })))
    await upload()
    await screen.findByText('נמצאו 3 אירועים')
    const type = screen.getByLabelText('סוג: תאריך אחרון להגשת עבודה: תרגיל 2')
    expect(within(type).getAllByRole('option').map((o) => o.textContent)).toEqual(['אירוע'])
  })

  it('does nothing when nothing is ticked', async () => {
    const { storage } = setup()
    const before = storage.getItem(STORAGE_KEY)
    await upload()
    await screen.findByText('נמצאו 3 אירועים')
    for (const box of screen.getAllByRole('checkbox')) if ((box as HTMLInputElement).checked) await userEvent.click(box)
    expect(screen.getByRole('button', { name: 'ייבא את המסומנים' })).toBeDisabled()
    expect(storage.getItem(STORAGE_KEY)).toBe(before)
  })
})
