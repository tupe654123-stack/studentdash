import { act, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { loadCalendar, saveCalendar, STALE_AFTER_MS } from '../data/calendarSync'
import type { PushEnvironment } from '../data/pushSync'
import { useAppData } from '../data/store'
import { collegeIcs } from '../testing/collegeIcs'
import { makeFakePushEnvironment } from '../testing/fakePushEnvironment'
import { renderScreen } from '../testing/renderScreen'
import { CALENDAR_RETRY_MS, CALENDAR_SYNC_PAUSE_MS, useCalendarSync } from './useCalendarSync'

const now = new Date('2026-11-22T12:00:00')
const LINK = 'https://yedion.ono.ac.il/cal'

function Probe({ env }: { env: PushEnvironment }) {
  const staleSince = useCalendarSync(env)
  return (
    <>
      <p>{useAppData().data.assignments.map((item) => item.title).join('|')}</p>
      {staleSince !== undefined && <p>stale since {staleSince}</p>}
    </>
  )
}

function setup() {
  let time = now.getTime()
  const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ calendar: collegeIcs({ title: 'מטלה מהיומן' }) })))
  const { env } = makeFakePushEnvironment({ fetchImpl: fetchImpl as unknown as typeof fetch, now: () => time })
  return { env, fetchImpl, pass: (ms: number) => (time += ms) }
}

describe('useCalendarSync', () => {
  it('brings the assignments when the app opens, and again on return only after a pause', async () => {
    const { env, fetchImpl, pass } = setup()
    saveCalendar(env, { link: LINK, syncedAt: 0 })
    renderScreen(<Probe env={env} />, { now })
    expect(await screen.findByText(/מטלה מהיומן/)).toBeInTheDocument()
    expect(loadCalendar(env)?.syncedAt).toBe(now.getTime())
    document.dispatchEvent(new Event('visibilitychange'))
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    pass(CALENDAR_SYNC_PAUSE_MS)
    document.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2))
  })

  it('tries again as soon as the connection returns, without waiting for the pause', async () => {
    const { env, fetchImpl } = setup()
    fetchImpl.mockRejectedValueOnce(new Error('offline'))
    saveCalendar(env, { link: LINK, syncedAt: now.getTime() })
    renderScreen(<Probe env={env} />, { now })
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1))
    await act(async () => {}) // the failure is handled
    window.dispatchEvent(new Event('online'))
    expect(await screen.findByText(/מטלה מהיומן/)).toBeInTheDocument()
    expect(screen.queryByText(/stale/)).not.toBeInTheDocument()
  })

  it('says since when the calendar is out of date, until a reading succeeds', async () => {
    const { env, fetchImpl, pass } = setup()
    const syncedAt = now.getTime() - STALE_AFTER_MS - 1
    fetchImpl.mockResolvedValueOnce(new Response('{"error":"unreachable"}', { status: 502 }))
    saveCalendar(env, { link: LINK, syncedAt })
    renderScreen(<Probe env={env} />, { now })
    expect(await screen.findByText(`stale since ${syncedAt}`)).toBeInTheDocument()
    document.dispatchEvent(new Event('visibilitychange'))
    expect(fetchImpl).toHaveBeenCalledTimes(1) // the site gets a minute
    pass(CALENDAR_RETRY_MS)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(await screen.findByText(/מטלה מהיומן/)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText(/stale/)).not.toBeInTheDocument())
  })

  it('does nothing when no calendar is connected', () => {
    const { env, fetchImpl } = setup()
    renderScreen(<Probe env={env} />, { now })
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
