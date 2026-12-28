import { useState } from 'react'
import { UserPlus, UserMinus, BookMinus, ShieldMinus } from 'lucide-react'
import { request } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

const cards = [
  {label:'Assign CR', purpose:'assign-cr', icon:UserPlus},
  {label:'Remove CR', purpose:'remove-cr', icon:UserMinus},
  {label:'Delete Subject', purpose:'subject', icon:BookMinus},
  {label:'Delete Admin', purpose:'delete-admin', icon:ShieldMinus},
]
type Target = {id:string;label:string}
type Impact = {name:string;presentations:number; files:number; bytes:number; snapshot:string}

export function AdminOperations({userId,logout}:{userId:string;logout:()=>void}) {
  const [card,setCard]=useState<typeof cards[number]>()
  const [choices,setChoices]=useState<Target[]>([])
  const [target,setTarget]=useState<Target>()
  const [impact,setImpact]=useState<Impact>()
  const [confirm,setConfirm]=useState(false)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const subject=card?.purpose==='subject'
  const assign=card?.purpose==='assign-cr'
  async function select(next:typeof cards[number]){
    setCard(next);setTarget(undefined);setChoices([]);setNotice('');setImpact(undefined);setBusy(true)
    try {
      const list=next.purpose==='subject'
        ? (await request<{subjects:{id:string;name:string}[]}>('/public/subjects',{},false)).subjects.map(x=>({id:x.id,label:x.name}))
        : (await request<{users:Target[]}>('/admin/users?purpose='+next.purpose)).users
      setChoices(list)
      if(!list.length) setNotice('No eligible accounts or subjects.')
    } catch(e){setNotice((e as Error).message)}
    finally {setBusy(false)}
  }
  async function execute(){
    if(!target||!card) return
    setBusy(true);setNotice('')
    try {
      if(!assign&&!confirm){
        if(subject) setImpact(await request<Impact>('/admin/subjects/'+target.id+'/deletion-check'))
        setConfirm(true)
        return
      }
      const path=subject?'subjects/':card.purpose==='delete-admin'?'admins/':'crs/'
      await request('/admin/'+(assign?'crs':path+target.id),{
        method:assign?'POST':'DELETE',
        body:JSON.stringify(assign?{id:target.id}:subject?{snapshot:impact?.snapshot}:{})
      })
      if(card.purpose==='delete-admin' && target.id===userId) logout()
      setNotice(card.label+' completed for '+target.label+'.')
      setCard(undefined);setTarget(undefined);setConfirm(false)
    } catch(e){setConfirm(false);setNotice((e as Error).message)}
    finally {setBusy(false)}
  }
  const description=subject && impact
    ? 'Delete '+impact.name+' and all its topics and seminar records? This removes '+impact.presentations+' current presentations and '+impact.files+' total file records including versions and pending uploads.'
    : card?.purpose==='remove-cr' ? 'Revoke CR access for '+target?.label+' and end their management sessions?'
    : 'Permanently delete the Admin account '+target?.label+' and end its sessions?'
  return <main className="motion-page-enter mx-auto max-w-3xl px-5 py-12">
    <header className="mb-8 flex items-center justify-between">
      <h1 className="text-2xl font-semibold">Classora Admin</h1>
      <Button variant="outline" onClick={logout}>Log out</Button>
    </header>
    <div className="grid gap-4 sm:grid-cols-2">
      {cards.map(action=><section key={action.purpose} className="workspace-surface rounded-[24px] p-6">
        <button disabled={busy} aria-expanded={action===card} onClick={()=>select(action)}
          className="flex gap-3 w-full items-center py-3 font-semibold cursor-pointer">
          <action.icon className="text-[#6D28D9]" />{action.label}
        </button>
        {action===card && <div className="mt-3 space-y-4">
          <select aria-label={action.label+' target'} className="w-full rounded-xl p-3 border border-[#D2D2D7]" disabled={busy}
            value={target?.id||''} onChange={e=>{setTarget(choices.find(x=>x.id===e.target.value));setNotice('')}}>
            <option value="">Choose {subject?'subject':'account'}</option>
            {choices.map(x=><option key={x.id} value={x.id}>{x.label}{x.id===userId?' (you)':''}</option>)}
          </select>
          <Button loading={busy} disabled={!target||busy} variant={assign?'primary':'destructive'} onClick={execute}>{action.label}</Button>
        </div>}
      </section>)}
    </div>
    {notice && <p role="status" className="p-4 text-sm">{notice}</p>}
    <ConfirmDialog open={confirm} title={card?.label+'?'} description={description} destructive
       loading={busy} confirmLabel={card?.label} onConfirm={execute} onCancel={()=>setConfirm(false)}/>
  </main>
}
