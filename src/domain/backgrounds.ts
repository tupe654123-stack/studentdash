// The backgrounds the user can choose from in Settings. A short list on purpose: the sky and four others.
// A background also decides the app's colours (the spark, the orb, the accents), so there is one choice and not two.
// How each one is drawn: ui/Backdrop. To add one: a line here, a name in features/settings/BackgroundCard.tsx and,
// if it has a picture, two files in ui/Backdrop/pictures.
import type { BackgroundId } from './types'

export type Palette = [string, string, string]

export interface Background {
  /** sky: painted by the hour. picture: a still picture for each theme. plain: one colour. */
  kind: 'sky' | 'picture' | 'plain'
  /** Main, second and third colour: the spark and the orb. */
  colors: Palette
  /**
   * The colour under the text in each theme. A plain background is exactly this. For the others it is the hardest
   * colour text has to be read on: the darkest part in light, the brightest part in dark.
   */
  surface: { light: string; dark: string }
}

export const BACKGROUNDS: Record<BackgroundId, Background> = {
  sky: { kind: 'sky', colors: ['#5b8cff', '#9db8ff', '#ffb38a'], surface: { light: '#a3bcdc', dark: '#5f7f9f' } },
  silk: { kind: 'picture', colors: ['#c77dd6', '#ff9ecb', '#8f7bff'], surface: { light: '#cda6d6', dark: '#814584' } },
  water: { kind: 'picture', colors: ['#2fc4c0', '#8ff0dc', '#4a9dff'], surface: { light: '#8fd3d6', dark: '#176c76' } },
  iris: { kind: 'plain', colors: ['#7f7bff', '#c3a6ff', '#6fb4ff'], surface: { light: '#dcdcf8', dark: '#1f1c4d' } },
  coral: { kind: 'plain', colors: ['#ff7a70', '#ffa9b8', '#ff9a6b'], surface: { light: '#ffd6cd', dark: '#4b1526' } },
}

export const BACKGROUND_IDS = Object.keys(BACKGROUNDS) as BackgroundId[]
