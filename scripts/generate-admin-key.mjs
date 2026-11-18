// Creates the admin key for UniDash. Run it once, on your own computer:   node scripts/generate-admin-key.mjs
// Nothing is written to disk.
//   ADMIN KEY   -> the password you type in the app (Settings > admin access). Keep it in your password manager. It is NEVER
//                  sent anywhere except to your own server when you use the admin screen, and never shared in chat.
//   ADMIN HASH  -> a one-way fingerprint of the key. This is what the server stores, so the server never knows the key itself.
//                  Save it with:   npx wrangler secret put ADMIN_KEY_HASH      (paste the hash when asked)
import { createHash, randomBytes } from 'node:crypto'

const key = `uda_${randomBytes(32).toString('base64url')}`
const hash = createHash('sha256').update(key, 'utf8').digest('hex')

console.log('ADMIN KEY (secret: save it in your password manager, do not share it):')
console.log(key)
console.log('')
console.log('ADMIN HASH (give this to the server with: npx wrangler secret put ADMIN_KEY_HASH):')
console.log(hash)
