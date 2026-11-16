// Backup helpers: turn the data into a file the user can keep, and ask the browser to
// protect the stored data. Safari can erase a website's storage after a while, so a backup file
// is the only real safety net.
import type { AppData } from '../domain/types'

/** The whole app data as readable JSON text. */
export function exportJson(data: AppData): string {
  return JSON.stringify(data, null, 2)
}

/** "studentdash-backup-2026-11-16.json" (local date). */
export function backupFilename(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `studentdash-backup-${now.getFullYear()}-${month}-${day}.json`
}

/** Offers `text` to the user as a downloaded file. */
export function triggerDownload(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

/** Asks the browser not to evict our storage. Resolves false when unsupported or refused; never throws. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
