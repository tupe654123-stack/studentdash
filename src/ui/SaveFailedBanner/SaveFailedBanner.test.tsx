import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { useAppData } from '../../data/store'
import { d } from '../../domain/fixtures'
import { memoryStorage } from '../../testing/memoryStorage'
import { renderScreen } from '../../testing/renderScreen'
import { SaveFailedBanner } from './SaveFailedBanner'

function Toggle() {
  const { dispatch } = useAppData()
  return <button onClick={() => dispatch({ type: 'toggleAssignment', id: 'a1' })}>toggle</button>
}

function fullStorage(): Storage {
  const storage = memoryStorage()
  storage.setItem = () => {
    throw new Error('quota')
  }
  return storage
}

const now = d(2026, 11, 16, 8, 0)

describe('SaveFailedBanner', () => {
  it('shows nothing while saving works', () => {
    renderScreen(<SaveFailedBanner />, { now })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('tells the user when ticking off a task could not be saved', async () => {
    renderScreen(
      <>
        <Toggle />
        <SaveFailedBanner />
      </>,
      { now, storage: fullStorage() },
    )
    await userEvent.click(screen.getByRole('button', { name: 'toggle' }))
    expect(screen.getByRole('alert')).toHaveTextContent('השמירה נכשלה')
  })

  it('stays quiet on the settings screen, which shows its own alert', async () => {
    renderScreen(
      <>
        <Toggle />
        <SaveFailedBanner />
      </>,
      { now, storage: fullStorage(), path: '/settings' },
    )
    await userEvent.click(screen.getByRole('button', { name: 'toggle' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
