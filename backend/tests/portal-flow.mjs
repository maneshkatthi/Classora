import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { once } from 'node:events'
import express from 'express'
const root=new URL('../../',import.meta.url)
const {chromium}=createRequire(new URL('student-portal/package.json',root))('playwright-core')
const portals=['student-portal','management-portal']
export async function portalFlow(t,api,cr,credentials){
  const urls=[]
  const writes=[]
  for(const name of portals){
    const dir=fileURLToPath(new URL(name+'/.release-test/',root))
    const server=express().use((req,res,next)=>{
      if(!req.path.startsWith('/api/v1/'))return next()
      if(req.method!=='GET')writes.push(req.path)
      api(req,res)
    }).use(express.static(dir)).get(/.*/,(_req,res)=>res.sendFile('index.html',{root:dir})).listen(0,'127.0.0.1')
    await once(server,'listening')
    t.after(()=>server.close())
    urls.push('http://127.0.0.1:'+server.address().port)
  }
  const browser=await chromium.launch({channel:process.env.CLASSORA_BROWSER||'chrome',headless:true})
  t.after(()=>browser.close())
  const ctx=await browser.newContext({permissions:['clipboard-read','clipboard-write']})
  await ctx.route('**/*',route=>urls.some(origin=>route.request().url().startsWith(origin+'/'))?route.continue():route.abort())
  ctx.setDefaultTimeout(8000)
  const errors=[]
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
  const student=await ctx.newPage()
  await student.goto(urls[0])
  await student.getByLabel('Search roll number').fill('05')
  await student.getByText('EC105',{exact:true}).waitFor()
  assert.equal(await student.getByRole('listitem').count(),2)
  await student.getByText('EC105',{exact:true}).click()
  await student.getByText('DLD',{exact:true}).first().waitFor()
  const a=await ctx.newPage()
  async function login(page,email,path){
    await page.goto(urls[1]+path)
    await page.locator('#cr-email').fill(credentials[email].email)
    await page.locator('#cr-password').fill(credentials[email].password)
    await page.getByRole('button',{name:'Sign In to Dashboard'}).click()
  }
  const button=name=>a.getByRole('button',{name,exact:true})
  await login(a,'admin','/students')
  await button('Assign CR').waitFor()
  await a.waitForURL(urls[1]+'/')
  for(const width of [1280,390]){
    await a.setViewportSize({width,height:800})
    assert.deepEqual(await a.locator('main section button').allTextContents(),['Assign CR','Remove CR','Delete Subject','Delete Admin'])
    assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  await a.goto(urls[1]+'/admin/reset')
  await button('Delete Subject').click()
  await a.getByLabel('Delete Subject target').selectOption({label:'DLD'})
  await button('Delete Subject').last().click()
  await button('Cancel').click()
  assert.equal(writes.filter(p=>p.includes('admin/subjects')).length,0)
  await button('Assign CR').click()
  await a.getByLabel('Assign CR target').selectOption(cr)
  await button('Assign CR').last().click()
  await a.getByText(/Assign CR completed/).waitFor()
  const c=await ctx.newPage()
  await login(c,'cr','/readiness')
  await c.getByRole('button',{name:'Copy all subjects'}).click()
  await c.getByText('Copied all subjects.').waitFor()
  assert.equal(await c.evaluate(()=>navigator.clipboard.readText()),'DLD Pending List: All submitted')
  await c.goto(urls[1]+'/admin/users')
  await c.waitForURL(urls[1]+'/')
  assert.equal(await c.getByText('Classora Admin').count(),0)
  await a.bringToFront()
  await button('Remove CR').click()
  await a.getByLabel('Remove CR target').selectOption(cr)
  await button('Remove CR').last().click()
  await button('Remove CR').last().click()
  await a.getByText(/Remove CR completed/).waitFor()
  await c.reload()
  await c.locator('#cr-email').waitFor()
  await button('Log out').click()
  await a.locator('#cr-email').waitFor()
  assert.deepEqual(errors,[])
}

export async function boardFlow(t,api,replace){
  const dir=fileURLToPath(new URL('student-portal/.release-test/',root))
  const server=express().use((req,res,next)=>req.path.startsWith('/api/v1/')?api(req,res):next())
    .use(express.static(dir)).get(/.*/,(_req,res)=>res.sendFile('index.html',{root:dir})).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const browser=await chromium.launch({channel:'chrome',headless:true})
  t.after(()=>browser.close())
  const ctx=await browser.newContext({hasTouch:true})
  const page=await ctx.newPage()
  page.setDefaultTimeout(9000)
  let reads=0
  page.on('response',r=>{if(r.ok()&&r.url().includes('/storage/v1/object/sign/'))reads++})
  const button=name=>page.getByRole('button',{name,exact:true})
  const open=async()=>{
    await page.goto('http://127.0.0.1:'+server.address().port+'/browse')
    await page.getByRole('tab',{name:'Test',exact:true}).click()
  }
  const prepare=async()=>{
    await button('Prepare subject').waitFor()
    await button('Prepare subject').click()
    await page.getByText('Ready',{exact:true}).first().waitFor()
  }
  await open()
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  await prepare()
  assert.equal(reads,1)
  await ctx.setOffline(true)
  await open()
  await button('Present').first().click()
  await page.locator('canvas[aria-label="Slide 1 of 2"]').waitFor()
  await ctx.setOffline(false)
  await open()
  await page.getByText('Ready',{exact:true}).waitFor()
  assert.ok(await button('Prepare subject').isDisabled())
  assert.equal(reads,1)
  await replace()
  await open()
  await prepare()
  assert.equal(reads,2)
  const clean=await page.evaluate(async()=>{
    for(const name of await caches.keys()){
      for(const req of await (await caches.open(name)).keys())if(/token=|storage\/v1|\/api\//.test(req.url))return false
    }
    const db=await new Promise(resolve=>{
      const req=indexedDB.open('classora-board')
      req.onsuccess=()=>resolve(req.result)
    })
    for(const store of db.objectStoreNames){
      const rows=await new Promise(resolve=>{
        const req=db.transaction(store).objectStore(store).getAll()
        req.onsuccess=()=>resolve(req.result)
      })
      if(/token=|storage\/v1/.test(JSON.stringify(rows)))return false
    }
    db.close()
    return true
  })
  assert.ok(clean)
  await button('Clear offline files').click()
  await button('Clear files').click()
  await page.getByText('Unavailable',{exact:true}).first().waitFor()
}
