import {createHash, randomBytes} from 'node:crypto'
import type {config} from './config.ts'

export type Role = 'ADMIN' | 'CR'
export type User = {id:string, display_name:string, role:Role, is_active:true}
export type Session = {user:User, expires_at:string}
export interface Auth {
  login(email:string, password:string):Promise<(Session & {access_token:string}) | null>
  check(token:string, action:'check'|'logout'|'refresh'):Promise<(Session & {access_token?:string}) | null>
}

const generate = () => randomBytes(32).toString('hex')
const digest = (token:string) => createHash('sha256').update(token).digest('hex')
export class Throttled extends Error {}

export function supabase(cfg:ReturnType<typeof config>, send:typeof fetch = fetch):Auth {
  async function post(path:string, key:string, body:object) {
    const result = await send(cfg.url + path, {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
      headers:{apikey:key, 'Content-Type':'application/json',
        ...(key.startsWith('eyJ') ? {Authorization:'Bearer '+key} : {})},
      body:JSON.stringify(body)
    })
    if (result.status === 429) throw new Throttled()
    if (!result.ok) {
      if (path.startsWith('/auth/') && [400,401,422].includes(result.status)) return null
      throw new Error('Upstream failure')
    }
    return result.json()
  }

  async function session(args:object):Promise<Session|null> {
    const data = await post('/rest/v1/rpc/classora_session', cfg.secret, args)
    if (data === null) return null
    const u = data?.user
    if (!u?.id || !['ADMIN','CR'].includes(u.role) || u.is_active !== true ||
        typeof u.display_name !== 'string' || !Number.isFinite(Date.parse(data.expires_at))) {
      throw new Error('Unexpected session data')
    }
    return {user:{id:u.id,role:u.role,display_name:u.display_name,is_active:true},expires_at:data.expires_at}
  }

  return {
    async login(email,password) {
      const grant = await post('/auth/v1/token?grant_type=password',cfg.key,{email,password})
      if (!grant?.user?.id || !grant.access_token || !Number.isSafeInteger(grant.expires_at)) return null
      // Never forward or persist provider credentials. Only a revocable app session leaves the server.
      const token = generate()
      const s = await session({op:'login', fingerprint:digest(token), account:grant.user.id,
        deadline:new Date(grant.expires_at*1000).toISOString()})
      return s && {...s,access_token:token}
    },
    async check(token,action) {
      const next = action === 'refresh' ? generate() : undefined
      const s = await session({op:action,fingerprint:digest(token),replacement:next && digest(next)})
      return s && (next ? {...s,access_token:next} : s)
    }
  }
}
