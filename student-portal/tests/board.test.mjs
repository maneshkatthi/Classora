import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {once} from 'node:events'
import {chromium} from 'playwright-core'
import {extname} from 'node:path'

import {makePdf} from './pdf-fixture.mjs'

test('production shell, device PDF preparation, navigation, replacement and recovery',async t=>{
  const root=new URL('../.board-test/',import.meta.url)
  const pdf=makePdf()
  const subject={id:'math',name:'Mathematics',student_uploads_enabled:true}
  const versions=['a','b','c']
  const downloads=[]
  let broken=false
  let removed=false
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname
    const json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({success:true,data}))}
    if(path==='/api/v1/public/subjects')return json({subjects:removed?[]:[subject]})
    if(path==='/api/v1/presentations/a/view')return json({version_id:'a',subject_id:'math',subject_name:subject.name,
      roll_number:'EC001',detected_format:'PDF',viewer_mode:'NATIVE_PDF',view_url:'/objects/a',download_url:'/objects/a',download_filename:'a.pdf'})
    if(path==='/api/v1/subjects/math/offline-manifest')return json({subject,presentations:versions.map((version_id,i)=>({
      version_id,subject_id:subject.id,roll_number:'EC00'+(i+1),detected_format:i===2?'PPTX':'PDF',
      original_filename:version_id+(i===2?'.pptx':'.pdf'),file_size_bytes:pdf.length,readiness:'Submitted'
    }))})
    if(path==='/api/v1/presentations/download-urls'){
      let body=''
      for await(const chunk of req)body+=chunk
      return json({files:JSON.parse(body).version_ids.map(version_id=>({version_id,url:'/objects/'+version_id+'?token=temporary'}))})
    }
    if(path.startsWith('/objects/')){
      downloads.push(path)
      res.setHeader('Content-Type','application/pdf')
      return res.end(broken?Buffer.alloc(pdf.length):pdf)
    }
    if(path.startsWith('/api/'))return json({})
    try{
      const asset=path==='/'||path==='/browse'||path.startsWith('/present/')?'index.html':path.slice(1)
      const url=new URL(asset,root)
      if(!url.href.startsWith(root.href))throw Error()
      const buffer=await readFile(url)
      res.setHeader('Content-Type',({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.wasm':'application/wasm','.png':'image/png'})[extname(asset)]||'application/octet-stream')
      res.end(buffer)
    }catch{res.writeHead(404).end()}
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const origin='http://127.0.0.1:'+server.address().port
  const browser=await chromium.launch({channel:process.env.CLASSORA_BROWSER||'chrome',headless:true})
  t.after(()=>browser.close())
  const context=await browser.newContext({hasTouch:true,viewport:{width:1280,height:720}})
  await context.addInitScript(()=>{
    window.locks=0
    Object.defineProperty(navigator,'wakeLock',{value:{async request(){
      window.locks++
      return {released:false,release(){this.released=true;window.locks--;return Promise.resolve()}}
    }}})
  })
  await context.route(/^https:\/\//,route=>route.abort())
  let page=await context.newPage()
  const errors=[]
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
  page.on('pageerror',e=>errors.push(e.message))
  const button=name=>page.getByRole('button',{name,exact:true})
  const text=label=>page.getByText(label,{exact:true})
  const ready=async n=>{await text('Ready').nth(n-1).waitFor();assert.equal(await text('Ready').count(),n)}
  const slide=async n=>{await page.locator('canvas[aria-label="Slide '+n+' of 2"]').waitFor()}
  const open=async path=>{
    page.setDefaultTimeout(10000)
    await page.goto(origin+path,{waitUntil:'domcontentloaded'})
  }
  try{
    await open('/browse')
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null)
    await text('Online only').waitFor()
    await page.getByLabel('Filter by roll number').fill('01')
    assert.equal(await button('Present').count(),1)
    await page.getByLabel('Filter by roll number').fill('')
    await page.getByLabel('Prepare EC001').check()
    await button('Prepare selected (1)').tap()
    await ready(1)
    await button('Prepare subject').tap()
    await ready(2)
    assert.deepEqual(downloads,['/objects/a','/objects/b'])
    const urls=await page.evaluate(async()=>{const urls=[];for(const key of await caches.keys())for(const r of await (await caches.open(key)).keys())urls.push(r.url);return urls})
    assert.ok(urls.some(x=>x.includes('pdf.worker')))
    assert.ok(!urls.some(x=>x.includes('/api/')||x.includes('token=')||x.includes('/objects/')))
    await context.setOffline(true)
    await page.close()
    page=await context.newPage()
    await open('/browse')
    await ready(2)
    await button('Present').first().tap()
    await slide(1)
    assert.equal(await page.evaluate(()=>window.locks),1)
    await button('Enter fullscreen').click()
    await button('Exit fullscreen').waitFor()
    await button('Next slide').tap()
    await slide(2)
    assert.deepEqual(await page.locator('canvas').evaluate(c=>Array.from(c.getContext('2d').getImageData(10,10,1,1).data)),[0,0,255,255])
    await button('Next presentation').tap()
    await slide(1)
    await button('Exit fullscreen').waitFor()
    await page.getByLabel('Choose presentation').selectOption('a')
    await button('Resume slide 2').tap()
    await slide(2)
    await page.reload({waitUntil:'domcontentloaded'})
    await button('Resume slide 2').tap()
    await slide(2)
    await button('Previous slide').tap()
    await slide(1)
    await page.getByRole('combobox',{name:'Slide',exact:true}).selectOption('2')
    await slide(2)
    await button('Exit fullscreen').click({timeout:500}).catch(()=>{})
    await button('Exit').click()
    await ready(2)
    assert.equal(await page.evaluate(()=>window.locks),0)
    versions[0]='new'
    await context.setOffline(false)
    await text('Outdated').waitFor()
    await page.evaluate(()=>Object.defineProperty(navigator.storage,'estimate',{configurable:true,value:async()=>({quota:5,usage:5})}))
    await button('Prepare subject').tap()
    await page.getByText(/Not enough space/).waitFor()
    assert.equal(downloads.length,2)
    await page.evaluate(()=>delete navigator.storage.estimate)
    broken=true
    await button('Retry').tap()
    await page.getByText(/Invalid PDF|could not be opened|InvalidPDF|invalid pdf/i).waitFor()
    broken=false
    await button('Retry').tap()
    await ready(2)
    assert.deepEqual(downloads.slice(2),['/objects/new','/objects/new'])
    await button('Present').first().tap()
    await slide(1)
    assert.equal(await button('Resume slide 2').count(),0)
    await open('/browse')
    await ready(2)
    await button('Clear offline files').tap()
    await button('Clear files').tap()
    await text('Unavailable').first().waitFor()
    await context.setOffline(true)
    await page.reload()
    await text('Unavailable').first().waitFor()
    assert.equal(await text('Ready').count(),0)
    await context.setOffline(false)
    await button('Prepare subject').click()
    await ready(2)
    // A second tab in this disposable profile shares the board's local copies.
    const shared=await context.newPage()
    await shared.goto(origin+'/browse')
    await shared.getByText('Ready',{exact:true}).nth(1).waitFor()
    await shared.close()
    const separate=await browser.newContext()
    await separate.route(/^https:\/\//,route=>route.abort())
    const other=await separate.newPage()
    await other.goto(origin+'/browse')
    await other.getByText('Unavailable',{exact:true}).first().waitFor()
    assert.equal(await other.getByText('Ready',{exact:true}).count(),0)
    await separate.close()
    await button('Clear offline files').click()
    await button('Cancel').click()
    await page.reload()
    await ready(2)
    // Simulate eviction only on the temporary test origin. Keep the app shell.
    const cdp=await context.newCDPSession(page)
    await cdp.send('Storage.clearDataForOrigin',{origin,storageTypes:'indexeddb'})
    await cdp.detach()
    await page.reload()
    await text('Unavailable').first().waitFor()
    assert.equal(await text('Ready').count(),0)
    await button('Prepare subject').click()
    await ready(2)
    removed=true
    await button('Refresh').click()
    await page.getByText('No presentations found',{exact:true}).waitFor()
    await context.setOffline(true)
    await page.close()
    page=await context.newPage()
    assert.equal(await page.evaluate(()=>navigator.onLine),false)
    await open('/')
    await page.getByText(/Connect to the internet to prepare/).waitFor()
    await context.setOffline(false)
    removed=false
    versions[0]='a'
    await page.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('Blocked','SecurityError')}}))
    await open('/browse')
    await page.getByText(/Device storage unavailable/).waitFor()
    assert.equal(await button('Prepare subject').isDisabled(),true)
    await button('Present').first().click()
    await slide(1)
    assert.deepEqual(errors,[])
  }catch(e){
    console.error(errors,await page.locator('body').innerText().catch(()=>''));throw e
  }
})
