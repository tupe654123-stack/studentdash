import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { AppDataProvider } from '../../data/store'
import type { Motion } from '../../domain/types'
import { AppearanceProvider } from '../../hooks/useAppearance'
import { storageWith } from '../../testing/storageWith'
import { Reveal } from './Reveal'

function withMotion(motion: Motion, ui: ReactNode) {
  const storage = storageWith((data) => ({ ...data, preferences: { ...data.preferences, motion } }))
  return render(
    <AppDataProvider storage={storage}>
      <AppearanceProvider>{ui}</AppearanceProvider>
    </AppDataProvider>,
  )
}

describe('Reveal', () => {
  it('plays the pop-in, with a delay that grows with the index', () => {
    withMotion('full', <Reveal index={1}>hello</Reveal>)
    const el = screen.getByText('hello')
    expect(el).toHaveClass('reveal')
    expect(el.style.getPropertyValue('--reveal-delay')).toBe('0.19s')
    expect(el.style.getPropertyValue('--reveal-distance')).toBe('28px')
  })

  it('caps the stagger so a long list never leaves rows blank for seconds', () => {
    withMotion('full', <Reveal index={40}>late</Reveal>)
    withMotion('full', <Reveal index={8}>eighth</Reveal>)
    expect(screen.getByText('late').style.getPropertyValue('--reveal-delay')).toBe(
      screen.getByText('eighth').style.getPropertyValue('--reveal-delay'),
    )
  })

  it('starts the first item after 0.08 s', () => {
    withMotion('full', <Reveal>first</Reveal>)
    expect(screen.getByText('first').style.getPropertyValue('--reveal-delay')).toBe('0.08s')
  })

  it('moves less and faster in calm motion', () => {
    withMotion('calm', <Reveal index={1}>calm</Reveal>)
    const el = screen.getByText('calm')
    expect(el).toHaveClass('reveal')
    expect(el.style.getPropertyValue('--reveal-distance')).toBe('14px')
    expect(el.style.getPropertyValue('--reveal-duration')).toBe('0.4s')
  })

  it('plays no animation at all when motion is off', () => {
    withMotion('off', <Reveal index={3}>still</Reveal>)
    const el = screen.getByText('still')
    expect(el).not.toHaveClass('reveal')
    expect(el.style.getPropertyValue('--reveal-delay')).toBe('')
  })

  it('does not animate outside the providers', () => {
    render(<Reveal>alone</Reveal>)
    expect(screen.getByText('alone')).not.toHaveClass('reveal')
  })

  it('renders the requested tag and keeps the given class', () => {
    withMotion('off', <Reveal as="li" className="row">item</Reveal>)
    const el = screen.getByText('item')
    expect(el.tagName).toBe('LI')
    expect(el).toHaveClass('row')
  })
})
