import { useAppData } from '../../data/store'
import { PALETTES } from '../../domain/theme'
import type { Mode, Motion, PaletteId, Preferences } from '../../domain/types'
import { Reveal } from '../../ui/Reveal/Reveal'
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

const PALETTE_NAMES: Record<Exclude<PaletteId, 'custom'>, string> = {
  ocean: 'אוקיינוס',
  sunset: 'שקיעה',
  mint: 'מנטה',
  violet: 'סגול',
  graphite: 'גרפיט',
}

const PRESET_IDS = Object.keys(PALETTES) as Array<keyof typeof PALETTES>
/** What the colour picker shows before the user has ever picked a custom colour. */
const DEFAULT_CUSTOM_COLOR = '#5b8cff'

interface AppearanceCardsProps {
  /** Where the first card sits in the screen's pop-in order. */
  revealFrom: number
}

/** The three look settings: light/dark/auto, colour, and how much the app moves. Every choice applies at once. */
export function AppearanceCards({ revealFrom }: AppearanceCardsProps) {
  const { data, dispatch } = useAppData()
  const { mode, palette, customColor, motion } = data.preferences
  const choose = (preferences: Partial<Preferences>) => dispatch({ type: 'setPreferences', preferences })

  return (
    <>
      <Reveal as="section" index={revealFrom} className={styles.card}>
        <h2 className={styles.heading}>מראה</h2>
        <Segmented label="מראה" options={MODES} value={mode} onChange={(value) => choose({ mode: value })} />
        <p className={styles.text}>אוטומטי עוקב אחרי המצב של האייפון (בהיר או כהה).</p>
      </Reveal>

      <Reveal as="section" index={revealFrom + 1} className={styles.card}>
        <h2 className={styles.heading}>צבע</h2>
        <div role="radiogroup" aria-label="צבע" className={styles.swatches}>
          {PRESET_IDS.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={palette === id}
              aria-label={PALETTE_NAMES[id]}
              className={styles.swatch}
              style={{ background: `linear-gradient(135deg, ${PALETTES[id][0]}, ${PALETTES[id][1]})` }}
              onClick={() => choose({ palette: id })}
            />
          ))}
        </div>
        <label className={styles.customColor}>
          <span>צבע משלי</span>
          <input
            type="color"
            aria-label="צבע מותאם אישית"
            value={customColor ?? DEFAULT_CUSTOM_COLOR}
            onChange={(event) => choose({ palette: 'custom', customColor: event.target.value })}
          />
        </label>
      </Reveal>

      <Reveal as="section" index={revealFrom + 2} className={styles.card}>
        <h2 className={styles.heading}>תנועה</h2>
        <Segmented label="תנועה" options={MOTIONS} value={motion} onChange={(value) => choose({ motion: value })} />
        <p className={styles.text}>רגועה וכבויה חוסכות סוללה.</p>
      </Reveal>
    </>
  )
}
