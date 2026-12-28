import {useEffect,useRef,useState} from 'react'
import {studentApi} from './api'
import {clearBoard,ensureSpace,forget,lastSubject,manifests,prune,remember,save,saved,savedFiles,shellReady} from './offline'
import type {PublicPresentation as File,PublicSubject as Subject} from '@/types/api'

type State='Ready'|'Downloading'|'Unavailable'|'Outdated'|'Retry'|'Online only'
export function useBoard(){
  const [subjects,setSubjects]=useState<Subject[]>([])
  const [selectedSubjectId,select]=useState('')
  const [presentations,show]=useState<File[]>([])
  const [loadingSubjects,setLoadingSubjects]=useState(true)
  const [loadingList,setLoadingList]=useState(false)
  const [error,setError]=useState<string|null>(null)
  const [offline,setOffline]=useState(!navigator.onLine)
  const [tick,reload]=useState(0)
  const [state,setState]=useState<Record<string,State>>({})
  const [busy,setBusy]=useState(false)
  const [chosen,setChosen]=useState<string[]>([])
  const [available,setAvailable]=useState(false)
  const [indexed,setIndexed]=useState(false)
  const task=useRef<AbortController|null>(null)
  const refresh=()=>reload(n=>n+1)

  useEffect(()=>{
    let live=true
    shellReady.then(ok=>{if(live)setAvailable(ok)})
    const disconnect=()=>setOffline(true)
    window.addEventListener('online',refresh)
    window.addEventListener('offline',disconnect)
    return ()=>{
      live=false
      window.removeEventListener('online',refresh)
      window.removeEventListener('offline',disconnect)
      task.current?.abort()
    }
  },[])

  useEffect(()=>{
    const c=new AbortController()
    const load=async()=>{
      let list:Subject[]=[]
      setLoadingSubjects(true)
      setError(null)
      try{
        const res=await studentApi.getSubjects(c.signal)
        list=res.subjects
        if(c.signal.aborted)return
        setOffline(false)
        await prune(list).catch(()=>{})
      }catch{
        if(c.signal.aborted)return
        list=(await manifests().catch(()=>[])).map(m=>m.subject)
        if(c.signal.aborted)return
        setOffline(true)
        if(!list.length)setError('Connect to the internet to prepare presentations on this device.')
      }
      if(c.signal.aborted)return
      setSubjects(list)
      select(list.find(s=>s.id===lastSubject())?.id??list[0]?.id??'')
      if(!list.length)show([])
      setLoadingSubjects(false)
    }
    void load()
    return ()=>c.abort()
  },[tick])

  useEffect(()=>{
    const subject=subjects.find(s=>s.id===selectedSubjectId)
    if(!subject)return
    const c=new AbortController()
    const id=subject.id
    lastSubject(id)
    setChosen([]);setState({});setLoadingList(true);setError(null);show([]);setIndexed(false)
    async function load(current:Subject){
      let list:File[]
      try{
        const response=await studentApi.manifest(id,c.signal)
        list=response.presentations
        if(c.signal.aborted)return
        setOffline(false)
        try{
          await prune(subjects,{subject:current,presentations:list})
          if(!c.signal.aborted)setIndexed(true)
        }catch{
          if(!c.signal.aborted)setError('Device storage unavailable. Online viewing still works.')
        }
      }catch(err){
        if(c.signal.aborted)return
        if((err as {status?:number}).status===404){setError('This subject is no longer available. Refresh the subject list.');return}
        const local=(await manifests().catch(()=>[])).find(m=>m.subject.id===id)
        if(c.signal.aborted)return
        setOffline(true)
        if(!local){setError('No saved presentations for this subject.');return}
        list=local.presentations
      }
      const copies=await savedFiles().catch(()=>[])
      if(c.signal.aborted)return
      const states:Record<string,State>={}
      for(const f of list){
        const copy=copies.find(x=>x.version===f.version_id)
        states[f.version_id]=f.detected_format!=='PDF'?'Online only':
          copy?.blob.size && copy.blob.size===f.file_size_bytes?'Ready':
          copies.some(x=>x.subjectId===id&&x.roll===f.roll_number)?'Outdated':'Unavailable'
      }
      setState(states);show(list)
    }
    void load(subject).finally(()=>{if(!c.signal.aborted)setLoadingList(false)})
    return ()=>c.abort()
  },[subjects,selectedSubjectId])

  function mark(version:string,value:State){setState(old=>({...old,[version]:value}))}
  async function prepare(list:File[]){
    if(busy||!available||!indexed||offline)return
    const files=list.filter(f=>f.detected_format==='PDF'&&state[f.version_id]!=='Ready')
    if(!files.length)return
    const c=new AbortController()
    task.current=c
    setError(null);setBusy(true)
    try{
      const {checkPdf}=await import('./pdf')
      const previous=await savedFiles()
      for(let i=0;i<files.length;i+=8){
        const batch=files.slice(i,i+8)
        const links=await studentApi.offlineLinks(selectedSubjectId,batch.map(f=>f.version_id),c.signal)
        for(const f of batch){
          const version=f.version_id
          if(c.signal.aborted)return
          mark(version,'Downloading')
          try{
            const url=links.files.find(x=>x.version_id===version)?.url
            if(!url)throw new Error('Refresh to get the current version.')
            await ensureSpace(f.file_size_bytes??0)
            const response=await fetch(url,{cache:'no-store',credentials:'omit',signal:c.signal})
            if(!response.ok)throw new Error('Download failed. Retry when connected.')
            const blob=await response.blob()
            if(!blob.size||blob.size!==f.file_size_bytes) throw new Error('Incomplete file. Please retry.')
            if(c.signal.aborted)return
            // Verify before publishing a file to other tabs, even if preparation is interrupted.
            await checkPdf(blob)
            if(c.signal.aborted)return
            await save({version,roll:f.roll_number,subjectId:selectedSubjectId,blob})
            try{
              const stored=await saved(version)
              if(stored?.blob.size!==blob.size)throw new Error()
            }catch{
              await forget(version)
              throw new Error('This PDF could not be opened locally. Try another copy.')
            }
            for(const old of previous) if(old.subjectId===selectedSubjectId&&old.roll===f.roll_number&&old.version!==version) await forget(old.version)
            mark(version,'Ready')
          }catch(e){
            if(c.signal.aborted)return
            mark(version,'Retry')
            setError((e as Error).name==='QuotaExceededError'?'Not enough space. Clear offline files and retry.':(e as Error).message)
          }
        }
      }
    }catch(e){
      if(!c.signal.aborted){
        setError((e as Error).message||'Could not prepare files.')
        setState(old=>({...old,...Object.fromEntries(files.filter(f=>old[f.version_id]!=='Ready').map(f=>[f.version_id,'Retry']))}))
      }
    }finally{setBusy(false);setChosen([])}
  }
  async function clear(){
    try{
      await clearBoard()
      setState({});setChosen([]);setError(null)
      if(offline){show([]);setSubjects([]);select('')}
      else {
        const current=subjects.find(s=>s.id===selectedSubjectId)
        if(current)await remember({subject:current,presentations})
      }
    }catch{setError('Could not clear this device’s storage.')}
  }
  return {subjects,selectedSubjectId,select,presentations,loadingSubjects,loadingList,error,setError,offline,refresh,
    state,busy,chosen,setChosen,available:available&&indexed,prepare,clear}
}
