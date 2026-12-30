// Turns a push message from the reminders server into the text of the notification. Runs inside the service worker
// (which has no screen), so it is plain functions with no React. The titles arrive encrypted; the key lives on this device.
import { digestText, newAssignmentsText, parsePushMessage } from '../domain/reminders'
import { decryptTitle } from './reminderCrypto'

/** Shown when the message is not in our format (it should never happen, but a notification must always be shown on iOS). */
const GENERIC = { title: 'UniDash', body: 'יש לך הגשות בקרוב' }

/**
 * The notification text for a push message's data. A title that cannot be opened (no key, damaged data) is shown as just
 * "הגשה" with its due time; data that is not ours gives a generic message. Never throws.
 */
export async function describePush(
  data: unknown,
  key: CryptoKey | undefined,
  nowMs: number,
  timeZone: string,
): Promise<{ title: string; body: string }> {
  const message = parsePushMessage(data)
  if (!message) return GENERIC
  if (message.kind === 'announcement') return { title: message.title, body: message.body }
  if (message.kind === 'test') return { title: 'התראת ניסיון', body: 'ההתראות עובדות במכשיר הזה' }
  if (message.kind === 'newAssignments') return newAssignmentsText(message.items, message.hidden)
  const { payload } = message
  const entries = await Promise.all(
    payload.items.map(async (item) => ({
      dueUtc: item.d,
      title: key ? await decryptTitle(key, item.c, item.i) : undefined,
    })),
  )
  return digestText(entries, payload.hidden, nowMs, timeZone)
}
