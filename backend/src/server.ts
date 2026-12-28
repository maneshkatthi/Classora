import {config} from './config.ts'
import {supabase} from './auth.ts'
import {app} from './app.ts'
import {services} from './classroom.ts'

export function start(env:NodeJS.ProcessEnv) {
  const cfg = config(env)
  return app(supabase(cfg),services(cfg)).listen(cfg.port)
}

if (import.meta.main) {
  try {
    start(process.env).once('listening',()=>console.log('Classora API listening'))
  } catch {
    console.error('Check backend environment configuration.')
    process.exitCode = 1
  }
}
