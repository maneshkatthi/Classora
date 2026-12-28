export function config(env: NodeJS.ProcessEnv) {
  const url = new URL(env.SUPABASE_URL ?? '')
  const port = Number(env.PORT ?? 4000)
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim()
  const secret = env.SUPABASE_SECRET_KEY?.trim()
  const local = ['localhost','127.0.0.1'].includes(url.hostname)
  if ((!local && url.protocol !== 'https:') || !['http:', 'https:'].includes(url.protocol)
      || url.href !== url.origin + '/' || !key || !secret || key === secret
      || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid backend configuration')
  }
  return {url:url.origin, port, key, secret}
}
