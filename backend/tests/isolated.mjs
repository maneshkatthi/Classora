import {makePdf} from '../../student-portal/tests/pdf-fixture.mjs'
// Opt-in. Only run against a disposable, freshly initialized CLI project.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {app} from '../src/app.ts'
import {supabase} from '../src/auth.ts'
import {services} from '../src/classroom.ts'

const run=promisify(execFile)
const url='http://127.0.0.1:54321'
const db='supabase_db_classora-local'
async function sql(statement){
  const result=await run('docker',['exec',db,'psql','-XAtq','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres','-c',statement])
  return result.stdout.trim()
}

test('disposable Supabase only',{timeout:150000},async t=>{
  assert.equal(process.env.CLASSORA_DISPOSABLE,'yes')
  assert.ok(!process.env.DOCKER_CONTEXT)
  assert.match(process.env.DOCKER_HOST||'',/^unix:\/\//)
  assert.equal(await sql('select count(*) from auth.users'),'0')
  assert.equal(await sql('select count(*) from storage.objects'),'0')
  assert.equal(await sql('select count(*) from supabase_migrations.schema_migrations'),'4')
  const env=JSON.parse((await run('supabase',['status','-o','json'])).stdout)
  assert.equal(env.API_URL,url)
  const key=env.ANON_KEY,secret=env.SERVICE_ROLE_KEY
  assert.ok(key&&secret)
  const config={url,key:env.PUBLISHABLE_KEY,secret:env.SECRET_KEY}
  assert.ok(config.key&&config.secret)
  const storage=services(config)
  let providerExpiry
  const observedAuth=supabase(config,async(input,init)=>{
    const response=await fetch(input,init)
    if(String(input).includes('/auth/v1/token?grant_type=password') && response.ok)
      providerExpiry=(await response.clone().json()).expires_at
    return response
  })
  const server=app(observedAuth,storage).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port+'/api/v1'
  async function request(path,method,body,headers={},status=200,origin=url){
    const res=await fetch(origin+path,{method,redirect:'error',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
    const data=await res.json().catch(()=>null)
    assert.ok([status].flat().includes(res.status),method+' '+path+' '+res.status+' '+(data?.error?.code||data?.code||data?.msg||''))
    return data
  }
  const provider=(token=secret)=>({apikey:token===secret?secret:key,Authorization:'Bearer '+token})
  const api=async(path,token,body,status=200,method=body?'POST':'GET',extra={})=>
    (await request(path,method,body,{'Idempotency-Key':randomUUID(),...(token?{Authorization:'Bearer '+token}:{}),...extra},status,base))?.data
  const create=async()=>{
    const credentials={email:randomUUID()+'@example.com',password:randomUUID()}
    const {id}=await request('/auth/v1/admin/users','POST',{...credentials,email_confirm:true},provider())
    assert.match(id,/^[a-f0-9-]{36}$/)
    return {id,credentials}
  }
  const a=await create(),c=await create(),u=await create()
  const login=async(user,status)=> (await api('/auth/login',null,user.credentials,status))?.access_token
  await sql("select classora.bootstrap_admin('"+a.id+"','First')")
  await assert.rejects(sql("select classora.bootstrap_admin('"+c.id+"','Other')"),/ALREADY_PROVISIONED/)
  if(process.env.CLASSORA_CHROME==='yes') await t.test('browser portals',async t=>{
    const {portalFlow}=await import('./portal-flow.mjs')
    await sql("insert into classora.students(roll_number) values ('EC105'),('EC205'),('EC050'); insert into classora.subjects(name) values('DLD')")
    await portalFlow(t,app(supabase(config),services(config)),c.id,{admin:a.credentials,cr:c.credentials})
  })
  const admin=await login(a)
  assert.ok(Number.isSafeInteger(providerExpiry))
  assert.equal(await sql(`select expires_at>touched and expires_at=least(to_timestamp(${providerExpiry}),touched+interval '1 hour')
    from classora.sessions where account_id='${a.id}'`),'t')
  await api('/admin/crs',admin,{id:c.id})
  let cr=await login(c)
  await t.test('Auth, exposed schemas, RPC and role separation',async()=>{
    await login(u,401)
    const columns=await sql("select count(*) from information_schema.table_privileges where table_schema='classora' and grantee in ('anon','authenticated','PUBLIC')")
    assert.equal(columns,'0')
    await api('/management/students',admin,undefined,403)
    await api('/admin/users?purpose=assign-cr',cr,undefined,403)
    const grant=await request('/auth/v1/token?grant_type=password','POST',u.credentials,provider(key))
    for(const token of [key,grant.access_token]){
      const h=provider(token)
      for(const [name,args] of [['session',{op:'check',fingerprint:'a'.repeat(64)}],['classroom',{op:'students',p:{}}]])
        await request('/rest/v1/rpc/classora_'+name,'POST',args,h,[401,403,404])
      await request('/rest/v1/sessions','GET',undefined,{...h,'Accept-Profile':'classora'},406)
    }
    assert.equal(await sql("select public from storage.buckets where id='classora-private'"),'f')
    assert.deepEqual((await sql("select role from classora.management_users order by role")).split('\n'),['ADMIN','CR'])
  })
  await t.test('session deadlines, rotation, expiry, ban, logout and revocation',async()=>{
    const next=(await api('/auth/refresh',cr,{})).access_token
    await api('/auth/me',cr,undefined,401)
    cr=next
    assert.equal(await sql("select bool_and(expires_at-now() between interval '479 minutes' and interval '8 hours') from classora.sessions where account_id='"+c.id+"'"),'t')
    const alter=async change=>sql("update classora.sessions set "+change+" where account_id='"+c.id+"'")
    await alter("touched=now()-interval '29 minutes'")
    await api('/auth/me',cr)
    await alter("touched=now()-interval '30 minutes'")
    await api('/auth/me',cr,undefined,401)
    cr=await login(c)
    await alter("expires_at=now()")
    await api('/auth/me',cr,undefined,401)
    cr=await login(c)
    await request('/auth/v1/admin/users/'+c.id,'PUT',{ban_duration:'1h'},provider())
    await api('/auth/me',cr,undefined,401)
    await request('/auth/v1/admin/users/'+c.id,'PUT',{ban_duration:'none'},provider())
    cr=await login(c)
    await api('/auth/logout',cr,{})
    await api('/auth/me',cr,undefined,401)
    cr=await login(c)
    await api('/admin/crs/'+c.id,admin,{},200,'DELETE')
    await api('/auth/me',cr,undefined,401)
    await api('/admin/crs',admin,{id:c.id})
    cr=await login(c)
  })
  const sid=(await api('/management/subjects',cr,{name:'Test'})).subject.id
  const uid=(await api('/management/students',cr,{roll_number:'001'})).student.id
  const second=await supabase(config).login(c.credentials.email,c.credentials.password)
  const peer=second.access_token
  await t.test('two CR sessions, roster conflicts, draft publication, seminar undo',async()=>{
    const prefix='/management/subjects/'+sid
    const roster='/management/students'
    await api(roster+'/import/commit',cr,{roll_numbers:['002','001']},409)
    await api(roster+'/import/commit',peer,{roll_numbers:['002']})
    const dashboard='/students/'+uid+'/dashboard'
    const topic=async()=> (await api(dashboard)).rows.find(r=>r.subject.id===sid).topic
    const payload={revision:0,draft:{[uid]:'Circuits'}}
    await api(prefix+'/topics',cr,payload,200,'PUT')
    await api(prefix+'/topics',peer,payload,409,'PUT')
    assert.equal(await topic(),null)
    await api(prefix+'/topics/publish',peer,{revision:1})
    assert.equal(await topic(),'Circuits')
    const route=prefix+'/students/'+uid+'/seminar'
    const change=await api(route,cr,{state:'postponed',revision:0},200,'PATCH')
    await api(route,peer,{state:'completed',revision:0},409,'PATCH')
    const undo='/management/seminar-changes/'+change.change_id+'/undo'
    await api(undo,cr,{})
    await api(undo,peer,{},409)
    await api(roster+'/'+uid,cr,{roll_number:'NEW01'},200,'PATCH')
    assert.equal((await api('/public/students')).students.find(row=>row.id===uid).roll_number,'NEW01')
    await api(roster+'/'+uid,peer,{roll_number:'001'},200,'PATCH')
    await api(roster+'/'+uid,cr,{is_active:false},200,'PATCH')
    await api(dashboard,null,undefined,409)
    await api(roster+'/'+uid,peer,{is_active:true},200,'PATCH')
  })
  const upload='/uploads/sessions'
  const chunk=6*1024*1024
  const pdf=Buffer.concat([Buffer.from('%PDF-1.7\n'),Buffer.alloc(chunk,32),Buffer.from('\n%%EOF')])
  const reserve=(expected_version_id=null,bytes=pdf,key=randomUUID())=>api(upload,null,{purpose:'PRESENTATION',student_id:uid,subject_id:sid,roll_number:'001',original_filename:'demo.pdf',expected_size_bytes:bytes.length,expected_version_id},200,'POST',{'Idempotency-Key':key})
  const finish=async(f,status=200)=>api(upload+'/'+f.upload_session_id+'/complete',null,{},status,'POST',{'X-Upload-Session-Secret':f.session_secret})
  async function transfer({tus},bytes,wrong=false){
    assert.equal(tus.endpoint,url+'/storage/v1/upload/resumable/sign')
    const h={'Tus-Resumable':'1.0.0','x-signature':tus.token}
    const meta={bucketName:tus.bucket,objectName:wrong?randomUUID():tus.object_key,contentType:'application/pdf'}
    const r=await fetch(tus.endpoint,{method:'POST',redirect:'error',headers:{...h,'x-upsert':'false','Upload-Length':String(bytes.length),'Upload-Metadata':Object.entries(meta).map(([k,v])=>k+' '+btoa(v)).join(',')}})
    if(wrong) return assert.ok([400,401,403].includes(r.status),'wrong object '+r.status)
    assert.equal(r.status,201,'TUS creation '+r.status)
    const loc=new URL(r.headers.get('location'),url)
    assert.equal(loc.origin,url)
    for(let i=0;i<bytes.length;i+=chunk){
      if(i){
        const retry=await fetch(loc,{method:'HEAD',headers:h,redirect:'error'})
        assert.equal(retry.headers.get('upload-offset'),String(i))
      }
      const out=await fetch(loc,{method:'PATCH',redirect:'error',headers:{...h,'Upload-Offset':String(i),'Content-Type':'application/offset+octet-stream'},body:bytes.subarray(i,i+chunk)})
      assert.equal(out.status,204,'TUS patch '+out.status)
    }
  }
  await t.test('closed upload reservation after simulated expiry',async()=>{
    const expired=await reserve()
    await sql("update classora.files set expires_at=now()-interval '1 second' where id='"+expired.upload_session_id+"'")
    await finish(expired,409)
  })
  await t.test('private allocation, publication and stale revision',async()=>{
    const path='/management/subjects/'+sid+'/topic-allocations'
    const pub='/public/subjects/'+sid+'/topic-allocation'
    const bytes=Buffer.from('%PDF-1.7\n%%EOF')
    const f=await api(path+'/upload-sessions',cr,{original_filename:'topics.pdf',expected_size_bytes:bytes.length})
    await transfer(f,bytes)
    await finish(f,404)
    const {version_id}=await api(upload+'/'+f.upload_session_id+'/complete',cr,{},200,'POST',{'X-Upload-Session-Secret':f.session_secret})
    await api(pub,null,undefined,404)
    const publish='/management/topic-allocations/'+version_id+'/publish'
    await api(publish,peer,{expected_published_version_id:randomUUID()},409)
    await api(publish,cr,{expected_published_version_id:null})
    assert.equal((await api(pub)).version_id,version_id)
  })
  await t.test('private TUS, resume, signing, replacements, delayed cleanup',async t=>{
    const key=randomUUID()
    const [f,parallel]=await Promise.all([reserve(null,pdf,key),reserve(null,pdf,key)])
    assert.ok(f.tus.token===parallel.tus.token)
    const grantCount=()=>sql("select count(*) from classora.upload_grants where file_id='"+f.upload_session_id+"'")
    assert.equal(await grantCount(),'1')
    await sql("update classora.files set expires_at=now()+interval '1 minute' where id='"+f.upload_session_id+"'")
    const delayed=await reserve(null,pdf,key)
    assert.ok(delayed.tus.token===f.tus.token)
    await transfer(f,pdf,true)
    await finish(f,409)
    await transfer(f,pdf)
    const version=(await finish(f)).version_id
    assert.equal(await grantCount(),'0')
    const duplicate=await fetch(url+'/storage/v1/object/upload/sign/classora-private/'+f.tus.object_key+'?token='+encodeURIComponent(f.tus.token),{method:'PUT',headers:{'Content-Type':'application/pdf','x-upsert':'false'},body:Buffer.from('duplicate'),redirect:'error'})
    assert.ok([400,403,409].includes(duplicate.status),'duplicate upload '+duplicate.status)
    assert.equal((await finish(f)).version_id,version)
    const grant=await request('/auth/v1/token?grant_type=password','POST',u.credentials,provider(key))
    for(const token of [key,grant.access_token]){
      const listing=await request('/storage/v1/object/list/classora-private','POST',{prefix:''},provider(token),[200,400,403])
      if(Array.isArray(listing))assert.deepEqual(listing,[])
      else {
        assert.equal(listing.code,'AccessDenied')
        assert.ok(!JSON.stringify(listing).includes(f.tus.object_key))
      }
      const read=await fetch(url+'/storage/v1/object/authenticated/classora-private/'+f.tus.object_key,{headers:provider(token)})
      assert.ok([400,401,403,404].includes(read.status))
    }
    const download=async()=>{
      const {download_url}=await api('/presentations/'+version+'/download')
      assert.equal(new URL(download_url).origin,url)
      const r=await fetch(download_url,{redirect:'error',headers:{Origin:'http://localhost:5173'}})
      assert.ok(['*','http://localhost:5173'].includes(r.headers.get('access-control-allow-origin')))
      assert.equal(Buffer.compare(Buffer.from(await r.arrayBuffer()),pdf),0)
    }
    await download()
    const short=await request('/storage/v1/object/sign/classora-private/'+f.tus.object_key,'POST',{expiresIn:1},provider())
    const readUrl=url+'/storage/v1'+short.signedURL
    const first=await fetch(readUrl)
    assert.ok(first.ok)
    await first.body.cancel()
    await new Promise(done=>setTimeout(done,3100))
    assert.ok([400,401,403].includes((await fetch(readUrl)).status))
    const tiny=makePdf()
    const bad=await reserve(version,tiny)
    await transfer(bad,Buffer.alloc(tiny.length))
    await finish(bad,400)
    await download()
    const x=await reserve(version,tiny),y=await reserve(version,tiny)
    await Promise.all([transfer(x,tiny),transfer(y,tiny)])
    const lock=value=>api('/management/subjects/'+sid,cr,{student_uploads_enabled:value},200,'PATCH')
    await lock(false)
    await finish(x,403)
    await download()
    await lock(true)
    const race=await Promise.all([finish(x,[200,409]),finish(y,[200,409])])
    assert.equal(race.filter(r=>r?.version_id).length,1)
    let active=race.find(r=>r?.version_id).version_id
    if(process.env.CLASSORA_CHROME==='yes') await t.test('real signed PDF offline',async t=>{
      const {boardFlow}=await import('./portal-flow.mjs')
      await boardFlow(t,app(supabase(config),services(config)),async()=>{
        const next=await reserve(active,tiny)
        await transfer(next,tiny)
        active=(await finish(next)).version_id
      })
    })
    const restore=token=>api('/management/presentations/'+version+'/restore',token,{expected_active_version_id:active,confirm_replace:true},[200,409])
    const restored=await Promise.all([restore(cr),restore(peer)])
    assert.equal(restored.filter(Boolean).length,1)
    const late=await reserve(version,tiny)
    await assert.rejects(reserve(version,tiny),/429 TOO_MANY_REQUESTS/)
    const cancel=bad
    await api(upload+'/'+cancel.upload_session_id+'/cancel',null,{},200,'POST',{'X-Upload-Session-Secret':cancel.session_secret})
    await finish(cancel,409)
    const unrelated=randomUUID()
    const other=await request('/storage/v1/object/upload/sign/classora-private/'+unrelated,'POST',{},provider())
    await transfer({tus:{...f.tus,object_key:unrelated,token:new URL(other.url,url).searchParams.get('token')}},tiny)
    const path='/admin/subjects/'+sid
    const check=await api(path+'/deletion-check',admin)
    await api(path,admin,{snapshot:'stale'},409,'DELETE')
    await api(path,admin,{snapshot:check.snapshot},200,'DELETE')
    assert.ok(Number(await sql('select count(*) from classora.cleanup'))>0)
    await transfer(late,tiny)
    await finish(late,404)
    await services(config).sweep()
    assert.ok(Number(await sql('select count(*) from storage.objects'))>1)
    await sql("update classora.cleanup set retry_after=now()-interval '1 minute'")
    await services(config,(url,opt)=>opt.method==='DELETE'?Response.json({},{status:503}):fetch(url,opt)).sweep()
    assert.ok(Number(await sql('select count(*) from classora.cleanup'))>0)
    await services(config).sweep()
    assert.equal(await sql('select name from storage.objects'),unrelated)
  })
  await t.test('linked Admin removal through RPC and self protection',async()=>{
    const temp=await create()
    await sql("insert into classora.management_users(id,role,display_name) values('"+temp.id+"','ADMIN','Temp')")
    await api('/admin/admins/'+temp.id,admin,{},200,'DELETE')
    assert.equal(await sql("select count(*) from auth.users where id='"+temp.id+"'"),'0')
    await api('/admin/admins/'+a.id,admin,{},409,'DELETE')
  })
  await t.test('successful self-removal and racing last Admin API calls',async()=>{
    const add=async()=>{
      const member=await create()
      await sql("insert into classora.management_users(id,role,display_name) values('"+member.id+"','ADMIN','Self')")
      return {id:member.id,token:(await supabase(config).login(member.credentials.email,member.credentials.password)).access_token}
    }
    const remove=member=>api('/admin/admins/'+member.id,member.token,{},200,'DELETE')
    const first=await add()
    await remove(first)
    await api('/auth/me',first.token,undefined,401)
    const other=await add()
    const results=await Promise.allSettled([remove(other),remove({id:a.id,token:admin})])
    assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
    assert.match(results.find(x=>x.status==='rejected').reason.message,/409 LAST_ADMIN/)
    assert.equal(await sql("select count(*) from classora.management_users where role='ADMIN' and is_active"),'1')
  })
  for(const op of ['delete from classora.management_users','delete from auth.users','update classora.management_users set is_active=false',"update classora.management_users set role='CR'"]){
    await t.test('independent connections '+op,async()=>{
      const other=await create()
      await sql("insert into classora.management_users(id,role,display_name) values('"+other.id+"','ADMIN','Race')")
      const ids=(await sql("select id from classora.management_users where role='ADMIN' and is_active")).split('\n')
      assert.equal(ids.length,2)
      const results=await Promise.allSettled(ids.map(id=>sql("begin; "+op+" where id='"+id+"'; select pg_sleep(0.5); commit")))
      assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
      assert.match(results.find(r=>r.status==='rejected').reason.message,/LAST_ADMIN/)
      assert.equal(await sql("select count(*) from classora.management_users where role='ADMIN' and is_active"),'1')
    })
  }
})
