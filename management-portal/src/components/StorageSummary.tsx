import {useState} from 'react'
import {request} from '@/lib/api'
import {Button} from './ui/Button'
type Usage={used:number;limit:number;subjects:{name:string;bytes:number;older:number}[]}
const mb=(n:number)=>(n/1000000).toFixed(2)+' MB'
export function StorageSummary(){
  const [data,setData]=useState<Usage>()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  return <section className="workspace-surface rounded-[28px] mt-6 p-6 space-y-3">
    <Button variant="outline" loading={busy} onClick={async()=>{
      setBusy(true);setError('')
      try{setData(await request<Usage>('/cr/storage'))} catch(e){setError((e as Error).message)}
      finally{setBusy(false)}
    }}>{data?'Refresh storage':'Check storage'}</Button>
    {error && <p role="alert">{error}</p>}
    {data && <>
      <h2 className="font-editorial text-xl">{mb(data.used)} allocated · {mb(Math.max(0,data.limit-data.used))} remaining</h2>
      <p className="text-sm">Application budget including reservations and pending cleanup. Provider usage may differ.</p>
      {data.subjects.map(s=><p key={s.name} className="text-sm"><strong>{s.name}</strong> · {mb(s.bytes)} total · {mb(s.older)} in older versions</p>)}
    </>}
  </section>
}
