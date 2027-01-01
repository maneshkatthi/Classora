import {exercise} from './classroom.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {once} from 'node:events'
import {PGlite} from '@electric-sql/pglite'
import {config} from '../src/config.ts'
import {supabase,Throttled} from '../src/auth.ts'
import {app} from '../src/app.ts'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const env = {SUPABASE_URL:'http://127.0.0.1:54321', SUPABASE_PUBLISHABLE_KEY:'test-public', SUPABASE_SECRET_KEY:'test-private'}
const cfg = config(env)
test('server entry point fails closed without configuration',()=>{
  const run=spawnSync(process.execPath,[fileURLToPath(new URL('../src/server.ts',import.meta.url))],
    {env:{}, encoding:'utf8'})
  assert.equal(run.status,1)
  assert.match(run.stderr,/Check backend environment/)
})

test('provider throttling propagates, malformed role data fails closed',async()=>{
  const limited=supabase(cfg,async()=>Response.json({},{status:429}))
  await assert.rejects(limited.login('a@b','test'),Throttled)
  const broken=supabase(cfg,async()=>Response.json({user:{role:'OWNER'}}))
  await assert.rejects(broken.check('token','check'),/Unexpected session data/)
})
test('configuration rejects missing keys, insecure remote HTTP and bad ports',()=>{
  assert.equal(cfg.port,4000)
  for (const override of [{SUPABASE_URL:'http://example.com'}, {PORT:'0'}, {SUPABASE_SECRET_KEY:''},
    {SUPABASE_PUBLISHABLE_KEY:cfg.secret}]) assert.throws(()=>config({...env,...override}))
})

