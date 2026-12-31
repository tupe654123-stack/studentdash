// The backgrounds the user can choose from in Settings. A short list on purpose: the sky and three quiet ones.
// A background also decides the app's colours (the spark, the orb, the accents), so there is one choice and not two.
// How each one is drawn: ui/Backdrop. To add one: a line here and a name in features/settings/BackgroundCard.tsx.
import type { BackgroundId } from './types'

export type Palette = [string, string, string]

export interface Background {
  /** Main, second and third colour: the spark and the orb. */
  colors: Palette
  /**
   * The colour under the text in each theme. For the sky it is the hardest colour text has to be read on: the darkest
   * part in light, the brightest part in dark.
   */
  surface: { light: string; dark: string }
  /** Dark in every mode: the whole app turns dark with it, so the text stays readable. */
  alwaysDark?: true
}

export const BACKGROUNDS: Record<BackgroundId, Background> = {
  sky: { colors: ['#5b8cff', '#9db8ff', '#ffb38a'], surface: { light: '#a3bcdc', dark: '#5f7f9f' } },
  coral: { colors: ['#ff7a70', '#ffa9b8', '#ff9a6b'], surface: { light: '#ffd6cd', dark: '#4b1526' } },
  mist: { colors: ['#5f8fd6', '#9fc4ee', '#a99be6'], surface: { light: '#d3deea', dark: '#243044' } },
  night: { colors: ['#8fa8ff', '#dfe7ff', '#b79cff'], surface: { light: '#10131b', dark: '#10131b' }, alwaysDark: true },
}

export const BACKGROUND_IDS = Object.keys(BACKGROUNDS) as BackgroundId[]
