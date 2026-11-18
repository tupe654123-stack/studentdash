// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { fromBase64Url, toBase64Url } from '../src/domain/base64url'
import { InvalidSubscriptionError, MAX_PAYLOAD_BYTES, assertVapidKeys, encryptPayload, isAllowedPushEndpoint, sendPush, vapidAuthorization } from './webpush'

/** The worked example from RFC 8291, section 5 (public example keys, not secrets). */
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  authSecret: 'BTBZMqHH6r4Tts7J_aSIgg',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcx' + 'aOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIg' + 'Dll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  body:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml' +
    'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT' +
    'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
}

const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const
const text = (value: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(value)

async function keyPairFromRaw(publicB64: string, privateB64: string): Promise<CryptoKeyPair> {
  const publicBytes = fromBase64Url(publicB64)
  const jwk = { kty: 'EC', crv: 'P-256', x: toBase64Url(publicBytes.slice(1, 33)), y: toBase64Url(publicBytes.slice(33, 65)) }
  const publicKey = await crypto.subtle.importKey('jwk', jwk, ECDH, true, [])
  const privateKey = await crypto.subtle.importKey('jwk', { ...jwk, d: privateB64 }, ECDH, true, ['deriveBits'])
  return { publicKey, privateKey }
}

/** A made-up subscriber (a phone): its key pair and the subscription object the push service would hand out. */
async function newSubscriber() {
  const pair = await crypto.subtle.generateKey(ECDH, true, ['deriveBits'])
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const auth = crypto.getRandomValues(new Uint8Array(16))
  return {
    pair,
    publicRaw,
    auth,
    subscription: { endpoint: 'https://web.push.apple.com/send/abc', p256dh: toBase64Url(publicRaw), auth: toBase64Url(auth) },
  }
}

async function hkdf(secret: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8))
}

/** The receiving side of RFC 8291, written independently of the code under test. */
async function decrypt(body: Uint8Array<ArrayBuffer>, uaPrivate: CryptoKey, uaPublic: Uint8Array<ArrayBuffer>, auth: Uint8Array<ArrayBuffer>): Promise<string> {
  const salt = body.slice(0, 16)
  const idLength = body[20]
  const asPublic = body.slice(21, 21 + idLength)
  const asPublicKey = await crypto.subtle.importKey('raw', asPublic, ECDH, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asPublicKey }, uaPrivate, 256))
  const keyInfo = new Uint8Array([...text('WebPush: info\0'), ...uaPublic, ...asPublic])
  const ikm = await hkdf(shared, auth, keyInfo, 32)
  const cek = await hkdf(ikm, salt, text('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(ikm, salt, text('Content-Encoding: nonce\0'), 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt'])
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, body.slice(21 + idLength)))
  let end = plain.length
  while (end > 0 && plain[end - 1] === 0) end -= 1
  expect(plain[end - 1]).toBe(2) // the "last record" delimiter
  return new TextDecoder().decode(plain.slice(0, end - 1))
}

