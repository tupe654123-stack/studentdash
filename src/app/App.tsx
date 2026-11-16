// The root of the app: providers (clock, data, routing) wrapped around the shell.
import { HashRouter } from 'react-router'
import { AppDataProvider } from '../data/store'
import { ActivityProvider } from '../hooks/useActivity'
import { AppearanceProvider } from '../hooks/useAppearance'
import { NowProvider } from '../hooks/useNow'
import { Shell } from './Shell'

export function App() {
  return (
    <NowProvider>
      <AppDataProvider>
        <AppearanceProvider>
          <ActivityProvider>
            <HashRouter>
              <Shell />
            </HashRouter>
          </ActivityProvider>
        </AppearanceProvider>
      </AppDataProvider>
    </NowProvider>
  )
}
