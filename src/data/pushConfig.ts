// The PUBLIC half of the reminders server's push key (it is meant to be public; the private half is a secret on the server).
// It is empty until the server side has been set up (see "Release steps" in docs/ARCHITECTURE.md); while it is empty the
// settings screen says reminders are not available yet. Paste the value printed by `node scripts/generate-vapid.mjs` here.
export const VAPID_PUBLIC_KEY = 'BPiEn-3Q_T0n9gwPVwuGP3lpPKF8DAvEoHdM6_C0SgKXMOGF-aaiBPl6EZg8ZCgA2YrxeXjqWkJbHI6StcK6gv4'
