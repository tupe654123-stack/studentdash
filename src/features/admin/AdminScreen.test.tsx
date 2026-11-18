import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { loadAdminKey, saveAdminKey } from '../../data/adminApi'
import { REMINDER_SETTINGS_KEY } from '../../data/pushSync'
import { memoryStorage } from '../../testing/memoryStorage'
import { renderScreen } from '../../testing/renderScreen'
import { AdminScreen } from './AdminScreen'

const NOW = new Date('2026-11-22T12:00:00')
const KEY = `uda_${'k'.repeat(43)}`
const OWN_ID = 'abababab'.repeat(4)

type Reply = { status: number; body: unknown }

const DEFAULTS: Record<string, Reply> = {
  'GET /stats': { status: 200, body: { devices: 3, announcementOptIns: 2, reminders: 5, capacity: 2000, feedback: 1, cronLastRunAt: NOW.getTime() - 90_000 } },
  'GET /devices': {
    status: 200,
    body: [
      { ref: 'abababab', timeZone: 'Asia/Jerusalem', hour: 18, announcements: true, updatedAt: NOW.getTime() - 3_600_000, lastSentDate: '2026-11-22', reminders: 2 },
      { ref: 'cdcdcdcd', timeZone: 'Europe/Paris', hour: 9, announcements: false, updatedAt: NOW.getTime() - 86_400_000 * 3, lastSentDate: null, reminders: 0 },
    ],
  },
  'GET /announcements': { status: 200, body: [{ id: 1, title: 'הודעה ישנה', body: 'גוף ישן', createdAt: NOW.getTime() - 86_400_000 }] },
  'GET /feedback': { status: 200, body: [{ id: 7, message: 'הכול עובד מעולה', sender: 'דנה', createdAt: NOW.getTime() - 7_200_000 }] },
  'POST /devices/abababab/test': { status: 200, body: { result: 'ok' } },
  'DELETE /devices/cdcdcdcd': { status: 200, body: { ok: true } },
  'POST /announce': { status: 200, body: { ok: true, id: 2 } },
  'DELETE /feedback/7': { status: 200, body: { ok: true } },
}

function setup(overrides: Record<string, Reply> = {}, withKey = true) {
  const storage = memoryStorage({ [REMINDER_SETTINGS_KEY]: JSON.stringify({ enabled: true, hour: 18, deviceId: OWN_ID, secret: 'S'.repeat(43), announcements: false }) })
  if (withKey) saveAdminKey(KEY, storage)
  const calls: { method: string; path: string; body?: unknown }[] = []
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const path = url.replace('/api/admin', '')
    calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    const reply = overrides[`${method} ${path}`] ?? DEFAULTS[`${method} ${path}`] ?? { status: 404, body: {} }
    return new Response(JSON.stringify(reply.body), { status: reply.status })
  })
  renderScreen(
    <Routes>
      <Route path="/admin" element={<AdminScreen fetchImpl={fetchImpl as unknown as typeof fetch} storage={storage} />} />
      <Route path="/settings" element={<div>דף ההגדרות</div>} />
    </Routes>,
    { now: NOW, path: '/admin' },
  )
  return { calls, storage, fetchImpl }
}

