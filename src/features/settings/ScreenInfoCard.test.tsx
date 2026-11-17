import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { d } from '../../domain/fixtures'
import { renderScreen } from '../../testing/renderScreen'
import { ScreenInfoCard } from './ScreenInfoCard'

describe('ScreenInfoCard', () => {
  it('shows the screen measurements that explain how the app fits the device', () => {
    renderScreen(<ScreenInfoCard revealIndex={0} />, { now: d(2026, 11, 16, 8, 0) })
    expect(screen.getByRole('heading', { name: 'מידע על המסך' })).toBeInTheDocument()
    for (const label of ['חלון הדפדפן', 'המסך', 'גובה לפי dvh / lvh / svh', 'שוליים בטוחים (למעלה / למטה)', 'מותקן כאפליקציה', 'צפיפות פיקסלים']) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
  })

  it('says "לא" for installed when the page runs in a normal browser tab', () => {
    renderScreen(<ScreenInfoCard revealIndex={0} />, { now: d(2026, 11, 16, 8, 0) })
    const row = screen.getByText('מותקן כאפליקציה').closest('div')
    expect(row).toHaveTextContent('לא')
  })

  it('measures the real window size', () => {
    renderScreen(<ScreenInfoCard revealIndex={0} />, { now: d(2026, 11, 16, 8, 0) })
    const row = screen.getByText('חלון הדפדפן').closest('div')
    expect(row).toHaveTextContent(`${window.innerWidth}×${window.innerHeight}`)
  })
})
