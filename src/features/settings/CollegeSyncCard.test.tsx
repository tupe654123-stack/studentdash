import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { loadCalendar, saveCalendar } from '../../data/calendarSync'
import { useAppData } from '../../data/store'
import { collegeIcs } from '../../testing/collegeIcs'
import { makeFakePushEnvironment } from '../../testing/fakePushEnvironment'
import { renderScreen } from '../../testing/renderScreen'
import { CollegeSyncCard } from './CollegeSyncCard'

const now = new Date('2026-11-22T12:00:00')
const LINK = 'https://yedion.ono.ac.il/cal'

const Titles = () => <output>{useAppData().data.assignments.map((item) => item.title).join('|')}</output>

function setup(response: () => Response = () => new Response(JSON.stringify({ calendar: collegeIcs({ title: 'תרגיל 1' }) })), connected = false) {
  const fetchImpl = vi.fn(async () => response())
  const { env } = makeFakePushEnvironment({ fetchImpl: fetchImpl as unknown as typeof fetch })
  if (connected) saveCalendar(env, { link: LINK, syncedAt: 1 })
  renderScreen(
    <>
      <CollegeSyncCard revealIndex={0} env={env} />
      <Titles />
    </>,
    { now },
  )
  return { env, fetchImpl }
}

const connect = async (text: string) => {
  await userEvent.type(screen.getByLabelText('קישור היומן'), text)
  await userEvent.click(screen.getByRole('button', { name: 'חיבור היומן' }))
}

describe('CollegeSyncCard', () => {
  it('connects with a link, adds the assignments and offers notifications with one tap', async () => {
    const { env, fetchImpl } = setup()
    await connect(LINK)
    expect(await screen.findByText(/נוספו 1 מטלות, עודכנו 0.*נשאר רק להפעיל התראות/)).toBeInTheDocument()
    expect(screen.getByText('תרגיל 1')).toBeInTheDocument()
    expect(loadCalendar(env)?.link).toBe(LINK)
    await userEvent.click(screen.getByRole('button', { name: 'הפעלת התראות על מטלות חדשות' }))
    expect(await screen.findByText('תגיע התראה כשתיכנס מטלה חדשה.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'הפעלת התראות על מטלות חדשות' })).not.toBeInTheDocument()
    expect((fetchImpl.mock.calls.at(-1) as unknown as [string])[0]).toBe('/api/calendar/watch')
  })

  it('refuses a link to another site without sending it anywhere', async () => {
    const { fetchImpl } = setup()
    await connect('https://example.com/a.ics')
    expect(screen.getByRole('alert')).toHaveTextContent('לא נראה כמו קישור יומן')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('does not save a link that opens no calendar', async () => {
    const { env } = setup(() => new Response('{"error":"notCalendar"}', { status: 502 }))
    await connect(LINK)
    expect(await screen.findByRole('alert')).toHaveTextContent('הקישור לא פתח יומן')
    expect(loadCalendar(env)).toBeUndefined()
  })

  it('disconnects and deletes the link', async () => {
    const { env } = setup(() => new Response('{"ok":true}'), true)
    await userEvent.click(screen.getByRole('button', { name: 'ניתוק ומחיקת הקישור' }))
    expect(await screen.findByText(/הקישור נמחק/)).toBeInTheDocument()
    expect(loadCalendar(env)).toBeUndefined()
  })
})
