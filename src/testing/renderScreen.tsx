// Test helper: renders a screen inside the same providers the real app uses,
// with a frozen clock and in-memory storage. Used only by tests.
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { AppDataProvider } from '../data/store'
import { NowProvider } from '../hooks/useNow'
import { memoryStorage } from './memoryStorage'

interface RenderScreenOptions {
  /** The frozen "current time" for the screen. */
  now: Date
  /** Defaults to empty storage, which means the built-in sample data. */
  storage?: Storage
  /** Starting route, defaults to "/". */
  path?: string
}

export function renderScreen(ui: ReactElement, { now, storage, path = '/' }: RenderScreenOptions) {
  return render(
    <NowProvider value={now}>
      <AppDataProvider storage={storage ?? memoryStorage()}>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </AppDataProvider>
    </NowProvider>,
  )
}
