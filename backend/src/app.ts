import express, {type RequestHandler, type Response, type ErrorRequestHandler} from 'express'
import {randomUUID} from 'node:crypto'
import {type Auth, type Role, Throttled} from './auth.ts'
import {Problem, type Services} from './classroom.ts'
import {classroom} from './routes.ts'
import {health} from './health.js'

function reply(res:Response, status:number, data:object) {
  const timestamp = new Date(Date.now()+19800000).toISOString().replace('Z','+05:30')
  res.status(status).json({success:status<400, [status<400?'data':'error']:data,
    meta:{request_id:randomUUID(),timestamp_ist:timestamp}})
}
function fail(res:Response,status:number,code:string) {
  reply(res,status,{code,message:code.toLowerCase().replaceAll('_',' ')})
}
function bearer(header?:string) {
  return /^Bearer ([a-f0-9]{64})$/i.exec(header ?? '')?.[1]
}
export function authorize(auth:Auth, required?:Role):RequestHandler {
  return async (req,res,next) => {
    const token = bearer(req.get('Authorization'))
    const session = token && await auth.check(token,'check')
    if (!session) return fail(res,401,'UNAUTHORIZED')
    if (required && session.user.role !== required) return fail(res,403,'FORBIDDEN')
    res.locals.user = session.user
    next()
  }
}

export function app(auth:Auth, services?:Services) {
  const api = express()
  api.disable('x-powered-by')
  api.use((_req,res,next)=>{
    res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
    next()
  })
  const router = express.Router()
  api.use('/api/v1',router)
  router.get('/health',health(reply))
  // Local burst protection supplements provider limits. Never trust arbitrary forwarded IPs.
  const attempts = new Map<string,number>()
  let reset = Date.now()+60000
  router.post('/auth/login',(req,res,next)=>{
    if (Date.now()>=reset) { attempts.clear(); reset=Date.now()+60000 }
    const ip = req.ip ?? 'unknown'
    const count = attempts.get(ip) ?? 0
    if (count>=10 || (!count && attempts.size>=4096)) return fail(res,429,'TOO_MANY_REQUESTS')
    attempts.set(ip,count+1)
    next()
  },express.json({limit:'8kb',inflate:false}),async(req,res)=>{
    const {email,password} = req.body ?? {}
    if (typeof email !== 'string' || email.length>254 || !/^[^@\s]+@[^@\s]+$/.test(email.trim())
        || typeof password !== 'string' || !password || password.length>1024)
      return fail(res,400,'INVALID_INPUT')
    const login = await auth.login(email.trim(),password)
    if (!login) return fail(res,401,'INVALID_CREDENTIALS')
    reply(res,200,login)
  })
  router.get('/auth/me',authorize(auth),(_req,res)=>reply(res,200,{user:res.locals.user}))
  for (const action of ['logout','refresh'] as const) {
    router.post('/auth/'+action,async(req,res)=>{
      const token = bearer(req.get('Authorization'))
      const s = token && await auth.check(token,action)
      if (!s) return fail(res,401,'UNAUTHORIZED')
      reply(res,200,action==='logout'?{logged_out:true}:s)
    })
  }
  // Subsequent phases mount handlers after these exclusive guards.
  router.use('/admin',authorize(auth,'ADMIN'))
  router.use(['/management','/cr'],authorize(auth,'CR'))
  if(services) router.use(classroom(services,authorize(auth,'CR'),reply))
  api.use((_req,res)=>fail(res,404,'NOT_FOUND'))
  const errors:ErrorRequestHandler = (err,_req,res,_next)=>{
    if(err instanceof Problem) return fail(res,err.status,err.message)
    if(err instanceof Throttled) return fail(res,429,'TOO_MANY_REQUESTS')
    if(err.type==='entity.too.large') return fail(res,413,'BODY_TOO_LARGE')
    if(err.type==='entity.parse.failed') return fail(res,400,'INVALID_JSON')
    if(err.status===415) return fail(res,415,'UNSUPPORTED_ENCODING')
    fail(res,503,'SERVICE_UNAVAILABLE')
  }
  api.use(errors)
  return api
}
