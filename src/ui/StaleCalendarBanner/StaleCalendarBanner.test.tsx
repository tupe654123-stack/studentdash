import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { d } from '../../domain/fixtures'
import { renderScreen } from '../../testing/renderScreen'
import { StaleCalendarBanner } from './StaleCalendarBanner'

const now = d(2026, 11, 22, 8, 0)
const since = d(2026, 11, 18, 8, 0).getTime()

describe('StaleCalendarBanner', () => {
  it('says since when the calendar was not read, and leads to the settings', () => {
    renderScreen(<StaleCalendarBanner since={since} />, { now })
    const note = screen.getByRole('link', { name: /לא התעדכן מאז 18\.11/ })
    expect(note).toHaveAttribute('href', expect.stringContaining('/settings'))
  })

  it('shows nothing while the sync works, or on the settings screen', () => {
    renderScreen(<StaleCalendarBanner since={undefined} />, { now })
    renderScreen(<StaleCalendarBanner since={since} />, { now, path: '/settings' })
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
