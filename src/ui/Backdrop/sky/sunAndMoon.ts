// Where the sun and the moon are at a given moment, over the middle of Israel.

const LATITUDE = 32
/** In summer the whole day is lowered to fit this noon height, or the sun would leave the picture. */
const HIGHEST_SUN = 62
const RADIAN = Math.PI / 180

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
export const mix = (from: number, to: number, share: number) => from + (to - from) * share
/** 0 before `from`, 1 after `to`, and a soft S between them. */
export const smooth = (value: number, from: number, to: number) => {
  const share = clamp((value - from) / (to - from))
  return share * share * (3 - 2 * share)
}

export interface Sun {
  /** All hours are winter clock (UTC+2), so summer time needs no special care: `hour` is only compared with the two others. */
  hour: number
  sunrise: number
  sunset: number
  /** Degrees above the horizon, negative after sunset. */
  height: number
  /** The height at noon of the same day. */
  noonHeight: number
}

export function sunAt(now: Date): Sun {
  const hour = (now.getUTCHours() + 2 + now.getUTCMinutes() / 60) % 24
  const day = (now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 0)) / 86_400_000
  const tilt = -0.4093 * Math.cos((2 * Math.PI * (day + 10)) / 365)
  const place = LATITUDE * RADIAN
  // The sun is up to a quarter of an hour early or late during the year.
  const wobble = (2 * Math.PI * (day - 81)) / 364
  const noon = 11.68 - (9.87 * Math.sin(2 * wobble) - 7.53 * Math.cos(wobble) - 1.5 * Math.sin(wobble)) / 60
  const heightAt = (time: number) =>
    Math.asin(Math.sin(place) * Math.sin(tilt) + Math.cos(place) * Math.cos(tilt) * Math.cos(((time - noon) * Math.PI) / 12)) / RADIAN
  const halfDay = (Math.acos(-Math.tan(place) * Math.tan(tilt)) * 12) / Math.PI
  const lowered = Math.min(1, HIGHEST_SUN / heightAt(noon))
  return { hour, sunrise: noon - halfDay, sunset: noon + halfDay, height: heightAt(hour) * lowered, noonHeight: heightAt(noon) * lowered }
}

export interface Moon {
  /** The middle of the moon, as a part of the screen's width and height. */
  x: number
  y: number
  /** 0 = not there, 1 = fully lit. */
  light: number
}

/** A moon for the picture, not from an almanac: it rises while the sun goes down and is gone after sunrise. */
export function moonAt({ hour, sunrise, sunset }: Sun): Moon {
  const sinceSunset = (hour - sunset + 24) % 24
  const night = sunrise - sunset + 24
  const time = sinceSunset > 20 ? sinceSunset - 24 : sinceSunset // the last hours of the day come before sunset
  const climbed = smooth(time, -0.9, 3.4)
  const share = clamp(time / night)
  return {
    x: 0.17 + 0.05 * share,
    y: mix(0.8, 0.2, climbed) + 0.12 * smooth(share, 0.6, 1),
    light: smooth(time, 0, 1.1) * (1 - smooth(time, night - 0.9, night + 0.1)),
  }
}
