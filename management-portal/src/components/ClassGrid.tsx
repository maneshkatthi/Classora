import {useState} from 'react'
import {useManagementData} from '@/context/ManagementDataContext'
import {cell,pending} from '@/lib/progress'
import {Button} from './ui/Button'

export function ClassGrid(){
  const {subjects,readinessBySubject,students,refreshingDashboard,dashboardError}=useManagementData()
  const [seminar,setSeminar]=useState(false)
  const [notice,setNotice]=useState('')
  if(!subjects.length || subjects.some(s=>!readinessBySubject[s.id])) return null
  const columns=subjects.map(s=>new Map(readinessBySubject[s.id].rows.map(row=>[row.student_id,row])))
  const text=subjects.map(s=>pending(s.name,readinessBySubject[s.id].rows,seminar)).join('\n')
  return <section className="space-y-4">
    <h2 className="font-editorial text-2xl">Class progress</h2>
    <div className="max-h-96 overflow-auto rounded-2xl border border-[#E5E9F2]">
      <table className="w-full text-sm whitespace-nowrap text-left">
        <thead className="bg-white sticky top-0"><tr><th className="p-3">Roll</th>{subjects.map(s=><th className="p-3" key={s.id}>{s.name}</th>)}</tr></thead>
        <tbody>{students.filter(s=>s.is_active).map(s=><tr key={s.id}>
          <th className="sticky left-0 bg-white p-3 font-mono-code">{s.roll_number}</th>
          {columns.map((col,i)=>{
            const r=col.get(s.id)
            if(!r) return <td key={i}>—</td>
            const [label,color]=cell(r)
            return <td key={i} className="p-1"><div className={'rounded-xl p-3 '+color}>
              <strong>{label}</strong><p className="text-xs">{r.version_id?'File uploaded':'No file'}</p>
              <p className="text-xs whitespace-normal max-w-56 break-words">{r.topic||'No topic assigned'}</p>
            </div></td>
          })}
        </tr>)}</tbody>
      </table>
    </div>
    <div className="flex flex-wrap gap-2">
      {['Pending uploads','Pending seminars'].map((label,i)=><Button size="sm" key={label}
        variant={seminar===Boolean(i)?'primary':'outline'} onClick={()=>{setSeminar(Boolean(i));setNotice('')}}>{label}</Button>)}
      <Button size="sm" variant="secondary" disabled={refreshingDashboard||!!dashboardError} onClick={async()=>{
        try{await navigator.clipboard.writeText(text);setNotice('Copied all subjects.')}
        catch{setNotice('Select the list below and copy it manually.')}
      }}>Copy all subjects</Button>
    </div>
    <p role="status" className="text-xs">{notice||'Only active students with published topics are counted.'}</p>
    <pre className="rounded-2xl bg-[#F5F5F7] p-4 text-sm whitespace-pre-wrap">{text}</pre>
  </section>
}
