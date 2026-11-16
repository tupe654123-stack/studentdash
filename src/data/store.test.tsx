import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { SAMPLE_DATA } from './sampleData'
import { CORRUPT_KEY, STORAGE_KEY } from './storage'
import { AppDataProvider, useAppData } from './store'

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial))
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => void map.set(key, value),
  }
}

function Probe() {
  const { data, dispatch, saveFailed } = useAppData()
  return (
    <>
      <output>{`sample=${data.isSample} done=${data.assignments[0].done} saveFailed=${saveFailed}`}</output>
      <button onClick={() => dispatch({ type: 'toggleAssignment', id: 'a1' })}>toggle</button>
    </>
  )
}

const renderWith = (storage: Storage) =>
  render(
    <AppDataProvider storage={storage}>
      <Probe />
    </AppDataProvider>,
  )

describe('AppDataProvider', () => {
  it('shows sample data when nothing is stored', () => {
    renderWith(memoryStorage())
    expect(screen.getByRole('status')).toHaveTextContent('sample=true done=false')
  })

  it('loads valid stored data', () => {
    const stored = { ...SAMPLE_DATA, isSample: false }
    renderWith(memoryStorage({ [STORAGE_KEY]: JSON.stringify(stored) }))
    expect(screen.getByRole('status')).toHaveTextContent('sample=false')
  })

  it('falls back to sample data on a corrupt blob without throwing, and keeps the blob until something changes', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: 'garbage{' })
    renderWith(storage)
    expect(screen.getByRole('status')).toHaveTextContent('sample=true')
    expect(storage.getItem(STORAGE_KEY)).toBe('garbage{')
    expect(storage.getItem(CORRUPT_KEY)).toBe('garbage{')

    await userEvent.click(screen.getByRole('button', { name: 'toggle' }))
    expect(screen.getByRole('status')).toHaveTextContent('done=true')
    expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}').assignments[0].done).toBe(true)
  })

  it('reports saveFailed when the storage refuses the write, and clears it on the next good save', async () => {
    const storage = memoryStorage()
    const realSetItem = storage.setItem.bind(storage)
    let full = true
    storage.setItem = (key, value) => {
      if (full) throw new Error('quota')
      realSetItem(key, value)
    }
    renderWith(storage)
    expect(screen.getByRole('status')).toHaveTextContent('saveFailed=false')

    await userEvent.click(screen.getByRole('button', { name: 'toggle' }))
    expect(screen.getByRole('status')).toHaveTextContent('done=true saveFailed=true')

    full = false
    await userEvent.click(screen.getByRole('button', { name: 'toggle' }))
    expect(screen.getByRole('status')).toHaveTextContent('saveFailed=false')
  })

  it('throws a clear error when useAppData is used outside the provider', () => {
    expect(() => render(<Probe />)).toThrow(/AppDataProvider/)
  })
})
