import { useEffect, useRef } from 'react'
import { useAppearance } from '../../../hooks/useAppearance'
import { useNow } from '../../../hooks/useNow'
import frame from '../Backdrop.module.css'
import moonByDay from '../pictures/moon-day.webp'
import moonByNight from '../pictures/moon.webp'
import { PICTURE, computeSky, type Light } from './computeSky'
import { drawStars } from './drawStars'
import styles from './Sky.module.css'
import { isTextOver, watchScreen } from './textBehind'

/** Above this part of the screen there are only headings, so the moon cannot get behind small text on a filled surface. */
const TOP_PART = 0.24

/** Puts the middle of an element at a point of the screen (0..1 each way), and sets how strong it is. */
function place(element: HTMLElement | null, { x, y }: Pick<Light, 'x' | 'y'>, strength: number): void {
  if (!element) return
  element.style.translate = `calc(${x * 100}vw - 50%) calc(${y * 100}lvh - 50%)`
  element.style.setProperty('--strength', strength.toFixed(3))
  element.hidden = strength === 0 // a hidden element is not animated, which saves battery
}

/**
 * The sky at this moment: the sun crosses it by the real hour, sets, and the moon takes its place.
 * It is painted when the app's clock ticks: once a minute, and when the app comes back to the front. Between two
 * ticks only opacity and scale move, in CSS, and the phone stops those by itself while the app is hidden.
 */
export function Sky({ fadeAtMenu, cards }: { fadeAtMenu: boolean; cards: boolean }) {
  const { theme } = useAppearance()
  const now = useNow()
  const back = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)
  const stars = useRef<HTMLDivElement>(null)
  const sun = useRef<HTMLElement>(null)
  const moonGlow = useRef<HTMLElement>(null)
  const moon = useRef<HTMLImageElement>(null)
  const moonlight = useRef<HTMLDivElement>(null)

  useEffect(() => {
    stars.current?.querySelectorAll('canvas').forEach((canvas, index) => drawStars(canvas, 11 + index * 86))
  }, [])

  useEffect(() => {
    if (document.visibilityState === 'hidden') return
    const sky = computeSky(now, theme)
    for (const canvas of [back.current, front.current]) {
      canvas?.getContext('2d')?.putImageData(new ImageData(sky.pixels, PICTURE.width, PICTURE.height), 0, 0)
    }
    if (sun.current) sun.current.style.background = sky.sun.glow
    if (moonGlow.current) moonGlow.current.style.background = sky.moon.glow
    place(sun.current, sky.sun, sky.sun.strength)
    place(moonGlow.current, sky.moon, sky.moon.strength)
    place(moon.current, sky.moon, sky.moon.opacity)
    if (moon.current) moon.current.dataset.low = String(sky.moon.y > TOP_PART)
    if (stars.current) stars.current.hidden = sky.stars === 0
    stars.current?.style.setProperty('--strength', sky.stars.toFixed(3))
    document.documentElement.style.backgroundColor = sky.bottom // seen when the page is pulled past its end
  }, [now, theme])

  // After the moon was placed: does it stand behind words?
  useEffect(() => {
    const main = document.querySelector('main')
    if (!main) return
    return watchScreen(main, () => {
      if (moon.current && moonlight.current) moonlight.current.dataset.behindText = String(isTextOver(moon.current.getBoundingClientRect(), main))
    })
  }, [now, theme])

  useEffect(
    () => () => {
      document.documentElement.style.backgroundColor = ''
    },
    [],
  )

  return (
    <>
      <div className={frame.back} data-background="sky" data-cards={cards} aria-hidden="true">
        <canvas ref={back} className={styles.air} {...PICTURE} />
        <div ref={stars} className={styles.stars}>
          <canvas width="780" height="1100" />
          <canvas width="780" height="1100" />
        </div>
        <i ref={sun} className={styles.sun} />
        <div ref={moonlight} className={styles.moonlight}>
          <i ref={moonGlow} className={styles.moonGlow} />
          <img ref={moon} className={styles.moon} src={theme === 'light' ? moonByDay : moonByNight} alt="" />
        </div>
        <i className={styles.grain} />
      </div>
      {/* Always there and only hidden, so it is already painted when a screen needs it. */}
      <canvas ref={front} className={frame.front} hidden={!fadeAtMenu} aria-hidden="true" {...PICTURE} />
    </>
  )
}
