import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadReminderSettings, saveReminderSettings, type PushEnvironment } from '../data/pushSync'
import { useAppData } from '../data/store'
import { makeFakePushEnvironment } from '../testing/fakePushEnvironment'
import { renderScreen } from '../testing/renderScreen'
import { SYNC_DEBOUNCE_MS, useReminderSync } from './useReminderSync'

const now = new Date('2026-11-22T12:00:00')

/** A screen that uses the hook, with a button that changes an assignment. */
function Probe({ env }: { env: PushEnvironment }) {
  useReminderSync(env)
  const { data, dispatch } = useAppData()
  return (
    <button type="button" onClick={() => dispatch({ type: 'toggleAssignment', id: data.assignments[0].id })}>
      toggle
    </button>
  )
}

function turnedOn() {
  const fake = makeFakePushEnvironment()
  saveReminderSettings({ ...loadReminderSettings(fake.storage), enabled: true }, fake.storage)
  return fake
}

afterEach(() => {
  vi.useRealTimers()
})

describe('useReminderSync', () => {
  it('uploads the assignments shortly after the app opens when reminders are on', async () => {
    vi.useFakeTimers()
    const { env, fetchImpl } = turnedOn()
    renderScreen(<Probe env={env} />, { now })
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS - 1)
    expect(fetchImpl).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    // The upload itself encrypts with the real crypto (not controlled by the fake clock), so wait for it.
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1))
    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe('/api/sync')
  })

  it('does nothing while reminders are off', async () => {
    vi.useFakeTimers()
    const { env, fetchImpl } = makeFakePushEnvironment()
    renderScreen(<Probe env={env} />, { now })
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS * 3)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('waits for changes to settle: several quick changes make one upload', async () => {
    vi.useFakeTimers()
    const { env, fetchImpl } = turnedOn()
    renderScreen(<Probe env={env} />, { now })
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS)
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }))
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS - 500)
    fireEvent.click(screen.getByRole('button', { name: 'toggle' }))
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS - 500)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(500)
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2))
  })
})
