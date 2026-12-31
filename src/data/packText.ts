// A course pack as text that can be sent in any chat: "UniDash:" + base64url of the compressed JSON.
// Text and not a link: on an iPhone a link opens in Safari, which does not share its storage with the installed app.
// Everything read here comes from outside, so sizes are limited before and while unpacking, and parseCoursePack checks the rest.
import { fromBase64Url, toBase64Url } from '../domain/base64url'
import { MAX_PACK_BYTES, parseCoursePack, type CoursePack, type ParsedPack } from '../domain/coursePack'

export const PACK_PREFIX = 'UniDash:'
/** Longer pasted text is refused before anything is done with it. */
export const MAX_PACK_TEXT = 200_000

// "deflate" is the zlib format: it carries a checksum, so text that was cut or damaged on the way is noticed.
const FORMAT = 'deflate'

const NOT_A_PACK = 'לא נמצאה כאן חבילת קורסים. צריך להדביק את כל הטקסט שמתחיל ב-UniDash:'
const DAMAGED = 'הטקסט חתוך או פגום. כדאי לבקש שישלחו אותו שוב ולהעתיק את כולו'
const TOO_BIG = 'החבילה גדולה מדי'
const UNSUPPORTED = 'הדפדפן הזה ישן מדי לחבילות קורסים. צריך לעדכן את הטלפון'

class TooBigError extends Error {}

/** Passes bytes through a (de)compression stream, and stops as soon as the result is longer than `max`. */
async function pipe(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream, max: number): Promise<Uint8Array> {
  const writer = stream.writable.getWriter()
  // Problems of the writing side show up on the reading side too; without this they would also be reported as unhandled.
  writer.write(bytes).catch(() => {})
  writer.close().catch(() => {})
  const reader = stream.readable.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.length
    if (length > max) {
      reader.cancel().catch(() => {})
      throw new TooBigError()
    }
    chunks.push(value)
  }
  const all = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    all.set(chunk, offset)
    offset += chunk.length
  }
  return all
}

export type PackTextResult = { ok: true; text: string } | { ok: false; errors: string[] }

/** The text to share. A pack the other side would refuse is refused here already, with the reasons. */
export async function encodePackText(pack: CoursePack): Promise<PackTextResult> {
  if (typeof CompressionStream === 'undefined') return { ok: false, errors: [UNSUPPORTED] }
  const checked = parseCoursePack(pack)
  if (!checked.ok) return checked
  const json = new TextEncoder().encode(JSON.stringify(checked.pack))
  return { ok: true, text: PACK_PREFIX + toBase64Url(await pipe(json, new CompressionStream(FORMAT), MAX_PACK_BYTES * 2)) }
}

/** What may be the coded part of the pasted text: up to the first space, or (if a mail app broke the line) everything after. */
function candidates(text: string): string[] {
  // Chat apps add invisible direction marks around mixed Hebrew and English text.
  const clean = text.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
  const start = clean.toLowerCase().indexOf(PACK_PREFIX.toLowerCase())
  if (start === -1) return []
  const rest = clean.slice(start + PACK_PREFIX.length).trimStart()
  const first = /^[A-Za-z0-9_-]+/.exec(rest)?.[0]
  const joined = /^[A-Za-z0-9_\-\s]+/.exec(rest)?.[0].replace(/\s/g, '')
  return [...new Set([first, joined])].filter((item): item is string => item !== undefined && item !== '')
}

/** Reads pasted text. A greeting before the pack or text after it is fine. */
export async function decodePackText(text: string): Promise<ParsedPack> {
  if (text.length > MAX_PACK_TEXT) return { ok: false, errors: [TOO_BIG] }
  const found = candidates(text)
  if (found.length === 0) return { ok: false, errors: [NOT_A_PACK] }
  if (typeof DecompressionStream === 'undefined') return { ok: false, errors: [UNSUPPORTED] }
  for (const code of found) {
    let raw: unknown
    try {
      const bytes = await pipe(fromBase64Url(code), new DecompressionStream(FORMAT), MAX_PACK_BYTES)
      raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    } catch (error) {
      if (error instanceof TooBigError) return { ok: false, errors: [TOO_BIG] }
      continue
    }
    return parseCoursePack(raw)
  }
  return { ok: false, errors: [DAMAGED] }
}
