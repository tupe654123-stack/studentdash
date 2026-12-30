import { useAppData } from '../../data/store'
import type { Mode, Motion, Preferences } from '../../domain/types'
import { Reveal } from '../../ui/Reveal/Reveal'
import { BackgroundCard } from './BackgroundCard'
import { Segmented } from './Segmented'
import styles from './SettingsScreen.module.css'

const MODES: ReadonlyArray<{ value: Mode; label: string }> = [
  { value: 'light', label: 'בהיר' },
  { value: 'dark', label: 'כהה' },
  { value: 'auto', label: 'אוטומטי' },
]

const MOTIONS: ReadonlyArray<{ value: Motion; label: string }> = [
  { value: 'full', label: 'מלאה' },
  { value: 'calm', label: 'רגועה' },
  { value: 'off', label: 'כבויה' },
]

interface AppearanceCardsProps {
  /** Where the first card sits in the screen's pop-in order. */
  revealFrom: number
}

/** The three look settings: light/dark/auto, the background, and how much the app moves. Every choice applies at once. */
export function AppearanceCards({ revealFrom }: AppearanceCardsProps) {
  const { data, dispatch } = useAppData()
  const { mode, motion } = data.preferences
  const choose = (preferences: Partial<Preferences>) => dispatch({ type: 'setPreferences', preferences })

  return (
    <>
      <Reveal as="section" index={revealFrom} className={styles.card}>
        <h2 className={styles.heading}>מראה</h2>
        <Segmented label="מראה" options={MODES} value={mode} onChange={(value) => choose({ mode: value })} />
        <p className={styles.text}>אוטומטי עוקב אחרי המצב של האייפון (בהיר או כהה).</p>
      </Reveal>

      <BackgroundCard index={revealFrom + 1} />

      <Reveal as="section" index={revealFrom + 2} className={styles.card}>
        <h2 className={styles.heading}>תנועה</h2>
        <Segmented label="תנועה" options={MOTIONS} value={motion} onChange={(value) => choose({ motion: value })} />
        <p className={styles.text}>רגועה וכבויה חוסכות סוללה.</p>
      </Reveal>
    </>
  )
}
