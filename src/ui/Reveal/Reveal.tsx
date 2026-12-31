import type { CSSProperties, ReactNode } from 'react'
import { useMotion } from '../../hooks/useAppearance'
import { RevealDelay } from './revealDelay'

/** Items after this one all appear together with it, so a long list never stays blank for seconds. */
const MAX_STAGGER_INDEX = 8

interface RevealProps {
  /** Position in the screen, top to bottom: later items appear a little later. */
  index?: number
  /** The HTML tag to render. */
  as?: 'div' | 'li' | 'section' | 'p' | 'span' | 'h1' | 'h2'
  className?: string
  style?: CSSProperties
  children: ReactNode
}

/**
 * Makes its content pop in (rise and fade) when the screen opens, one item after another.
 * The motion itself lives in styles/motion/reveal.css. With motion "off" it renders plainly.
 */
export function Reveal({ index = 0, as: Tag = 'div', className, style, children }: RevealProps) {
  const motion = useMotion()
  if (motion === 'off') {
    return (
      <Tag className={className} style={style}>
        {children}
      </Tag>
    )
  }

  const calm = motion === 'calm'
  const delay = 0.08 + Math.min(index, MAX_STAGGER_INDEX) * (calm ? 0.066 : 0.11)
  const revealStyle = {
    ...style,
    '--reveal-delay': `${delay.toFixed(2)}s`,
    '--reveal-distance': calm ? '14px' : '28px',
    '--reveal-duration': calm ? '0.4s' : '0.65s',
  } as CSSProperties

  return (
    <Tag className={className ? `reveal ${className}` : 'reveal'} style={revealStyle}>
      <RevealDelay value={delay * 1000}>{children}</RevealDelay>
    </Tag>
  )
}
