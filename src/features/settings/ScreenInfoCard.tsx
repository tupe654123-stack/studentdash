import { useEffect, useState } from 'react'
import { Reveal } from '../../ui/Reveal/Reveal'
import styles from './SettingsScreen.module.css'

interface Row {
  label: string
  value: string
}

const px = (value: number | string): string => `${Math.round(Number(value))}`

/** Measures a CSS length by putting an invisible probe on the page (so units like 100dvh and env(...) can be read). */
function probe(css: string, read: (element: HTMLElement) => string): string {
  const element = document.createElement('div')
  element.style.cssText = `position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;${css}`
  document.body.append(element)
  const value = read(element)
  element.remove()
  return value
}

/** What the phone really gives the page: window and screen size, the three "viewport height" units, safe areas, installed or not. */
function measure(): Row[] {
  const visual = window.visualViewport
  const heights = ['100dvh', '100lvh', '100svh'].map((unit) => probe(`height:${unit}`, (el) => px(el.getBoundingClientRect().height)))
  const inset = (side: 'top' | 'bottom'): string =>
    probe(`padding-${side}:env(safe-area-inset-${side},0px)`, (el) => px(parseFloat(getComputedStyle(el).getPropertyValue(`padding-${side}`)) || 0))
  const standalone =
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  return [
    { label: 'חלון הדפדפן', value: `${window.innerWidth}×${window.innerHeight}` },
    { label: 'אזור התצוגה (visualViewport)', value: visual ? `${px(visual.width)}×${px(visual.height)}` : 'לא זמין' },
    { label: 'המסך', value: `${window.screen.width}×${window.screen.height}` },
    { label: 'גובה לפי dvh / lvh / svh', value: heights.join(' / ') },
    { label: 'שוליים בטוחים (למעלה / למטה)', value: `${inset('top')} / ${inset('bottom')}` },
    { label: 'מותקן כאפליקציה', value: standalone ? 'כן' : 'לא' },
    { label: 'צפיפות פיקסלים', value: String(window.devicePixelRatio || 1) },
  ]
}

/** Technical details about the screen. Useful to screenshot when something does not fit the device. */
export function ScreenInfoCard({ revealIndex }: { revealIndex: number }) {
  const [rows, setRows] = useState<Row[]>([])
  useEffect(() => {
    const read = (): void => setRows(measure())
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [])

  return (
    <Reveal as="section" index={revealIndex} className={styles.card}>
      <h2 className={styles.heading}>מידע על המסך</h2>
      <p className={styles.text}>אם משהו לא נראה נכון על המכשיר, צלם מסך של הכרטיס הזה ושלח לי.</p>
      <dl className={styles.infoList}>
        {rows.map((row) => (
          <div key={row.label} className={styles.infoRow}>
            <dt>{row.label}</dt>
            <dd dir="ltr">{row.value}</dd>
          </div>
        ))}
      </dl>
    </Reveal>
  )
}
