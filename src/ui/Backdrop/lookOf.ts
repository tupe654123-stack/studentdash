import { BACKGROUNDS } from '../../domain/backgrounds'
import type { Theme } from '../../domain/theme'
import type { BackgroundId } from '../../domain/types'
import skyDark from './pictures/sky-dark.webp'
import skyLight from './pictures/sky-light.webp'

/** The sky's picture is only for the choice in Settings: behind the app it is painted by the hour (sky/Sky.tsx). */
const SKY_PICTURE: Record<Theme, string> = { light: skyLight, dark: skyDark }

/** Night is almost one colour, with a little light falling in from the top corner. */
const NIGHT_LIGHT = 'radial-gradient(130% 75% at 12% -8%, #2a3348 0%, #1a2030 38%, transparent 100%)'

/** A CSS `background` that shows the given choice, filling its box. */
export function lookOf(id: BackgroundId, theme: Theme): string {
  const color = BACKGROUNDS[id].surface[theme]
  if (id === 'sky') return `${color} url("${SKY_PICTURE[theme]}") center / cover`
  if (id === 'night') return `${NIGHT_LIGHT} ${color}`
  return color
}
