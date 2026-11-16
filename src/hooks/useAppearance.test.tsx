import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDataProvider } from '../data/store'
import { THEME_COLOR, contrastRatio } from '../domain/theme'
import type { Preferences } from '../domain/types'
import { memoryStorage } from '../testing/memoryStorage'
import { storageWith } from '../testing/storageWith'
import { AppearanceProvider, useAppearance } from './useAppearance'

/** A fake window.matchMedia whose answers the test can change, notifying listeners like a real phone does. */
function mockMedia(initial: { dark: boolean; reduced?: boolean }) {
  const state = { dark: initial.dark, reduced: Boolean(initial.reduced) }
  const listeners = new Set<() => void>()
  const matchMedia = (query: string) => ({
    media: query,
    get matches() {
      if (query.includes('prefers-color-scheme: dark')) return state.dark
      if (query.includes('prefers-reduced-motion')) return state.reduced
      return false
    },
    addEventListener: (_type: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_type: string, cb: () => void) => listeners.delete(cb),
  })
  Object.defineProperty(window, 'matchMedia', { value: matchMedia, configurable: true, writable: true })
  return {
    set(next: Partial<typeof state>) {
      Object.assign(state, next)
      listeners.forEach((cb) => cb())
    },
  }
}

function Probe() {
  const { theme, motion, colors } = useAppearance()
  return <output>{`${theme}|${motion}|${colors[0]}`}</output>
}

function renderAppearance(preferences?: Partial<Preferences>) {
  const storage = preferences
    ? storageWith((data) => ({ ...data, preferences: { ...data.preferences, ...preferences } }))
    : memoryStorage()
  return render(
    <AppDataProvider storage={storage}>
      <AppearanceProvider>
        <Probe />
      </AppearanceProvider>
    </AppDataProvider>,
  )
}

describe('AppearanceProvider', () => {
  beforeEach(() => {
    document.head.innerHTML = '<meta name="theme-color" content="#000000">'
    document.documentElement.removeAttribute('data-theme')
  })
  afterEach(() => {
    Reflect.deleteProperty(window, 'matchMedia')
  })

  it('follows the phone in auto mode, live, without a reload', () => {
    const media = mockMedia({ dark: false })
    renderAppearance({ mode: 'auto' })
    expect(document.documentElement.dataset.theme).toBe('light')

    act(() => media.set({ dark: true }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.getByRole('status')).toHaveTextContent(/^dark\|/)
  })

  it('ignores the phone when a mode is chosen', () => {
    mockMedia({ dark: true })
    renderAppearance({ mode: 'light' })
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('sets the three palette colours as CSS variables on the root', () => {
    mockMedia({ dark: true })
    renderAppearance()
    const style = document.documentElement.style
    expect([style.getPropertyValue('--p1'), style.getPropertyValue('--p2'), style.getPropertyValue('--p3')]).toEqual([
      '#5b8cff',
      '#7a5cff',
      '#22d3ee',
    ])
  })

  it('uses the chosen palette and a custom colour', () => {
    mockMedia({ dark: true })
    renderAppearance({ palette: 'sunset' })
    expect(document.documentElement.style.getPropertyValue('--p1')).toBe('#ff6b8b')
    renderAppearance({ palette: 'custom', customColor: '#12ab34' })
    expect(document.documentElement.style.getPropertyValue('--p1')).toBe('#12ab34')
  })

  it('sets a readable accent (--kick) for small text, whatever palette is chosen', () => {
    mockMedia({ dark: false })
    renderAppearance({ mode: 'light', palette: 'graphite' })
    const kick = document.documentElement.style.getPropertyValue('--kick')
    expect(contrastRatio(kick, THEME_COLOR.light)).toBeGreaterThanOrEqual(4.5)
  })

  it('updates the browser bar colour meta tag to match the theme', () => {
    mockMedia({ dark: false })
    renderAppearance({ mode: 'auto' })
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#f2f0ed')
    renderAppearance({ mode: 'dark' })
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#05060a')
  })

  it.each([
    ['full', false, 'full'],
    ['calm', false, 'calm'],
    ['off', false, 'off'],
    ['full', true, 'off'],
  ] as const)('puts the motion level on the page (chosen %s, system reduced=%s -> %s) so CSS can stop animations', (chosen, reduced, expected) => {
    mockMedia({ dark: true, reduced })
    renderAppearance({ motion: chosen })
    expect(document.documentElement.dataset.motion).toBe(expected)
  })

  it('turns motion off when the system asks for reduced motion and the user kept the default', () => {
    mockMedia({ dark: true, reduced: true })
    renderAppearance({ motion: 'full' })
    expect(screen.getByRole('status')).toHaveTextContent(/\|off\|/)
  })

  it('keeps an explicit motion choice even if the system asks for reduced motion', () => {
    mockMedia({ dark: true, reduced: true })
    renderAppearance({ motion: 'calm' })
    expect(screen.getByRole('status')).toHaveTextContent(/\|calm\|/)
  })

  it('works when the browser has no matchMedia at all', () => {
    renderAppearance({ mode: 'auto' })
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('throws a clear error when used outside the provider', () => {
    expect(() => render(<Probe />)).toThrow(/AppearanceProvider/)
  })
})
