import type {PublicPresentation,PublicSubject} from '@/types/api'

export type Manifest={subject:PublicSubject; presentations:PublicPresentation[]}
export type Saved={subjectId:string;roll:string;version:string;blob:Blob}
type Store='catalog'|'files'|'position'
let dbPromise:Promise<IDBDatabase>|undefined

function database(){
  if(!dbPromise) {
    dbPromise=new Promise<IDBDatabase>((resolve,reject)=>{
      const open=indexedDB.open('classora-board',1)
      open.onupgradeneeded=()=>{
        for(const store of ['catalog','files','position']) open.result.createObjectStore(store)
      }
      open.onerror=()=>reject(open.error)
      open.onsuccess=()=>{
        open.result.onversionchange=()=>{open.result.close();dbPromise=undefined}
        resolve(open.result)
      }
    })
    dbPromise.catch(()=>{dbPromise=undefined})
  }
  return dbPromise
}

async function operation<T>(name:Store,write:boolean,run:(store:IDBObjectStore)=>IDBRequest):Promise<T>{
  const db=await database()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(name,write?'readwrite':'readonly')
    const job=run(tx.objectStore(name))
    tx.oncomplete=()=>resolve(job.result)
    tx.onabort=()=>reject(tx.error??job.error)
  })
}
export const manifests=()=>operation<Manifest[]>('catalog',false,s=>s.getAll())
export const remember=(m:Manifest)=>operation('catalog',true,s=>s.put(m,m.subject.id))
export const saved=(version:string)=>operation<Saved|undefined>('files',false,s=>s.get(version))
export const savedFiles=()=>operation<Saved[]>('files',false,s=>s.getAll())
export const forget=(version:string)=>operation('files',true,s=>s.delete(version))
export const position=(version:string)=>operation<number|undefined>('position',false,s=>s.get(version))
export const progress=(version:string,page:number)=>operation('position',true,s=>s.put(page,version))
export const save=(file:Saved)=>operation('files',true,s=>s.put(file,file.version))

// Prune only after an authoritative response. Network failures must preserve the last usable catalog.
export async function prune(subjects:SubjectList, current?:Manifest){
  const db=await database()
  const ids=new Set(subjects.map(s=>s.id))
  const versions=new Set(current?.presentations.map(p=>p.version_id))
  const rolls=new Set(current?.presentations.filter(p=>p.detected_format==='PDF').map(p=>p.roll_number))
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(['catalog','files','position'],'readwrite')
    const catalog=tx.objectStore('catalog')
    const positions=tx.objectStore('position')
    const all=catalog.getAll()
    all.onsuccess=()=>{
      for(const old of all.result as Manifest[]){
        if(!ids.has(old.subject.id))catalog.delete(old.subject.id)
        else if(old.subject.id!==current?.subject.id)continue
        for(const f of old.presentations)if(!versions.has(f.version_id))positions.delete(f.version_id)
      }
      if(current)catalog.put(current,current.subject.id)
    }
    const files=tx.objectStore('files')
    const scan=files.openCursor()
    scan.onsuccess=()=>{
      const cursor=scan.result
      if(!cursor)return
      const file=cursor.value as Saved
      if(!ids.has(file.subjectId)||
        (file.subjectId===current?.subject.id&&!versions.has(file.version)&&!rolls.has(file.roll))){
        cursor.delete()
        positions.delete(file.version)
      }
      cursor.continue()
    }
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error)
  })
}
type SubjectList=PublicSubject[]

export async function clearBoard(){
  const db=await database()
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(['catalog','files','position'],'readwrite')
    for(const name of ['catalog','files','position']) tx.objectStore(name).clear()
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error)
  })
}

export async function lookup(version:string){
  const list=await manifests().catch(()=>[])
  const manifest=list.find(m=>m.presentations.some(f=>f.version_id===version))
  return {manifest,item:manifest?.presentations.find(f=>f.version_id===version)}
}

export function lastSubject(id?:string){
  try{
    if(id) localStorage.setItem('classora.board.subject',id)
    return localStorage.getItem('classora.board.subject')
  }catch{return null}
}

export const shellReady = import.meta.env.PROD && 'serviceWorker' in navigator
  ? navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(()=>true).catch(()=>false)
  : Promise.resolve(false)

export async function ensureSpace(bytes:number){
  const storage=await navigator.storage?.estimate?.().catch(()=>undefined)
  if(storage?.quota!==undefined && storage.usage!==undefined && storage.quota-storage.usage<bytes)
    throw new DOMException('Not enough space','QuotaExceededError')
}
