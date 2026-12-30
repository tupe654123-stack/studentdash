// One moment of the sky, computed: the small picture of the air, and where the sun, the moon and the stars are.
// It touches no page, so it can be tested. Sky.tsx puts the result on the screen.
// How bright and strong everything looks is decided in LOOK: change the numbers there to change the mood.
import type { Theme } from '../../../domain/theme'
import { readSunlight, skyLight, type Triple } from './atmosphere'
import { mix, moonAt, smooth, sunAt } from './sunAndMoon'

const LOOK = {
  // Dark text on it: the real colours, lifted so that every point stays bright.
  light: {
    exposure: 1.05, darkest: 0.48, brightest: 1, contrast: 1, colour: 1.75, blueHour: 0.35,
    night: [0.2, 0.34, 0.62], nightLow: [0.46, 0.54, 0.7], sun: 1, sunFace: [255, 247, 226], moon: 0.95, moonGlow: [255, 255, 255], stars: 0.7,
  },
  // Light text on it: the same sky, seen through dark glass.
  dark: {
    exposure: 0.95, darkest: 0, brightest: 0.6, contrast: 1.5, colour: 1.5, blueHour: 1,
    night: [0.06, 0.1, 0.22], nightLow: [0.2, 0.29, 0.46], sun: 0.78, sunFace: [255, 226, 178], moon: 1, moonGlow: [150, 180, 235], stars: 1,
  },
} as const

/** Small on purpose: a sky has no fine detail, and the browser enlarges it smoothly. */
export const PICTURE = { width: 66, height: 143 }

const HORIZON = 0.93 // where the sun disappears, as a part of the screen's height
const SUN_AT_NOON = 0.17 // how high the sun gets, from the top of the screen
const SUN_PATH = { from: 0.17, to: 0.46 } // left to right, as when looking south, and beside the text
const WIDTH_IN_DEGREES = 38
const RADIAN = Math.PI / 180

export interface Light {
  x: number
  y: number
  /** 0 = not there, 1 = full. */
  strength: number
  /** A CSS background for its glow. */
  glow: string
}

export interface SkyMoment {
  /** The air, as canvas pixels (red, green, blue, 255). */
  pixels: Uint8ClampedArray<ArrayBuffer>
  sun: Light
  /** `strength` is of the glow only; `opacity` is of the moon itself. */
  moon: Light & { opacity: number }
  stars: number
  /** The colour at the bottom of the screen, for the page around the app. */
  bottom: string
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

/**
 * A round glow without an edge. `disc` is how much of a body shows inside it: a low sun has one, a high sun only dazzles.
 * `radius` is the body's size in percent of the glow.
 */
function glow(colour: readonly number[], face: readonly number[], radius: number, disc: number): string {
  const stops: string[] = []
  for (let n = 0; n <= 26; n++) {
    const far = (n / 26) ** 2
    const halo = (0.62 * Math.exp(-far * 13) + 0.38 * Math.exp(-far * 4.5)) * (1 - far) ** 1.5
    const body = radius === 0 ? 0 : disc * (1 - smooth(far * 100, radius * 0.8, radius * 1.15))
    const mixed = colour.map((value, c) => Math.round(mix(value, face[c], body)))
    const opacity = Math.max(halo * mix(1, 0.62, disc), body)
    stops.push(`rgba(${mixed.join(', ')}, ${opacity.toFixed(4)}) ${(far * 100).toFixed(2)}%`)
  }
  return `radial-gradient(closest-side, ${stops.join(', ')})`
}

/** The unit vector towards a point `x` across the screen (0..1) and `height` degrees above the horizon. */
function directionOf(x: number, height: number): Triple {
  const turn = (x - 0.5) * WIDTH_IN_DEGREES * RADIAN
  const up = height * RADIAN
  return [Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up)]
}

