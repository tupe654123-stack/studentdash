// Test helper: renders a screen inside the same providers the real app uses,
// with a frozen clock and in-memory storage. Used only by tests.
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { SAMPLE_DATA } from '../data/sampleData'
import { STORAGE_KEY } from '../data/storage'
import { AppDataProvider } from '../data/store'
import { sanitizePreferences } from '../domain/preferences'
import type { Preferences } from '../domain/types'
import { ActivityProvider } from '../hooks/useActivity'
import { AppearanceProvider } from '../hooks/useAppearance'
import { NowProvider } from '../hooks/useNow'
import { memoryStorage } from './memoryStorage'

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

/**
 * Sample data, but with motion OFF unless the test asks otherwise, so screens show their final values at once
 * (no count-ups or pop-ins to wait for). Pass `preferences: { motion: 'full' }` to test the animations.
 */
function defaultStorage(preferences?: Partial<Preferences>): Storage {
  const data = structuredClone(SAMPLE_DATA)
  data.preferences = sanitizePreferences({ ...data.preferences, motion: 'off', ...preferences })
  return memoryStorage({ [STORAGE_KEY]: JSON.stringify(data) })
}

export function renderScreen(ui: ReactElement, { now, storage, preferences, path = '/' }: RenderScreenOptions) {
  const store = storage ?? defaultStorage(preferences)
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
