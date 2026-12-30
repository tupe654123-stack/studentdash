import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { saveCalendar } from '../../data/calendarSync'
import { loadReminderSettings, saveReminderSettings } from '../../data/pushSync'
import { makeFakePushEnvironment } from '../../testing/fakePushEnvironment'
import { renderScreen } from '../../testing/renderScreen'
import { ReminderCard } from './ReminderCard'

const now = new Date('2026-11-22T12:00:00')

const enableButton = () => screen.queryByRole('button', { name: 'הפעלת תזכורות' })
const disableButton = () => screen.queryByRole('button', { name: 'כיבוי תזכורות' })

function bodyOfCall(fetchImpl: ReturnType<typeof makeFakePushEnvironment>['fetchImpl'], index: number): Record<string, unknown> {
  return JSON.parse(String((fetchImpl.mock.calls[index] as unknown as [string, RequestInit])[1].body))
}

describe('ReminderCard', () => {
  it('says reminders are not active yet when the server key is not set up, and offers nothing to press', () => {
    const { env } = makeFakePushEnvironment({ vapidPublicKey: '' })
    renderScreen(<ReminderCard revealIndex={0} env={env} />, { now })
    expect(screen.getByText(/עדיין לא פעילות/)).toBeInTheDocument()
    expect(enableButton()).not.toBeInTheDocument()
  })

  it('explains how to install the app when this browser cannot show notifications', () => {
    const { env } = makeFakePushEnvironment({ isSupported: () => false })
    renderScreen(<ReminderCard revealIndex={0} env={env} />, { now })
    expect(screen.getByText(/צריך להתקין את האפליקציה למסך הבית/)).toBeInTheDocument()
    expect(enableButton()).not.toBeInTheDocument()
  })

  it('shows what the reminders are and an enable button while they are off', () => {
    const { env } = makeFakePushEnvironment()
    renderScreen(<ReminderCard revealIndex={0} env={env} />, { now })
    expect(screen.getByRole('heading', { name: 'תזכורות להגשות' })).toBeInTheDocument()
    expect(screen.getByText(/פעם ביום/)).toBeInTheDocument()
    expect(screen.getByText(/מוצפנים/)).toBeInTheDocument()
    expect(enableButton()).toBeInTheDocument()
  })

  it('turns reminders on with one tap and then shows the hour and a way to turn them off', async () => {
    const { env, fetchImpl } = makeFakePushEnvironment()
    renderScreen(<ReminderCard revealIndex={0} env={env} />, { now })
    await userEvent.click(enableButton() as HTMLElement)
    expect(await screen.findByText('תזכורות פעילות')).toBeInTheDocument()
    expect(screen.getByLabelText('שעת ההתראה')).toHaveValue('18')
    expect(disableButton()).toBeInTheDocument()
    expect(enableButton()).not.toBeInTheDocument()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('turning reminders on also starts the background check of a connected college calendar', async () => {
    const { env, fetchImpl } = makeFakePushEnvironment()
    saveCalendar(env, { link: 'https://yedion.ono.ac.il/cal', syncedAt: 0 })
    renderScreen(<ReminderCard revealIndex={0} env={env} />, { now })
    await userEvent.click(enableButton() as HTMLElement)
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2))
    expect((fetchImpl.mock.calls[1] as unknown as [string])[0]).toBe('/api/calendar/watch')
  })

  it('tells the user how to allow notifications when they were refused', async () => {
    const { env, fetchImpl } = makeFakePushEnvironment({ requestPermission: async () => 'denied' })
    renderScreen(<ReminderCard revealIndex={0} env={env} />, { now })
    await userEvent.click(enableButton() as HTMLElement)
    expect(await screen.findByText(/ההתראות נחסמו/)).toBeInTheDocument()
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(enableButton()).toBeInTheDocument()
  })

  it('says it could not reach the server and lets the user try again', async () => {
    const { env } = makeFakePushEnvironment({ fetchImpl: (async () => new Response('{}', { status: 500 })) as unknown as typeof fetch })
    renderScreen(<ReminderCard revealIndex={0} env={env} />, { now })
    await userEvent.click(enableButton() as HTMLElement)
    expect(await screen.findByText(/לא הצלחנו להתחבר לשרת/)).toBeInTheDocument()
    expect(enableButton()).toBeInTheDocument()
  })

  it('starts in the "on" state when reminders were already turned on, and a new hour is saved and sent', async () => {
    const { env, fetchImpl, storage } = makeFakePushEnvironment()
    saveReminderSettings({ ...loadReminderSettings(storage), enabled: true }, storage)
    renderScreen(<ReminderCard revealIndex={0} env={env} />, { now })
    expect(screen.getByText('תזכורות פעילות')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('שעת ההתראה'), '7')
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1))
    expect(bodyOfCall(fetchImpl, 0)).toMatchObject({ hour: 7 })
    expect(loadReminderSettings(storage).hour).toBe(7)
  })

  it('turns reminders off and asks the server to forget the phone', async () => {
    const { env, fetchImpl, storage } = makeFakePushEnvironment()
    saveReminderSettings({ ...loadReminderSettings(storage), enabled: true }, storage)
    renderScreen(<ReminderCard revealIndex={0} env={env} />, { now })
    await userEvent.click(disableButton() as HTMLElement)
    expect(await screen.findByRole('button', { name: 'הפעלת תזכורות' })).toBeInTheDocument()
    expect(loadReminderSettings(storage).enabled).toBe(false)
    expect((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].method).toBe('DELETE')
  })

  it('still turns off here when the server cannot be reached, and says so', async () => {
    const { env, storage } = makeFakePushEnvironment({
      fetchImpl: (async () => {
        throw new TypeError('offline')
      }) as unknown as typeof fetch,
    })
    saveReminderSettings({ ...loadReminderSettings(storage), enabled: true }, storage)
    renderScreen(<ReminderCard revealIndex={0} env={env} />, { now })
    await userEvent.click(disableButton() as HTMLElement)
    expect(await screen.findByText(/הכיבוי נשמר במכשיר/)).toBeInTheDocument()
    expect(loadReminderSettings(storage).enabled).toBe(false)
  })

  it('does not claim reminders are active when notifications were later blocked in the phone settings', () => {
    const { env, storage } = makeFakePushEnvironment({ permission: () => 'denied' })
    saveReminderSettings({ ...loadReminderSettings(storage), enabled: true }, storage)
    renderScreen(<ReminderCard revealIndex={0} env={env} />, { now })
    expect(screen.queryByText('תזכורות פעילות')).not.toBeInTheDocument()
    expect(screen.getByText(/ההתראות נחסמו/)).toBeInTheDocument()
    expect(enableButton()).toBeInTheDocument()
  })

  it('lets the user choose to get announcements from the developer (off by default) and uploads the choice', async () => {
    const { env, fetchImpl, storage } = makeFakePushEnvironment()
    saveReminderSettings({ ...loadReminderSettings(storage), enabled: true }, storage)
    renderScreen(<ReminderCard revealIndex={0} env={env} />, { now })
    const toggle = screen.getByRole('checkbox', { name: /הודעות מהמפתח/ })
    expect(toggle).not.toBeChecked()
    await userEvent.click(toggle)
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1))
    expect(bodyOfCall(fetchImpl, 0)).toMatchObject({ announcements: true })
    expect(loadReminderSettings(storage).announcements).toBe(true)
    expect(screen.getByRole('checkbox', { name: /הודעות מהמפתח/ })).toBeChecked()
  })
})

