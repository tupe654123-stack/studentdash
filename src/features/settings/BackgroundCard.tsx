import { useAppData } from '../../data/store'
import { BACKGROUNDS, BACKGROUND_IDS } from '../../domain/backgrounds'
import type { BackgroundId } from '../../domain/types'
import { useAppearance } from '../../hooks/useAppearance'
import { lookOf } from '../../ui/Backdrop/lookOf'
import { Reveal } from '../../ui/Reveal/Reveal'
import styles from './SettingsScreen.module.css'

const NAMES: Record<BackgroundId, string> = {
  sky: 'שמיים',
  coral: 'אלמוג',
  mist: 'ערפל',
  night: 'לילה',
}

interface BackgroundCardProps {
  /** Where the card sits in the screen's pop-in order. */
  index: number
}

/** The one choice of colour in the app: what is behind the screens. A tap applies it at once. */
export function BackgroundCard({ index }: BackgroundCardProps) {
  const { dispatch } = useAppData()
  const { chosenTheme, background } = useAppearance()

  return (
    <Reveal as="section" index={index} className={styles.card}>
      <h2 className={styles.heading}>רקע</h2>
      <div role="radiogroup" aria-label="רקע" className={styles.backgrounds}>
        {BACKGROUND_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={background === id}
            className={styles.background}
            onClick={() => dispatch({ type: 'setPreferences', preferences: { background: id } })}
          >
            <span className={styles.preview} style={{ background: lookOf(id, BACKGROUNDS[id].alwaysDark ? 'dark' : chosenTheme) }} aria-hidden="true" />
            {NAMES[id]}
          </button>
        ))}
      </div>
      <p className={styles.text}>השמיים משתנים לפי השעה. לילה נשאר כהה תמיד.</p>
    </Reveal>
  )
}
