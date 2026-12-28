import {test} from 'node:test'
import assert from 'node:assert/strict'
import {archive} from '../src/lib/archive.ts'
import {cell,pending} from '../src/lib/progress.ts'

const base={topic:'Filters',is_done:false,seminar:'pending',student_is_active:true}
test('separate topic, seminar and file facts including postponement before upload',()=>{
  for(const [row,label] of [
    [{is_done:true},'Completed'],[{seminar:'postponed'},'Postponed'],
    [{topic:null,version_id:'1'},'No topic'],[{version_id:'1'},'Uploaded'],[{},'Missing upload']
  ]) assert.equal(cell({...base,...row})[0],label)
})
test('combined lists preserve zeros, roster order and distinguish duplicate suffixes',()=>{
  const list=[
    {...base,roll_number:'EC105'},
    {...base,roll_number:'EC205',version_id:'v',seminar:'postponed'},
    {...base,roll_number:'EC003',topic:null},
    {...base,roll_number:'EC009',student_is_active:false},
    {...base,roll_number:'EC001',is_done:true}
  ]
  assert.equal(pending('ECE',list,false),'ECE Pending List: 105, 01')
  assert.equal(pending('ECE',list,true),'ECE Pending Seminar List: 105, 205')
  assert.equal(pending('ECE',[],false),'ECE Pending List: All submitted')
})
test('archive directory, CRC32 and abort on failed read',async()=>{
  const parts=[]
  const item={name:'01.pdf',read:async()=>Buffer.from('123456789')}
  await archive([item],async bytes=>parts.push(bytes))
  const zip=Buffer.concat(parts)
  assert.equal(zip.readUInt32LE(14),0xcbf43926)
  assert.equal(zip.readUInt32LE(zip.readUInt32LE(zip.length-6)),0x02014b50)
  assert.equal(zip.readUInt16LE(zip.length-12),1)
  await assert.rejects(archive([item,{...item,read:async()=>{throw Error('interrupted')}}],async()=>{}),/interrupted/)
})
