// The root of the app: providers (clock, data, routing) wrapped around the shell.
import { HashRouter } from 'react-router'
import { AppDataProvider } from '../data/store'
import { AppearanceProvider } from '../hooks/useAppearance'
import { NowProvider } from '../hooks/useNow'
import { Shell } from './Shell'

export function App() {
  return (
    <NowProvider>
      <AppDataProvider>
        <AppearanceProvider>
          <HashRouter>
            <Shell />
          </HashRouter>
        </AppearanceProvider>
      </AppDataProvider>
    </NowProvider>
  )
}
