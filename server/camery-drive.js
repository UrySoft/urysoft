import {recordingPolicy,registerRecording,sameRecording,sweepRecordings} from './camery-retention.js';
import { page, linkReview, provisionOwner, reviewToken, reserveReview, allowReviewUpload, marker } from './camery-review-drive.js';
const root='https://urysoft.pages.dev/api/camery/drive/';
const utf=new TextEncoder();
const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
// Accept the standard and URL-safe encodings of the same 32-byte key.
function encryptionKey(env){
 const value=env.CAMERY_DRIVE_ENCRYPTION_KEY;
 if(typeof value!=='string')return null;
 const raw=value.trim();
 if(/^[0-9a-f]{64}$/i.test(raw))return Uint8Array.from(raw.match(/../g),v=>parseInt(v,16));
 if(!/^[a-zA-Z0-9_+/-]{43}=?$/.test(raw))return null;
 try{const bytes=decode(raw);return bytes.length===32?bytes:null;}catch{return null;}
}
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
const hash=async s=>encode(await crypto.subtle.digest('SHA-256',utf.encode(s)));
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const json=(o,status=200)=>Response.json(o,{status,headers});
const redirect=(url,cookie)=>new Response(null,{status:303,headers:{...headers,Location:url,'Set-Cookie':'cam_drive='+cookie+'; Path=/api/camery/drive/; Secure; HttpOnly; SameSite=Lax; Max-Age=600'}});
const id=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{10,160}$/.test(s);
async function token(form){
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams(form)});if(!r.ok)throw Error('google_authorization');return r.json();
}
async function google(access,path,options={}){
 const r=await fetch('https://www.googleapis.com/'+path,{...options,headers:{Authorization:'Bearer '+access,...options.headers}});return r;
}
async function sealed(env,data,owner,open=false){
 const key=await crypto.subtle.importKey('raw',encryptionKey(env),'AES-GCM',false,['encrypt','decrypt']);
 if(open){const [iv,ct]=data.split('.');return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:utf.encode(owner)},key,decode(ct)));}
 const iv=crypto.getRandomValues(new Uint8Array(12));return encode(iv)+'.'+encode(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf.encode(owner)},key,utf.encode(data)));
}
export async function onRequest({request,env,params,waitUntil}){
 const path=(params.path||[]).join('/'),u=new URL(request.url),db=env.CAMERY_LIVE_DB||env.STORAGEY_LIVE_DB;
 const client=env.CAMERY_DRIVE_CLIENT_ID,secret=env.CAMERY_DRIVE_CLIENT_SECRET;
 const ready=!!(db&&client&&secret&&!!encryptionKey(env));
 if(u.origin!==new URL(root).origin)return json({error:'origin'},403);
 if(path==='status')return json({configured:ready, checks:{database:!!db,client:!!client,secret:!!secret,encryptionKey:!!encryptionKey(env),encryptionKeyPresent:!!env.CAMERY_DRIVE_ENCRYPTION_KEY}});
 if(!ready)return json({error:'service_setup'},503);
 const now=Math.floor(Date.now()/1000),post=request.method==='POST';
 try{
 await db.prepare('CREATE TABLE IF NOT EXISTS camery_drive_links (device TEXT PRIMARY KEY, ticket TEXT UNIQUE, state TEXT UNIQUE, browser TEXT, expires INTEGER NOT NULL, folder TEXT, grant TEXT)').run();
 const ctx={request,db,env,now,random,hash,root,sealed,token,google};
 const accessFor=async row=>row.grant===marker?reviewToken({...ctx,folder:row.folder}):(await token({client_id:client,client_secret:secret,grant_type:'refresh_token',refresh_token:await sealed(env,row.grant,row.device,true)})).access_token;
 const expire=()=>sweepRecordings(db,Date.now(),async entry=>{
     const link=await db.prepare('SELECT device,folder,grant FROM camery_drive_links WHERE device=?').bind(entry.device).first();
     return link?.grant && link.folder===entry.folder ? accessFor(link) : null;
   },google);
 if(path==='retention' && post){
   await expire();
   return json({ok:true});
 }
 if(path==='review'||path==='review-owner')return await page(ctx,path);
 if(path==='start'&&post){
 const device=random(),ticket=random();
 await db.prepare('DELETE FROM camery_drive_links WHERE grant IS NULL AND expires < ?').bind(now).run();
 await db.prepare('INSERT INTO camery_drive_links(device,ticket,expires) VALUES(?,?,?)').bind(await hash(device),await hash(ticket),now+600).run();
 return json({key:device,url:root+'choose?t='+ticket});
 }
 if(path==='choose'&&!post){const ticket=u.searchParams.get('t');if(!id(ticket))return json({error:'expired'},400);
 const review=await linkReview(ctx,ticket);if(review)return review;
 const state=random(),browser=random();
 const row=await db.prepare('UPDATE camery_drive_links SET ticket=NULL,state=?,browser=? WHERE ticket=? AND expires>? RETURNING device').bind(await hash(state),await hash(browser),await hash(ticket),now).first();
 if(!row)return json({error:'expired'},410);
 const q=new URLSearchParams({client_id:client,redirect_uri:root+'callback',response_type:'code',scope:'https://www.googleapis.com/auth/drive.file',access_type:'offline',prompt:'select_account consent',state});return redirect('https://accounts.google.com/o/oauth2/v2/auth?'+q,browser);}
 if(path==='callback'&&!post){
 const browser=(request.headers.get('Cookie')||'').match(/(?:^|;\s*)cam_drive=([A-Za-z0-9_-]+)/)?.[1],state=u.searchParams.get('state');
 if(!id(browser)||!id(state))return json({error:'expired'},410);
 const row=await db.prepare('UPDATE camery_drive_links SET state=NULL,browser=NULL WHERE state=? AND browser=? AND expires>? RETURNING device').bind(await hash(state),await hash(browser),now).first();
 if(!row||!u.searchParams.get('code'))return json({error:'cancelled'},400);
 const t=await token({client_id:client,client_secret:secret,grant_type:'authorization_code',redirect_uri:root+'callback',code:u.searchParams.get('code')});
 if(!t.refresh_token)throw Error('consent');
 const provisioned=await provisionOwner({...ctx,device:row.device,t});if(provisioned)return provisioned;
 const lookup=new URLSearchParams({q:"trashed = false and mimeType = 'application/vnd.google-apps.folder' and appProperties has { key='cameryRoot' and value='1' }",fields:'files(id)',pageSize:'1'});
 const matches=await google(t.access_token,'drive/v3/files?'+lookup);if(!matches.ok)throw Error('folder');
 let folder=(await matches.json()).files?.[0]?.id;
 if(!folder){const f=await google(t.access_token,'drive/v3/files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Camery',mimeType:'application/vnd.google-apps.folder',appProperties:{cameryRoot:'1'}})});
 if(!f.ok)throw Error('folder');folder=(await f.json()).id;}
 await db.prepare('UPDATE camery_drive_links SET folder=?,grant=? WHERE device=?').bind(folder,await sealed(env,t.refresh_token,row.device),row.device).run();
 return new Response('Google Drive conectado. Vuelve a Camery para aplicar esta cuenta a la cámara.',{headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});}
 if(!post||path!=='camera')return json({error:'route'},404);
 const raw=await request.text();if(raw.length>4096)return json({error:'size'},413);
 const p=JSON.parse(raw);if(!id(p.key))return json({error:'denied'},403);
 const row=await db.prepare('SELECT * FROM camery_drive_links WHERE device=?').bind(await hash(p.key)).first();
 if(!row)return json({error:'expired'},410);
 if(p.action==='disconnect'){await db.prepare('DELETE FROM camery_drive_links WHERE device=?').bind(row.device).run();return json({ok:true});}
 if(!row.grant)return json({pending:true});
 if(p.action==='check')return json({folder:row.folder});
 const review=row.grant===marker,day=Math.floor(now/86400);
 const access=await accessFor(row);
 if(p.action==='reserve'){const r=await google(access,'drive/v3/files/generateIds?count=1&space=drive');if(!r.ok)throw Error();const file=(await r.json()).ids[0];if(review&&!await reserveReview(db,row.device,file,day))return json({error:'review_limit'},429);return json({id:file});}
 if(!id(p.id)||!/^\d{13}\.mp4$/.test(p.name)||!Number.isSafeInteger(p.size)||p.size<=0||!['start','verify'].includes(p.action))return json({error:'invalid'},400);
 let policy;
 try{policy=recordingPolicy(p,Date.now());}catch{return json({error:'recording'},400);}
 if(policy && waitUntil)waitUntil(expire());
 if(review&&p.action==='start'&&!await allowReviewUpload(db,row.device,p.id,p.size,day))return json({error:'review_limit'},403);
 if(review&&p.action==='verify'&&!await db.prepare('SELECT file FROM camery_review_drive_files WHERE file=? AND device=?').bind(p.id,row.device).first())return json({error:'destination'},403);
 const r=await google(access,'drive/v3/files/'+p.id+'?fields=id,size,md5Checksum,parents,trashed,mimeType,appProperties');
 if(r.ok){const f=await r.json();if(f.trashed||!f.parents?.includes(row.folder))return json({error:'destination'},409);
 if(policy){
   if(!sameRecording(f,{file:p.id,device:row.device,folder:row.folder,capture:policy.capture})){
     // An upload started with an older service can be verified without claiming or deleting it.
     if(f.appProperties?.cameryRecording)return json({error:'destination'},409);
   }else await registerRecording(db,p.id,row.device,row.folder,policy);
 }
 return json({id:f.id,size:f.size,md5:f.md5Checksum});}
 if(r.status!==404||p.action!=='start')return json({error:'unconfirmed'},409);
 const props={...(review?{cameryReviewClip:'1'}:{}),...(policy?{cameryRecording:'48h-v1',cameryDevice:row.device,cameryCapture:policy.capture}:{})};
 const h=await google(access,'upload/drive/v3/files?uploadType=resumable&fields=id,size',{method:'POST',headers:{'Content-Type':'application/json','X-Upload-Content-Type':'video/mp4','X-Upload-Content-Length':String(p.size)},body:JSON.stringify({name:policy?.name??p.name,parents:[row.folder],id:p.id,mimeType:'video/mp4',...(Object.keys(props).length?{appProperties:props}:{})})});
 if(!h.ok||!h.headers.get('Location'))throw Error();
 if(policy)await registerRecording(db,p.id,row.device,row.folder,policy);
 return json({session:h.headers.get('Location')});
 }catch{return json({error:'drive_unavailable'},502);}
}
