/// <reference lib="webworker" />
// The app's service worker (built by vite-plugin-pwa in "injectManifest" mode). It does two jobs:
//   1. keeps the whole app in the phone's cache so it opens with no network (same as before),
//   2. receives the daily reminder push from the server, opens the encrypted titles with the key kept on this phone,
//      and shows the notification.
// The wording logic lives in data/pushHandler.ts (tested); this file only wires the browser events.
import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { describePush } from './data/pushHandler'
import { parsePushMessage } from './domain/reminders'
import { idbKeyStore } from './data/reminderCrypto'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | PrecacheEntry)[] }

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

// A new version of the app takes over as soon as it is downloaded (registerType: 'autoUpdate').
void self.skipWaiting()
clientsClaim()

/** The encryption key of this phone, or undefined when it is missing (then the notification still shows, without titles). */
async function loadKey(): Promise<CryptoKey | undefined> {
  try {
    return await idbKeyStore().load()
  } catch {
    return undefined
  }
}

async function showReminder(event: PushEvent): Promise<void> {
  let data: unknown
  try {
    data = event.data?.json()
  } catch {
    data = undefined // not JSON: describePush answers with a generic message
  }
  const { title, body } = await describePush(data, await loadKey(), Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone)
  // iOS requires that every push shows a notification, so this always runs. One tag: today's notification replaces yesterday's.
  // One tag per kind: today's reminder replaces yesterday's, but an announcement never replaces a reminder.
  // Each "new assignments" message stays: it names assignments the next one does not repeat.
  const kind = parsePushMessage(data)?.kind ?? 'reminders'
  const tag = kind === 'newAssignments' ? `unidash-${kind}-${Date.now()}` : `unidash-${kind}`
  await self.registration.showNotification(title, { body, icon: 'icon-192.png', tag, dir: 'rtl', lang: 'he' })
}

self.addEventListener('push', (event) => {
  event.waitUntil(showReminder(event))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = `${self.registration.scope}#/tasks`
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows[0]
      if (open) {
        await open.focus()
        // navigate() is refused for windows this worker does not control; focusing them is enough then.
        if ('navigate' in open) await open.navigate(target).catch(() => undefined)
      } else {
        await self.clients.openWindow(target)
      }
    })(),
  )
})
