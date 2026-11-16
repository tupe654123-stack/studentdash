// The app's memory: React Context holding the data, changed only through the reducer.
// Screens read it with useAppData(). Derived values (next class, counts) are computed
// from `data` by the domain layer every time; they are never stored.
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import type { AppData } from '../domain/types'
import { appReducer, type Action } from './reducer'
import { SAMPLE_DATA } from './sampleData'
import { loadAppData, saveAppData } from './storage'

interface AppDataContextValue {
  data: AppData
  dispatch: (action: Action) => void
  /** True when the last save was refused by the phone (storage full or blocked): the change exists only on screen. */
  saveFailed: boolean
  /** The storage in use, so screens can read the rescue copy of unreadable data from the same place. */
  storage: Storage | undefined
}

const AppDataContext = createContext<AppDataContextValue | null>(null)

interface AppDataProviderProps {
  children: ReactNode
  /** Where to load/save. Defaults to localStorage; tests pass a fake. */
  storage?: Storage
}

export function AppDataProvider({ children, storage }: AppDataProviderProps) {
  const [data, dispatch] = useReducer(appReducer, storage, (s) => loadAppData(s) ?? SAMPLE_DATA)

  // Save only after a real change, so merely opening the app never overwrites stored data
  // (important when the stored data was unreadable and we are showing sample data instead).
  const initialData = useRef(data)
  const [saveFailed, setSaveFailed] = useState(false)
  useEffect(() => {
    if (data !== initialData.current) setSaveFailed(!saveAppData(data, storage))
  }, [data, storage])

  const value = useMemo(() => ({ data, dispatch, saveFailed, storage }), [data, saveFailed, storage])
  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- the provider and its hook belong together
export function useAppData(): AppDataContextValue {
  const value = useContext(AppDataContext)
  if (value === null) throw new Error('useAppData must be used inside AppDataProvider')
  return value
}
