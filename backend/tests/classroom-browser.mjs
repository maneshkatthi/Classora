// Opt-in, synthetic files only. No hosted credentials or network destinations.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {once} from 'node:events'
import express from 'express'
import {localGateway} from './local-gateway.mjs'
import {app} from '../src/app.ts'
import {supabase} from '../src/auth.ts'
import {services,verify} from '../src/classroom.ts'
const root=new URL('../../',import.meta.url)
const {chromium}=createRequire(new URL('student-portal/package.json',root))('playwright-core')
const file=name=>fileURLToPath(new URL('backend/.release-test/files/'+name,root))
const button=(page,name)=>page.getByRole('button',{name,exact:true})
const decks=['signals.pdf','logic.pptx','logic.ppt']
const topics=['topics.docx','topics.xlsx','topics.xls','topics.doc']
test('Office and PDF fixtures match the expected format and reject mismatches',async()=>{
  for(const name of [...decks,...topics]){
    const bytes=await readFile(file(name))
    verify(name.split('.')[1].toUpperCase(),bytes)
    assert.throws(()=>verify(name===decks[0]?'PPTX':'PDF',bytes))
  }
})
test('Chrome classroom workflows',{timeout:180000},async t=>{
  const {db,provider,cr}=await localGateway(t)
  await db.query("insert into classora.management_users(id,role,display_name) values($1,'CR','Rep')",[cr])
  const listen=async api=>{
    const server=api.listen(0,'127.0.0.1')
    await once(server,'listening')
    t.after(()=>server.close())
    return 'http://127.0.0.1:'+server.address().port
  }
  const data=new Map(),limits=new Map()
  let dropped=false,resumed=false,rejected=false
  const tus='/storage/v1/upload/resumable/sign'
  const storage=express().use((r,s,next)=>{
    s.set({'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Expose-Headers':'*',
      'Access-Control-Allow-Methods':'GET, HEAD, POST, PATCH, OPTIONS','Tus-Resumable':'1.0.0'})
    if(r.method==='OPTIONS')return s.sendStatus(204)
    next()
  }).use(express.raw({type:()=>true,limit:'26mb'}))
  storage.post(tus,(r,s)=>{
    const meta=Object.fromEntries(r.get('Upload-Metadata').split(',').map(pair=>{
      const [k,v]=pair.trim().split(' ')
      return [k,Buffer.from(v,'base64').toString()]
    }))
    const id=meta.objectName
    if(r.get('x-signature')!==id||data.has(id))return s.sendStatus(403)
    limits.set(id,r.get('Upload-Length'))
    data.set(id,r.body||Buffer.alloc(0))
    s.set('Upload-Offset',String(data.get(id).length)).location(origin+tus+'/'+id).status(201).end()
  })
  storage.head(tus+'/:id',(r,s)=>{
    const length=data.get(r.params.id).length
    t.diagnostic('HEAD '+length)
    if(dropped&&length===6291456)resumed=true
    s.set('Upload-Offset',String(length)).set('Upload-Length',limits.get(r.params.id)).end()
  })
  storage.patch(tus+'/:id',(r,s)=>{
    const id=r.params.id,prev=data.get(id)
    if(+r.get('Upload-Offset')!==prev.length||id!==r.get('x-signature'))return s.sendStatus(409)
    t.diagnostic('PATCH '+prev.length+' '+r.body.length)
    if(!dropped&&prev.length===6291456&&data.size>5){dropped=true;return r.socket.destroy()}
    if(dropped&&!rejected&&prev.length===6291456){rejected=true;return s.sendStatus(503)}
    data.set(id,Buffer.concat([prev,r.body]))
    s.set('Upload-Offset',String(data.get(id).length)).status(204).end()
  })
  storage.get('/storage/v1/object/sign/:id',(r,s)=>{
    if(r.query.download)s.attachment(r.query.download)
    else s.type('application/pdf')
    s.send(data.get(r.params.id))
  })
  const pdf=await readFile(file(decks[0]))
  const origin=await listen(storage)
  const cfg={url:origin,key:'fixture',secret:'fixture-private'}
  const mock=async(url,init)=>{
    const path=new URL(url).pathname,id=path.split('/').pop()
    if(!path.startsWith('/storage/'))return provider(url,init)
    if(path.includes('/upload/sign/'))return Response.json({url:path+'?token='+id})
    if(path.includes('/object/sign/'))return Response.json({signedURL:'/object/sign/'+id+'?token=local'})
    const bytes=data.get(id)
    return bytes?new Response(bytes,{headers:{'Content-Length':String(bytes.length)}}):new Response(null,{status:404})
  }
  const api=app(supabase(cfg,mock),services(cfg,mock))
  const urls=[origin]
  for(const name of ['student','management']){
    const dir=fileURLToPath(new URL(name+'-portal/.release-test/',root))
    urls.push(await listen(express().use((r,s,next)=>r.path.startsWith('/api/')?api(r,s):next())
      .use(express.static(dir)).get(/.*/,(_r,s)=>s.sendFile('index.html',{root:dir}))))
  }
  const browser=await chromium.launch({channel:'chrome',headless:true})
  t.after(()=>browser.close())
  const ctx=await browser.newContext({serviceWorkers:'block'})
  ctx.setDefaultTimeout(16000)
  await ctx.route('**/*',route=>urls.includes(new URL(route.request().url()).origin)?route.continue():route.abort())
  const c=await ctx.newPage(),student=await ctx.newPage()
  for(const page of [c,student]){
    page.on('pageerror',e=>console.error(e.message))
    page.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname)})
  }
  try{
    await c.goto(urls[2]+'/students')
    await c.locator('#cr-email').fill('cr@example.test')
    await c.locator('#cr-password').fill('disposable-test')
    await button(c,'Sign In to Dashboard').click()
    await button(c,'Import CSV').click()
    await c.locator('input[type=file]').last().setInputFiles({name:'class.csv',mimeType:'text/csv',
      buffer:Buffer.from('roll_number\r\nEC105\r\nEC305\r\nEC305\r\nEC405\r\nbad,roll\r\n')})
    await button(c,'Preview & Validate').click()
    await button(c,'Confirm Import (2)').click()
    await c.getByText('CSV Import Complete').waitFor()
    await button(c,'Done').click()
    const choose=async roll=>{
      await student.goto(urls[1])
      await student.getByLabel('Search roll number').fill('05')
      await student.getByText(roll,{exact:true}).click()
      await student.getByText('DLD',{exact:true}).first().waitFor()
    }
    await choose('EC405')
    await c.locator('tr').filter({hasText:'EC405'}).getByRole('button',{name:'Edit'}).click()
    await c.getByPlaceholder('e.g. 23H91A04B2').fill('EC505')
    await button(c,'Save Changes').click()
    await c.locator('tr').filter({hasText:'EC505'}).waitFor()
    await student.reload()
    await student.getByLabel('Search roll number').waitFor()
    await choose('EC505')
    await choose('EC305')
    await c.goto(urls[2]+'/topics')
    await c.getByLabel('Topic subject').selectOption({label:'DLD'})
    await c.getByLabel('EC305',{exact:true}).fill('Asynchronous counters')
    await button(c,'Save draft').click()
    await c.getByText('Private draft saved.').waitFor()
    await student.reload()
    await student.getByText('DLD',{exact:true}).first().waitFor()
    assert.equal(await student.getByText('Asynchronous counters').count(),0)
    await button(c,'Publish saved topics').click()
    await c.getByText('Assignments published.').waitFor()
    await student.reload()
    await student.getByText('Asynchronous counters').waitFor()
    const download=async(page,label)=>{
      const [item]=await Promise.all([page.waitForEvent('download'),button(page,label).click()])
      return readFile(await item.path())
    }
    for(const [idx,topic] of [...topics,'signals.pdf'].entries()){
      await c.goto(urls[2]+'/topics')
      await button(c,'Upload Draft').click()
      await c.locator('input[type=file]').last().setInputFiles(file(topic))
      await button(c,'Upload as Draft').click()
      await button(c,'Upload as Draft').waitFor({state:'hidden'})
      await student.reload()
      await student.getByText('DLD',{exact:true}).first().waitFor()
      if(!idx)assert.equal(await button(student,'Topic List').count(),0)
      else assert.equal(Buffer.compare(await download(student,'Topic List'),await readFile(file(topics[idx-1]))),0)
      await button(c,'Versions').click()
      await button(c,'Publish').click()
      const published=c.waitForResponse(r=>r.url().endsWith('/publish')&&r.request().method()==='POST')
      await button(c,'Publish to Students').click()
      assert.ok((await published).ok())
      await button(c,'Publish to Students').waitFor({state:'hidden'})
      await student.reload()
      assert.equal(Buffer.compare(await download(student,'Topic List'),await readFile(file(topic))),0)
      t.diagnostic('Published '+topic)
    }
    t.diagnostic('CSV import, draft privacy, publication and student download passed')
    // Force one more busy response than the original completion retry budget.
    const completions=[]
    const completePattern='**/api/v1/uploads/sessions/*/complete'
    await student.route(completePattern,route=>{
      completions.push(route.request().url())
      if(completions.length>5)return route.fallback()
      return route.fulfill({status:429,json:{success:false,error:{code:'VERIFICATION_BUSY'}}})
    })
    for(const [i,roll] of ['EC105','EC205','EC305'].entries()){
      await choose(roll)
      const before=data.size
      await student.getByLabel('Upload presentation file').setInputFiles(file(decks[i]))
      await button(student,'Replace').waitFor({timeout:60000})
      if(i===0){
        await student.unroute(completePattern)
        assert.equal(completions.length,6)
        assert.equal(new Set(completions).size,1)
        assert.equal(data.size,before+1)
        t.diagnostic('Five busy responses recovered on the same upload session with one stored file')
      }
      assert.equal(Buffer.compare(await download(student,'Download'),await readFile(file(decks[i]))),0)
      await button(student,'Present').click()
      if(i===0){
        for(const n of [1,24,48]){
          if(n!==1)await student.getByRole('combobox',{name:'Slide',exact:true}).selectOption(String(n))
          const canvas=student.locator('canvas[aria-label="Slide '+n+' of 48"]')
          await canvas.waitFor()
          assert.ok(await canvas.evaluate(el=>{
            const pixels=el.getContext('2d').getImageData(0,0,el.width,el.height).data
            let ink=0
            for(let j=0;j<pixels.length;j+=16)if(pixels[j]<160&&pixels[j+3])ink++
            return ink>100
          }))
        }
      }else{
        const embed=student.locator('iframe[src^="https://view.officeapps.live.com/"]')
        await embed.waitFor({state:'attached'})
        const target=new URL(await embed.getAttribute('src')).searchParams.get('src')
        assert.equal(new URL(target).origin,origin)
      }
      t.diagnostic(roll+' uploaded '+decks[i])
    }
    assert.ok(dropped&&rejected&&resumed,'TUS HEAD after interrupted PATCH and 503')
    await c.addInitScript(()=>Object.defineProperty(window,'showSaveFilePicker',{value:undefined,configurable:true}))
    await c.goto(urls[2]+'/submissions')
    await button(c,'Export ZIP').click()
    const zip=await download(c,'Save ZIP')
    let off=0
    const expected=new Map([['EC105.pdf',pdf],['EC205.pptx',await readFile(file('logic.pptx'))],['EC305.ppt',await readFile(file('logic.ppt'))]])
    while(zip.readUInt32LE(off)===0x04034b50){
      const len=zip.readUInt16LE(off+26),size=zip.readUInt32LE(off+18)
      const name=zip.toString('utf8',off+30,off+30+len)
      off+=30+len+zip.readUInt16LE(off+28)
      assert.equal(Buffer.compare(zip.subarray(off,off+size),expected.get(name)),0)
      expected.delete(name)
      off+=size
    }
    assert.equal(expected.size,0)
    assert.equal(zip.readUInt32LE(off),0x02014b50)
    t.diagnostic('ZIP fallback '+zip.length+' bytes matched originals')
    await c.evaluate(()=>{
      window.chunks=[]
      Object.defineProperty(window,'showSaveFilePicker',{value:async()=>({
        createWritable:async()=>({
          write:async bytes=>window.chunks.push(bytes.slice()),
          close:async()=>{window.written=await new Blob(window.chunks).arrayBuffer()},
          abort:async()=>{window.chunks=[]}
        })
      })})
    })
    await button(c,'Save ZIP').click()
    await c.waitForFunction(()=>!!window.written)
    const streamed=await c.evaluate(async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',window.written))))
    assert.deepEqual(streamed,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',zip))))
    t.diagnostic('Writable stream fixture and fallback ZIP identical')
    const board=await browser.newContext({hasTouch:true})
    board.setDefaultTimeout(18000)
    const page=await board.newPage()
    await page.goto(urls[1]+'/browse')
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
    await page.getByLabel('Prepare EC105').check()
    await button(page,'Prepare selected (1)').tap()
    await page.getByText('Ready',{exact:true}).waitFor()
    assert.equal(await page.getByText('Online only',{exact:true}).count(),2)
    await board.setOffline(true)
    await page.reload({waitUntil:'domcontentloaded'})
    await page.getByText('Ready',{exact:true}).waitFor()
    await button(page,'Present').first().tap()
    const slide=n=>page.locator('canvas[aria-label="Slide '+n+' of 48"]').waitFor()
    await slide(1)
    await page.getByRole('combobox',{name:'Slide',exact:true}).selectOption('24')
    await slide(24)
    await page.reload({waitUntil:'domcontentloaded'})
    await button(page,'Resume slide 24').tap()
    await slide(24)
    await board.close()
    t.diagnostic('48-page PDF offline reload and resume passed')
  }catch(e){
    for(const p of [c,student])console.log((await p.locator('body').innerText()).slice(-430))
    throw e
  }
})
