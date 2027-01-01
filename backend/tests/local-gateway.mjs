import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
const root=new URL('../../',import.meta.url)
export async function localGateway(t){
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz default now(),
      banned_until timestamptz, deleted_at timestamptz);
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);
  `)
  const migrations=new URL('supabase/migrations/',root)
  for(const file of (await readdir(migrations)).filter(f=>f.endsWith('.sql')).sort()){
    await db.exec(await readFile(new URL(file,migrations),'utf8'))
  }
  const admin=randomUUID(),cr=randomUUID()
  await db.query("insert into auth.users(id,email) values ($1,'admin@example.test'),($2,'cr@example.test')",[admin,cr])
  await db.query("select classora.bootstrap_admin($1,'Test Admin')",[admin])
  await db.exec("insert into classora.students(roll_number) values ('EC105'),('EC205'),('EC050'); insert into classora.subjects(name) values('DLD')")
  const provider=async(url,init)=>{
    const b=JSON.parse(init.body)
    if(url.endsWith('grant_type=password')){
      const id=b.email==='admin@example.test'?admin:cr
      return Response.json({user:{id},access_token:'stub',expires_at:Math.floor(Date.now()/1000)+3600})
    }
    const auth=url.endsWith('/classora_session')
    assert.ok(auth||url.endsWith('/classora_classroom'))
    return db.transaction(async tx=>{
      await tx.exec('set local role service_role')
      const {rows}=auth?
        await tx.query('select public.classora_session($1,$2,$3,$4,$5) as result',[b.op,b.fingerprint,b.account??null,b.deadline??null,b.replacement??null]):
        await tx.query('select public.classora_classroom($1,$2) as result',[b.op,b.p])
      return Response.json(rows[0].result)
    })
  }
  return {db,provider,cr}
}
