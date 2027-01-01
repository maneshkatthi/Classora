// Local only. Requires the student .release-test build, Chrome and signals.pdf.
import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {readFile} from 'node:fs/promises'
import {setTimeout as sleep} from 'node:timers/promises'
import express from 'express'
import {app} from '../src/app.ts'
import {services} from '../src/classroom.ts'
import {supabase} from '../src/auth.ts'
import {localGateway} from './local-gateway.mjs'

const root=new URL('../../',import.meta.url)
const {chromium}=createRequire(new URL('student-portal/package.json',root))('playwright-core')
const pdf=await readFile(new URL('../.release-test/files/signals.pdf',import.meta.url))
const dir=fileURLToPath(new URL('student-portal/.release-test/',root))
const tus='/storage/v1/upload/resumable/sign'
const delay=Number(process.env.LOCAL_VERIFY_MS||350)
test('10 concurrent students and one board on loopback',{timeout:240000},async t=>{
  const {db,provider}=await localGateway(t)
  const rolls=Array.from({length:10},(_,i)=>'EC'+(10+i)+'05')
  for(const roll of rolls)await db.query('insert into classora.students(roll_number) values ($1)',[roll])
  const data=new Map(),ips=new Set(),busy=new Map(),errors=[]
  let batch=false,started=0,finished=0,checking=0,peak=0,reads=0
  const gate=Promise.withResolvers(),allStarted=Promise.withResolvers()
  const site=express()
  const server=site.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{gate.resolve();server.close();server.closeAllConnections()})
  const origin='http://127.0.0.1:'+server.address().port
  const cfg={url:origin,key:'fixture',secret:'fixture-private'}
  const mock=async(url,init)=>{
    const path=new URL(url).pathname,id=path.split('/').pop()
    if(!path.startsWith('/storage/'))return provider(url,init)
    if(path.includes('/upload/sign/'))return Response.json({url:path+'?token='+id})
    if(path.includes('/object/sign/'))return Response.json({signedURL:'/object/sign/'+id+'?token=local'})
    const bytes=data.get(id)
    if(!bytes)return new Response(null,{status:404})
    peak=Math.max(peak,++checking)
    await sleep(delay)
    checking--
    return new Response(bytes,{headers:{'Content-Length':String(bytes.length)}})
  }
  site.use((r,s,next)=>{
    ips.add(r.ip)
    s.on('finish',()=>{
      if(!batch)return
      if(r.path.endsWith('/complete')&&s.statusCode===200)finished++
      if(s.statusCode>=400&&r.path.startsWith('/api/')&&s.statusCode!==429)errors.push([r.path,s.statusCode])
    })
    next()
  })
  site.use(tus,express.raw({type:()=>true,limit:'12mb'}),(r,s,next)=>{s.set('Tus-Resumable','1.0.0');next()})
  site.post(tus,async(r,s)=>{
    const meta=Object.fromEntries(r.get('Upload-Metadata').split(',').map(pair=>{
      const [k,v]=pair.trim().split(' ')
      return [k,Buffer.from(v,'base64').toString()]
    }))
    const id=meta.objectName
    if(!id||r.get('x-signature')!==id||data.has(id))return s.sendStatus(403)
    data.set(id,r.body||Buffer.alloc(0))
    if(batch){
      if(++started===10)allStarted.resolve()
      await gate.promise
    }
    s.set('Upload-Offset',String(data.get(id).length)).location(origin+tus+'/'+id).status(201).end()
  })
  site.patch(tus+'/:id',(r,s)=>{
    const id=r.params.id,prev=data.get(id)
    if(!prev||+r.get('Upload-Offset')!==prev.length||id!==r.get('x-signature'))return s.sendStatus(409)
    data.set(id,Buffer.concat([prev,r.body]))
    s.set('Upload-Offset',String(data.get(id).length)).status(204).end()
  })
  site.get('/storage/v1/object/sign/:id',(r,s)=>{
    if(batch&&started===10&&finished<10)reads++
    s.type('application/pdf').send(data.get(r.params.id))
  })
  const api=app(supabase(cfg,mock),services(cfg,mock))
  site.use((r,s,next)=>r.path.startsWith('/api/')?api(r,s):next())
    .use(express.static(dir)).get(/.*/,(_r,s)=>s.sendFile('index.html',{root:dir}))
  const browser=await chromium.launch({channel:'chrome',headless:true})
  t.after(()=>browser.close())
  const open=async roll=>{
    const page=await browser.newPage({serviceWorkers:'block'})
    page.setDefaultTimeout(60000)
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
    page.on('response',async res=>{
      if(res.status()===429){
        const code=(await res.json()).error.code
        if(code==='VERIFICATION_BUSY')busy.set(roll,(busy.get(roll)||0)+1)
        else errors.push([roll,code])
      }
    })
    await page.goto(origin)
    await page.getByLabel('Search roll number').fill(roll.slice(-2))
    await page.getByText(roll,{exact:true}).click()
    await page.getByText('DLD',{exact:true}).first().waitFor()
    return page
  }
  const upload=async(page,i)=>{
    await page.getByLabel('Upload presentation file').setInputFiles({
      name:'deck'+i+'.pdf',mimeType:'application/pdf',buffer:Buffer.concat([pdf,Buffer.alloc(i,10)])})
    await page.getByRole('button',{name:'Replace',exact:true}).waitFor()
  }
  const board=await open('EC050')
  await upload(board,0)
  const pages=await Promise.all(rolls.map(open))
  batch=true
  const start=Date.now()
  const uploads=Promise.allSettled(pages.map((p,i)=>upload(p,i+1)))
  await Promise.race([allStarted.promise,uploads])
  assert.equal(started,10)
  console.log('10 transfers started',Date.now()-start,'ms')
  const view=Date.now()
  await board.getByRole('button',{name:'Present',exact:true}).click()
  const slide=async n=>{
    if(n!==1)await board.getByRole('combobox',{name:'Slide',exact:true}).selectOption(String(n))
    const canvas=board.locator('canvas[aria-label="Slide '+n+' of 48"]')
    await canvas.waitFor()
    await board.waitForFunction(n=>{
      const c=document.querySelector('canvas[aria-label="Slide '+n+' of 48"]')
      if(!c||!c.width||!c.height)return false
      const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data
      let ink=0
      for(let j=0;j<pixels.length;j+=16)if(pixels[j]<160&&pixels[j+3]&&++ink>100)return true
      return false
    },n)
    console.log('Rendered',n,'at',Date.now()-view,'ms, completed uploads',finished)
  }
  await slide(1)
  assert.ok(reads>0)
  const released=Date.now()
  gate.resolve()
  await slide(24)
  await slide(48)
  const results=await uploads
  const rows=(await db.query("select s.roll_number,f.id from classora.files f join classora.students s on s.id=f.student_id where f.status='active'")).rows
  console.log({delay,elapsedAfterRelease:Date.now()-released,ips,reads,finished,peak,busy,errors,active:rows.length})
  assert.deepEqual([...ips],['127.0.0.1'])
  assert.deepEqual(errors,[])
  const pending=(await db.query("select status,count(*)::int as count from classora.files group by status")).rows
  console.log({pending,uiSuccess:results.filter(r=>r.status==='fulfilled').length,
    totalBusy:[...busy.values()].reduce((a,b)=>a+b,0),stored:data.size})
  for(const [i,roll] of ['EC050',...rolls].entries()){
    const row=rows.find(r=>r.roll_number===roll)
    if(!row){ console.log('No active file for',roll);continue }
    assert.ok(data.get(row.id).equals(Buffer.concat([pdf,Buffer.alloc(i,10)])))
  }
  assert.equal(finished,10)
  assert.equal(rows.length,11)
  for(const result of results)if(result.status==='rejected')throw result.reason
  assert.equal((await db.query('select * from classora.upload_grants')).rows.length,0)
})
