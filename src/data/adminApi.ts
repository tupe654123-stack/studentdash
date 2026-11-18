// The app's side of the admin API: where the admin key is kept on this device and how requests to /api/admin/* are made.
// The key is typed only on the owner's own devices (Settings > admin access). Nothing here runs for other users.

export const ADMIN_KEY_STORAGE = 'unidash.admin'

type KeyStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** The admin key saved on this device, or undefined. Never throws. */
export function loadAdminKey(storage: KeyStorage = window.localStorage): string | undefined {
  try {
    return storage.getItem(ADMIN_KEY_STORAGE) ?? undefined
  } catch {
    return undefined
  }
}

/** Saves the admin key on this device. Returns false when the browser refuses. */
export function saveAdminKey(key: string, storage: KeyStorage = window.localStorage): boolean {
  try {
    storage.setItem(ADMIN_KEY_STORAGE, key)
    return true
  } catch {
    return false
  }
}

export function clearAdminKey(storage: KeyStorage = window.localStorage): void {
  try {
    storage.removeItem(ADMIN_KEY_STORAGE)
  } catch {
    // Blocked storage: there is nothing saved to forget.
  }
}

export interface AdminResponse<T> {
  ok: boolean
  /** 0 when the server could not be reached. */
  status: number
  data?: T
}

/** One admin request. Never throws: a missing network gives status 0. */
export async function adminRequest<T>(
  key: string,
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: unknown,
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
): Promise<AdminResponse<T>> {
  try {
    const response = await fetchImpl(`/api/admin${path}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    if (!response.ok) return { ok: false, status: response.status }
    return { ok: true, status: response.status, data: (await response.json()) as T }
  } catch {
    return { ok: false, status: 0 }
  }
}

/** Checks a typed key with the server: ok, wrong, or unavailable (not set up, no network, or too many tries). */
export async function verifyAdminKey(key: string, fetchImpl?: typeof fetch): Promise<'ok' | 'wrong' | 'unavailable'> {
  const result = await adminRequest(key, 'GET', '/stats', undefined, fetchImpl)
  if (result.ok) return 'ok'
  return result.status === 401 ? 'wrong' : 'unavailable'
}

export interface AdminStats {
  devices: number
  announcementOptIns: number
  reminders: number
  capacity: number
  feedback: number
  /** Epoch ms of the last run of the minute job, or null if it never reported. */
  cronLastRunAt: number | null
}

export interface AdminDevice {
  ref: string
  timeZone: string
  hour: number
  announcements: boolean
  updatedAt: number
  lastSentDate: string | null
  reminders: number
}

export interface AdminAnnouncement {
  id: number
  title: string
  body: string
  createdAt: number
}

export interface AdminFeedback {
  id: number
  message: string
  sender: string
  createdAt: number
}
