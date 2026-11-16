// The root of the app: providers (clock, data, routing) wrapped around the shell.
import { HashRouter } from 'react-router'
import { AppDataProvider } from '../data/store'
import { NowProvider } from '../hooks/useNow'
import { Shell } from './Shell'

export function App() {
  return (
    <NowProvider>
      <AppDataProvider>
        <HashRouter>
          <Shell />
        </HashRouter>
      </AppDataProvider>
    </NowProvider>
  )
}
