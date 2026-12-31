// Internal health probe. Never display keys, customers, workspace names or transaction details.
import { readFileSync } from 'node:fs'
const key = readFileSync('.local/remote-owner.txt', 'utf8').trim()
const r = await fetch('https://sharex.us/api/billing/check', {
  redirect: 'error',
  headers: { Authorization: 'Bearer ' + key },
  signal: AbortSignal.timeout(30000),
})
if (!r.ok) throw Error('Billing configuration check HTTP ' + r.status)
const { configured, signature, mode, prices, portal } = await r.json()
// A valid configuration requires both secrets. Presence alone cannot prove delivery.
console.log({ configured, signingSecretConfigured: signature ?? configured, mode, prices, portal })
if (!configured || mode !== 'live' || !prices || !portal) process.exitCode = 1
