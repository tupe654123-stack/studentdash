// Prints a new VAPID key pair for the reminders server. Run once:   node scripts/generate-vapid.mjs
// Nothing is written to disk.
//   PUBLIC key  -> goes in src/data/pushConfig.ts and in wrangler.jsonc ("VAPID_PUBLIC_KEY"). It is meant to be public.
//   PRIVATE key -> a SECRET. Paste it only into:   npx wrangler secret put VAPID_PRIVATE_KEY
//                  Never into a chat, a file in the project or git.
import { webcrypto as crypto } from 'node:crypto'

const toBase64Url = (bytes) => Buffer.from(bytes).toString('base64url')

const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const publicKey = toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
const privateKey = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d

console.log('PUBLIC key (safe to put in the project):')
console.log(publicKey)
console.log('')
console.log('PRIVATE key (secret! paste it only into "npx wrangler secret put VAPID_PRIVATE_KEY"):')
console.log(privateKey)
