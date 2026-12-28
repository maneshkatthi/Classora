export function makePdf(){
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>']
  for(const n of [5,6])objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 640 360] /Resources << >> /Contents '+n+' 0 R >>')
  for(const color of ['1 0 0','0 0 1']){
    const stream=color+' rg 0 0 640 360 re f\n'
    objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream')
  }
  let pdf='%PDF-1.4\n'
  let xref='xref\n0 7\n0000000000 65535 f \n'
  objects.forEach((object,i)=>{
    xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n'
    pdf+=(i+1)+' 0 obj\n'+object+'\nendobj\n'
  })
  return Buffer.from(pdf+xref+'trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n')
}