export function computeSky(now: Date, theme: Theme): SkyMoment {
  const look = LOOK[theme]
  const sun = sunAt(now)
  const moon = moonAt(sun)

  // The screen shows the part of the sky where today's noon sun is near the top and the horizon near the bottom.
  const degreesPerScreen = sun.noonHeight / (HORIZON - SUN_AT_NOON)
  const across = mix(SUN_PATH.from, SUN_PATH.to, clamp((sun.hour - sun.sunrise) / (sun.sunset - sun.sunrise), -0.08, 1.08))
  const down = HORIZON - sun.height / degreesPerScreen
  // Near the ground the view flattens out gently instead of meeting a line.
  const heightSeenAt = (y: number) => 8 * Math.log(1 + Math.exp(((HORIZON - y) * degreesPerScreen) / 8)) + 0.8
  const sunDirection = directionOf(across, sun.height)
  const seenSun = directionOf(across, down < HORIZON ? heightSeenAt(down) : heightSeenAt(HORIZON) + sun.height)

  const night = 1 - smooth(sun.height, -10, -1.5)
  const exposure = look.exposure * mix(1, 5, 1 - smooth(sun.height, -8, 8)) // the eye opens up as it gets dark
  const blueHour = look.blueHour * smooth(sun.height, -13, -7) * (1 - smooth(sun.height, -6, -1.5))
  const colour = look.colour * (1 + 0.35 * smooth(sun.height, -9, -1) * (1 - smooth(sun.height, 4, 16))) // strongest around sunset
  const blueHourTint = [0.45, 0.72, 1.1].map((value) => mix(1, value, blueHour))

  const { width, height } = PICTURE
  const pixels = new Uint8ClampedArray(width * height * 4)
  const light: Triple = [0, 0, 0]
  const tone: Triple = [0, 0, 0]
  let at = 0
  for (let row = 0; row < height; row++) {
    const y = (row + 0.5) / height
    const heightSeen = heightSeenAt(y)
    for (let column = 0; column < width; column++) {
      skyLight(directionOf((column + 0.5) / width, heightSeen), sunDirection, seenSun, light)
      // Like film: bright parts bend towards white together, so no colour turns into another on the way.
      const seen = (0.25 * light[0] + 0.6 * light[1] + 0.15 * light[2]) * exposure
      const film = exposure / (1 + seen)
      for (let c = 0; c < 3; c++) {
        const value = light[c] * film * blueHourTint[c]
        const day = value / Math.sqrt(1 + value * value * 0.75)
        const dim = mix(look.night[c], look.nightLow[c], y ** 1.6) ** 2.2 * (1 + blueHour)
        tone[c] = (1 - (1 - day) * (1 - dim * night)) ** (1 / 2.2)
      }
      const grey = 0.3 * tone[0] + 0.59 * tone[1] + 0.11 * tone[2]
      for (let c = 0; c < 3; c++) tone[c] = clamp(grey + (tone[c] - grey) * colour, 0, 1) ** look.contrast
      tone[1] = mix(tone[1], Math.min(tone[1], (tone[0] + tone[2]) / 2 + 0.015), 0.8) // where yellow meets blue, no green
      for (let c = 0; c < 3; c++) {
        pixels[at++] = mix(look.darkest, look.brightest, tone[c]) * 255 + Math.random() - 0.5 // the random part hides steps between shades
      }
      pixels[at++] = 255
    }
  }

  const left: Triple = [0, 0, 0]
  readSunlight(0.4, Math.sin(Math.max(sun.height, 0.2) * RADIAN), left)
  const strongest = Math.max(...left)
  const sunColour = left.map((value) => 255 * mix(Math.sqrt(value / strongest), 1, smooth(sun.height, 0, 11))) // red when low, white when high
  const bottomPixel = ((height - 4) * width + Math.floor(width / 2)) * 4

  return {
    pixels,
    sun: {
      x: across,
      y: down,
      strength: mix(1, look.sun, smooth(sun.height, 4, 14)) * smooth(sun.height, -3.2, 0.6),
      glow: glow(sunColour, look.sunFace, 6, 1 - smooth(sun.height, 3, 14)),
    },
    moon: { x: moon.x, y: moon.y, strength: moon.light * night * 0.5, glow: glow(look.moonGlow, look.moonGlow, 0, 0), opacity: moon.light * look.moon },
    stars: look.stars * smooth(-sun.height, 7, 16),
    bottom: `rgb(${pixels.slice(bottomPixel, bottomPixel + 3).join(', ')})`,
  }
}