test('disposable PostgreSQL and loopback HTTP',async t=>{
  const db=new PGlite()
  t.after(()=>db.close())
  const admin='10000000-0000-4000-8000-000000000001'
  const cr='10000000-0000-4000-8000-000000000002'
  const other='10000000-0000-4000-8000-000000000003'
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key,email text default 'member@example.test', email_confirmed_at timestamptz default now(),
      banned_until timestamptz, deleted_at timestamptz);
    insert into auth.users(id) values ('${admin}'),('${cr}'),('${other}');
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);
  `)
  await db.exec(await readFile(new URL('../../supabase/migrations/202612270001_foundation.sql',import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('../../supabase/migrations/202612270002_classroom.sql',import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('../../supabase/migrations/202612270003_management.sql',import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('../../supabase/migrations/202701010004_upload_grants.sql',import.meta.url),'utf8'))
  const scalar=async(sql:string)=>Object.values((await db.query<Record<string,unknown>>(sql)).rows[0])[0]
  await t.test('private bucket and server-only RPC',async()=>{
    assert.equal(await scalar("select public from storage.buckets where id='classora-private'"),false)
    for(const role of ['anon','authenticated','service_role']){
      assert.equal(await scalar(`select has_function_privilege('${role}','public.classora_session(text,text,uuid,timestamptz,text)','execute')`),role==='service_role')
      assert.equal(await scalar(`select has_function_privilege('${role}','classora.bootstrap_admin(uuid,text)','execute')`),false)
      assert.equal(await scalar(`select has_table_privilege('${role}','classora.sessions','select')`),false)
    }
  })
  await t.test('bootstrap once, protect final Admin including Auth cascade',async()=>{
    await db.exec(`select classora.bootstrap_admin('${admin}','First')`)
    await assert.rejects(db.exec(`select classora.bootstrap_admin('${cr}','Other')`),/ALREADY_PROVISIONED/)
    for (const sql of ["update classora.management_users set role='CR'","update classora.management_users set is_active=false",
      "delete from classora.management_users",`delete from auth.users where id='${admin}'`])
      await assert.rejects(db.exec(sql),/LAST_ADMIN/)
    await db.exec(`insert into classora.management_users(id,display_name,role) values ('${cr}','Second','ADMIN');
      update classora.management_users set role='CR' where id='${cr}';`)
    assert.equal(await scalar('select active_count from classora.admin_guard'),1)
  })
  await exercise(t,db,cr,admin,other)
  const provider:typeof fetch=async (url,init)=>{
    const body=JSON.parse(String(init?.body))
    const key=new Headers(init?.headers).get('apikey')
    if(String(url)===cfg.url+'/auth/v1/token?grant_type=password'){
      assert.equal(key,cfg.key)
      if(body.password==='bad') return Response.json({},{status:400})
      if(body.password==='down') throw Error('test-private')
      const id=body.email==='admin@test'?admin:body.email==='cr@test'?cr:other
      return Response.json({user:{id},access_token:'provider-token',expires_at:Math.floor(Date.now()/1000)+3600})
    }
    assert.equal(url,cfg.url+'/rest/v1/rpc/classora_session')
    assert.equal(key,cfg.secret)
    return db.transaction(async tx=>{
      await tx.exec('set local role service_role')
      const data=await tx.query<{payload:unknown}>('select public.classora_session($1,$2,$3,$4,$5) as payload',
        [body.op,body.fingerprint,body.account??null,body.deadline??null,body.replacement??null])
      return Response.json(data.rows[0].payload)
    })
  }
  const server=app(supabase(cfg,provider)).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close()})
  const address=server.address()
  assert.ok(address && typeof address!=='string')
  const call=async(path:string,status:number,token='',body?:string)=>{
    const res=await fetch('http://127.0.0.1:'+address.port+'/api/v1'+path,{
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      method:body===undefined?'GET':'POST',body})
    const response=await res.json()
    assert.equal(res.status,status,JSON.stringify(response.error))
    assert.equal(response.success,status===200)
    assert.ok(response.meta.request_id)
    assert.doesNotMatch(JSON.stringify(response),/test-private|provider-token/)
    return response.data
  }
  const login=(email:string,status=200,password='ok')=>call('/auth/login',status,'',JSON.stringify({email,password}))
  await t.test('health, invalid requests, unassigned accounts and sanitized failures',async()=>{
    assert.deepEqual(await call('/health',200),{status:'ok'})
    const head=await fetch('http://127.0.0.1:'+address.port+'/api/v1/health',{method:'HEAD'})
    assert.equal(head.status,200)
    assert.equal(head.headers.get('cache-control'),'no-store')
    assert.equal(await head.text(),'')
    await call('/auth/login',400,'','{')
    await call('/auth/login',413,'','x'.repeat(8500))
    await login('admin@test',401,'bad')
    await login('unknown@test',401)
    await login('admin@test',503,'down')
    await call('/admin/users',401)
    await call('/auth/me',401,'f'.repeat(64))
  })
  await t.test('exclusive roles, no extra endpoints, rotation and logout',async()=>{
    const a=await login('admin@test')
    const c=await login('cr@test')
    assert.equal(a.user.role,'ADMIN')
    assert.equal(c.user.role,'CR')
    assert.ok(Date.parse(c.expires_at)-Date.now()>7*3600000)
    assert.ok(Date.parse(a.expires_at)-Date.now()<=3600000)
    await call('/management/students',403,a.access_token)
    await call('/cr/dashboard',403,a.access_token)
    await call('/admin/users',403,c.access_token)
    await call('/admin/reset',404,a.access_token)
    await call('/management/students',404,c.access_token)
    const next=await call('/auth/refresh',200,a.access_token,'{}')
    await call('/auth/me',401,a.access_token)
    await call('/auth/me',200,next.access_token)
    await call('/auth/logout',200,next.access_token,'{}')
    await call('/auth/me',401,next.access_token)
    await db.exec(`update classora.management_users set is_active=false where id='${cr}'`)
    await call('/auth/me',401,c.access_token)
  })
  await t.test('inactivity, absolute expiry and login throttling',async()=>{
    const a=await login('admin@test')
    await db.exec("update classora.sessions set touched=now()-interval '31 minutes'")
    await call('/auth/me',401,a.access_token)
    const b=await login('admin@test')
    await db.exec("update classora.sessions set expires_at=now()-interval '1 minute'")
    await call('/auth/me',401,b.access_token)
    await login('admin@test',401,'bad')
    await login('admin@test',429)
  })
})
