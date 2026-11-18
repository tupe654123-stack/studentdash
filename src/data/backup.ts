// Backup helpers: turn the data into a file the user can keep, and ask the browser to
// protect the stored data. Safari can erase a website's storage after a while, so a backup file
// is the only real safety net.
import type { AppData } from '../domain/types'

/** The whole app data as readable JSON text. */
export function exportJson(data: AppData): string {
  return JSON.stringify(data, null, 2)
}

function datedFilename(kind: string, now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `studentdash-${kind}-${now.getFullYear()}-${month}-${day}.json`
}

/** "studentdash-backup-2026-11-16.json" (local date). */
export function backupFilename(now: Date): string {
  return datedFilename('backup', now)
}

/** "studentdash-calendar-2026-11-16.ics": the schedule, exams and assignments for a calendar app. */
export function calendarFilename(now: Date): string {
  return datedFilename('calendar', now).replace(/\.json$/, '.ics')
}

/** "UniDash - תרגיל 2.ics": the one-task calendar file; the name is what the phone shows when it opens the file. */
export function assignmentFilename(title: string): string {
  const cleaned = title.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim()
  return `UniDash - ${cleaned || 'מטלה'}.ics`
}

/** The file type for a file name: calendar files are text/calendar, everything else here is JSON. */
function mimeType(filename: string): string {
  return filename.endsWith('.ics') ? 'text/calendar' : 'application/json'
}

/** "studentdash-unreadable-2026-11-16.json": the rescue copy of data the app could not read. */
export function unreadableFilename(now: Date): string {
  return datedFilename('unreadable', now)
}

/** How long a download link stays valid: a slow share sheet or file dialog must not lose the file. */
const REVOKE_AFTER_MS = 30_000

/** Offers `text` to the user as a downloaded file. */
export function triggerDownload(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType(filename) }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS)
}

/**
 * Hands the file to the user the best way the phone allows: the share sheet (Save to Files, AirDrop, ...)
 * when it can share files, otherwise a normal download. Closing the share sheet is not an error.
 */
export async function shareOrDownload(filename: string, text: string): Promise<void> {
  const file = new File([text], filename, { type: mimeType(filename) })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }
  triggerDownload(filename, text)
}

/** Asks the browser not to evict our storage. Resolves false when unsupported or refused; never throws. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
