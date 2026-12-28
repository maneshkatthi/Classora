import {useEffect,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight} from 'lucide-react'
import {openPdf} from '@/lib/pdf'
import {position,progress} from '@/lib/offline'

const control='rounded-full bg-white/10 hover:bg-white/20 px-4 min-h-12 disabled:opacity-40 inline-flex items-center gap-1'
type Opened=Awaited<ReturnType<typeof openPdf>>

export default function BoardPdf({version,source,failed}:{version:string;source:string|Blob;failed:(message:string)=>void}){
  const container=useRef<HTMLDivElement>(null)
  const [file,setFile]=useState<Opened>()
  const [slide,setSlide]=useState(1)
  const [resume,setResume]=useState(0)
  const [size,setSize]=useState([0,0])
  const [rendering,setRendering]=useState(true)
  const pages=file?.doc.numPages??0
  useEffect(()=>{
    const c=new AbortController()
    let opened:Opened|undefined
    async function load(){
      let blob:Blob
      if(typeof source==='string'){
        const response=await fetch(source,{signal:c.signal,cache:'no-store',credentials:'omit'})
        if(!response.ok)throw new Error('Download failed')
        blob=await response.blob()
      } else blob=source
      if(c.signal.aborted)return
      opened=await openPdf(blob)
      if(c.signal.aborted){await opened.dispose();return}
      const last=await position(version).catch(()=>undefined)
      if(c.signal.aborted)return
      if(last && last>1 && last<=opened.doc.numPages)setResume(last)
      setFile(opened)
    }
    load().catch(()=>{if(!c.signal.aborted)failed('This PDF could not be opened. Reconnect and retry, or download the original.')})
    return ()=>{c.abort();void opened?.dispose()}
  },[version,source,failed])

  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>setSize([entry.contentRect.width,entry.contentRect.height]))
    observer.observe(container.current!)
    return ()=>observer.disconnect()
  },[])

  useEffect(()=>{
    if(!file||!size[0]||!size[1])return
    let live=true
    let cancel:undefined|(()=>void)
    const canvas=document.createElement('canvas')
    async function draw(doc:Opened['doc']){
      setRendering(true)
      const page=await doc.getPage(slide)
      if(!live)return
      const base=page.getViewport({scale:1})
      const fit=Math.min(size[0]/base.width,size[1]/base.height)
      const viewport=page.getViewport({scale:Math.min(fit*Math.min(devicePixelRatio,2),4096/Math.max(base.width,base.height))})
      canvas.width=Math.ceil(viewport.width)
      canvas.height=Math.ceil(viewport.height)
      canvas.style.width=Math.floor(base.width*fit)+'px'
      canvas.style.height=Math.floor(base.height*fit)+'px'
      canvas.setAttribute('aria-label','Slide '+slide+' of '+doc.numPages)
      const render=page.render({canvas,viewport})
      cancel=()=>render.cancel()
      await render.promise
      if(!live)return
      container.current?.replaceChildren(canvas)
      setRendering(false)
      if(!resume)void progress(version,slide).catch(()=>{})
    }
    draw(file.doc).catch(()=>{if(live)failed('Unable to render this slide. Try the original file.')})
    return ()=>{live=false;cancel?.()}
  },[file,slide,size,resume,version,failed])

  useEffect(()=>{
    const keys=(e:KeyboardEvent)=>{
      if(!pages||resume||e.target instanceof HTMLSelectElement)return
      if(['ArrowRight','PageDown','ArrowLeft','PageUp'].includes(e.key)){
        e.preventDefault()
        setSlide(old=>Math.max(1,Math.min(pages,old+(['ArrowRight','PageDown'].includes(e.key)?1:-1))))
      }
    }
    window.addEventListener('keydown',keys)
    return ()=>window.removeEventListener('keydown',keys)
  },[pages,resume])

  return <div className="flex flex-col w-full h-full gap-2 relative">
    <div ref={container} className="min-h-0 flex-1 flex justify-center items-center overflow-hidden rounded-xl"/>
    {rendering && <span role="status" className="absolute top-2 left-2 bg-black/75 px-3 py-1 rounded-full text-sm">Opening slide…</span>}
    {resume>0?<div className="flex justify-center flex-wrap gap-2">
      <button className={control} onClick={()=>{setSlide(resume);setResume(0)}}>Resume slide {resume}</button>
      <button className={control} onClick={()=>setResume(0)}>Start over</button>
    </div>:pages>0&&<div className="flex justify-center items-center gap-2">
      <button aria-label="Previous slide" className={control} disabled={slide<=1} onClick={()=>setSlide(slide-1)}><ChevronLeft/><span className="hidden sm:inline">Previous</span></button>
      <select className="min-h-12 px-3 rounded-xl bg-[#25252B] text-white" aria-label="Slide" value={slide} onChange={e=>setSlide(Number(e.target.value))}>
        {Array.from({length:pages},(_,i)=><option key={i} value={i+1}>{i+1} / {pages}</option>)}
      </select>
      <button aria-label="Next slide" className={control} disabled={slide>=pages} onClick={()=>setSlide(slide+1)}><span className="hidden sm:inline">Next</span><ChevronRight/></button>
    </div>}
  </div>
}
