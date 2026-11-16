import { describe, expect, it } from 'vitest'
import { DARK_INK, LIGHT_INK, inkOn } from './color'

describe('inkOn', () => {
  it.each(['#F5C842', '#35D6B7', '#4AA3FF', '#FFFFFF', '#ffd700'])('uses dark text on the bright color %s', (color) => {
    expect(inkOn(color)).toBe(DARK_INK)
  })

  it.each(['#000000', '#1A237E', '#7B1FA2', '#8B0000'])('uses light text on the dark color %s', (color) => {
    expect(inkOn(color)).toBe(LIGHT_INK)
  })
})