describe('encryptPayload', () => {
  it('matches the RFC 8291 example byte for byte', async () => {
    const body = await encryptPayload(
      text(RFC.plaintext),
      { endpoint: 'https://web.push.apple.com/x', p256dh: RFC.uaPublic, auth: RFC.authSecret },
      { salt: fromBase64Url(RFC.salt), ephemeral: await keyPairFromRaw(RFC.asPublic, RFC.asPrivate) },
    )
    expect(toBase64Url(body)).toBe(RFC.body)
  })

  it('can be opened by the receiving side (random salt and key)', async () => {
    const subscriber = await newSubscriber()
    const body = await encryptPayload(text('שלום, זו הודעה'), subscriber.subscription)
    expect(await decrypt(body, subscriber.pair.privateKey, subscriber.publicRaw, subscriber.auth)).toBe('שלום, זו הודעה')
  })

  it('uses a different salt and key each time', async () => {
    const subscriber = await newSubscriber()
    const first = await encryptPayload(text('same'), subscriber.subscription)
    const second = await encryptPayload(text('same'), subscriber.subscription)
    expect(toBase64Url(first)).not.toBe(toBase64Url(second))
  })

  it('accepts the largest allowed payload and rejects one byte more', async () => {
    const subscriber = await newSubscriber()
    const largest = await encryptPayload(new Uint8Array(MAX_PAYLOAD_BYTES), subscriber.subscription)
    expect(largest.length).toBeLessThanOrEqual(4096)
    await expect(encryptPayload(new Uint8Array(MAX_PAYLOAD_BYTES + 1), subscriber.subscription)).rejects.toThrow()
  })

  it('rejects a subscription whose keys are not valid', async () => {
    await expect(encryptPayload(text('x'), { endpoint: 'https://web.push.apple.com/x', p256dh: 'AAAA', auth: 'AAAA' })).rejects.toBeInstanceOf(InvalidSubscriptionError)
  })

  it('reports damaged text in the keys as an invalid subscription too (not as some other failure)', async () => {
    await expect(encryptPayload(text('x'), { endpoint: 'https://web.push.apple.com/x', p256dh: '***', auth: '***' })).rejects.toBeInstanceOf(InvalidSubscriptionError)
  })

  it('a payload that is too big is NOT an invalid subscription', async () => {
    const subscriber = await newSubscriber()
    const error = await encryptPayload(new Uint8Array(MAX_PAYLOAD_BYTES + 1), subscriber.subscription).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(RangeError)
    expect(error).not.toBeInstanceOf(InvalidSubscriptionError)
  })
})

describe('vapidAuthorization', () => {
  it('builds a header whose signed token carries the origin, expiry and contact and verifies with the public key', async () => {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
    const publicKey = toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
    const privateKey = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d as string

    const header = await vapidAuthorization('https://web.push.apple.com/send/abc', 'mailto:owner@example.com', publicKey, privateKey, 1_700_000_000)

    const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header)
    expect(match).not.toBeNull()
    const [, head, claims, signature, k] = match as RegExpExecArray
    expect(k).toBe(publicKey)
    expect(JSON.parse(new TextDecoder().decode(fromBase64Url(head)))).toEqual({ typ: 'JWT', alg: 'ES256' })
    expect(JSON.parse(new TextDecoder().decode(fromBase64Url(claims)))).toEqual({
      aud: 'https://web.push.apple.com',
      exp: 1_700_000_000 + 12 * 60 * 60,
      sub: 'mailto:owner@example.com',
    })
    const valid = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, fromBase64Url(signature), text(`${head}.${claims}`))
    expect(valid).toBe(true)
  })
})

