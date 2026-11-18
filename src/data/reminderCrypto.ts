// Encrypts assignment titles ON THE PHONE before they are sent to the reminders server, so the server only ever holds
// unreadable text. The key is created on the device, marked non-extractable (it can be used but never read out or
// exported) and kept in IndexedDB, where both the app and its service worker can reach it.
// If the key is lost (app reinstalled), old ciphertexts cannot be opened: decryptTitle then returns undefined and the
// notification shows a generic line instead of the title.
import { fromBase64Url, toBase64Url } from '../domain/base64url'

const IV_BYTES = 12

/** A new AES-GCM 256-bit key that cannot be exported. */
export function generateTitleKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

/** Encrypts a title; `cipher` and `iv` are base64url text, safe to put in JSON. A fresh random iv is used every time. */
export async function encryptTitle(key: CryptoKey, title: string): Promise<{ cipher: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(title))
  return { cipher: toBase64Url(new Uint8Array(encrypted)), iv: toBase64Url(iv) }
}

/**
 * Opens a title encrypted by encryptTitle. Returns undefined (never throws) when the key is wrong or the data is damaged:
 * that is an expected case (lost key), and callers show a generic text for it.
 */
export async function decryptTitle(key: CryptoKey, cipher: string, iv: string): Promise<string | undefined> {
  try {
    const ivBytes = fromBase64Url(iv)
    if (ivBytes.length !== IV_BYTES) return undefined
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivBytes }, key, fromBase64Url(cipher))
    return new TextDecoder().decode(plain)
  } catch {
    return undefined
  }
}

/** Where the key is kept between visits. The real one is IndexedDB; tests pass a fake. */
export interface KeyStore {
  load(): Promise<CryptoKey | undefined>
  save(key: CryptoKey): Promise<void>
}

const creating = new WeakMap<KeyStore, Promise<CryptoKey>>()

/** The saved key, or a new one saved now. Two calls at the same moment share one key. */
export function getOrCreateKey(store: KeyStore): Promise<CryptoKey> {
  const running = creating.get(store)
  if (running) return running
  const created = (async () => {
    const existing = await store.load()
    if (existing) return existing
    const fresh = await generateTitleKey()
    await store.save(fresh)
    return fresh
  })()
  creating.set(store, created)
  return created
}

const DB_NAME = 'unidash-reminders'
const STORE_NAME = 'keys'
const KEY_ID = 'title-key'

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

function openDatabase(): Promise<IDBDatabase> {
  const request = indexedDB.open(DB_NAME, 1)
  request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME)
  return requestResult(request)
}

/** The key store backed by the browser's IndexedDB (shared by the app and the service worker). */
export function idbKeyStore(): KeyStore {
  return {
    async load() {
      const database = await openDatabase()
      try {
        const found = await requestResult(database.transaction(STORE_NAME).objectStore(STORE_NAME).get(KEY_ID))
        return found instanceof CryptoKey ? found : undefined
      } finally {
        database.close()
      }
    },
    async save(key) {
      const database = await openDatabase()
      try {
        await requestResult(database.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put(key, KEY_ID))
      } finally {
        database.close()
      }
    },
  }
}
