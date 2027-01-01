import {localGateway} from './local-gateway.mjs'
import {portalFlow} from './portal-flow.mjs'
// Opt-in local release suite. Requires built portals, Chrome and the three local npm installs.
// This harness never reads a Supabase URL or keys from the environment.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

import { app } from '../src/app.ts'
import { supabase } from '../src/auth.ts'
import { services } from '../src/classroom.ts'

const root=new URL('../../',import.meta.url)
const portals=['student-portal','management-portal']

test('public bundles do not contain backend secret markers or local API addresses',async()=>{
  for(const name of portals){
    const dir=new URL(name+'/.release-test/',root)
    let bytes=0
    const assets=await readdir(new URL('assets/',dir))
    assert.ok(assets.some(x=>x.endsWith('.js')))
    for(const path of ['index.html',...assets.filter(x=>/\.(m?js|css)$/.test(x)).map(x=>'assets/'+x)]){
      const content=await readFile(new URL(path,dir),'utf8')
      bytes+=Buffer.byteLength(content)
      assert.ok(!/sb_secret_|SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY|localhost:4000|127\.0\.0\.1:54321/.test(content),name+' unexpected configuration marker')
    }
    assert.ok(bytes>0)
  }
})

test('signed read lifetime, upload settings, verification size ceiling and bounded concurrency',async()=>{
  const cfg={url:'https://storage.invalid',key:'local',secret:'server'}
  const file={id:randomUUID(),file_size_bytes:25*1024*1024,detected_format:'PDF',expires_at:new Date(Date.now()+7200000).toISOString()}
  const buffer=Buffer.alloc(file.file_size_bytes,32)
  buffer.write('%PDF-1.7\n')
  buffer.write('%%EOF',buffer.length-5)
  const storage=services(cfg,async(url,init)=>{
    assert.equal(init.redirect,'error')
    if(url.includes('/object/sign/')){
      assert.equal(JSON.parse(init.body).expiresIn,600)
      return Response.json({signedURL:'/object/sign/classora-private/'+file.id+'?token=test'})
    }
    if(url.includes('/upload/sign/'))return Response.json({url:'/upload?token=limited'})
    if(url.endsWith('/rpc/classora_classroom')){
      assert.equal(JSON.parse(init.body).op,'save_upload_grant')
      return Response.json({token:'first'})
    }
    return new Response(buffer,{headers:{'Content-Length':String(buffer.length)}})
  })
  assert.match(await storage.sign(file.id),/token=test/)
  await assert.rejects(storage.upload(file),/migration required/)
  const grant=await storage.upload({...file,secret_hash:'fixture',upload_token:null})
  assert.equal(grant.token,'first')
  assert.ok(grant.endpoint.endsWith('/storage/v1/upload/resumable/sign'))
  assert.equal(grant.upsert,false)
  assert.equal(grant.object_key,file.id)
  const checking=storage.inspect(file)
  assert.equal(storage.inspect(file),checking)
  await checking
  await assert.rejects(storage.inspect({...file,file_size_bytes:1}),/SIZE_MISMATCH/)
})

test('Vercel config fails closed and puts API forwarding before SPA navigation',async()=>{
  for(const name of portals){
    const path=new URL(name+'/check-origin.mjs',root)
    process.env.VERCEL_ENV='production'
    process.env.VITE_API_BASE_URL=''
    for(const bad of ['', 'http://example.onrender.com', 'https://example.onrender.com/path','https://example.onrender.com.invalid']){
      process.env.CLASSORA_API_ORIGIN=bad
      await assert.rejects(import(path.href+'?'+randomUUID()),/CLASSORA_API_ORIGIN/)
    }
    process.env.CLASSORA_API_ORIGIN='https://classora-api.onrender.com'
    process.env.VERCEL_ENV='preview'
    await assert.rejects(import(path.href+'?preview'),/CLASSORA_API_ORIGIN/)
    process.env.VERCEL_ENV='production'
    process.env.VITE_API_BASE_URL='https://example.invalid'
    await assert.rejects(import(path.href+'?bad-base'),/same-origin/)
    process.env.VITE_API_BASE_URL=''
    await import(path)
    const config=JSON.parse(await readFile(new URL(name+'/vercel.json',root),'utf8'))
    assert.equal(config.buildCommand,'node check-origin.mjs && npm run build')
    assert.deepEqual(config.rewrites,[
      {source:'/api/v1/:path*',destination:'https://classora-api.onrender.com/api/v1/:path*'},
      {source:'/(.*)',destination:'/index.html'}
    ])
  }
})

test('local portal integration with Express, temporary PostgreSQL and simulated Auth',async t=>{
  const {db,provider,cr}=await localGateway(t)
  const cfg={url:'http://127.0.0.1:1',key:'local-only',secret:'test-only'}
  const api=app(supabase(cfg,provider),services(cfg,provider))
  await portalFlow(t,api,cr,{admin:{email:'admin@example.test',password:'disposable-test'},cr:{email:'cr@example.test',password:'disposable-test'}})
  await t.test('65 by 6 capacity model with 2 MB per slot, including queued and reserved bytes',async()=>{
    await db.exec(`
      insert into classora.students(roll_number) select 'TEST'||i from generate_series(1,65) i;
      insert into classora.subjects(name) select 'TEST'||i from generate_series(1,6) i;
      insert into classora.files(subject_id,student_id,request_hash,secret_hash,original_filename,detected_format,file_size_bytes,status,version_number)
      select s.id,u.id,gen_random_uuid()::text,'dummy','deck.pdf','PDF',2000000,'active',1
      from classora.subjects s cross join classora.students u where s.name like 'TEST%' and u.roll_number like 'TEST%';
      insert into classora.cleanup values (gen_random_uuid(),now()+interval '1 day',100000000);
    `)
    const {rows}=await db.query("select id from classora.subjects where name='DLD'")
    const gateway=services(cfg,provider)
    const reserve=bytes=>gateway.query('reserve',{subject_id:rows[0].id,roll:'EC105',filename:'demo.pdf',
      bytes,format:'PDF',request_hash:randomUUID(),secret_hash:randomUUID()})
    await reserve(20000000)
    await assert.rejects(reserve(1),/STORAGE_LIMIT/)
  })
})
