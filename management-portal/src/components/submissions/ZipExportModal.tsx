import {useEffect,useState} from 'react'
import {request,managementApi} from '@/lib/api'
import {archive} from '@/lib/archive'
import type {ManagementSubject} from '@/types/api'
import {Button} from '@/components/ui/Button'
import {Archive} from 'lucide-react'

type Props={open:boolean;subjects:ManagementSubject[];initialSubjectId?:string;onClose:()=>void}
type Writer={write:(bytes:Uint8Array)=>Promise<void>;close:()=>Promise<void>;abort:()=>Promise<void>}
type Picker= (options:{suggestedName:string})=>Promise<{createWritable:()=>Promise<Writer>}>

export function ZipExportModal({open,subjects,initialSubjectId,onClose}:Props){
  const [id,setId]=useState('')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  useEffect(()=>{
    if(open){setId(subjects.find(s=>s.id===initialSubjectId)?.id??subjects[0]?.id??'');setMessage('')}
  },[open,initialSubjectId,subjects])
  if(!open) return null
  async function download(){
    setBusy(true);setMessage('Preparing export...')
    let writer:Writer|undefined
    try{
      const filename=(subjects.find(s=>s.id===id)?.name??'Classora').replace(/[^a-z0-9_-]/gi,'_')+'.zip'
      const win=window as Window & {showSaveFilePicker?:Picker}
      if(win.showSaveFilePicker) writer=await (await win.showSaveFilePicker({suggestedName:filename})).createWritable()
      const {items}=await request<{items:{id:string;roll:string;format:string}[]}>('/management/subjects/'+id+'/export')
      if(!items.length) throw new Error('There are no current presentations to export.')
      const parts:BlobPart[]=[]
      await archive(items.map((file,i)=>({
        name:file.roll+'.'+file.format.toLowerCase(),
        async read(){
          setMessage('Downloading '+(i+1)+' of '+items.length)
          const {download_url}=await managementApi.getPresentationDownload(file.id)
          const response=await fetch(download_url,{cache:'no-store'})
          if(!response.ok) throw new Error('Download failed for '+file.roll+'. Please retry.')
          return new Uint8Array(await response.arrayBuffer())
        }
      })),async bytes=>{
        if(writer) await writer.write(bytes)
        else parts.push(bytes.slice().buffer)
      })
      if(writer) await writer.close()
      else{
        const a=document.createElement('a')
        a.href=URL.createObjectURL(new Blob(parts,{type:'application/zip'}))
        a.download=filename
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),60000)
      }
      setMessage('Prepared '+items.length+' presentations.')
    } catch(e){
      await writer?.abort().catch(()=>{})
      setMessage((e as Error).name==='AbortError'?'Export cancelled.':(e as Error).message)
    } finally{setBusy(false)}
  }
  return <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
    <section role="dialog" aria-modal="true" aria-label="Export presentations" className="rounded-[24px] p-6 bg-white shadow-xl w-full max-w-md space-y-4">
      <h2 className="font-editorial text-2xl">Export presentations</h2>
      <p className="text-sm text-[#636773]">Save the current files for one subject in a ZIP on this device.</p>
      <select aria-label="Export subject" className="w-full p-3 bg-[#F5F5F7] rounded-xl" disabled={busy} value={id} onChange={e=>setId(e.target.value)}>
        {subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <p role="status" className="text-sm">{message}</p>
      <div className="flex gap-3 justify-end">
        <Button disabled={busy} variant="outline" onClick={onClose}>Close</Button>
        <Button disabled={busy||!id} loading={busy} leftIcon={<Archive size={16}/>} onClick={download}>Save ZIP</Button>
      </div>
    </section>
  </div>
}
