import { readFileSync } from 'node:fs'

const config = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'))
if (process.env.VERCEL_ENV !== 'production' ||
    process.env.CLASSORA_API_ORIGIN !== new URL(config.rewrites[0].destination).origin) {
  throw new Error('Production deployment requires CLASSORA_API_ORIGIN matching the approved rewrite.')
}
if (process.env.VITE_API_BASE_URL && process.env.VITE_API_BASE_URL !== '/api/v1') {
  throw new Error('Use the same-origin /api/v1 route in Vercel builds.')
}