describe('sendPush', () => {
  async function setup(status: number | 'throws') {
    const subscriber = await newSubscriber()
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
    const vapid = {
      subject: 'mailto:owner@example.com',
      publicKey: toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
      privateKey: (await crypto.subtle.exportKey('jwk', pair.privateKey)).d as string,
    }
    const fetchImpl = vi.fn(async () => {
      if (status === 'throws') throw new TypeError('network down')
      return new Response(null, { status })
    })
    return { subscriber, vapid, fetchImpl }
  }

  it('posts an encrypted body with the push headers to the subscription endpoint', async () => {
    const { subscriber, vapid, fetchImpl } = await setup(201)
    const result = await sendPush(subscriber.subscription, text('hi'), vapid, fetchImpl as unknown as typeof fetch, 1_700_000_000)
    expect(result).toBe('ok')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://web.push.apple.com/send/abc')
    expect(init.method).toBe('POST')
    const headers = init.headers as Record<string, string>
    expect(headers.Authorization).toMatch(/^vapid t=.+, k=.+$/)
    expect(headers['Content-Encoding']).toBe('aes128gcm')
    expect(headers.TTL).toBe('43200')
    expect(headers.Urgency).toBe('normal')
    const sent = init.body as Uint8Array<ArrayBuffer>
    expect(await decrypt(sent, subscriber.pair.privateKey, subscriber.publicRaw, subscriber.auth)).toBe('hi')
  })

  it.each([
    [200, 'ok'],
    [201, 'ok'],
    [202, 'ok'],
    [404, 'gone'],
    [410, 'gone'],
    [429, 'retry'],
    [500, 'retry'],
    [403, 'retry'],
  ] as const)('maps status %i to %s', async (status, expected) => {
    const { subscriber, vapid, fetchImpl } = await setup(status)
    expect(await sendPush(subscriber.subscription, text('x'), vapid, fetchImpl as unknown as typeof fetch, 1_700_000_000)).toBe(expected)
  })

  it('signs the request token once per push service when given a cache (saves CPU), and every time without one', async () => {
    const { subscriber, vapid, fetchImpl } = await setup(201)
    const authorizations = () => fetchImpl.mock.calls.map((call) => ((call as unknown as [string, RequestInit])[1].headers as Record<string, string>).Authorization)
    const cache = new Map<string, string>()
    await sendPush(subscriber.subscription, text('a'), vapid, fetchImpl as unknown as typeof fetch, 1_700_000_000, cache)
    await sendPush(subscriber.subscription, text('b'), vapid, fetchImpl as unknown as typeof fetch, 1_700_000_100, cache)
    const [first, second] = authorizations()
    expect(second).toBe(first)
    await sendPush(subscriber.subscription, text('c'), vapid, fetchImpl as unknown as typeof fetch, 1_700_000_200)
    expect(authorizations()[2]).not.toBe(first)
  })

  it('treats a network failure as retry instead of throwing', async () => {
    const { subscriber, vapid, fetchImpl } = await setup('throws')
    expect(await sendPush(subscriber.subscription, text('x'), vapid, fetchImpl as unknown as typeof fetch, 1_700_000_000)).toBe('retry')
  })
})

describe('isAllowedPushEndpoint', () => {
  it.each([
    'https://web.push.apple.com/send/abc',
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
  ])('accepts %s', (endpoint) => {
    expect(isAllowedPushEndpoint(endpoint)).toBe(true)
  })

  it.each([
    'http://web.push.apple.com/send/abc',
    'https://evil.example/send',
    'https://web.push.apple.com.evil.example/send',
    'https://evilweb.push.apple.com.example/x',
    'https://localhost/send',
    'https://user:pass@web.push.apple.com/send',
    'https://web.push.apple.com:8443/send',
    'https://127.0.0.1/send',
    'not a url',
    '',
  ])('rejects %s', (endpoint) => {
    expect(isAllowedPushEndpoint(endpoint)).toBe(false)
  })
})

describe('assertVapidKeys', () => {
  async function newKeys() {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
    return {
      subject: 'mailto:owner@example.com',
      publicKey: toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
      privateKey: (await crypto.subtle.exportKey('jwk', pair.privateKey)).d as string,
    }
  }

  it('accepts a matching key pair', async () => {
    await expect(assertVapidKeys(await newKeys())).resolves.toBeUndefined()
  })

  it('rejects keys that are not valid text or the wrong size (for example a secret pasted with extra characters)', async () => {
    const keys = await newKeys()
    await expect(assertVapidKeys({ ...keys, privateKey: 'not a key' })).rejects.toThrow()
    await expect(assertVapidKeys({ ...keys, privateKey: `${keys.privateKey}\n` })).rejects.toThrow()
    await expect(assertVapidKeys({ ...keys, publicKey: 'AAAA' })).rejects.toThrow()
    await expect(assertVapidKeys({ ...keys, privateKey: '' })).rejects.toThrow()
  })

  it('rejects a private key that does not belong to the public key', async () => {
    const first = await newKeys()
    const second = await newKeys()
    await expect(assertVapidKeys({ ...first, privateKey: second.privateKey })).rejects.toThrow()
  })

  it('rejects a missing contact address', async () => {
    await expect(assertVapidKeys({ ...(await newKeys()), subject: '' })).rejects.toThrow()
  })
})
