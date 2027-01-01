import type {config} from './config.ts'

export class Problem extends Error {
  status:number
  constructor(code:string,status=400){super(code); this.status=status}
}
export type Row = Record<string,any>
export type Query = (op:string,p:Row)=>Promise<any>
export const uuid = (x:unknown) => {
  if(typeof x!=='string'|| !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x)) throw new Problem('INVALID_ID')
  return x
}
export function roll(x:unknown) {
  if(typeof x!=='string'|| !/^[a-z0-9_-]{1,32}$/i.test(x.trim())) throw new Problem('INVALID_ROLL')
  return x.trim().toUpperCase()
}
export function preview(csv:unknown,existing:string[]){
  if(typeof csv!=='string'||Buffer.byteLength(csv)>500000) throw new Problem('INVALID_CSV')
  const rows=csv.replace(/^\uFEFF/,'').split(/\r\n?|\n/)
  if(rows.length>5002) throw new Problem('TOO_MANY_ROWS')
  const seen=new Set<string>(), known=new Set(existing)
  const valid_new:string[]=[], already_existing:string[]=[], duplicates_in_file:string[]=[]
  const invalid_rows:{row:number,value:string,reason:string}[]=[]
  let empty_rows_skipped=0
  rows.forEach((raw,i)=>{
    const value=raw.trim().replace(/^"([^"]*)"$/,'$1')
    if(i===0 && /^roll[ _-]?(number|no)$/i.test(value)) return
    if(!value){empty_rows_skipped++;return}
    try {
      const r=roll(value)
      if(seen.has(r)) duplicates_in_file.push(r)
      else if(known.has(r)) already_existing.push(r)
      else valid_new.push(r)
      seen.add(r)
    } catch { invalid_rows.push({row:i+1,value,reason:'Expected one roll number per line'}) }
  })
  if(valid_new.length>5000) throw new Problem('TOO_MANY_ROWS')
  return {valid_new,already_existing,duplicates_in_file,invalid_rows,empty_rows_skipped}
}
export function verify(format:string, bytes:Buffer) {
  const text=bytes.toString('latin1')
  let ok=false
  if(format==='PDF') ok=/^%PDF-\d\.\d/.test(text) && text.slice(-1024).includes('%%EOF')
  else if(['PPTX','DOCX','XLSX'].includes(format)){
    const part=format==='PPTX'?'ppt/presentation.xml':format==='DOCX'?'word/document.xml':'xl/workbook.xml'
    ok=text.startsWith('PK\x03\x04') && text.includes('[Content_Types].xml') &&
      text.includes(part) && text.slice(-65557).includes('PK\x05\x06')
  } else {
    const stream=format==='PPT'?'PowerPoint Document':format==='DOC'?'WordDocument':'Workbook'
    ok=bytes.subarray(0,8).toString('hex')==='d0cf11e0a1b11ae1' && bytes.includes(Buffer.from(stream+'\0','utf16le'))
  }
  if(!ok) throw new Problem('INVALID_FORMAT')
}

// Per process. Waiters retain metadata only, never a file buffer or a DB connection.
function verificationQueue(check:(file:Row)=>Promise<void>){
  const jobs=new Map<string,Promise<void>>()
  const waiting:Array<()=>void>=[]
  let active=0
  async function run(file:Row){
    if(active<2) active++
    else {
      if(waiting.length>=10) throw new Problem('VERIFICATION_BUSY',429)
      await new Promise<void>((resolve,reject)=>{
        const start=()=>{clearTimeout(timer);resolve()}
        const timer=setTimeout(()=>{
          waiting.splice(waiting.indexOf(start),1)
          reject(new Problem('VERIFICATION_BUSY',429))
        },20000)
        waiting.push(start)
      })
    }
    try { await check(file) }
    finally {
      // Hand the slot directly to the oldest waiter, even after a failed check.
      const next=waiting.shift()
      if(next) next()
      else active--
    }
  }
  return (file:Row)=>{
    const existing=jobs.get(file.id)
    if(existing)return existing
    const job=run(file).finally(()=>jobs.delete(file.id))
    jobs.set(file.id,job)
    return job
  }
}

export function services(cfg:ReturnType<typeof config>,send:typeof fetch=fetch){
  const headers:Record<string,string>={apikey:cfg.secret,'Content-Type':'application/json'}
  if(cfg.secret.startsWith('eyJ')) headers.Authorization='Bearer '+cfg.secret
  async function request(path:string,body:object,method='POST'){
    const res=await send(cfg.url+path,{method,headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(10000)})
    if(!res.ok) throw new Error('Upstream failure')
    return res.json()
  }
  const query:Query=async(op,p)=>{
    const data=await request('/rest/v1/rpc/classora_classroom',{op,p})
    if(data?.error){
      const code=data.error
      throw new Problem(code,code==='NOT_FOUND'?404:['SUBJECT_LOCKED','FORBIDDEN'].includes(code)?403:code==='TOO_MANY_REQUESTS'?429:409)
    }
    return data
  }
  const bucket='classora-private', base='/storage/v1/object'
  const path=(id:string)=>bucket+'/'+uuid(id)
  let nextSweep=0
  return {
    query,
    async sweep(){
      if(Date.now()<nextSweep) return
      nextSweep=Date.now()+300000
      try{
        const ids:string[]=await query('cleanup',{})
        if(ids.length){
          await request(base+'/'+bucket,{prefixes:ids.map(uuid)},'DELETE')
          await query('cleaned',{ids})
        }
      } catch { nextSweep=Date.now()+30000 }
    },
    async upload(file:Row){
      if(!('upload_token' in file)||!file.secret_hash) throw new Error('Upload migration required')
      let token=file.upload_token
      if(!token){
        const signed=await request(base+'/upload/sign/'+path(file.id),{})
        token=new URL(signed.url,cfg.url).searchParams.get('token')
        if(!token) throw new Error('Missing upload capability')
        const saved=await query('save_upload_grant',{id:file.id,secret_hash:file.secret_hash,token})
        token=saved.token
      }
      if(!token) throw new Error('Missing upload capability')
      return {endpoint:cfg.url+'/storage/v1/upload/resumable/sign',bucket,object_key:file.id,token,upsert:false,expires_at:file.expires_at}
    },
    async sign(id:string){
      const {signedURL}=await request(base+'/sign/'+path(id),{expiresIn:600})
      if(typeof signedURL!=='string'||!signedURL.startsWith('/object/sign/')) throw new Error('Invalid storage response')
      return cfg.url+'/storage/v1'+signedURL
    },
    inspect:verificationQueue(async file=>{
        const res=await send(cfg.url+base+'/authenticated/'+path(file.id),{headers,redirect:'error',signal:AbortSignal.timeout(25000)})
        if(!res.ok) throw new Problem('UPLOAD_INCOMPLETE',409)
        if(Number(res.headers.get('content-length'))!==file.file_size_bytes){
          await res.body?.cancel()
          throw new Problem('SIZE_MISMATCH',409)
        }
        const bytes=Buffer.from(await res.arrayBuffer())
        if(bytes.length!==file.file_size_bytes) throw new Problem('UPLOAD_INCOMPLETE',409)
        verify(file.detected_format,bytes)
    })
  }
}
export type Services = ReturnType<typeof services>
