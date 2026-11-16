// Test helper: renders a screen inside the same providers the real app uses,
// with a frozen clock and in-memory storage. Used only by tests.
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { AppDataProvider } from '../data/store'
import type { Preferences } from '../domain/types'
import { ActivityProvider } from '../hooks/useActivity'
import { AppearanceProvider } from '../hooks/useAppearance'
import { NowProvider } from '../hooks/useNow'
import { memoryStorage } from './memoryStorage'
import { storageWith } from './storageWith'

interface RenderScreenOptions {
  /** The frozen "current time" for the screen. */
  now: Date
  /** Defaults to empty storage, which means the built-in sample data. */
  storage?: Storage
  /** Look and motion settings for the test (ignored when `storage` is given). */
  preferences?: Partial<Preferences>
  /** Starting route, defaults to "/". */
  path?: string
}

export function renderScreen(ui: ReactElement, { now, storage, preferences, path = '/' }: RenderScreenOptions) {
  const store =
    storage ??
    (preferences
      ? storageWith((data) => ({ ...data, preferences: { ...data.preferences, ...preferences } }))
      : memoryStorage())
  return render(
    <NowProvider value={now}>
      <AppDataProvider storage={store}>
        <AppearanceProvider>
          <ActivityProvider>
            <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
          </ActivityProvider>
        </AppearanceProvider>
      </AppDataProvider>
    </NowProvider>,
  )
}
