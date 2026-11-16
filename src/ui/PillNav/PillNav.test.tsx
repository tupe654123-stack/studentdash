import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { PillNav } from './PillNav'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <PillNav />
    </MemoryRouter>,
  )
}

describe('PillNav', () => {
  it('renders four links with Hebrew labels, in order', () => {
    renderAt('/')
    const links = screen.getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['היום', 'קורסים', 'מטלות', 'מבחנים'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/', '/courses', '/tasks', '/exams'])
  })

  it('marks only the current route with aria-current="page"', () => {
    renderAt('/exams')
    expect(screen.getByRole('link', { name: 'מבחנים' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'היום' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('link', { name: 'קורסים' })).not.toHaveAttribute('aria-current')
  })

  it('keeps the Today item current on its own route only, not on every route', () => {
    renderAt('/tasks')
    expect(screen.getByRole('link', { name: 'היום' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('link', { name: 'מטלות' })).toHaveAttribute('aria-current', 'page')
  })

  it('keeps Courses current on a course detail route', () => {
    renderAt('/courses/ds')
    expect(screen.getByRole('link', { name: 'קורסים' })).toHaveAttribute('aria-current', 'page')
  })

  it('is a labelled navigation landmark', () => {
    renderAt('/')
    expect(screen.getByRole('navigation', { name: 'ניווט ראשי' })).toBeInTheDocument()
  })
})
