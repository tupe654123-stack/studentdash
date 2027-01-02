import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { saveAdminKey } from '../data/adminApi'
import { subscribeTap } from '../ui/orb/pourBus'
import { App } from './App'

describe('App shell', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.location.hash = '#/courses'
  })

  it('opens on the route in the URL hash and shows the navigation', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'קורסים' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /היום|קורסים|מטלות|מבחנים/ })).toHaveLength(4)
  })

  it('has a settings link in the header', () => {
    render(<App />)
    expect(screen.getByRole('link', { name: 'הגדרות' })).toHaveAttribute('href', '#/settings')
  })

  it('on a phone: one small orb above the navigation, and the sky behind the content', () => {
    saveAdminKey(`uda_${'k'.repeat(43)}`)
    window.location.hash = '#/admin' // the one phone screen that keeps the glass look
    const { container } = render(<App />)
    expect(container.querySelectorAll('canvas[data-variant="dock"]')).toHaveLength(1)
    expect(container.querySelectorAll('canvas[data-variant="backdrop"]')).toHaveLength(0)
    expect(container.querySelectorAll('[data-background="sky"]')).toHaveLength(1)
  })

  it('the moon fades when words are in front of it, and comes back when they have moved on', async () => {
    const at = (left: number, top: number) => ({ left, top, right: left + 42, bottom: top + 42 }) as DOMRect
    vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockReturnValue(at(59, 211))
    const words = vi.fn(() => [at(22, 244)])
    Object.assign(Range.prototype, { getClientRects: words })
    const { container } = render(<App />)
    await waitFor(() => expect(container.querySelector('[data-behind-text="true"] img')).not.toBeNull())
    words.mockReturnValue([at(22, 400)])
    window.dispatchEvent(new Event('scroll'))
    await waitFor(() => expect(container.querySelector('[data-behind-text="false"] img')).not.toBeNull())
    Reflect.deleteProperty(Range.prototype, 'getClientRects')
    vi.restoreAllMocks()
  })

  it('on a tablet: the faint orb behind the content, and no sky', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('min-width: 700px'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    const { container } = render(<App />)
    expect(container.querySelectorAll('canvas[data-variant="backdrop"]')).toHaveLength(1)
    expect(container.querySelectorAll('[data-background]')).toHaveLength(0)
    vi.unstubAllGlobals()
  })

  it.each(['#/', '#/tasks', '#/exams', '#/courses', '#/courses/ds', '#/timetable', '#/changes', '#/settings'])('the calm screen %s has no orb and no border light', (hash) => {
    window.location.hash = hash
    const { container } = render(<App />)
    expect(container.querySelectorAll('canvas[data-variant]')).toHaveLength(0)
    expect(container.querySelectorAll('[data-beam]')).toHaveLength(0)
  })

  it('draws a real gear for the settings link (not a sun)', () => {
    render(<App />)
    const icon = screen.getByRole('link', { name: 'הגדרות' }).querySelector('svg')
    expect(icon?.querySelector('circle')).not.toBeNull()
    expect(icon?.querySelector('path')?.getAttribute('d')).toMatch(/^M19\.4 15/)
  })

  it('navigates when a tab is clicked', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('link', { name: 'מבחנים' }))
    expect(screen.getByRole('heading', { name: 'מבחנים' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/exams')
  })

  it('any press outside the navigation (a link, a button) makes the small orb breathe; a press in the navigation pours instead', async () => {
    const listener = vi.fn()
    const stop = subscribeTap(listener)
    render(<App />)
    await userEvent.click(screen.getByRole('link', { name: 'הגדרות' }))
    expect(listener).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('link', { name: 'קורסים' }))
    expect(listener).toHaveBeenCalledTimes(1)
    stop()
  })
})
