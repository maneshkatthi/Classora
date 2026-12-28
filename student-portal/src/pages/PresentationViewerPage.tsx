import { lazy, Suspense } from 'react'
import { lastSubject, lookup, saved, savedFiles } from '@/lib/offline'
import type { PublicPresentation } from '@/types/api'
const BoardPdf=lazy(()=>import('@/components/BoardPdf'))
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Maximize2,
  Minimize2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { studentApi } from '@/lib/api';
import type { PresentationViewerPayload } from '@/types/api';
import { Button } from '@/components/ui/Button';

export function PresentationViewerPage() {
  const { versionId } = useParams<{ versionId: string }>();
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [payload, setPayload] = useState<PresentationViewerPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [source,setSource]=useState<Blob|string>()
  const [options,setOptions]=useState<PublicPresentation[]>([])
  const [retry,setRetry]=useState(0)
  const [offline,setOffline]=useState(!navigator.onLine)
  const current=options.findIndex(f=>f.version_id===versionId)
  const change=(id:string)=>navigate('/present/'+id,{replace:true})
  useEffect(()=>{
    const sync=()=>setOffline(!navigator.onLine)
    window.addEventListener('online',sync)
    window.addEventListener('offline',sync)
    return ()=>{window.removeEventListener('online',sync);window.removeEventListener('offline',sync)}
  },[])
  useEffect(()=>{
    if(!versionId)return
    const id=versionId
    const c=new AbortController()
    setLoading(true);setError(null);setSource(undefined);setPayload(null);setOptions([])
    async function open(){
      const {manifest,item}=await lookup(id)
      const copy=item?await saved(id).catch(()=>undefined):undefined
      let data:PresentationViewerPayload
      if(copy&&manifest&&item){
        data={version_id:id,viewer_mode:'NATIVE_PDF',view_url:null,download_url:'',download_filename:item.original_filename,
          detected_format:'PDF',roll_number:item.roll_number,subject_name:manifest.subject.name,message:null}
      }else{
        if(!navigator.onLine)throw new Error('This version is not prepared on this device. Choose a saved PDF in Browse.')
        data=await studentApi.getPresentationView(id,c.signal)
      }
      if(c.signal.aborted)return
      lastSubject(manifest?.subject.id??data.subject_id)
      setPayload(data)
      setSource(copy?.blob??(data.detected_format==='PDF'?data.view_url??undefined:undefined))
      setLoading(false)
      if(manifest) setOptions(manifest.presentations)
      else if(data.subject_id){
        const list=await studentApi.manifest(data.subject_id,c.signal).catch(()=>null)
        if(list&&!c.signal.aborted)setOptions(list.presentations)
      }
    }
    open().catch(e=>{
      if(c.signal.aborted)return
      setError(e.message);setLoading(false)
    })
    return ()=>c.abort()
  },[versionId,retry])

  useEffect(()=>{
    let active=true
    let lock:WakeLockSentinel|undefined
    async function acquire(){
      if(!navigator.wakeLock||document.visibilityState!=='visible'||(lock&&!lock.released))return
      try{
        const next=await navigator.wakeLock.request('screen')
        if(!active)await next.release()
        else lock=next
      }catch{ /* Unsupported or denied by device policy. */ }
    }
    void acquire()
    document.addEventListener('visibilitychange',acquire)
    return ()=>{active=false;document.removeEventListener('visibilitychange',acquire);void lock?.release()}
  },[])

  const [readyIds,setReadyIds]=useState<string[]>([])
  useEffect(()=>{
    if(offline)void savedFiles().then(files=>setReadyIds(files.map(f=>f.version))).catch(()=>{})
  },[offline,options])
  const playlist=offline?options.filter(f=>readyIds.includes(f.version_id)):options
  const index=playlist.findIndex(f=>f.version_id===versionId)


  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleExit = useCallback(async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
    if(navigator.onLine && window.history.state?.idx>0)navigate(-1);else navigate('/browse',{replace:true});
  }, [navigate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.target instanceof HTMLSelectElement) && e.key === 'Escape' && !document.fullscreenElement) {
        handleExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleExit]);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    } else {
      await containerRef.current.requestFullscreen?.().catch(() => {});
    }
  };

  const triggerDownload = () => {
    if (!payload) return;
    const a = document.createElement('a');
    const local=source instanceof Blob?URL.createObjectURL(source):null
    a.href = local??payload.download_url;
    if(local)setTimeout(()=>URL.revokeObjectURL(local),60000)
    a.download = payload.download_filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col bg-[#101014] text-[#F5F5F7]"
    >
      {/* Main Viewer Surface — occupies remaining height above bottom toolbar */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4">
        {loading ? (
          <div className="text-center">
            <div className="mx-auto h-9 w-9 rounded-full border-2 border-white/20 border-t-[#0071E3] animate-spin" />
            <p className="mt-4 text-[15px] text-white/80">
              Loading presentation for Smart Board…
            </p>
          </div>
        ) : error ? (
          <div className="max-w-md w-full rounded-[20px] bg-[#1C1C22] border border-white/10 p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-[#FF6B6B]" aria-hidden="true" />
            <h2 className="mt-3 font-editorial text-[24px] font-medium text-white">
              Presentation unavailable
            </h2>
            <p className="mt-2 text-[14px] text-white/70 leading-relaxed">
              {error}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button
                variant="outline"
                onClick={() => setRetry(r=>r+1)}
                leftIcon={<RefreshCw className="h-4 w-4" />}
              >
                Retry
              </Button>
              <Button variant="primary" onClick={handleExit}>
                Back to Subjects
              </Button>
            </div>
          </div>
        ) : source && versionId ? (
          <Suspense fallback={<p>Opening PDF...</p>}><BoardPdf key={versionId} source={source} version={versionId} failed={setError}/></Suspense>
        ) : payload &&
          (payload.viewer_mode === 'NATIVE_PDF' ||
            payload.viewer_mode === 'PDF_PREVIEW' ||
            payload.viewer_mode === 'OFFICE_VIEWER') &&
          payload.view_url ? (
          <iframe
            src={payload.view_url}
            title={`${payload.roll_number} - ${payload.subject_name}`}
            className="w-full h-full rounded-[12px] bg-white border-0"
            allow="fullscreen"
          />
        ) : payload ? (
          /* DOWNLOAD_FALLBACK — U10 approved fallback, never a blank screen */
          <div className="max-w-lg w-full rounded-[22px] bg-[#1C1C22] border border-white/10 p-7 text-center">
            <h2 className="font-editorial text-[26px] font-medium text-white">
              Download to open on Smart Board
            </h2>
            <p className="mt-2.5 text-[15px] text-white/75 leading-relaxed">
              {payload.message}
            </p>
            <p className="mt-3 font-mono-code text-[13px] text-white/55">
              {payload.download_filename}
            </p>
            <div className="mt-6 flex flex-col sm:flex-row justify-center gap-3">
              <Button
                variant="primary"
                size="lg"
                onClick={triggerDownload}
                leftIcon={<Download className="h-5 w-5" />}
              >
                Download Original ({payload.detected_format})
              </Button>
              <Button variant="secondary" size="lg" onClick={handleExit}>
                Exit Viewer
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {current>=0 && playlist.length>0 && <div className="flex items-center justify-center gap-2 px-2 pb-1">
        <button className="bg-white/10 rounded-full min-h-12 px-4 disabled:opacity-40" aria-label="Previous presentation"
          disabled={index<=0} onClick={()=>change(playlist[index-1].version_id)}>‹ <span className="hidden sm:inline">Previous file</span></button>
        <select className="bg-[#25252B] text-white rounded-xl min-h-12 px-3 max-w-[55vw] sm:max-w-sm" aria-label="Choose presentation"
          value={versionId} onChange={e=>change(e.target.value)}>
          {playlist.map(f=><option value={f.version_id} key={f.version_id}>{f.roll_number} · {f.original_filename}</option>)}
        </select>
        <button className="bg-white/10 rounded-full min-h-12 px-4 disabled:opacity-40" aria-label="Next presentation"
          disabled={index<0||index>=playlist.length-1} onClick={()=>change(playlist[index+1].version_id)}><span className="hidden sm:inline">Next file</span> ›</button>
      </div>}
      <footer className="shrink-0 z-10 px-3 sm:px-5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-[#101014]/95 border-t border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleExit}
            className="min-h-[46px] px-4 rounded-full bg-white text-[#1D1D1F] hover:bg-[#E8E8ED] font-medium text-[14px] inline-flex items-center gap-2 shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Exit</span>
          </button>

          {payload && (
            <div className="min-w-0">
              <p className="text-[14px] font-medium text-white truncate">
                <span className="font-mono-code">{payload.roll_number}</span>
                <span className="mx-2 text-white/40">·</span>
                <span>{payload.subject_name}</span>
              </p>
              <p className="text-[12px] text-white/60 truncate">
                {payload.detected_format}
                {payload.viewer_mode === 'PDF_PREVIEW' ? ' (PDF Preview)' : ''}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {payload && (
            <button
              type="button"
              onClick={triggerDownload}
              className="min-h-[46px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-white text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Download</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="min-h-[46px] min-w-[46px] px-3.5 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden md:inline">
              {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            </span>
          </button>
        </div>
      </footer>
    </div>
  );
}
