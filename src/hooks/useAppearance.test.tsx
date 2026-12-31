import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDataProvider } from '../data/store'
import { BACKGROUNDS } from '../domain/backgrounds'
import { THEME_COLOR } from '../domain/theme'
import type { Preferences } from '../domain/types'
import { memoryStorage } from '../testing/memoryStorage'
import { storageWith } from '../testing/storageWith'
import { AppearanceProvider, useAppearance } from './useAppearance'

/** A fake window.matchMedia whose answers the test can change, notifying listeners like a real phone does. */
function mockMedia(initial: { dark: boolean; reduced?: boolean; wide?: boolean }) {
  const state = { dark: initial.dark, reduced: Boolean(initial.reduced), wide: Boolean(initial.wide) }
  const listeners = new Set<() => void>()
  const matchMedia = (query: string) => ({
    media: query,
    get matches() {
      if (query.includes('prefers-color-scheme: dark')) return state.dark
      if (query.includes('prefers-reduced-motion')) return state.reduced
      return query.includes('min-width: 700px') && state.wide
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

  it('sets the three colours of the sky as CSS variables on the root', () => {
    mockMedia({ dark: true })
    renderAppearance()
    const style = document.documentElement.style
    expect([style.getPropertyValue('--p1'), style.getPropertyValue('--p2'), style.getPropertyValue('--p3')]).toEqual([
      '#5b8cff',
      '#9db8ff',
      '#ffb38a',
    ])
  })

  it('takes the colours from the chosen background', () => {
    mockMedia({ dark: true })
    renderAppearance({ background: 'coral' })
    expect(document.documentElement.style.getPropertyValue('--p1')).toBe(BACKGROUNDS.coral.colors[0])
  })

  it('makes the page and the browser bar match the background, and the flat page on a tablet', () => {
    mockMedia({ dark: false })
    const phone = renderAppearance({ background: 'mist' })
    const bar = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content')
    expect(bar()).toBe(BACKGROUNDS.mist.surface.light)
    expect(document.documentElement.style.getPropertyValue('--page')).toBe(BACKGROUNDS.mist.surface.light)
    phone.unmount()

    mockMedia({ dark: true, wide: true })
    renderAppearance({ background: 'mist' })
    expect(bar()).toBe(THEME_COLOR.dark)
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
