import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ActivityProvider, useActivity } from '../../hooks/useActivity'
import { subscribePour } from '../orb/pourBus'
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

  it('shows its border light only while the app is working', () => {
    vi.useFakeTimers()
    function Starter() {
      const { begin } = useActivity()
      return <button onClick={() => begin('x', 0)()}>start</button>
    }
    render(
      <MemoryRouter>
        <ActivityProvider>
          <Starter />
          <PillNav />
        </ActivityProvider>
      </MemoryRouter>,
    )
    const nav = screen.getByRole('navigation', { name: 'ניווט ראשי' })
    expect(nav).toHaveAttribute('data-working', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'start' }))
    expect(nav).toHaveAttribute('data-working', 'true')
    act(() => vi.advanceTimersByTime(5))
    expect(nav).toHaveAttribute('data-working', 'false')
    vi.useRealTimers()
  })

  it('draws the beam as two decorative layers (a sharp line and a soft glow) that screen readers skip', () => {
    const { container } = renderAt("/")
    const layers = container.querySelectorAll('[data-beam]')
    expect(layers).toHaveLength(2)
    layers.forEach((layer) => expect(layer).toHaveAttribute('aria-hidden', 'true'))
  })

  it('calm screens: one light flows to the tapped item, and the icon hops', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/courses']}>
        <PillNav quiet />
      </MemoryRouter>,
    )
    const flow = container.querySelector<HTMLElement>('[data-flow]')!
    expect(flow.style.getPropertyValue('--nav-start')).toBe('1')
    fireEvent.click(screen.getByRole('link', { name: 'מבחנים' }))
    expect(container.querySelector('[data-flow]')).toBe(flow) // the same element, so it moves and is not redrawn
    expect(flow.style.getPropertyValue('--nav-start')).toBe('3')
    expect(flow.style.getPropertyValue('--nav-end')).toBe('0')
    expect(flow).toHaveAttribute('data-toward', 'end')
    expect(screen.getByRole('link', { name: 'מבחנים' })).toHaveAttribute('data-splash', 'true')
    fireEvent.click(screen.getByRole('link', { name: 'היום' }))
    expect(flow).toHaveAttribute('data-toward', 'start')
  })

  it.each([
    ['/timetable', 'true'],
    ['/changes', 'true'],
    ['/settings', 'false'],
  ])('calm screen %s: a light on Courses is %s', (path, lit) => {
    const { container } = render(
      <MemoryRouter initialEntries={[path]}>
        <PillNav quiet />
      </MemoryRouter>,
    )
    expect(container.querySelector('[data-flow]')).toHaveAttribute('data-lit', lit)
    expect(screen.getByRole('link', { name: 'קורסים' })).toHaveAttribute('data-lit', lit)
  })

  it('tells the dock orb where the tapped icon is, so the orb can pour towards it', () => {
    const listener = vi.fn()
    const stop = subscribePour(listener)
    renderAt('/')
    fireEvent.click(screen.getByRole('link', { name: 'מטלות' }))
    expect(listener).toHaveBeenCalledTimes(1)
    const [target] = listener.mock.calls[0]
    expect(Number.isFinite(target.x) && Number.isFinite(target.y)).toBe(true)
    stop()
  })

  it('marks the tapped item with a splash for a moment, and only that item', () => {
    vi.useFakeTimers()
    renderAt('/')
    fireEvent.click(screen.getByRole('link', { name: 'קורסים' }))
    expect(screen.getByRole('link', { name: 'קורסים' })).toHaveAttribute('data-splash', 'true')
    expect(screen.getByRole('link', { name: 'מבחנים' })).not.toHaveAttribute('data-splash', 'true')
    act(() => vi.advanceTimersByTime(3000))
    expect(screen.getByRole('link', { name: 'קורסים' })).not.toHaveAttribute('data-splash', 'true')
    vi.useRealTimers()
  })
})
