import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {recordingPolicy,registerRecording,sweepRecordings} from '../server/camery-retention.js';

const capture=Date.parse('2026-10-25T02:30:15.423+02:00'), life=172800000;
const policy={name:'2026-10-25_02-30-15.423+0200_Càmera-Entrada.mp4',capture:String(capture),expires:capture+life};
const payload={name:capture+'.mp4',displayName:policy.name,retentionHours:48};
function database(){
 const sql=new DatabaseSync(':memory:');
 const statement=(s,args=[])=>({bind:(...p)=>statement(s,p),run:()=>sql.prepare(s).run(...args),
   first:()=>sql.prepare(s).get(...args),all:()=>({results:sql.prepare(s).all(...args)})});
 return {prepare:statement,sql};
}
test('legacy uploads, exact 48-hour boundary, filename and offset',()=>{
 assert.equal(recordingPolicy({name:payload.name},capture),null);
 assert.deepEqual(recordingPolicy(payload,capture+life-1),policy);
 for(const p of [{...payload,displayName:'../outside.mp4'},{...payload,displayName:policy.name.replace('+0200','+0100')},
                 {...payload,retentionHours:72}])assert.throws(()=>recordingPolicy(p,capture));
 assert.throws(()=>recordingPolicy(payload,capture+life));
});
test('trash only the registered recording in the same camera and folder; retry transient failures',async()=>{
 const db=database();const ids=['good','moved','another','legacy','missing','later','revoked','retry'];
 for (const file of ids) await registerRecording(db,file,file==='revoked'?'old':'camera','folder',
   file==='later'?{...policy,expires:policy.expires+3600000}:policy);
 const trashed=[];let failure=true, lateArrival=false;
 const google=async(token,url,opts={})=>{
   const id=url.split('/').pop().split('?')[0];if(id==='missing' && !lateArrival)return new Response(null,{status:404});
   if(id==='retry' && failure)return new Response(null,{status:503});
   if(opts.method==='PATCH'){trashed.push(id);return Response.json({trashed:true});}
   return Response.json({id,parents:[id==='moved'?'elsewhere':'folder'],mimeType:'video/mp4',appProperties:
     id==='legacy'?{}:{cameryRecording:'48h-v1',cameryDevice:id==='another'?'other':'camera',cameryCapture:policy.capture}});
 };
 const access=e=>e.device==='old'?null:'test-token';
 await sweepRecordings(db,policy.expires-60000,access,google);assert.deepEqual(trashed,[]);
 await Promise.all([sweepRecordings(db,policy.expires,access,google),sweepRecordings(db,policy.expires,access,google)]);
 assert.deepEqual(trashed,['good']);
 assert.equal(db.sql.prepare('select count(*) as n from camery_recording_expiry').get().n,3);
 failure=false;await sweepRecordings(db,policy.expires+300001,access,google);assert.deepEqual(trashed,['good','retry']);
 lateArrival=true;await sweepRecordings(db,policy.expires+3600001,access,google);
 assert.deepEqual(trashed,['good','retry','missing','later']);
});
test('camera route uploads with the stored display name and its exact retention ownership',async()=>{
 const {onRequest}=await import('../server/camery-drive.js');
 const db=database(), base='https://urysoft.pages.dev/api/camery/drive/';
 const key='test-device-key-0001', folder='camera-folder-123456', file='reserved-test-file-5555';
 const env={CAMERY_LIVE_DB:db,CAMERY_DRIVE_CLIENT_ID:'test',CAMERY_DRIVE_CLIENT_SECRET:'fixture',
   CAMERY_DRIVE_ENCRYPTION_KEY:'00'.repeat(32)};
 const call=(path,p={})=>onRequest({env,params:{path:[path]},request:new Request(base+path,{method:'POST',body:JSON.stringify(p)})});
 await call('camera',{key,action:'check'});
 const enc=b=>Buffer.from(b).toString('base64url');
 const hashed=enc(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)));
 const aes=await crypto.subtle.importKey('raw',new Uint8Array(32),'AES-GCM',false,['encrypt']);
 const iv=new Uint8Array(12), ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(hashed)},aes,new TextEncoder().encode('test-only'));
 db.prepare('INSERT INTO camery_drive_links(device,expires,folder,grant) VALUES(?,0,?,?)').bind(hashed,folder,enc(iv)+'.'+enc(ct)).run();
 const now=new Date(), id=now.getTime()+'.mp4', title=now.toISOString().replace('T','_').replaceAll(':','-').replace('Z','+0000')+'_Porta.mp4';
 const req={key,id:file,size:50,action:'start',name:id,displayName:title,retentionHours:48};
 const original=globalThis.fetch;let metadata,uploaded=false;
 try {
  globalThis.fetch=async (url,options={})=>{
   if(url.includes('oauth2.googleapis.com'))return Response.json({access_token:'test-access'});
   if(url.includes('uploadType=resumable')){metadata=JSON.parse(options.body);return new Response(null,{headers:{Location:'https://www.googleapis.com/upload/test'}});}
   if(url.includes('/files/'+file))return uploaded?Response.json({...metadata,trashed:false,size:'50',md5Checksum:'fixture'}):new Response(null,{status:404});
   throw new Error('Unexpected request');
  };
  assert.equal((await call('camera',req)).status,200);
  assert.equal(metadata.name,title);assert.equal(metadata.appProperties.cameryDevice,hashed);
  assert.equal(db.sql.prepare('select count(*) as n from camery_recording_expiry').get().n,1);
  uploaded=true;assert.equal((await (await call('camera',{...req,action:'verify'})).json()).id,file);
  assert.equal((await call('camera',{...req,displayName:'different.mp4'})).status,400);
  uploaded=false;const old={...req};delete old.displayName;delete old.retentionHours;
  assert.equal((await call('camera',old)).status,200);assert.equal(metadata.name,id);assert.equal(metadata.appProperties,undefined);
 } finally {globalThis.fetch=original;}
});
