import {createHash} from 'node:crypto'
import express,{type Request,type Response,type RequestHandler} from 'express'
import {Problem,roll,uuid,preview,type Row,type Services} from './classroom.ts'

const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
const valid=(ok:unknown)=>{if(!ok) throw new Problem('INVALID_INPUT')}
const nullable=(v:unknown)=>v===null?null:uuid(v)
function visible(file:Row){
  return {version_id:file.id,detected_format:file.detected_format,status:file.student_id?'active':'draft',activated_at_ist:file.activated_at_ist}
}

export function classroom(s:Services,cr:RequestHandler,respond:(r:Response,n:number,d:object)=>void){
  const router=express.Router()
  const run=(fn:(req:Request,p:Row,body:Row)=>Promise<Row>):RequestHandler=>async(req,res)=>{
    const body=req.body??{}
    valid(typeof body==='object'&&!Array.isArray(body))
    respond(res,200,await fn(req,res.locals.user?{actor:res.locals.user.id}:{},body))
  }
  const q=s.query
  router.use(express.json({limit:'600kb',inflate:false}))
  router.get('/public/status',run(async()=>({global_pause:false,maintenance_enabled:false,system_reset_in_progress:false,student_message:null,maintenance_message:null})))
  router.get('/public/students',run(()=>q('students',{})))
  router.get('/public/subjects',run(()=>q('subjects',{})))
  router.get('/subjects/:id/offline-manifest',run(r=>q('presentations',{subject_id:uuid(r.params.id)})))
  router.post('/presentations/download-urls',run(async(_r,_p,b)=>{
    valid(Array.isArray(b.version_ids)&&b.version_ids.length>0&&b.version_ids.length<=8)
    const ids:string[]=b.version_ids.map(uuid)
    valid(new Set(ids).size===ids.length)
    const list=await q('presentations',{subject_id:uuid(b.subject_id)})
    const allowed=new Set(list.presentations.filter((f:Row)=>f.detected_format==='PDF'&&f.readiness==='Submitted').map((f:Row)=>f.version_id))
    const files=await Promise.all(ids.map(async version_id=>{
      if(!allowed.has(version_id)) return {version_id,error:'UNAVAILABLE'}
      try { return {version_id,url:await s.sign(version_id)} }
      catch { return {version_id,error:'SIGNING_FAILED'} }
    }))
    return {files}
  }))
  router.get('/students/:id/dashboard',run(r=>q('dashboard',{student_id:uuid(r.params.id)})))
  router.get('/public/subjects/:id/presentations',run(r=>q('presentations',{subject_id:uuid(r.params.id),
    ...(r.query.roll_number!==undefined?{roll:roll(r.query.roll_number)}:{})})))

  router.get('/management/students',run((r,p)=>{
    const active=r.query.active
    if(active!==undefined){valid(active==='true'||active==='false');p.active=active==='true'}
    return q('roster',p)
  }))
  router.post('/management/students',run((r,p,b)=>q('import',{...p,rolls:[roll(b.roll_number)]})))
  router.patch('/management/students/:id',run((r,p,b)=>{
    valid('roll_number' in b||'is_active' in b)
    if('roll_number' in b) p.roll_number=roll(b.roll_number)
    if('is_active' in b){valid(typeof b.is_active==='boolean');p.is_active=b.is_active}
    return q('edit_student',{...p,student_id:uuid(r.params.id)})
  }))
  router.post('/management/students/import/preview',run(async(r,p,b)=>{
    const roster=await q('roster',p)
    return preview(b.csv_text,roster.students.map((x:Row)=>x.roll_number))
  }))
  router.post('/management/students/import/commit',run((r,p,b)=>{
    valid(Array.isArray(b.roll_numbers)&&b.roll_numbers.length>0&&b.roll_numbers.length<=5000)
    return q('import',{...p,rolls:b.roll_numbers.map(roll)})
  }))
  router.get('/management/subjects',run((r,p)=>q('manage_subjects',p)))
  const subject=run((r,p,b)=>{
    if(r.method==='PATCH') p.subject_id=uuid(r.params.id)
    if('name' in b){
      valid(typeof b.name==='string'&&b.name.trim().length>0&&b.name.trim().length<=150)
      p.name=b.name.trim()
    }
    if('student_uploads_enabled' in b){
      valid(typeof b.student_uploads_enabled==='boolean'&&p.subject_id)
      p.student_uploads_enabled=b.student_uploads_enabled
    }
    valid(p.name||'student_uploads_enabled' in p)
    return q(p.subject_id?'edit_subject':'create_subject',p)
  })
  router.post('/management/subjects',subject)
  router.patch('/management/subjects/:id',subject)
  router.get('/management/readiness',run((r,p)=>q('class_readiness',p)))
  router.get('/management/subjects/:id/readiness',run((r,p)=>q('readiness',{...p,subject_id:uuid(r.params.id)})))

  const limit=new Map<string,number>()
  let reset=0
  const reserve=run(async(r,p,b)=>{
    if(Date.now()>reset){reset=Date.now()+60000;limit.clear()}
    const ip=r.ip??'unknown'
    const count=limit.get(ip)??0
    if(count>=100||limit.size>4096) throw new Problem('TOO_MANY_REQUESTS',429)
    limit.set(ip,count+1)
    const topic=!!r.params.id
    const filename=b.original_filename
    valid(typeof filename==='string' && /^[^/\\\x00-\x1f]{1,200}$/.test(filename)&&filename.includes('.'))
    const format=filename.split('.').pop().toUpperCase()
    valid((topic?['PDF','DOC','DOCX','XLS','XLSX']:['PDF','PPT','PPTX']).includes(format))
    valid(Number.isSafeInteger(b.expected_size_bytes)&&b.expected_size_bytes>0&&b.expected_size_bytes<=26214400)
    if(!topic){
      valid(b.purpose==='PRESENTATION')
      p.roll=roll(b.roll_number)
      if(!p.actor) p.student_id=uuid(b.student_id)
      if(!p.actor||'expected_version_id' in b) p.expected=nullable(b.expected_version_id)
    }
    const key=uuid(r.get('Idempotency-Key'))
    const args={...p,subject_id:uuid(r.params.id??b.subject_id),filename,format,bytes:b.expected_size_bytes}
    const secret=digest(JSON.stringify([key,args]))
    await s.sweep()
    const file=await q('reserve',{...args,request_hash:digest(key),secret_hash:digest(secret)})
    return {upload_session_id:file.id,status:'started',session_secret:secret,session_expires_at:file.expires_at,tus:await s.upload(file)}
  })
  router.use('/uploads',(r,res,next)=>r.get('Authorization')?cr(r,res,next):next())
  router.post('/uploads/sessions',reserve)
  router.post('/management/subjects/:id/topic-allocations/upload-sessions',reserve)
  for(const action of ['heartbeat','cancel','complete']){
    router.post('/uploads/sessions/:id/'+action,run(async(r,p)=>{
      const secret=r.get('X-Upload-Session-Secret')
      if(!secret||!/^[a-f0-9]{64}$/.test(secret)) throw new Problem('UNAUTHORIZED',401)
      const args={...p,id:uuid(r.params.id),secret_hash:digest(secret)}
      const f=await q(action==='complete'?'inspect':action,args)
      if(action!=='complete') return {upload_session_id:f.id,status:f.status,session_expires_at:f.expires_at}
      if(f.activated_at_ist) return visible(f)
      await s.inspect(f)
      return visible(await q('commit',args))
    }))
  }
  router.get('/management/subjects/:id/topic-allocations',run((r,p)=>q('versions',{...p,subject_id:uuid(r.params.id)})))
  router.delete('/management/topic-allocations/:id',run((r,p,b)=>{
    valid(b.confirm===true)
    return q('remove_topic',{...p,id:uuid(r.params.id)})
  }))
  router.post('/management/topic-allocations/:id/publish',run((r,p,b)=>q('publish',{...p,id:uuid(r.params.id),expected:nullable(b.expected_published_version_id)})))
  router.get('/public/subjects/:id/topic-allocation',run(async r=>{
    const f=await q('topic',{subject_id:uuid(r.params.id)})
    const url=await s.sign(f.version_id)
    return {...f,download_url:url+'&download='+encodeURIComponent(f.original_filename),preview_url:f.detected_format==='PDF'?url:null}
  }))
  for(const kind of ['view','download']){
    router.get('/presentations/:id/'+kind,run(async r=>{
      const f=await q('file',{id:uuid(r.params.id)})
      const url=await s.sign(f.version_id)
      const download_url=url+'&download='+encodeURIComponent(f.original_filename)
      if(kind==='download') return {version_id:f.version_id,filename:f.original_filename,download_url}
      const pdf=f.detected_format==='PDF'
      return {...f,download_url,download_filename:f.original_filename,message:null,
        viewer_mode:pdf?'NATIVE_PDF':'OFFICE_VIEWER',view_url:pdf?url:'https://view.officeapps.live.com/op/embed.aspx?src='+encodeURIComponent(url)}
    }))
  }
  // Mounted behind the role-specific prefix guards in app.ts.
  router.get('/admin/users',run((r,p)=>{
    const purpose=r.query.purpose
    valid(typeof purpose==='string' && ['assign-cr','remove-cr','delete-admin'].includes(purpose))
    return q('targets',{...p,purpose})
  }))
  router.post('/admin/crs',run((r,p,b)=>q('assign',{...p,id:uuid(b.id)})))
  router.delete('/admin/crs/:id',run((r,p)=>q('revoke_cr',{...p,id:uuid(r.params.id)})))
  router.delete('/admin/admins/:id',run((r,p)=>q('delete_admin',{...p,id:uuid(r.params.id)})))
  router.get('/admin/subjects/:id/deletion-check',run((r,p)=>q('impact',{...p,id:uuid(r.params.id)})))
  router.delete('/admin/subjects/:id',run((r,p,b)=>{
    valid(typeof b.snapshot==='string')
    return q('delete_subject',{...p,id:uuid(r.params.id),snapshot:b.snapshot})
  }))

  const revision=(n:unknown)=>{
    valid(typeof n==='number' && Number.isSafeInteger(n) && n>=0 && n<2147483647)
    return n
  }
  router.get('/management/subjects/:id/topics',run((r,p)=>q('topics',{...p,subject_id:uuid(r.params.id)})))
  router.put('/management/subjects/:id/topics',run((r,p,b)=>{
    valid(b.draft && typeof b.draft==='object' && !Array.isArray(b.draft))
    const draft=Object.fromEntries(Object.entries(b.draft).map(([id,title])=>{
      if(typeof title!=='string'||!title.trim()||title.length>300) throw new Problem('INVALID_TOPIC')
      return [uuid(id),title.trim()]
    }))
    return q('save_topics',{...p,subject_id:uuid(r.params.id),draft,revision:revision(b.revision)})
  }))
  router.post('/management/subjects/:id/topics/publish',run((r,p,b)=>
    q('publish_topics',{...p,subject_id:uuid(r.params.id),revision:revision(b.revision)})))
  router.patch('/management/subjects/:id/students/:student/seminar',run((r,p,b)=>{
    valid(['pending','postponed','completed'].includes(b.state))
    return q('seminar',{...p,subject_id:uuid(r.params.id),student_id:uuid(r.params.student),state:b.state,revision:revision(b.revision)})
  }))
  router.post('/management/seminar-changes/:id/undo',run((r,p)=>q('undo',{...p,id:uuid(r.params.id)})))
  router.get('/cr/storage',run((r,p)=>q('storage',p)))
  router.get('/management/presentations/recoverable',run((r,p)=>q('history',{...p,
    subject_id:uuid(r.query.subject_id),student_id:uuid(r.query.student_id)})))
  router.post('/management/presentations/:id/restore',run((r,p,b)=>{
    valid(b.confirm_replace===true)
    return q('restore',{...p,id:uuid(r.params.id),expected:uuid(b.expected_active_version_id)})
  }))
  router.get('/management/subjects/:id/export',run((r,p)=>q('export',{...p,subject_id:uuid(r.params.id)})))
  return router
}
