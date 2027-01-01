import assert from 'node:assert/strict'
import type {TestContext} from 'node:test'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import type {PGlite} from '@electric-sql/pglite'
import {app} from '../src/app.ts'
import {services,verify,type Row} from '../src/classroom.ts'
import {config} from '../src/config.ts'
import type {Auth} from '../src/auth.ts'

export async function exercise(t:TestContext,db:PGlite,cr:string,admin:string,other:string){
  const objects=new Map<string,Buffer>()
  const cfg=config({SUPABASE_URL:'http://localhost:54321',SUPABASE_SECRET_KEY:'secret',SUPABASE_PUBLISHABLE_KEY:'public'})
  let failCleanup=false
  const provider:typeof fetch=async(url,init)=>{
    const path=new URL(String(url)).pathname
    const body=JSON.parse(String(init?.body??'{}'))
    if(path==='/rest/v1/rpc/classora_classroom'){
      return db.transaction(async tx=>{
        await tx.exec('set local role service_role')
        const r=await tx.query<{out:Row}>('select public.classora_classroom($1,$2) as out',[body.op,body.p])
        return Response.json(r.rows[0].out)
      })
    }
    const id=path.split('/').pop()!
    if(path.includes('/upload/sign/')) return Response.json({url:path+'?token=scoped'})
    if(path.includes('/object/sign/')) return Response.json({signedURL:'/object/sign/classora-private/'+id+'?token=read'})
    if(init?.method==='DELETE'){
      if(failCleanup) return Response.json({},{status:503})
      for(const key of body.prefixes) objects.delete(key)
      return Response.json([])
    }
    const data=objects.get(id)
    return data?new Response(new Uint8Array(data),{headers:{'Content-Length':String(data.length)}}):new Response(null,{status:404})
  }
  const storage=services(cfg,provider)
  const token='a'.repeat(64)
  const auth:Auth={async login(){return null},async check(key){
    return {user:{role:key===token?'CR':'ADMIN',is_active:true,id:key===token?cr:admin,display_name:'Tester'},expires_at:'later'}
  }}
  const server=app(auth,storage).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close()})
  const address=server.address()
  assert.ok(address&&typeof address!=='string')
  const port=address.port
  async function call(path:string,status=200,body?:Row,secret='',key=randomUUID(),actor=path.startsWith('/management')?token:''){
    const res=await fetch('http://127.0.0.1:'+port+'/api/v1'+path,{
      method:body?.confirm?'DELETE':body?(/^\/management\/(subjects|students)\/[0-9a-f-]{36}$/.test(path)?'PATCH':'POST'):'GET',
      headers:{'Content-Type':'application/json','Idempotency-Key':key,'X-Upload-Session-Secret':secret,...(actor?{Authorization:'Bearer '+actor}:{})},
      body:JSON.stringify(body)})
    const response=await res.json()
    assert.equal(res.status,status,path+' '+JSON.stringify(response.error))
    return response.data
  }
  const roster='/management/students',catalog='/management/subjects'
  const student=(await call(roster,200,{roll_number:' 0a01 '})).student
  const subject=(await call(catalog,200,{name:'DLD'})).subject
  const sid=subject.id, uid=student.id
  const dashboard='/students/'+uid+'/dashboard'
  await t.test('role isolation, CSV categories, atomic duplicate rollback and public roster',async()=>{
    await call(roster,401,undefined,'',randomUUID(),'')
    await call(catalog,403,undefined,'',randomUUID(),'b'.repeat(64))
    await call(roster,409,{roll_number:'0A01'})
    await call(roster,400,{roll_number:'a b'})
    const rows=await call(roster+'/import/preview',200,{csv_text:'roll_number\r\n0a01\n"002"\n002\ninvalid,extra\n'})
    assert.deepEqual(rows.valid_new,['002'])
    assert.deepEqual(rows.already_existing,['0A01'])
    assert.equal(rows.invalid_rows.length,1)
    assert.deepEqual(rows.duplicates_in_file,['002'])
    await call(roster+'/import/commit',409,{roll_numbers:['003','0A01']})
    await call(roster+'/import/commit',200,{roll_numbers:rows.valid_new})
    assert.deepEqual((await call('/public/students')).students.map((s:Row)=>s.roll_number),['0A01','002'])
    await call(catalog,409,{name:'dld'})
    await call(catalog+'/'+sid,200,{name:'ECA'})
    assert.equal((await call(dashboard)).rows[0].subject.name,'ECA')
    assert.equal((await call('/public/subjects')).subjects.length,1)
  })
  const pdf=Buffer.from('%PDF-1.7\nfixture\n%%EOF')
  const upload='/uploads/sessions'
  const payload={purpose:'PRESENTATION',student_id:uid,subject_id:sid,roll_number:'0A01',original_filename:'demo.pdf',expected_size_bytes:pdf.length,expected_version_id:null}
  const finish=(f:Row,status=200,actor='')=>call(upload+'/'+f.upload_session_id+'/complete',status,{},f.session_secret,randomUUID(),actor)
  const lock=(locked:boolean)=>call(catalog+'/'+sid,200,{student_uploads_enabled:!locked})
  let version=''
  await t.test('passwordless scoped uploads, incomplete retry, idempotency and private links',async()=>{
    await call(upload,400,{...payload,original_filename:'demo.exe'})
    const key=randomUUID()
    const f=await call(upload,200,payload,'',key)
    assert.equal(f.tus.token,'scoped')
    const id=f.upload_session_id
    await db.query("update classora.files set expires_at=now()+interval '1 minute' where id=$1",[id])
    const again=await call(upload,200,payload,'',key)
    assert.equal(id,again.upload_session_id)
    assert.equal(again.tus.token,f.tus.token)
    assert.equal((await db.query("select file_id from classora.upload_grants where file_id=$1",[id])).rows.length,1)
    await call(upload+'/'+f.upload_session_id+'/complete',401,{})
    await call(upload+'/'+f.upload_session_id+'/heartbeat',200,{},f.session_secret)
    await finish(f,409)
    objects.set(f.upload_session_id,pdf)
    version=(await finish(f)).version_id
    assert.equal((await db.query('select * from classora.upload_grants where file_id=$1',[id])).rows.length,0)
    assert.equal((await finish(f)).version_id,version)
    assert.equal((await call('/presentations/'+version+'/view')).viewer_mode,'NATIVE_PDF')
    assert.match((await call('/presentations/'+version+'/download')).download_url,/download=demo.pdf/)
    assert.equal((await call('/public/subjects/'+sid+'/presentations')).presentations.length,1)
  })
  await t.test('offline manifest and bounded current PDF permissions',async()=>{
    const list=await call('/subjects/'+sid+'/offline-manifest')
    assert.equal(list.presentations[0].version_id,version)
    assert.equal(list.presentations[0].file_size_bytes,pdf.length)
    const path='/presentations/download-urls'
    const result=await call(path,200,{subject_id:sid,version_ids:[version,randomUUID()]})
    assert.match(result.files[0].url,/token=read/)
    assert.equal(result.files[1].error,'UNAVAILABLE')
    await call(path,400,{subject_id:sid,version_ids:Array.from({length:9},()=>randomUUID())})
    await call(path,400,{subject_id:sid,version_ids:[version,version]})
  })
  await t.test('lock at reserve and commit, invalid bytes, conflicting replacements and cancellation',async()=>{
    const body={...payload,expected_version_id:version}
    const a=await call(upload,200,body), b=await call(upload,200,body)
    objects.set(a.upload_session_id,pdf)
    await lock(true)
    await finish(a,403)
    await call(upload,403,body)
    await lock(false)
    objects.set(b.upload_session_id,Buffer.alloc(pdf.length))
    await finish(b,400)
    assert.equal((await call(dashboard)).rows[0].presentation.version_id,version)
    const newer=(await finish(a)).version_id
    objects.set(b.upload_session_id,pdf)
    await finish(b,409)
    await call('/presentations/'+version+'/download',404)
    assert.equal((await call('/presentations/download-urls',200,{subject_id:sid,version_ids:[version]})).files[0].error,'UNAVAILABLE')
    version=newer
    await call(upload+'/'+b.upload_session_id+'/cancel',200,{},b.session_secret)
    await finish(b,409)
    await call(upload,409,body)
  })
  await t.test('Office signatures and online viewing, retention and cleanup',async()=>{
    const ppt=Buffer.concat([Buffer.from('d0cf11e0a1b11ae1','hex'),Buffer.from('PowerPoint Document\0','utf16le')])
    const pptx=Buffer.from('PK\x03\x04[Content_Types].xml ppt/presentation.xml PK\x05\x06')
    assert.throws(()=>verify('PPT',pptx))
    for(const [format,data] of [['ppt',ppt],['pptx',pptx]] as const){
      const file=await call(upload,200,{...payload,expected_version_id:version,expected_size_bytes:data.length,original_filename:'demo.'+format})
      objects.set(file.upload_session_id,data)
      version=(await finish(file)).version_id
      assert.equal((await call('/presentations/'+version+'/view')).viewer_mode,'OFFICE_VIEWER')
    }
    await db.exec("update classora.files set expires_at=now()-interval '2 hours' where status in ('cancelled','purging')")
    const ids=await storage.query('cleanup',{})
    assert.equal(ids.length,2)
    const ready=await call(catalog+'/'+sid+'/readiness')
    assert.equal(ready.counts.submitted,1)
    assert.equal((await call('/management/readiness')).items[0].counts.submitted,1)
    assert.equal((await call(catalog)).subjects[0].progress.submitted_count,1)
  })
  await t.test('private draft, CR-only commit and publication, stale publish rejection',async()=>{
    const path=catalog+'/'+sid+'/topic-allocations'
    const publicPath='/public/subjects/'+sid+'/topic-allocation'
    const draft=await call(path+'/upload-sessions',200,{original_filename:'topics.pdf',expected_size_bytes:pdf.length})
    objects.set(draft.upload_session_id,pdf)
    await finish(draft,404)
    await finish(draft,200,token)
    await call(publicPath,404)
    const v=(await call(path)).versions[0]
    const publish='/management/topic-allocations/'+v.version_id+'/publish'
    await call(publish,409,{expected_published_version_id:randomUUID()})
    await call(publish,200,{expected_published_version_id:null})
    assert.equal((await call(publicPath)).version_id,v.version_id)
    await call('/management/topic-allocations/'+v.version_id,200,{confirm:true})
    await call(publicPath,404)
    assert.equal((await call(path)).versions.length,0)
  })
  await t.test('CR assistance requires the same role at completion, including while locked',async()=>{
    await lock(true)
    const other={...payload,roll_number:'002',student_id:undefined}
    const draft=await call(upload,200,other,'',randomUUID(),token)
    objects.set(draft.upload_session_id,pdf)
    await finish(draft,404)
    await finish(draft,200,token)
    await lock(false)
  })
  await t.test('renaming and deactivation preserve history and reject stale uploads',async()=>{
    await call(roster+'/'+uid,200,{roll_number:'NEW01'})
    assert.equal((await call(dashboard)).rows[0].presentation.version_id,version)
    await call(upload,409,{...payload,expected_version_id:version})
    await call(roster+'/'+uid,200,{is_active:false})
    await call(dashboard,409)
    await call('/presentations/'+version+'/download',404)
    assert.equal((await call(roster+'?active=false')).students.length,1)
    await call(roster+'/'+uid,200,{is_active:true})
    assert.equal((await call(dashboard)).rows[0].presentation.version_id,version)
  })
  const adminKey='b'.repeat(64)
  async function change(path:string,method:string,data:Row={},status=200,key=token) {
    const res=await fetch('http://127.0.0.1:'+port+'/api/v1'+path,{
      method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:method==='GET'?undefined:JSON.stringify(data)})
    const out=await res.json()
    assert.equal(res.status,status,path+' '+JSON.stringify(out.error))
    return out.data
  }
  const testSubject=(await call(catalog,200,{name:'Circuits'})).subject.id
  const prefix=catalog+'/'+testSubject
  await t.test('assignment drafts, revision conflicts and published student topics',async()=>{
    const topics=prefix+'/topics'
    const draft={[uid]:'Amplifiers'}
    assert.equal((await call(topics)).revision,0)
    await change(topics,'PUT',{revision:0,draft})
    await change(topics,'PUT',{revision:0,draft},409)
    assert.equal((await call(dashboard)).rows.find((x:Row)=>x.subject.id===testSubject).topic,null)
    await call(topics+'/publish',200,{revision:1})
    assert.equal((await call(dashboard)).rows.find((x:Row)=>x.subject.id===testSubject).topic,'Amplifiers')
    assert.equal((await call(prefix+'/readiness')).rows[0].topic,'Amplifiers')
  })
  await t.test('postpone before upload, conflict and single undo restore previous state',async()=>{
    const route=prefix+'/students/'+uid+'/seminar'
    const a=await change(route,'PATCH',{state:'postponed',revision:0})
    await change(route,'PATCH',{state:'completed',revision:0},409)
    const b=await change(route,'PATCH',{state:'completed',revision:1})
    const undo=(id:string)=>'/management/seminar-changes/'+id+'/undo'
    assert.equal((await call(catalog)).subjects.find((s:Row)=>s.id===testSubject).progress.done_count,1)
    await call(undo(a.change_id),409,{})
    assert.equal((await call(undo(b.change_id),200,{})).state,'postponed')
    await call(undo(b.change_id),409,{})
    const r=(await call(prefix+'/readiness')).rows[0]
    assert.equal(r.revision,3)
    assert.equal(r.change_id,null)
  })
  await t.test('storage, retained history, conflict-safe restore and ZIP manifest',async()=>{
    const data=await change('/cr/storage','GET')
    assert.ok(data.used>0 && data.subjects.some((x:Row)=>x.older>0))
    const history=await call('/management/presentations/recoverable?subject_id='+sid+'&student_id='+uid)
    assert.equal(history.versions.length,2)
    const id=history.versions[0].version_id
    const path='/management/presentations/'+id+'/restore'
    await call(path,409,{expected_active_version_id:randomUUID(),confirm_replace:true})
    await call(path,200,{expected_active_version_id:version,confirm_replace:true})
    assert.equal((await call(dashboard)).rows.find((x:Row)=>x.subject.id===sid).presentation.version_id,id)
    assert.equal((await call(catalog+'/'+sid+'/export')).items.length,2)
  })
  const adminCall=(path:string,method='GET',data:Row={},status=200)=>change('/admin/'+path,method,data,status,adminKey)
  await t.test('four-operation allowlist, role revocation and last Admin',async()=>{
    await change('/admin/crs','POST',{id:other},403)
    await adminCall('settings','GET',{},404)
    await adminCall('users','GET',{},400)
    assert.equal((await adminCall('users?purpose=assign-cr')).users[0].id,other)
    await adminCall('crs','POST',{id:other})
    await adminCall('crs','POST',{id:admin},409)
    await adminCall('crs/'+other,'DELETE')
    await assert.rejects(storage.query('storage',{actor:other}),/FORBIDDEN/)
    await adminCall('admins/'+admin,'DELETE',{},409)
    const temp=randomUUID()
    await db.query("insert into auth.users(id) values($1)",[temp])
    await db.query("insert into classora.management_users(id,role,display_name) values($1,'ADMIN','Temp')",[temp])
    await adminCall('admins/'+temp,'DELETE')
    assert.equal((await db.query('select id from auth.users where id=$1',[temp])).rows.length,0)
  })
  await t.test('subject impact confirmation and durable scoped cleanup',async()=>{
    const path='subjects/'+sid
    const check=await adminCall(path+'/deletion-check')
    assert.equal(check.presentations,2)
    await adminCall(path,'DELETE',{snapshot:'stale'},409)
    await adminCall(path,'DELETE',{snapshot:check.snapshot})
    assert.equal((await call('/public/subjects')).subjects[0].id,testSubject)
    assert.ok((await db.query('select * from classora.cleanup')).rows.length>0)
    await db.exec("update classora.cleanup set retry_after=now()-interval '1 minute'")
    const ids=await storage.query('cleanup',{})
    assert.ok(ids.length)
    failCleanup=true
    await services(cfg,provider).sweep()
    assert.ok((await db.query('select * from classora.cleanup')).rows.length>0)
    failCleanup=false
    await services(cfg,provider).sweep()
    assert.equal((await db.query('select * from classora.cleanup')).rows.length,0)
  })
}
