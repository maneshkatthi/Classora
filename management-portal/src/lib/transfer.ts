import type {TopicUploadSessionResponse} from '@/types/api'
import {managementApi} from './api'

// Send only the scoped signature to Storage. The management bearer stays on the API origin.
export async function transfer(session:TopicUploadSessionResponse,file:File) {
  const tus=session.tus
  if(!tus || !session.session_secret) throw new Error('Missing upload permission.')
  const metadata={bucketName:tus.bucket,objectName:tus.object_key,contentType:file.type||'application/octet-stream'}
  const headers={'Tus-Resumable':'1.0.0','x-signature':tus.token}
  const start=await fetch(tus.endpoint,{method:'POST',redirect:'error',headers:{
    ...headers,'Upload-Length':String(file.size),'x-upsert':'false',
    'Upload-Metadata':Object.entries(metadata).map(([key,value])=>key+' '+btoa(value)).join(',')
  }})
  const location=start.headers.get('location')
  if(!start.ok||!location) throw new Error('Unable to start upload.')
  const upload=new URL(location,tus.endpoint)
  if(upload.origin!==new URL(tus.endpoint).origin) throw new Error('Unexpected storage location.')
  const chunk=6*1024*1024
  for(let offset=0;offset<file.size;offset+=chunk) {
    const result=await fetch(upload,{method:'PATCH',redirect:'error',
      headers:{...headers,'Upload-Offset':String(offset),'Content-Type':'application/offset+octet-stream'},
      body:file.slice(offset,offset+chunk)})
    if(!result.ok) throw new Error('Upload interrupted. Retry the file.')
  }
  await managementApi.completeUpload(session.upload_session_id,session.session_secret)
}
