import { describe, expect, it } from 'vitest'
import { toBase64Url } from '../domain/base64url'
import { buildCoursePack, MAX_PACK_BYTES, type CoursePack } from '../domain/coursePack'
import { decodePackText, encodePackText, MAX_PACK_TEXT, PACK_PREFIX } from './packText'
import { SAMPLE_DATA } from './sampleData'

const META = { institution: 'המכללה', track: 'מדעי המחשב', year: 2, term: 'a', title: 'מדעי המחשב, שנה ב׳', version: 1 } as const
const PACK: CoursePack = buildCoursePack(SAMPLE_DATA, META, SAMPLE_DATA.courses.map((course) => course.id))

async function textOf(pack = PACK): Promise<string> {
  const result = await encodePackText(pack)
  if (!result.ok) throw new Error(result.errors.join())
  return result.text
}

/** Any text packed the way a pack is, without the checks of encodePackText. */
async function coded(text: string): Promise<string> {
  const stream = new CompressionStream('deflate')
  const writer = stream.writable.getWriter()
  void writer.write(new TextEncoder().encode(text))
  void writer.close()
  return PACK_PREFIX + toBase64Url(new Uint8Array(await new Response(stream.readable).arrayBuffer()))
}

async function errorOf(text: string): Promise<string> {
  const result = await decodePackText(text)
  return result.ok ? '' : result.errors.join()
}

describe('pack text', () => {
  it('comes back exactly as it was, Hebrew included', async () => {
    const text = await textOf()
    expect(text).toMatch(/^UniDash:[A-Za-z0-9_-]+$/)
    expect(await decodePackText(text)).toEqual({ ok: true, pack: PACK })
  })

  it('is shorter than the plain JSON', async () => {
    expect((await textOf()).length).toBeLessThan(JSON.stringify(PACK).length)
  })

  it('is found inside a chat message, with text around it, direction marks or broken lines', async () => {
    const text = await textOf()
    const broken = text.replace(/(.{60})/g, '$1\n')
    for (const pasted of [`היי, הנה הקורסים:\n${text}\nenjoy`, `\u200F\u2068${text}\u2069 `, broken, text.replace('UniDash:', 'unidash: ')]) {
      expect((await decodePackText(pasted)).ok, pasted.slice(0, 30)).toBe(true)
    }
  })

  it('says so when there is no pack in the text', async () => {
    expect(await errorOf('שלום')).toContain('לא נמצאה')
    expect(await errorOf('UniDash:')).toContain('לא נמצאה')
  })

  it('notices text that was cut or changed on the way', async () => {
    const text = await textOf()
    const middle = Math.floor(text.length / 2)
    const swapped = text[middle] === 'A' ? 'B' : 'A'
    for (const bad of [text.slice(0, -10), text.slice(0, middle), text.slice(0, middle) + swapped + text.slice(middle + 1), 'UniDash:hello']) {
      expect(await errorOf(bad)).toContain('פגום')
    }
  })

  it('refuses huge text, and small text that unpacks to something huge', async () => {
    expect(await errorOf(PACK_PREFIX + 'a'.repeat(MAX_PACK_TEXT))).toContain('גדולה מדי')
    expect(await errorOf(await coded('0'.repeat(MAX_PACK_BYTES * 50)))).toContain('גדולה מדי')
  })

  it('checks what is inside: other JSON or a link is refused', async () => {
    expect((await decodePackText(await coded('{"kind":"backup"}'))).ok).toBe(false)
    expect((await decodePackText(await coded(JSON.stringify({ ...PACK, title: 'https://evil.example' })))).ok).toBe(false)
  })

  it('does not write a pack the other side would refuse', async () => {
    const result = await encodePackText({ ...PACK, title: 'www.example.com' })
    expect(result.ok).toBe(false)
  })
})
