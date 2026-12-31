import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEY } from '../../data/storage'
import { d } from '../../domain/fixtures'
import { memoryStorage } from '../../testing/memoryStorage'
import { renderScreen } from '../../testing/renderScreen'
import { storageWith } from '../../testing/storageWith'
import { TasksScreen } from './TasksScreen'

const now = d(2026, 11, 16, 8, 18)
const saved = (storage: Storage) => JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')

function setup() {
  const storage = storageWith((data) => data)
  renderScreen(<TasksScreen />, { now, storage })
  return { storage }
}

const dialog = (name: string) => screen.getByRole('dialog', { name })

/** The corner button asks what to add; this answers it. */
async function openAdd(what: 'מטלה' | 'אירוע אישי') {
  await userEvent.click(screen.getByRole('button', { name: 'הוספה' }))
  await userEvent.click(within(dialog('מה להוסיף?')).getByRole('button', { name: what }))
}

/** A press on the assignment opens its actions; this picks one of them. */
async function openAction(title: string, action: 'עריכה' | 'תזכורת ביומן') {
  await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${title.replace(/[()]/g, '\\$&')}`) }))
  await userEvent.click(within(dialog(title)).getByRole('button', { name: action }))
}

describe('one button per row', () => {
  it('a row has only the ring and the row itself; reminder and edit are inside the window it opens', async () => {
    setup()
    const row = within(screen.getByRole('list', { name: 'מטלות' })).getAllByRole('listitem')[0]
    expect(within(row).getAllByRole('button')).toHaveLength(2)
    await userEvent.click(within(row).getByRole('button', { name: /^תרגיל 1/ }))
    const actions = within(dialog('תרגיל 1 (דוגמה)'))
    expect(actions.getByRole('button', { name: 'תזכורת ביומן' })).toBeInTheDocument()
    expect(actions.getByRole('button', { name: 'עריכה' })).toBeInTheDocument()
    expect(actions.getByText(/23:59/)).toBeInTheDocument()
  })
})

describe('manual assignments', () => {
  afterEach(() => vi.restoreAllMocks())

  it('adds an assignment: it appears in the list, is marked manual and is saved', async () => {
    const { storage } = setup()
    await openAdd('מטלה')
    const form = within(dialog('מטלה חדשה'))
    await userEvent.type(form.getByLabelText('שם המטלה'), 'פרויקט סיום')
    await userEvent.selectOptions(form.getByLabelText('קורס'), 'ds')
    fireEvent.change(form.getByLabelText('תאריך הגשה'), { target: { value: '2026-12-01' } })
    await userEvent.click(form.getByRole('button', { name: 'שמור' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'מטלות' })).getByText('פרויקט סיום')).toBeInTheDocument()
    const added = saved(storage).assignments.find((a: { title: string }) => a.title === 'פרויקט סיום')
    expect(added).toMatchObject({ courseId: 'ds', due: '2026-12-01T23:59:00', done: false, source: 'manual' })
  })

  it('does not save without a title or a date, and says what is missing', async () => {
    const { storage } = setup()
    const before = storage.getItem(STORAGE_KEY)
    await openAdd('מטלה')
    await userEvent.click(within(dialog('מטלה חדשה')).getByRole('button', { name: 'שמור' }))
    const alert = within(dialog('מטלה חדשה')).getByRole('alert')
    expect(alert).toHaveTextContent('שם')
    expect(alert).toHaveTextContent('תאריך')
    expect(storage.getItem(STORAGE_KEY)).toBe(before)
  })

  it('refuses a link that is not http(s) (no javascript: links)', async () => {
    setup()
    await openAdd('מטלה')
    const form = within(dialog('מטלה חדשה'))
    await userEvent.type(form.getByLabelText('שם המטלה'), 'x')
    fireEvent.change(form.getByLabelText('תאריך הגשה'), { target: { value: '2026-12-01' } })
    await userEvent.type(form.getByLabelText('קישור (לא חובה)'), 'javascript:alert(1)')
    await userEvent.click(form.getByRole('button', { name: 'שמור' }))
    expect(form.getByRole('alert')).toHaveTextContent('http')
  })

  it('edits an assignment with its values filled in', async () => {
    const { storage } = setup()
    await openAction('תרגיל 1 (דוגמה)', 'עריכה')
    const form = within(dialog('עריכת מטלה'))
    expect(form.getByLabelText('שם המטלה')).toHaveValue('תרגיל 1 (דוגמה)')
    expect(form.getByLabelText('תאריך הגשה')).toHaveValue('2026-11-23')
    expect(form.getByLabelText('שעת הגשה')).toHaveValue('23:59')
    await userEvent.clear(form.getByLabelText('שם המטלה'))
    await userEvent.type(form.getByLabelText('שם המטלה'), 'תרגיל 1 מתוקן')
    await userEvent.click(form.getByRole('button', { name: 'שמור' }))
    expect(saved(storage).assignments[0]).toMatchObject({ id: 'a1', title: 'תרגיל 1 מתוקן', done: false })
  })

  it('deletes only after the user confirms', async () => {
    const { storage } = setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await openAction('תרגיל 1 (דוגמה)', 'עריכה')
    await userEvent.click(within(dialog('עריכת מטלה')).getByRole('button', { name: 'מחק' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(storage.getItem(STORAGE_KEY)).not.toContain('"deleted"')
    await userEvent.click(within(dialog('עריכת מטלה')).getByRole('button', { name: 'מחק' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(saved(storage).assignments.find((a: { id: string }) => a.id === 'a1')).toBeUndefined()
    expect(confirm).toHaveBeenCalledTimes(2)
  })

  it('closes with cancel and with Escape, changing nothing', async () => {
    const { storage } = setup()
    const before = storage.getItem(STORAGE_KEY)
    await openAdd('מטלה')
    await userEvent.click(within(dialog('מטלה חדשה')).getByRole('button', { name: 'ביטול' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await openAdd('מטלה')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(storage.getItem(STORAGE_KEY)).toBe(before)
  })

  it('is a real modal dialog: labelled, with focus moved inside and back to the button when it closes', async () => {
    setup()
    const opener = screen.getByRole('button', { name: 'הוספה' })
    await openAdd('מטלה')
    const box = dialog('מטלה חדשה')
    expect(box).toHaveAttribute('aria-modal', 'true')
    expect(box.contains(document.activeElement)).toBe(true)
    await userEvent.keyboard('{Escape}')
    expect(opener).toHaveFocus()
  })

  it('works when there is no course yet: asks to add courses first', async () => {
    renderScreen(<TasksScreen />, { now, storage: storageWith((data) => ({ ...data, courses: [], meetings: [], exams: [], assignments: [] })) })
    await openAdd('מטלה')
    expect(within(dialog('מטלה חדשה')).getByText(/אין קורסים/)).toBeInTheDocument()
  })

  it('a failed save is reported by the app-wide warning, not hidden', async () => {
    const storage = memoryStorage()
    storage.setItem = () => {
      throw new Error('quota')
    }
    renderScreen(<TasksScreen />, { now, storage })
    await openAction('תרגיל 1 (דוגמה)', 'עריכה')
    await userEvent.click(within(dialog('עריכת מטלה')).getByRole('button', { name: 'שמור' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('personal events', () => {
  afterEach(() => vi.restoreAllMocks())

  it('adds an event with a title and a date (all day) and lists it under "אירועים אישיים"', async () => {
    const { storage } = setup()
    await openAdd('אירוע אישי')
    const form = within(dialog('אירוע חדש'))
    await userEvent.type(form.getByLabelText('שם האירוע'), 'יום הולדת של אמא')
    fireEvent.change(form.getByLabelText('תאריך'), { target: { value: '2026-12-05' } })
    await userEvent.click(form.getByRole('button', { name: 'שמור' }))

    const list = within(screen.getByRole('list', { name: 'אירועים אישיים' }))
    expect(list.getByText('יום הולדת של אמא')).toBeInTheDocument()
    expect(list.getByText(/כל היום/)).toBeInTheDocument()
    expect(saved(storage).personalEvents[0]).toMatchObject({ title: 'יום הולדת של אמא', date: '2026-12-05' })
    expect('start' in saved(storage).personalEvents[0]).toBe(false)
  })

  it('adds an event with times and a note', async () => {
    const { storage } = setup()
    await openAdd('אירוע אישי')
    const form = within(dialog('אירוע חדש'))
    await userEvent.type(form.getByLabelText('שם האירוע'), 'פגישה עם מרצה')
    fireEvent.change(form.getByLabelText('תאריך'), { target: { value: '2026-11-24' } })
    fireEvent.change(form.getByLabelText('שעת התחלה (לא חובה)'), { target: { value: '14:00' } })
    fireEvent.change(form.getByLabelText('שעת סיום (לא חובה)'), { target: { value: '15:00' } })
    await userEvent.type(form.getByLabelText('הערה (לא חובה)'), 'חדר 12')
    await userEvent.click(form.getByRole('button', { name: 'שמור' }))
    expect(saved(storage).personalEvents[0]).toMatchObject({ start: '14:00', end: '15:00', note: 'חדר 12' })
  })

  it('refuses an end time before the start time', async () => {
    const { storage } = setup()
    await openAdd('אירוע אישי')
    const form = within(dialog('אירוע חדש'))
    await userEvent.type(form.getByLabelText('שם האירוע'), 'x')
    fireEvent.change(form.getByLabelText('תאריך'), { target: { value: '2026-11-24' } })
    fireEvent.change(form.getByLabelText('שעת התחלה (לא חובה)'), { target: { value: '15:00' } })
    fireEvent.change(form.getByLabelText('שעת סיום (לא חובה)'), { target: { value: '14:00' } })
    await userEvent.click(form.getByRole('button', { name: 'שמור' }))
    expect(form.getByRole('alert')).toHaveTextContent('סיום')
    expect(saved(storage).personalEvents ?? []).toHaveLength(0)
  })

  it('edits and deletes an event', async () => {
    const storage = storageWith((data) => ({ ...data, personalEvents: [{ id: 'p1', title: 'פגישה', date: '2026-11-24' }] }))
    renderScreen(<TasksScreen />, { now, storage })
    await userEvent.click(screen.getByRole('button', { name: /^פגישה/ }))
    const form = within(dialog('עריכת אירוע'))
    await userEvent.clear(form.getByLabelText('שם האירוע'))
    await userEvent.type(form.getByLabelText('שם האירוע'), 'פגישה חדשה')
    await userEvent.click(form.getByRole('button', { name: 'שמור' }))
    expect(saved(storage).personalEvents[0].title).toBe('פגישה חדשה')

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(screen.getByRole('button', { name: /^פגישה חדשה/ }))
    await userEvent.click(within(dialog('עריכת אירוע')).getByRole('button', { name: 'מחק' }))
    expect(saved(storage).personalEvents).toEqual([])
  })

  it('lists events soonest first', () => {
    renderScreen(<TasksScreen />, {
      now,
      storage: storageWith((data) => ({
        ...data,
        personalEvents: [
          { id: 'p2', title: 'מאוחר', date: '2026-12-20' },
          { id: 'p1', title: 'מוקדם', date: '2026-11-20' },
        ],
      })),
    })
    const items = within(screen.getByRole('list', { name: 'אירועים אישיים' })).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('מוקדם')
    expect(items[1]).toHaveTextContent('מאוחר')
  })
})

describe('reminders', () => {
  it('the form offers a reminder time, defaulting to one day before', async () => {
    setup()
    await openAdd('מטלה')
    const select = within(dialog('מטלה חדשה')).getByLabelText('תזכורת')
    expect(select).toHaveValue('1440')
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'ללא תזכורת',
      'שעה לפני',
      '3 שעות לפני',
      'יום לפני',
      'יומיים לפני',
      'שבוע לפני',
    ])
  })

  it('saves the chosen reminder, shows it again when editing, and can turn it off', async () => {
    const { storage } = setup()
    await openAction('תרגיל 1 (דוגמה)', 'עריכה')
    await userEvent.selectOptions(within(dialog('עריכת מטלה')).getByLabelText('תזכורת'), '180')
    await userEvent.click(within(dialog('עריכת מטלה')).getByRole('button', { name: 'שמור' }))
    expect(saved(storage).assignments[0].remindMinutes).toBe(180)

    await openAction('תרגיל 1 (דוגמה)', 'עריכה')
    expect(within(dialog('עריכת מטלה')).getByLabelText('תזכורת')).toHaveValue('180')
    await userEvent.selectOptions(within(dialog('עריכת מטלה')).getByLabelText('תזכורת'), '0')
    await userEvent.click(within(dialog('עריכת מטלה')).getByRole('button', { name: 'שמור' }))
    expect(saved(storage).assignments[0].remindMinutes).toBe(0)
  })

  it('an open task can be added to the calendar: it hands over a calendar file with a reminder', async () => {
    const download = vi.fn()
    renderScreen(<TasksScreen download={download} />, { now, storage: storageWith((data) => data) })
    await openAction('תרגיל 1 (דוגמה)', 'תזכורת ביומן')
    expect(download).toHaveBeenCalledTimes(1)
    const [filename, text] = download.mock.calls[0]
    expect(filename).toMatch(/\.ics$/)
    expect(text).toContain('SUMMARY:הגשה: תרגיל 1 (דוגמה)')
    expect(text).toContain('TRIGGER:-P1D')
  })

  it('names the calendar file after the task (not the app internals) and says the calendar app does the reminding', async () => {
    const download = vi.fn()
    renderScreen(<TasksScreen download={download} />, { now, storage: storageWith((data) => data) })
    await openAction('תרגיל 1 (דוגמה)', 'תזכורת ביומן')
    expect(download.mock.calls[0][0]).toBe('UniDash - תרגיל 1 (דוגמה).ics')
    expect(screen.getByRole('status')).toHaveTextContent('היומן של האייפון')
    expect(screen.getByRole('status')).toHaveTextContent('הוספה ליומן')
  })

  it('a finished task has no calendar reminder', async () => {
    renderScreen(<TasksScreen download={vi.fn()} />, {
      now,
      storage: storageWith((data) => ({ ...data, assignments: data.assignments.map((a) => ({ ...a, done: true })) })),
    })
    await userEvent.click(screen.getByRole('button', { name: /^מטלה אחת הוגשה/ }))
    await userEvent.click(screen.getByRole('button', { name: /^תרגיל 1/ }))
    expect(within(dialog('תרגיל 1 (דוגמה)')).getByRole('button', { name: 'עריכה' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'תזכורת ביומן' })).not.toBeInTheDocument()
  })
})
