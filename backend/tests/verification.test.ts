import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {services} from '../src/classroom.ts'

const pdf='%PDF-1.4\n%%EOF'
const file=()=>({id:randomUUID(),file_size_bytes:pdf.length,detected_format:'PDF'})
const cfg={url:'http://127.0.0.1',key:'test',secret:'fixture',port:4000}
const response=()=>new Response(pdf,{headers:{'Content-Length':String(pdf.length)}})
function gate(){
  let resolve!:()=>void
  const promise=new Promise<void>(done=>{resolve=done})
  return {promise,resolve}
}

test('verification FIFO bounds concurrency, coalesces duplicates and releases failed slots',async()=>{
  const files=Array.from({length:13},file)
  const order:string[]=[]
  const release=gate()
  const storage=services(cfg,async url=>{
    const id=String(url).split('/').pop()!
    order.push(id)
    await release.promise
    if(id===files[0].id)throw new Error('interrupted')
    return response()
  })
  const jobs=files.slice(0,12).map(f=>storage.inspect(f))
  assert.equal(storage.inspect(files[5]),jobs[5])
  await assert.rejects(storage.inspect(files[12]),{message:'VERIFICATION_BUSY',status:429})
  assert.deepEqual(order,files.slice(0,2).map(f=>f.id))
  release.resolve()
  await Promise.all([assert.rejects(jobs[0],/interrupted/),...jobs.slice(1)])
  await storage.inspect(files[12])
  assert.deepEqual(order,files.map(f=>f.id))
})

test('expired waiter never downloads and can retry the same session',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const release=gate()
  let reads=0
  const storage=services(cfg,async()=>{
    reads++
    await release.promise
    return response()
  })
  const active=[storage.inspect(file()),storage.inspect(file())]
  const waiting=file()
  const expired=assert.rejects(storage.inspect(waiting),{message:'VERIFICATION_BUSY',status:429})
  t.mock.timers.tick(20000)
  await expired
  release.resolve()
  await Promise.all(active)
  assert.equal(reads,2)
  await storage.inspect(waiting)
  assert.equal(reads,3)
})
