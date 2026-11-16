// Picks readable text for a colored background (WCAG contrast).
// the user can give a course ANY color, so text on top of it must adapt: dark on bright colors, white on dark ones.

export const DARK_INK = '#0d0e11'
export const LIGHT_INK = '#ffffff'

function linear(channel: number): number {
  const value = channel / 255
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

/** Relative luminance of a "#RRGGBB" color: 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => linear(parseInt(hex.slice(start, start + 2), 16)))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Dark or white text, whichever has the higher contrast on `background` ("#RRGGBB"). */
export function inkOn(background: string): string {
  const level = luminance(background)
  const contrastWithDark = (level + 0.05) / (luminance(DARK_INK) + 0.05)
  const contrastWithLight = (luminance(LIGHT_INK) + 0.05) / (level + 0.05)
  return contrastWithDark >= contrastWithLight ? DARK_INK : LIGHT_INK
}
