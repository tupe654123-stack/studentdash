import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../../app/routes'
import { loadAppData } from '../../data/storage'
import { d } from '../../domain/fixtures'
import type { AppData } from '../../domain/types'
import { renderScreen } from '../../testing/renderScreen'
import { storageWith } from '../../testing/storageWith'

// Monday, before the 09:00 data structures class (room 204, building B).
const now = d(2026, 11, 16, 8, 18)

function open(path = '/changes', change: (data: AppData) => AppData = (data) => data, at = now) {
  const storage = storageWith(change)
  const view = renderScreen(<AppRoutes />, { now: at, path, storage })
  /** Leaves the screen and opens Today from what was really saved. */
  const reopenToday = () => {
    view.unmount()
    renderScreen(<AppRoutes />, { now: at, path: '/', storage })
  }
  return { storage, reopenToday }
}

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
/** The plus, then what to add. */
const add = async (what: string) => {
  await press('הוספה')
  await press(what)
}
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

afterEach(() => vi.restoreAllMocks())

describe('ChangesScreen', () => {
  it('a cancelled class is no longer the next class on Today', async () => {
    const { reopenToday } = open()
    await add('ביטול או חדר')
    await press('שמור')
    expect(screen.getByRole('list', { name: 'שינויים בשיעורים' })).toHaveTextContent('בוטל')
    reopenToday()
    expect(document.body).not.toHaveTextContent('כיתה 204') // the course name alone can also come from its assignment
    expect(document.body).toHaveTextContent('אלגברה לינארית')
  })

  it('a one-time room shows on Today', async () => {
    const { reopenToday } = open()
    await add('ביטול או חדר')
    await userEvent.click(screen.getByLabelText('החדר השתנה'))
    fill('חדר', '777')
    await press('שמור')
    reopenToday()
    expect(document.body).toHaveTextContent('777')
    expect(document.body).not.toHaveTextContent('204')
  })

  it('a room change without a room or building is refused', async () => {
    open()
    await add('ביטול או חדר')
    await userEvent.click(screen.getByLabelText('החדר השתנה'))
    await press('שמור')
    expect(screen.getByRole('alert')).toHaveTextContent('נא להזין חדר או בניין חדשים')
  })

  it('offers only the days of the chosen class', async () => {
    open()
    await add('ביטול או חדר')
    await userEvent.selectOptions(screen.getByLabelText('שיעור'), 'os|3|10:00')
    const dates = within(screen.getByLabelText('תאריך')).getAllByRole('option')
    expect(dates[0]).toHaveValue('2026-11-18')
    expect(dates.every((option) => option.textContent?.includes('רביעי'))).toBe(true)
  })

  it('a makeup class shows on Today, and is saved', async () => {
    const { storage, reopenToday } = open()
    await add('שיעור השלמה')
    await userEvent.selectOptions(screen.getByLabelText('קורס'), 'os')
    fill('תאריך', '2026-11-16')
    fill('שעת התחלה', '08:30')
    fill('שעת סיום', '08:55')
    await press('שמור')
    expect(loadAppData(storage)?.extraClasses).toMatchObject([{ courseId: 'os', date: '2026-11-16', start: '08:30', end: '08:55' }])
    reopenToday()
    expect(document.body).toHaveTextContent('מערכות הפעלה')
  })

  it('a one-day holiday removes the classes of that day, and the same dates cannot be added twice', async () => {
    const { reopenToday } = open()
    const addHoliday = async () => {
      await add('חופשה')
      fill('שם החופשה', 'יום חופש')
      fill('מתאריך', '2026-11-16')
      await press('שמור')
    }
    await addHoliday()
    expect(screen.getByRole('list', { name: 'חופשות' })).toHaveTextContent('יום חופש')
    await addHoliday()
    expect(screen.getByRole('alert')).toHaveTextContent('כבר יש חופשה בתאריכים האלה')
    reopenToday()
    expect(document.body).not.toHaveTextContent('כיתה 204') // the course name alone can also come from its assignment
    expect(document.body).toHaveTextContent('מערכות הפעלה') // Wednesday's class is next
  })

  it('deletes only after a confirmation, and then the class is back', async () => {
    const { storage } = open('/changes', (data) => ({
      ...data,
      exceptions: [{ courseId: 'ds', weekday: 1, start: '09:00', date: '2026-11-16', kind: 'cancelled' }],
    }))
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await userEvent.click(within(screen.getByRole('list', { name: 'שינויים בשיעורים' })).getByRole('button'))
    const button = screen.getByRole('button', { name: 'מחיקה' })
    await userEvent.click(button)
    expect(button).toBeInTheDocument()
    confirm.mockReturnValue(true)
    await userEvent.click(button)
    expect(screen.getByText('אין שינויים')).toBeInTheDocument()
    expect(loadAppData(storage)?.exceptions).toEqual([])
  })

  it('says so when no class is left to change', async () => {
    open('/changes', (data) => data, d(2027, 3, 1))
    await add('ביטול או חדר')
    expect(screen.getByText(/אין שיעורים שבועיים קרובים/)).toBeInTheDocument()
  })
})
