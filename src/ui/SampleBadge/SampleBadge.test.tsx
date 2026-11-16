import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SAMPLE_DATA } from '../../data/sampleData'
import { STORAGE_KEY } from '../../data/storage'
import { AppDataProvider } from '../../data/store'
import { memoryStorage } from '../../testing/memoryStorage'
import { SampleBadge } from './SampleBadge'

const renderBadge = (storage: Storage) =>
  render(
    <AppDataProvider storage={storage}>
      <SampleBadge />
    </AppDataProvider>,
  )

describe('SampleBadge', () => {
  it('shows "נתוני דוגמה" while the data is sample data', () => {
    renderBadge(memoryStorage())
    expect(screen.getByText('נתוני דוגמה')).toBeInTheDocument()
  })

  it('shows nothing once real data is loaded', () => {
    renderBadge(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ ...SAMPLE_DATA, isSample: false }) }))
    expect(screen.queryByText('נתוני דוגמה')).not.toBeInTheDocument()
  })
})
