// ZIP STORE. Keep one input in memory when a writable file handle is available.
const crcTable = Uint32Array.from({length:256},(_,i)=>{
  for(let bit=0;bit<8;bit++) i=(i>>>1)^((i&1)?0xedb88320:0)
  return i>>>0
})
export async function archive(files:{name:string;read:()=>Promise<Uint8Array>}[],write:(bytes:Uint8Array)=>Promise<void>){
  if(!files.length||files.length>65535) throw new Error('Check the number of presentations.')
  const directory:Uint8Array[]=[]
  let offset=0
  for(const file of files){
    const name=new TextEncoder().encode(file.name)
    const bytes=await file.read()
    if(!bytes.length||offset+bytes.length+name.length+30>0xffffffff) throw new Error('Invalid archive size.')
    let crc=0xffffffff
    for(const byte of bytes) crc=crcTable[(crc^byte)&255]^(crc>>>8)
    const header=new Uint8Array(30+name.length)
    const h=new DataView(header.buffer)
    h.setUint32(0,0x04034b50,true)
    h.setUint16(4,20,true)
    h.setUint16(6,0x800,true)
    h.setUint16(12,33,true)
    h.setUint32(14,~crc,true)
    h.setUint32(18,bytes.length,true)
    h.setUint32(22,bytes.length,true)
    h.setUint16(26,name.length,true)
    header.set(name,30)
    const entry=new Uint8Array(46+name.length)
    const d=new DataView(entry.buffer)
    d.setUint32(0,0x02014b50,true)
    d.setUint16(4,20,true)
    entry.set(header.subarray(4,30),6)
    d.setUint32(42,offset,true)
    entry.set(name,46)
    directory.push(entry)
    await write(header)
    await write(bytes)
    offset+=header.length+bytes.length
  }
  let length=0
  for(const part of directory){await write(part);length+=part.length}
  const end=new Uint8Array(22)
  const e=new DataView(end.buffer)
  e.setUint32(0,0x06054b50,true)
  e.setUint16(8,files.length,true)
  e.setUint16(10,files.length,true)
  e.setUint32(12,length,true)
  e.setUint32(16,offset,true)
  await write(end)
}
