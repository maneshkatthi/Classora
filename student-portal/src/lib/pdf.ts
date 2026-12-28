import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist/legacy/build/pdf.mjs'
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc=worker
export async function openPdf(blob:Blob){
  const root=new URL(import.meta.env.PROD?'/pdf-assets/':'/node_modules/pdfjs-dist/',location.origin).href
  const load=getDocument({data:new Uint8Array(await blob.arrayBuffer()),standardFontDataUrl:root+'standard_fonts/',
    wasmUrl:root+'wasm/',useSystemFonts:true,stopAtErrors:true})
  try{return {doc:await load.promise,dispose:()=>load.destroy()}}
  catch(error){await load.destroy();throw error}
}

export async function checkPdf(blob:Blob){
  const {doc:pdf,dispose}=await openPdf(blob)
  try{
    const page=await pdf.getPage(1)
    const base=page.getViewport({scale:1})
    const viewport=page.getViewport({scale:320/Math.max(base.width,base.height)})
    const canvas=document.createElement('canvas')
    canvas.width=Math.ceil(viewport.width)
    canvas.height=Math.ceil(viewport.height)
    await page.render({canvas,viewport}).promise
  } finally {await dispose()}
}
