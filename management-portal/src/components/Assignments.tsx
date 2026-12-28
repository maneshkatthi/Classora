import {useState} from 'react'
import {useManagementData} from '@/context/ManagementDataContext'
import {request} from '@/lib/api'
import {Button} from './ui/Button'
type Draft={draft:Record<string,string>,revision:number}

export function Assignments(){
  const {subjects,students,ensureStudents,ensureDashboard}=useManagementData()
  const [id,setId]=useState('')
  const [data,setData]=useState<Draft>()
  const [dirty,setDirty]=useState(false)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const roster=students.filter(s=>s.is_active)
  async function load(next:string){
    if(dirty && !window.confirm('Discard unsaved topic changes?')) return
    setData(undefined);setId(next);setMessage('');setDirty(false)
    if(!next) return
    setBusy(true)
    try{
      const [draft]=await Promise.all([request<Draft>('/management/subjects/'+next+'/topics'),ensureStudents(false)])
      setData(draft)
    }catch(e){setMessage((e as Error).message)}
    finally{setBusy(false)}
  }
  async function save(publish:boolean){
    if(!data) return
    setBusy(true)
    const draft=Object.fromEntries(roster.map(s=>[s.id,data.draft[s.id]?.trim()]).filter(([,title])=>title))
    try{
      const result=await request<{revision:number}>('/management/subjects/'+id+'/topics'+(publish?'/publish':''),
        {method:publish?'POST':'PUT',body:JSON.stringify({revision:data.revision,draft:publish?undefined:draft})})
      setDirty(false);setData({draft,revision:result.revision})
      setMessage(publish?'Assignments published.':'Private draft saved.')
      if(publish) await ensureDashboard(true)
    }catch(e){setMessage((e as Error).message+'. Reload to review the latest draft.')}
    finally{setBusy(false)}
  }
  return <section className="workspace-surface rounded-[28px] mt-6 p-6 space-y-4">
    <h2 className="font-editorial text-2xl">Individual topics</h2>
    <p className="text-sm text-[#636773]">These assignments drive the pending lists. Leave a topic blank to exclude that roll. Document publication is separate.</p>
    <select aria-label="Topic subject" className="p-3 rounded-xl bg-[#F5F5F7]" disabled={busy} value={id} onChange={e=>load(e.target.value)}>
      <option value="">Choose a subject</option>
      {subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
    {data && <div className="max-h-96 overflow-auto space-y-2">{roster.map(s=>
      <label className="flex flex-wrap items-center gap-3 text-sm" key={s.id}>
        <span className="w-36 font-mono-code">{s.roll_number}</span>
        <input className="flex-1 min-w-32 p-3 border border-[#D2D2D7] rounded-xl" placeholder="No topic assigned" disabled={busy}
          maxLength={300} value={data.draft[s.id]??''} onChange={e=>{
            setDirty(true);setMessage('');setData({...data,draft:{...data.draft,[s.id]:e.target.value}})
          }}/>
      </label>)}</div>}
    {id && <div className="flex flex-wrap gap-2">
      <Button disabled={!dirty||busy||!roster.length} onClick={()=>save(false)}>Save draft</Button>
      <Button disabled={!data?.revision||dirty||busy||!roster.length} variant="outline" onClick={()=>save(true)}>Publish saved topics</Button>
      <Button disabled={busy} variant="ghost" onClick={()=>load(id)}>Reload</Button>
    </div>}
    <p role="status" className="text-sm">{message}</p>
  </section>
}
