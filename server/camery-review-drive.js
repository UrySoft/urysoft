// The review grant is separate from all normal camera grants. Its only destination
// is the designated test folder or an app-created child verified inside it.
export const parent = '1CDoUZvJoqGgCeN_lHomys-Jvad3Z2mY7';
const ownerVerifier = '0bbdc46a05e944889dee42f2fc352142e2a835d5bab82429076daabadd077bd3';
const guestVerifier = '6f2d581f9c2a59a335ca984bee13ed7cf6f0e577d5e023337d7c68be859c7dee';
export const marker = 'camery-review-folder-v1';
const folderType = 'application/vnd.google-apps.folder';
const cookiePath = '/api/camery/drive/';
const cookieName = 'camery_review';
const cap = 128 * 1024 * 1024;
const error = (msg,status) => Response.json({error:msg},{status,headers:{'Cache-Control':'no-store'}});
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function html(title,content,extra={}) {
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(title)+'</title><style>:root{color-scheme:light dark}body{max-width:38rem;margin:10vh auto;padding:1rem;font:1rem/1.5 system-ui}input,button{padding:.7rem;font:inherit}label{display:block}</style><main><h1>'+esc(title)+'</h1>'+content+'</main></html>',
 {headers:{'Content-Type':'text/html;charset=UTF-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",...extra}});
}
async function init(db) {
 await db.prepare('CREATE TABLE IF NOT EXISTS camery_review_drive_owner (id INTEGER PRIMARY KEY CHECK(id=1), device TEXT UNIQUE NOT NULL, folder TEXT, grant TEXT, expires INTEGER NOT NULL)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS camery_review_drive_sessions (sid TEXT PRIMARY KEY, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS camery_review_drive_files (file TEXT PRIMARY KEY, device TEXT NOT NULL, day INTEGER NOT NULL, size INTEGER NOT NULL DEFAULT 0)').run();
}
async function acceptable(code,digest) {
 if(typeof code!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(code))return false;
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code));
 return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('')===digest;
}
async function params(request) {
 if(Number(request.headers.get('Content-Length')||0)>512 || !request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return null;
 const raw=await request.text();return raw.length<=512?new URLSearchParams(raw):null;
}
export function inScope(meta,folder) {
 return !!meta && !meta.trashed && meta.mimeType===folderType && meta.capabilities?.canAddChildren===true &&
  (folder===parent ? meta.id===parent : meta.id===folder && meta.appProperties?.cameryReview==='1' && meta.parents?.includes(parent));
}
async function metadata(access,id,google) {
 const result=await google(access,'drive/v3/files/'+encodeURIComponent(id)+'?fields=id,mimeType,trashed,parents,appProperties,capabilities(canAddChildren)');
 if(result.status===404)return null;
 if(!result.ok)throw Error('metadata');
 return result.json();
}
export async function provisionOwner({db,device,now,t,env,sealed,google}) {
 // Only the explicit owner setup registers this device. Normal callbacks do not provision a review grant.
 await init(db);
 const pending=await db.prepare('SELECT device FROM camery_review_drive_owner WHERE id=1 AND device=? AND grant IS NULL AND expires>?').bind(device,now).first();
 if(!pending)return null;
 let folder=parent;
 if(!inScope(await metadata(t.access_token,folder,google),folder)){
  const r=await google(t.access_token,'drive/v3/files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Camery — gravacions de prova',mimeType:folderType,appProperties:{cameryReview:'1'}})});
  if(!r.ok)throw Error('create review folder');
  folder=(await r.json()).id;
 }
 const grant=await sealed(env,t.refresh_token,marker+':'+folder);
 const update=await db.prepare('UPDATE camery_review_drive_owner SET folder=?,grant=? WHERE id=1 AND device=? AND grant IS NULL RETURNING id').bind(folder,grant,device).first();
 if(!update)throw Error('owner registration');
 return html('Camery review folder',folder===parent?'<p>Google Drive is connected to the dedicated review folder.</p>':'<p>Move this new empty folder into the dedicated review folder to enable uploads.</p><p><a href="https://drive.google.com/drive/folders/'+esc(folder)+'">Open the new recording folder</a></p>');
}
export async function reviewToken({db,env,folder,sealed,token,google}) {
 const row=await db.prepare('SELECT folder,grant FROM camery_review_drive_owner WHERE id=1').first();
 if(!row?.grant||row.folder!==folder)throw Error('unconfigured');
 const refresh=await sealed(env,row.grant,marker+':'+folder,true);
 const access=(await token({client_id:env.CAMERY_DRIVE_CLIENT_ID,client_secret:env.CAMERY_DRIVE_CLIENT_SECRET,grant_type:'refresh_token',refresh_token:refresh})).access_token;
 if(!inScope(await metadata(access,folder,google),folder))throw Error('folder outside test destination');
 return access;
}
async function session({request,db,hash,now}) {
 const raw=(request.headers.get('Cookie')||'').match(/(?:^|;\s*)camery_review=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
 return raw && await db.prepare('SELECT sid,used FROM camery_review_drive_sessions WHERE sid=? AND expires>?').bind(await hash(raw),now).first();
}
export async function linkReview(ctx,ticket) {
 const {db,hash,now}=ctx;
 if(!(ctx.request.headers.get('Cookie')||'').includes(cookieName+'='))return null;
 await init(db);const active=await session(ctx);if(!active||active.used)return null;
 const owner=await db.prepare('SELECT folder,grant FROM camery_review_drive_owner WHERE id=1').first();
 if(!owner?.grant)return error('review_folder_not_connected',409);
 await reviewToken({...ctx,folder:owner.folder});
 const linked=await db.prepare('UPDATE camery_drive_links SET ticket=NULL,folder=?,grant=? WHERE ticket=? AND expires>? AND grant IS NULL RETURNING device').bind(owner.folder,marker,await hash(ticket),now).first();
 if(!linked)return error('expired',410);
 await db.prepare('UPDATE camery_review_drive_sessions SET used=1 WHERE sid=?').bind(active.sid).run();
 return html('Review folder connected','<p>Return to Camery and apply this folder to the test camera. Only record test footage.</p>');
}
export async function page(ctx,path) {
 const {request,db,now,random,hash,root}=ctx;
 await init(db);
 if(path==='review-owner' && request.method==='POST'){
  const form=await params(request);if(!await acceptable(form?.get('code'),ownerVerifier))return error('denied',403);
  const device=await hash(random()),ticket=random();
  const ok=await db.prepare('INSERT INTO camery_review_drive_owner(id,device,expires) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET device=excluded.device,expires=excluded.expires WHERE grant IS NULL AND expires<=? RETURNING id').bind(device,now+600,now).first();
  if(!ok)return error('owner_setup_already_started',409);
  await db.prepare('INSERT INTO camery_drive_links(device,ticket,expires) VALUES(?,?,?)').bind(device,await hash(ticket),now+600).run();
  return Response.json({url:root+'choose?t='+ticket},{headers:{'Cache-Control':'no-store'}});
 }
 if(path!=='review')return error('route',404);
 if(request.method==='POST'){
  const form=await params(request);if(!await acceptable(form?.get('code'),guestVerifier))return error('invalid_invitation',403);
  const sid=random();await db.prepare('DELETE FROM camery_review_drive_sessions WHERE expires<=?').bind(now).run();
  await db.prepare('INSERT INTO camery_review_drive_sessions(sid,expires) VALUES(?,?)').bind(await hash(sid),now+1800).run();
  return new Response(null,{status:303,headers:{Location:root+'review','Cache-Control':'no-store','Set-Cookie':cookieName+'='+sid+'; Path='+cookiePath+'; Secure; HttpOnly; SameSite=Lax; Max-Age=1800'}});
 }
 if(request.method!=='GET')return error('method',405);
 if(!await session(ctx))return html('Camery review folder','<p>Use this browser on the viewer device. Clips uploaded during this test are visible to UrySoft and invited reviewers. Use test footage only.</p><form method="post"><label for="code">Folder invitation</label><input id="code" name="code" type="password" maxlength="43" required autocomplete="off"> <button>Enable test folder</button></form>');
 const owner=await db.prepare('SELECT folder FROM camery_review_drive_owner WHERE id=1').first();
 if(!owner?.folder)return error('review_folder_not_connected',409);
 const access=await reviewToken({...ctx,folder:owner.folder});
 const q=new URLSearchParams({q:"'"+owner.folder+"' in parents and trashed=false and mimeType='video/mp4' and appProperties has {key='cameryReviewClip' and value='1'}",fields:'files(id,name)',pageSize:'20',orderBy:'createdTime desc'});
 const r=await ctx.google(access,'drive/v3/files?'+q);if(!r.ok)throw Error('list');
 const files=(await r.json()).files||[];
 const video=new URL(request.url).searchParams.get('video');
 if(video){
  if(!files.some(f=>f.id===video))return error('unavailable',404);
  const media=await ctx.google(access,'drive/v3/files/'+encodeURIComponent(video)+'?alt=media');
  if(!media.ok)return error('media',502);
  return new Response(media.body,{headers:{'Content-Type':'video/mp4','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }
 return html('Camery review folder','<p>In the viewer, open the test camera’s Drive settings and connect Google Drive using this browser. The camera will save test clips in the dedicated folder. Return here to play a recording.</p><ul>'+files.map(f=>'<li><a href="?video='+encodeURIComponent(f.id)+'">'+esc(f.name)+'</a></li>').join('')+'</ul>');
}
export async function reserveReview(db,device,file,day) {
 const reserved=await db.prepare('INSERT INTO camery_review_drive_files(file,device,day) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM camery_review_drive_files WHERE day=?)<24 AND (SELECT COUNT(*) FROM camery_review_drive_files)<1000 RETURNING file').bind(file,device,day,day).first();
 return !!reserved;
}
export async function allowReviewUpload(db,device,file,size,day) {
 if(!Number.isSafeInteger(size)||size<=0||size>32*1024*1024)return false;
 return !!await db.prepare('UPDATE camery_review_drive_files SET size=? WHERE file=? AND device=? AND day=? AND (size=? OR (size=0 AND (SELECT COALESCE(SUM(size),0) FROM camery_review_drive_files WHERE day=?)+?<=? AND (SELECT COALESCE(SUM(size),0) FROM camery_review_drive_files)+?<=?)) RETURNING file').bind(size,file,device,day,size,day,size,cap,size,2*cap).first();
}
