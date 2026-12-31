import { useAppData } from '../../data/store'
import type { Mode, Motion, Preferences } from '../../domain/types'
import { BackgroundPicker } from './BackgroundPicker'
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

/** The three look settings: light/dark/auto, the background, and how much the app moves. Every choice applies at once. */
export function AppearanceGroup() {
  const { data, dispatch } = useAppData()
  const { mode, motion } = data.preferences
  const choose = (preferences: Partial<Preferences>) => dispatch({ type: 'setPreferences', preferences })

  return (
    <div className={styles.group}>
      <div className={styles.setting}>
        <Segmented label="מראה" options={MODES} value={mode} onChange={(value) => choose({ mode: value })} />
      </div>
      <div className={styles.setting}>
        <h3 className={styles.settingName}>רקע</h3>
        <BackgroundPicker />
      </div>
      <div className={styles.setting}>
        <h3 className={styles.settingName}>תנועה</h3>
        <Segmented label="תנועה" options={MOTIONS} value={motion} onChange={(value) => choose({ motion: value })} />
      </div>
    </div>
  )
}
