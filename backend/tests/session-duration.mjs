// Run alongside duration.mjs in its private CLI project. No changes to timestamps.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import {supabase} from '../src/auth.ts'

assert.equal(process.env.CLASSORA_DURATION,'disposable')
assert.match(process.env.DOCKER_HOST||'',/^unix:\/\/\/var\/tmp\/classora-duration-\d+\/verify\.sock$/)
assert.ok(!process.env.DOCKER_CONTEXT)
const run=promisify(execFile)
const sql=async query=>(await run('docker',['exec','supabase_db_classora-local','psql','-XAtq','-v','ON_ERROR_STOP=1','-U','postgres','-c',query])).stdout.trim()
const url='http://127.0.0.1:54321'
const env=JSON.parse((await run('supabase',['status','-o','json'])).stdout)
assert.equal(env.API_URL,url)
assert.equal((await run('docker',['port','supabase_kong_classora-local','8000'])).stdout.trim(),'127.0.0.1:54321')
const repeat=process.env.CLASSORA_REPEAT==='wall-time'
assert.equal(await sql('select count(*) from auth.users'),repeat?'3':'0')
assert.equal(await sql("select count(*) from classora.subjects where name='Timing'"),'1')
const auth=supabase({url,key:env.PUBLISHABLE_KEY,secret:env.SECRET_KEY})
async function create(role){
  const email=randomUUID()+'@example.com',password=randomUUID()
  const res=await fetch(url+'/auth/v1/admin/users',{method:'POST',redirect:'error',
    headers:{apikey:env.SECRET_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({email,password,email_confirm:true})})
  assert.ok(res.ok)
  const {id}=await res.json()
  assert.match(id,/^[a-f0-9-]{36}$/)
  await sql("insert into classora.management_users(id,role,display_name) values('"+id+"','"+role+"','Duration')")
  return (await auth.login(email,password)).access_token
}
const admin=await create('ADMIN'),idle=await create('CR'),active=await create('CR')
const start=Date.now()
for(const minute of (repeat?[0,15,29,31,45,59,61,75,90]:[0,15,29,31,45,59,61,80,100,120])){
  const target=start+minute*60000
  while(Date.now()<target)await sleep(Math.min(15000,target-Date.now()))
  const elapsed=(Date.now()-start)/60000
  assert.ok(elapsed>=minute&&elapsed-minute<1,'Timer outside the intended minute')
  assert.equal((await auth.check(active,'check'))?.user.role,'CR')
  if(minute<=61)assert.equal(Boolean(await auth.check(admin,'check')),minute<60)
  if(minute===31)assert.equal(await auth.check(idle,'check'),null)
  console.log(new Date().toISOString(),'PASS at minute',minute)
}
