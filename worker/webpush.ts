// Sends a Web Push message (RFC 8030) from the Cloudflare Worker to a phone, using only WebCrypto:
//   - the body is encrypted with RFC 8291 "aes128gcm" so only the phone can read it,
//   - the request is signed with VAPID (RFC 8292) so the push service (Apple, Google, ...) knows it came from us.
import { fromBase64Url, toBase64Url } from '../src/domain/base64url'

/** Biggest message we send. A push service accepts bodies up to 4096 bytes; the header and tag take 103 of them. */
export const MAX_PAYLOAD_BYTES = 3993

const RECORD_SIZE = 4096
const SALT_BYTES = 16
const PUBLIC_KEY_BYTES = 65
const VAPID_LIFETIME_SECONDS = 12 * 60 * 60
const PUSH_TTL_SECONDS = 12 * 60 * 60
const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' } as const
const encoder = new TextEncoder()

/** What the browser gives a page that subscribes to push: where to post, and the keys to encrypt for it (base64url). */
export interface PushSubscriptionInput {
  endpoint: string
  p256dh: string
  auth: string
}

export interface VapidKeys {
  /** A contact for the push service, like "mailto:you@example.com". */
  subject: string
  /** The 65-byte uncompressed P-256 public key, base64url. */
  publicKey: string
  /** The 32-byte private scalar, base64url. */
  privateKey: string
}

async function hkdf(secret: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8))
}

/**
 * The phone's own keys are unusable (damaged or not on the curve). Only THIS error means "forget that phone";
 * any other failure (our own keys, a crypto problem) must never lead to deleting phones.
 */
export class InvalidSubscriptionError extends Error {}

async function readSubscriptionKeys(subscription: PushSubscriptionInput) {
  try {
    const receiverPublic = fromBase64Url(subscription.p256dh)
    if (receiverPublic.length !== PUBLIC_KEY_BYTES || receiverPublic[0] !== 0x04) throw new InvalidSubscriptionError('Invalid subscription public key')
    const authSecret = fromBase64Url(subscription.auth)
    if (authSecret.length !== 16) throw new InvalidSubscriptionError('Invalid subscription auth secret')
    const receiverKey = await crypto.subtle.importKey('raw', receiverPublic, ECDH, false, [])
    return { receiverPublic, authSecret, receiverKey }
  } catch (error) {
    throw error instanceof InvalidSubscriptionError ? error : new InvalidSubscriptionError('Unusable subscription keys')
  }
}

function join(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0))
  let offset = 0
  for (const part of parts) {
    joined.set(part, offset)
    offset += part.length
  }
  return joined
}

/**
 * Encrypts `payload` for the subscription and returns the full HTTP body (header + one encrypted record).
 * `options` exists for tests (a fixed salt and sender key reproduce the RFC's example); production passes nothing.
 */
export async function encryptPayload(
  payload: Uint8Array<ArrayBuffer>,
  subscription: PushSubscriptionInput,
  options: { salt?: Uint8Array<ArrayBuffer>; ephemeral?: CryptoKeyPair } = {},
): Promise<Uint8Array<ArrayBuffer>> {
  if (payload.length > MAX_PAYLOAD_BYTES) throw new RangeError(`Push payload is ${payload.length} bytes; the limit is ${MAX_PAYLOAD_BYTES}`)
  const { receiverPublic, authSecret, receiverKey } = await readSubscriptionKeys(subscription)

  const salt = options.salt ?? crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const sender = options.ephemeral ?? (await crypto.subtle.generateKey(ECDH, true, ['deriveBits']))
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey('raw', sender.publicKey))
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: receiverKey }, sender.privateKey, 256))

  const keyInfo = join(encoder.encode('WebPush: info\0'), receiverPublic, senderPublic)
  const inputKey = await hkdf(shared, authSecret, keyInfo, 32)
  const contentKey = await hkdf(inputKey, salt, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(inputKey, salt, encoder.encode('Content-Encoding: nonce\0'), 12)

  // One record: the payload followed by the 0x02 "last record" delimiter.
  const record = join(payload, Uint8Array.of(2))
  const aesKey = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt'])
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, record))

  const sizeBytes = new Uint8Array(4)
  new DataView(sizeBytes.buffer).setUint32(0, RECORD_SIZE)
  return join(salt, sizeBytes, Uint8Array.of(senderPublic.length), senderPublic, encrypted)
}

