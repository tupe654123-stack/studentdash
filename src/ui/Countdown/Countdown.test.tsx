import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { d } from '../../domain/fixtures'
import { Countdown } from './Countdown'

const now = d(2026, 11, 16, 20, 0)

describe('Countdown', () => {
  it('shows whole calendar days with a unit', () => {
    render(<Countdown target={d(2027, 2, 8)} now={now} />)
    expect(screen.getByText('84')).toBeInTheDocument()
    expect(screen.getByText('ימים')).toBeInTheDocument()
  })

  it('says "מחר" for tomorrow and "היום" for today', () => {
    const { unmount } = render(<Countdown target={d(2026, 11, 17)} now={now} />)
    expect(screen.getByText('מחר')).toBeInTheDocument()
    unmount()
    render(<Countdown target={d(2026, 11, 16, 23)} now={now} />)
    expect(screen.getByText('היום')).toBeInTheDocument()
  })

  it('is marked urgent when 2 days or fewer remain, and not otherwise', () => {
    const { unmount } = render(<Countdown target={d(2026, 11, 18)} now={now} />)
    expect(screen.getByText('2').parentElement).toHaveAttribute('data-urgent', 'true')
    unmount()
    render(<Countdown target={d(2026, 11, 19)} now={now} />)
    expect(screen.getByText('3').parentElement).toHaveAttribute('data-urgent', 'false')
  })
})
