// Opt-in destructive fixtures. Run from an empty, unlinked CLI project on a private daemon.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {request} from 'node:http'
import {setTimeout as sleep} from 'node:timers/promises'
import {app} from '../src/app.ts'
import {services} from '../src/classroom.ts'
import {supabase} from '../src/auth.ts'

const run=promisify(execFile)
const log=(...args)=>console.log(new Date().toISOString(),...args)
const url='http://127.0.0.1:54321'
const db='supabase_db_classora-local'
const sql=async statement=>(await run('docker',['exec',db,'psql','-XAtq','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres','-c',statement])).stdout.trim()
assert.equal(process.env.CLASSORA_DURATION,'disposable')
assert.match(process.env.DOCKER_HOST||'',/^unix:\/\/\/var\/tmp\/classora-duration-\d+\/verify\.sock$/)
assert.ok(!process.env.DOCKER_CONTEXT)
for(const [name,port,host] of [['kong',8000,54321],['db',5432,54322]]){
  const binding=await run('docker',['port','supabase_'+name+'_classora-local',String(port)])
  assert.equal(binding.stdout.trim(),'127.0.0.1:'+host)
}
const env=JSON.parse((await run('supabase',['status','-o','json'])).stdout)
assert.equal(env.API_URL,url)
const cfg={url,key:env.PUBLISHABLE_KEY,secret:env.SECRET_KEY}
assert.ok(cfg.key&&cfg.secret)
assert.equal(await sql('select (select count(*) from auth.users)+(select count(*) from storage.objects)+(select count(*) from classora.students)+(select count(*) from classora.subjects)'),'0')
const sid=randomUUID()
await sql("insert into classora.subjects(id,name) values('"+sid+"','Timing'); insert into classora.students(roll_number) select 'R'||n from generate_series(1,8) n")
const students=JSON.parse(await sql('select json_object_agg(roll_number,id) from classora.students'))
let verified=0
const svc=services(cfg,async(input,init)=>{
  const response=await fetch(input,init)
  if(String(input).includes('/object/authenticated/')&&response.ok) verified+=Number(response.headers.get('content-length'))
  return response
})
const server=app(supabase(cfg),svc).listen(0,'127.0.0.1')
await once(server,'listening')
const endpoint='http://127.0.0.1:'+server.address().port+'/api/v1/uploads/sessions'
async function post(path,body,key=randomUUID(),secret='',status=200){
  const res=await fetch(endpoint+path,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key,'X-Upload-Session-Secret':secret},body:JSON.stringify(body)})
  const result=await res.json()
  assert.equal(res.status,status,result.error?.code)
  return result.data
}
const tiny=Buffer.from('%PDF-1.7\nfixture\n%%EOF')
const reserve=(roll,key,size=tiny.length,previous=null,status=200)=>post('',{purpose:'PRESENTATION',student_id:students[roll],subject_id:sid,roll_number:roll,original_filename:'class.pdf',expected_size_bytes:size,expected_version_id:previous},key,'',status)
const finish=(f,status=200)=>post('/'+f.upload_session_id+'/complete',{},undefined,f.session_secret,status)
const headers=f=>({'Tus-Resumable':'1.0.0','x-signature':f.tus.token})
async function start(f,size=tiny.length){
  const {tus}=f
  assert.equal(tus.endpoint,url+'/storage/v1/upload/resumable/sign')
  const meta={bucketName:tus.bucket,objectName:tus.object_key,contentType:'application/pdf'}
  const r=await fetch(tus.endpoint,{method:'POST',redirect:'error',headers:{...headers(f),'x-upsert':'false','Upload-Length':String(size),'Upload-Metadata':Object.entries(meta).map(([k,v])=>k+' '+btoa(v)).join(',')}})
  if(r.status!==201)return r.status
  const loc=new URL(r.headers.get('location'),url)
  assert.equal(loc.origin,url)
  return loc
}
const patchHeaders=(f,offset)=>({...headers(f),'Upload-Offset':String(offset),'Content-Type':'application/offset+octet-stream'})
async function patch(f,loc,body=tiny,offset=0){
  assert.ok(loc instanceof URL,'TUS creation failed')
  const r=await fetch(loc,{method:'PATCH',headers:patchHeaders(f,offset),body,redirect:'error'})
  assert.equal(r.status,204)
  assert.equal(Number(r.headers.get('upload-offset')),offset+body.length)
}
const waitUntil=async time=>{while(Date.now()<time)await sleep(Math.min(30000,time-Date.now()))}
const expiry=f=>JSON.parse(Buffer.from(f.tus.token.split('.')[1],'base64url')).exp*1000
const count=async()=>sql("select count(*)||' objects, '||coalesce(sum((metadata->>'size')::bigint),0)||' bytes' from storage.objects")
const timed=async()=>{
  const key=randomUUID()
  const original=await reserve('R1',key)
  const control=await reserve('R2')
  const end=Date.parse(original.session_expires_at)
  assert.ok(Math.abs(end-Date.now()-7200000)<30000)
  log('START reservation deadline',new Date(end).toISOString(),'grant deadline',new Date(expiry(control)).toISOString())
  await waitUntil(end-60000)
  const retry=await reserve('R1',key)
  assert.equal(retry.upload_session_id,original.upload_session_id)
  assert.equal(retry.session_expires_at,original.session_expires_at)
  assert.ok(retry.tus.token===original.tus.token,'Retry minted another Storage grant')
  log('Retry grant deadline',new Date(expiry(retry)).toISOString())
  const before=await start(control)
  assert.ok(before instanceof URL)
  log('Original grant accepted before expiry')
  await waitUntil(Math.max(end,expiry(control),Date.parse(control.session_expires_at))+10000)
  const denied=await start(control)
  log('Expired grant POST status',typeof denied==='number'?denied:201)
  assert.ok([400,401,403].includes(denied))
  await finish(original,409)
  await reserve('R1',key,tiny.length,null,409)
  log('Expired reservation refused completion and retry')
  await waitUntil(end+610000)
  await services(cfg).sweep()
  const state=()=>sql("select status from classora.files where id='"+original.upload_session_id+"'")
  log('After cleanup',await state(),await count())
  const late=await start(retry)
  if(late instanceof URL){
    await patch(retry,late)
    await finish(retry,409)
    await services(cfg).sweep()
    const left=await sql("select count(*) from storage.objects where name='"+retry.tus.object_key+"'")
    log('Late upload after second sweep',await state(),await count(),'orphan count',left)
    assert.equal(left,'0','Late grant left an untracked object')
  }else assert.ok([400,401,403].includes(late))
  assert.equal(await state(),'removed')
  assert.equal(await sql("select count(*) from storage.objects where name='"+retry.tus.object_key+"'"),'0')
  log('PASS expiry and cleanup')
}
const transfer=async()=>{
  const chunk=6291456
  const bytes=Buffer.concat([Buffer.from('%PDF-1.7\n'),Buffer.alloc(chunk+300000,32),Buffer.from('\n%%EOF')])
  const f=await reserve('R3',undefined,bytes.length)
  const loc=await start(f,bytes.length)
  await patch(f,loc,bytes.subarray(0,chunk))
  await new Promise((resolve,reject)=>{
    const req=request(loc,{method:'PATCH',headers:{...patchHeaders(f,chunk),'Content-Length':bytes.length-chunk}})
    req.on('error',e=>{if(e.code!=='ECONNRESET')reject(e)})
    req.write(bytes.subarray(chunk,chunk+65536),()=>setTimeout(()=>{req.destroy();resolve()},200))
  })
  await sleep(2000)
  const head=await fetch(loc,{method:'HEAD',headers:headers(f),redirect:'error'})
  assert.ok(head.ok&&head.headers.has('upload-offset'))
  const offset=Number(head.headers.get('upload-offset'))
  log('Aborted PATCH, recovered offset',offset,await count())
  assert.ok(offset>=chunk&&offset<bytes.length)
  await patch(f,loc,bytes.subarray(offset),offset)
  const {version_id}=await finish(f)
  const signed=await svc.sign(version_id)
  const download=await fetch(signed,{redirect:'error'})
  assert.ok(download.ok)
  assert.equal(Buffer.compare(bytes,Buffer.from(await download.arrayBuffer())),0)
  log('PASS resumed original matches',bytes.length)
  const next=await reserve('R3',undefined,tiny.length,version_id)
  await patch(next,await start(next))
  await finish(next)
  const bad=await reserve('R4')
  await patch(bad,await start(bad),Buffer.alloc(tiny.length))
  await finish(bad,400)
  await post('/'+bad.upload_session_id+'/cancel',{},undefined,bad.session_secret)
  log('Active, previous and cancelled',await count(),'verification response bytes',verified)
  assert.equal(verified,bytes.length+2*tiny.length)
  const totals=async()=>Number(await sql("select sum(file_size_bytes) from classora.files where status<>'removed'"))
  const used=await totals()
  const placeholder=randomUUID()
  await sql("insert into classora.cleanup values ('"+placeholder+"',now()+interval '1 day',"+(900000000-used-tiny.length)+")")
  await reserve('R5')
  await reserve('R6',undefined,1,null,409)
  await sql("delete from classora.cleanup where id='"+placeholder+"'")
  await reserve('R6')
  log('PASS simulated quota boundary and recovery')
  const grant=JSON.parse(Buffer.from(new URL(signed).searchParams.get('token').split('.')[1],'base64url'))
  await waitUntil(grant.exp*1000+15000)
  const expired=await fetch(signed,{redirect:'error'})
  log('Ten-minute signed read after expiry',expired.status)
  assert.ok([400,401,403].includes(expired.status))
}
try{
  const results=await Promise.allSettled([timed(),transfer().catch(e=>{log('Transfer error',e.message);throw e})])
  for(const r of results)if(r.status==='rejected'){log('FAIL',r.reason.message);process.exitCode=1}
}finally{server.close()}
