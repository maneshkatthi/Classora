import type { SubjectReadinessRow as Row } from '../types/api'

export function cell(row:Row) {
  if(row.is_done) return ['Completed','bg-green-100 text-green-900']
  if(row.seminar==='postponed') return ['Postponed','bg-orange-100 text-orange-900']
  if(!row.topic) return ['No topic','bg-gray-100 text-gray-700']
  if(row.version_id) return ['Uploaded','bg-blue-100 text-blue-900']
  return ['Missing upload','bg-red-100 text-red-900']
}
export function pending(name:string,rows:Row[],seminar:boolean) {
  const suffixes=new Map<string,number>()
  for(const row of rows) for(const size of [2,3]){
    const key=size+':'+row.roll_number.slice(-size)
    suffixes.set(key,(suffixes.get(key)??0)+1)
  }
  const list=rows.filter(r=>r.student_is_active&&r.topic&&(seminar?!r.is_done:!r.version_id)).map(r=>{
    for(const size of [2,3]){
      const suffix=r.roll_number.slice(-size)
      if(suffixes.get(size+':'+suffix)===1) return suffix
    }
    return r.roll_number
  })
  return name+(seminar?' Pending Seminar List: ':' Pending List: ')+(list.join(', ')||(seminar?'All completed':'All submitted'))
}
