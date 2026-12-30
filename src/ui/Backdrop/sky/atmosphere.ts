// The colour of a real sky: how sunlight scatters in air (blue), in haze (the glow round the sun) and is absorbed
// by ozone (the blue hour). Lengths are in km. A colour is [red, green, blue], a direction is [right, up, forward].

export type Triple = [number, number, number]

const GROUND = 6360 // the radius of the earth
const AIR_TOP = 6420
const AIR: Triple = [0.0058, 0.0135, 0.0331] // scattering per km at sea level
const HAZE = 0.0062
const HAZE_LOSS = HAZE * 1.1
const OZONE: Triple = [0.00065, 0.00188, 0.000085]
const HAZE_FOCUS = 0.8 // how tightly the haze glows round the sun: 0 everywhere, 1 only at the sun
const SUNLIGHT = 21
const VIEW_STEPS = 15
const EYE_HEIGHT = 0.4

const airAt = (height: number) => Math.exp(-height / 8)
const hazeAt = (height: number) => Math.exp(-height / 1.3)
const ozoneAt = (height: number) => Math.max(0, 1 - Math.abs(height - 25) / 15)

// How much sunlight reaches a point, by its height (rows) and by the sine of the sun's height there (columns).
const ROWS = 48
const COLUMNS = 192
const LOWEST_SUN = -0.3
const TABLE_STEPS = 48
let sunlightTable: Float32Array | null = null

function buildSunlightTable(): Float32Array {
  const table = new Float32Array(ROWS * COLUMNS * 3)
  for (let row = 0; row < ROWS; row++) {
    const radius = GROUND + 60 * (row / (ROWS - 1)) ** 2
    for (let column = 0; column < COLUMNS; column++) {
      const up = LOWEST_SUN + ((1 - LOWEST_SUN) * column) / (COLUMNS - 1)
      const along = radius * up
      const distance = -along + Math.sqrt(along * along - radius * radius + AIR_TOP * AIR_TOP)
      let air = 0
      let haze = 0
      let ozone = 0
      let lowest = Infinity
      for (let step = 0; step < TABLE_STEPS; step++) {
        const t = (distance * (step + 0.5)) / TABLE_STEPS
        const height = Math.sqrt(radius * radius + 2 * along * t + t * t) - GROUND
        lowest = Math.min(lowest, height)
        const above = Math.max(0, height)
        air += airAt(above)
        haze += hazeAt(above)
        ozone += ozoneAt(above)
      }
      const part = distance / TABLE_STEPS
      const lit = Math.min(1, Math.max(0, 1 + lowest / 6)) // the edge of the earth's shadow is soft
      for (let c = 0; c < 3; c++) {
        table[(row * COLUMNS + column) * 3 + c] = lit * Math.exp(-(AIR[c] * air + HAZE_LOSS * haze + OZONE[c] * ozone) * part)
      }
    }
  }
  return table
}

/** Writes into `out` the share of the sunlight (0..1 per colour) that is left at `height`; `up` is the sine of the sun's height. */
export function readSunlight(height: number, up: number, out: Triple | Float32Array): void {
  const table = (sunlightTable ??= buildSunlightTable())
  const row = Math.min(ROWS - 1.001, Math.sqrt(Math.max(0, height) / 60) * (ROWS - 1))
  const column = Math.min(COLUMNS - 1.001, Math.max(0, ((up - LOWEST_SUN) / (1 - LOWEST_SUN)) * (COLUMNS - 1)))
  const r = Math.floor(row)
  const k = Math.floor(column)
  const a = row - r
  const b = column - k
  const at = (r * COLUMNS + k) * 3
  const next = at + COLUMNS * 3
  for (let c = 0; c < 3; c++) {
    out[c] = (table[at + c] * (1 - b) + table[at + 3 + c] * b) * (1 - a) + (table[next + c] * (1 - b) + table[next + 3 + c] * b) * a
  }
}

const direct = new Float32Array(3)
const scattered = new Float32Array(3)

/**
 * Writes into `out` the light that comes from the direction `view`.
 * `sun` lights the air; `seenSun` is where its glow is drawn, which differs a little close to the ground.
 */
export function skyLight(view: Triple, sun: Triple, seenSun: Triple, out: Triple): void {
  const cos = view[0] * seenSun[0] + view[1] * seenSun[1] + view[2] * seenSun[2]
  const g = HAZE_FOCUS
  const airGlow = 0.0597 * (1 + cos * cos)
  const hazeGlow = (0.1194 * (1 - g * g) * (1 + cos * cos)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * cos, 1.5))
  const eye = GROUND + EYE_HEIGHT
  const along = eye * view[1]
  const distance = -along + Math.sqrt(along * along - eye * eye + AIR_TOP * AIR_TOP)
  let air = 0
  let haze = 0
  let ozone = 0
  let before = 0
  out[0] = out[1] = out[2] = 0
  for (let step = 0; step < VIEW_STEPS; step++) {
    const end = distance * ((step + 1) / VIEW_STEPS) ** 1.8 // short steps near the eye, where the air is thick
    const part = end - before
    const t = before + part / 2
    before = end
    const x = view[0] * t
    const y = eye + view[1] * t
    const z = view[2] * t
    const radius = Math.sqrt(x * x + y * y + z * z)
    const height = Math.max(0, radius - GROUND)
    const airHere = airAt(height)
    const hazeHere = hazeAt(height)
    air += airHere * part
    haze += hazeHere * part
    ozone += ozoneAt(height) * part
    const up = (x * sun[0] + y * sun[1] + z * sun[2]) / radius
    readSunlight(height, up, direct)
    readSunlight(height + 12, up + 0.075, scattered) // light that bounced more than once
    for (let c = 0; c < 3; c++) {
      const kept = Math.exp(-(AIR[c] * air + HAZE_LOSS * haze + OZONE[c] * ozone))
      const strength = AIR[c] * airHere * (airGlow * direct[c] + 0.028 * scattered[c]) + HAZE * hazeHere * (hazeGlow * direct[c] + 0.02 * scattered[c])
      out[c] += SUNLIGHT * kept * strength * part
    }
  }
}