/** The value of the Authorization header: a short-lived signed token (JWT, ES256) naming the push service we talk to. */
export async function vapidAuthorization(endpoint: string, subject: string, publicKey: string, privateKey: string, nowSeconds: number): Promise<string> {
  const header = toBase64Url(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = toBase64Url(
    encoder.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: nowSeconds + VAPID_LIFETIME_SECONDS, sub: subject })),
  )
  const publicBytes = fromBase64Url(publicKey)
  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: toBase64Url(publicBytes.slice(1, 33)), y: toBase64Url(publicBytes.slice(33, 65)), d: privateKey },
    ECDSA,
    false,
    ['sign'],
  )
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(`${header}.${claims}`)))
  return `vapid t=${header}.${claims}.${toBase64Url(signature)}, k=${publicKey}`
}

/**
 * Checks OUR push keys before any message is sent: the right sizes, a contact address, and a private key that really belongs to
 * the public key. A wrong secret (for example pasted with a stray character) is then a loud failure of the whole run instead
 * of a quiet failure for every phone. Throws when something is wrong.
 */
export async function assertVapidKeys(vapid: VapidKeys): Promise<void> {
  if (!vapid.subject) throw new Error('The VAPID contact address is missing')
  const publicBytes = fromBase64Url(vapid.publicKey)
  if (publicBytes.length !== PUBLIC_KEY_BYTES || publicBytes[0] !== 0x04) throw new Error('The VAPID public key has the wrong size')
  if (fromBase64Url(vapid.privateKey).length !== 32) throw new Error('The VAPID private key has the wrong size')
  const authorization = await vapidAuthorization('https://web.push.apple.com/', vapid.subject, vapid.publicKey, vapid.privateKey, 0)
  const [head, claims, signature] = (/^vapid t=([^,]+),/.exec(authorization)?.[1] ?? '').split('.')
  const verifyKey = await crypto.subtle.importKey('raw', publicBytes, ECDSA, false, ['verify'])
  const valid = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifyKey, fromBase64Url(signature), encoder.encode(`${head}.${claims}`))
  if (!valid) throw new Error('The VAPID private key does not match the public key')
}

/** ok = accepted; gone = the phone unsubscribed (stop sending to it); retry = try again later. */
export type PushResult = 'ok' | 'gone' | 'retry'

/** Encrypts and posts one message. A network failure or an unexpected answer is reported as 'retry', never thrown. */
export async function sendPush(
  subscription: PushSubscriptionInput,
  payload: Uint8Array<ArrayBuffer>,
  vapid: VapidKeys,
  fetchImpl: typeof fetch,
  nowSeconds: number,
  authorizationCache?: Map<string, string>,
): Promise<PushResult> {
  const body = await encryptPayload(payload, subscription)
  // The signed token depends only on the push service (for example web.push.apple.com), so one run can reuse it for every phone.
  const origin = new URL(subscription.endpoint).origin
  let authorization = authorizationCache?.get(origin)
  if (authorization === undefined) {
    authorization = await vapidAuthorization(subscription.endpoint, vapid.subject, vapid.publicKey, vapid.privateKey, nowSeconds)
    authorizationCache?.set(origin, authorization)
  }
  let response: Response
  try {
    response = await fetchImpl(subscription.endpoint, {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(PUSH_TTL_SECONDS),
        Urgency: 'normal',
      },
      body,
    })
  } catch {
    return 'retry'
  }
  if (response.status >= 200 && response.status < 300) return 'ok'
  if (response.status === 404 || response.status === 410) return 'gone'
  return 'retry'
}

const ALLOWED_HOSTS = new Set(['web.push.apple.com', 'fcm.googleapis.com', 'updates.push.services.mozilla.com'])
const ALLOWED_SUFFIXES = ['.push.apple.com', '.notify.windows.com']

/**
 * Only real push services may be posted to. Without this, anyone could register an address like an internal service
 * or someone else's website and make our server send requests there.
 */
export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.port !== '') return false
  const host = url.hostname.toLowerCase()
  return ALLOWED_HOSTS.has(host) || ALLOWED_SUFFIXES.some((suffix) => host.endsWith(suffix))
}