describe('AdminScreen', () => {
  it('sends a visitor without the key back to settings', () => {
    setup({}, false)
    expect(screen.getByText('דף ההגדרות')).toBeInTheDocument()
  })

  it('shows the state of the system: devices against the capacity, opt-ins, reminders, feedback and the minute job', async () => {
    setup()
    expect(await screen.findByText('3 מתוך 2000')).toBeInTheDocument()
    expect(screen.getByText(/התזמון רץ לפני דקה/)).toBeInTheDocument()
  })

  it('warns when the minute job has not reported for a long time or never', async () => {
    setup({ 'GET /stats': { status: 200, body: { devices: 1, announcementOptIns: 0, reminders: 0, capacity: 2000, feedback: 0, cronLastRunAt: NOW.getTime() - 20 * 60_000 } } })
    expect(await screen.findByText(/התזמון לא דיווח זמן רב/)).toBeInTheDocument()
  })

  it('lists the devices masked, and marks this one', async () => {
    setup()
    const own = (await screen.findByText('המכשיר הזה')).closest('li') as HTMLElement
    expect(within(own).getByText(/abababab/)).toBeInTheDocument()
    expect(within(own).getByText(/Asia\/Jerusalem/)).toBeInTheDocument()
    expect(screen.getByText(/cdcdcdcd/)).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(OWN_ID))).not.toBeInTheDocument()
  })

  it('sends a test notification to a device and says what happened', async () => {
    const { calls } = setup()
    const own = (await screen.findByText('המכשיר הזה')).closest('li') as HTMLElement
    await userEvent.click(within(own).getByRole('button', { name: 'התראת ניסיון' }))
    expect(await screen.findByText('נשלחה התראת ניסיון')).toBeInTheDocument()
    expect(calls.some((call) => call.method === 'POST' && call.path === '/devices/abababab/test')).toBe(true)
  })

  it('says so when the test shows the device is gone', async () => {
    setup({ 'POST /devices/abababab/test': { status: 200, body: { result: 'gone' } } })
    const own = (await screen.findByText('המכשיר הזה')).closest('li') as HTMLElement
    await userEvent.click(within(own).getByRole('button', { name: 'התראת ניסיון' }))
    expect(await screen.findByText(/המכשיר לא קיים יותר/)).toBeInTheDocument()
  })

  it('removes a device only after a second confirming tap', async () => {
    const { calls } = setup()
    const other = (await screen.findByText(/cdcdcdcd/)).closest('li') as HTMLElement
    await userEvent.click(within(other).getByRole('button', { name: 'הסרה' }))
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
    await userEvent.click(within(other).getByRole('button', { name: 'בטוח? הסר' }))
    expect(await screen.findByText('המכשיר הוסר')).toBeInTheDocument()
    expect(calls.some((call) => call.method === 'DELETE' && call.path === '/devices/cdcdcdcd')).toBe(true)
  })

  it('sends an announcement only after the user confirms the number of phones', async () => {
    const { calls } = setup()
    await screen.findByText('3 מתוך 2000')
    await userEvent.type(screen.getByLabelText('כותרת'), 'גרסה חדשה')
    await userEvent.type(screen.getByLabelText('הטקסט'), 'סגור ופתח את האפליקציה')
    await userEvent.click(screen.getByRole('button', { name: 'שליחה למי שאישר' }))
    expect(screen.getByText('לשלוח ל-2 מכשירים?')).toBeInTheDocument()
    expect(calls.some((call) => call.path === '/announce')).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'כן, שלח' }))
    expect(await screen.findByText(/ההודעה נשמרה/)).toBeInTheDocument()
    expect(calls.find((call) => call.path === '/announce')?.body).toEqual({ title: 'גרסה חדשה', body: 'סגור ופתח את האפליקציה' })
  })

  it('does not offer to send an empty announcement, and explains the one-an-hour limit', async () => {
    setup({ 'POST /announce': { status: 429, body: {} } })
    await screen.findByText('3 מתוך 2000')
    await userEvent.click(screen.getByRole('button', { name: 'שליחה למי שאישר' }))
    expect(screen.getByText('נא למלא כותרת וטקסט')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('כותרת'), 'א')
    await userEvent.type(screen.getByLabelText('הטקסט'), 'ב')
    await userEvent.click(screen.getByRole('button', { name: 'שליחה למי שאישר' }))
    await userEvent.click(screen.getByRole('button', { name: 'כן, שלח' }))
    expect(await screen.findByText('אפשר לשלוח רק הודעה אחת בשעה')).toBeInTheDocument()
  })

  it('shows the announcements sent before', async () => {
    setup()
    expect(await screen.findByText('הודעה ישנה')).toBeInTheDocument()
  })

  it('shows feedback from friends and deletes a message', async () => {
    setup()
    const message = await screen.findByText('הכול עובד מעולה')
    expect(screen.getByText(/דנה/)).toBeInTheDocument()
    await userEvent.click(within(message.closest('li') as HTMLElement).getByRole('button', { name: 'מחיקה' }))
    expect(screen.queryByText('הכול עובד מעולה')).not.toBeInTheDocument()
  })

  it('forgets the key and goes back to settings when the server stops accepting it', async () => {
    const { storage } = setup({ 'GET /stats': { status: 401, body: {} }, 'GET /devices': { status: 401, body: {} } })
    expect(await screen.findByText('דף ההגדרות')).toBeInTheDocument()
    expect(loadAdminKey(storage)).toBeUndefined()
  })

  it('signs out on request', async () => {
    const { storage } = setup()
    await screen.findByText('3 מתוך 2000')
    await userEvent.click(screen.getByRole('button', { name: 'התנתקות ממנהל' }))
    expect(loadAdminKey(storage)).toBeUndefined()
    expect(screen.getByText('דף ההגדרות')).toBeInTheDocument()
  })
})
