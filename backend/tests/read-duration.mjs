// Probe only the synthetic object in the private duration test.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {setTimeout as sleep} from 'node:timers/promises'
import {services} from '../src/classroom.ts'

const run=promisify(execFile)
assert.equal(process.env.CLASSORA_DURATION,'disposable')
assert.match(process.env.DOCKER_HOST||'',/^unix:\/\/\/var\/tmp\/classora-duration-\d+\/verify\.sock$/)
assert.ok(!process.env.DOCKER_CONTEXT)
const url='http://127.0.0.1:54321'
const env=JSON.parse((await run('supabase',['status','-o','json'])).stdout)
assert.equal(env.API_URL,url)
const svc=services({url,key:env.PUBLISHABLE_KEY,secret:env.SECRET_KEY})
const id=(await run('docker',['exec','supabase_db_classora-local','psql','-U','postgres','-XAtq','-c',
  "select f.id from classora.files f join classora.subjects s on s.id=f.subject_id where s.name='Timing' and f.status='active'"])).stdout.trim()
const signed=new URL(await svc.sign(id))
assert.equal(signed.origin,url)
const {iat,exp}=JSON.parse(Buffer.from(signed.searchParams.get('token').split('.')[1],'base64url'))
console.log('Grant seconds',exp-iat,'expires',new Date(exp*1000).toISOString())
for(const delta of [-600,-10,2,15,35,65,125,305,605]){
  const target=(exp+delta)*1000
  while(Date.now()<target)await sleep(Math.min(15000,target-Date.now()))
  const res=await fetch(signed,{redirect:'error',cache:'no-store'})
  await res.body?.cancel()
  console.log('Seconds from expiry',Math.floor(Date.now()/1000)-exp,'status',res.status,'cache',res.headers.get('cache-control'))
  if(!res.ok){
    assert.ok([400,401,403].includes(res.status)&&delta>0)
    break
  }
  assert.ok(delta<605,'Still readable after ten extra minutes')
}
