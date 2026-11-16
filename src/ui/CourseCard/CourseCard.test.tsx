import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { CourseCard } from './CourseCard'

const course = { id: 'ds', code: 'DS', name: 'מבני נתונים', color: '#6EA8FF' }

function renderCard(chip = 'מבחן בעוד 83 ימים') {
  return render(
    <MemoryRouter>
      <CourseCard course={course} subtitle="שני 09:00" chip={chip} />
    </MemoryRouter>,
  )
}

describe('CourseCard', () => {
  it('links to the course page and shows its code, name, subtitle and chip', () => {
    renderCard()
    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', '/courses/ds')
    expect(link).toHaveTextContent('DS')
    expect(link).toHaveTextContent('מבני נתונים')
    expect(link).toHaveTextContent('שני 09:00')
    expect(link).toHaveTextContent('מבחן בעוד 83 ימים')
  })

  it('hides the chip when there is nothing upcoming', () => {
    renderCard('')
    expect(screen.getByRole('link')).not.toHaveTextContent('מבחן')
  })

  it('looks like every other glass card: the course colour is only an accent, not a painted background or text colour', () => {
    renderCard()
    const link = screen.getByRole('link')
    expect(link.style.getPropertyValue('--c')).toBe('#6EA8FF')
    expect(link.style.background).toBe('')
    expect(link.style.color).toBe('')
  })

  it('shows the course colour as a small decorative accent that screen readers skip', () => {
    const { container } = renderCard()
    const accent = container.querySelector('[data-accent]')
    expect(accent).not.toBeNull()
    expect(accent).toHaveAttribute('aria-hidden', 'true')
  })
})
