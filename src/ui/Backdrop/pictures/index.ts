// The still pictures. Made by scripts/backgrounds/make_pictures.py; sources: docs/CREDITS.md.
import silkDark from './silk-dark.webp'
import silkLight from './silk-light.webp'
import skyDark from './sky-dark.webp'
import skyLight from './sky-light.webp'
import waterDark from './water-dark.webp'
import waterLight from './water-light.webp'
import { BACKGROUNDS } from '../../../domain/backgrounds'
import type { Theme } from '../../../domain/theme'
import type { BackgroundId } from '../../../domain/types'

/** The sky's picture is only for the choice in Settings: behind the app it is painted by the hour. */
const PICTURES: Partial<Record<BackgroundId, Record<Theme, string>>> = {
  sky: { light: skyLight, dark: skyDark },
  silk: { light: silkLight, dark: silkDark },
  water: { light: waterLight, dark: waterDark },
}

/** A CSS `background` that shows the given choice, filling its box. */
export function pictureOf(id: BackgroundId, theme: Theme): string {
  const color = BACKGROUNDS[id].surface[theme]
  const url = PICTURES[id]?.[theme]
  return url ? `${color} url("${url}") center / cover` : color
}
