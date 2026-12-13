import {json,authorize,readBody,sameOrigin,rateLimit} from './admin-common.js';
import {folderyGoogle} from './foldery-google.js';

// One identity, many independent revocable device sessions. No shared tables with app billing.
const schema=[
 'CREATE TABLE IF NOT EXISTS covery_users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, alias TEXT NOT NULL DEFAULT \'\', photo TEXT NOT NULL DEFAULT \'\', google TEXT UNIQUE, salt TEXT, verifier TEXT, music TEXT NOT NULL DEFAULT \'{}\', revision INTEGER NOT NULL DEFAULT 0, sharing INTEGER NOT NULL DEFAULT 0, epoch INTEGER NOT NULL DEFAULT 0, wiped INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, seen INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS covery_sessions (digest TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES covery_users(id) ON DELETE CASCADE, expires INTEGER NOT NULL, persistent INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS covery_owner ON covery_sessions(uid)',
 'CREATE INDEX IF NOT EXISTS covery_expire ON covery_sessions(expires)',
 'CREATE TABLE IF NOT EXISTS covery_google (hash TEXT PRIMARY KEY, challenge TEXT NOT NULL UNIQUE, subject TEXT NOT NULL, email TEXT NOT NULL, expires INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS covery_activity (uid TEXT NOT NULL REFERENCES covery_users(id) ON DELETE CASCADE, nonce TEXT NOT NULL, stamp INTEGER NOT NULL, kind TEXT NOT NULL, track TEXT NOT NULL, title TEXT NOT NULL, artist TEXT NOT NULL, PRIMARY KEY(uid,nonce))',
 'CREATE INDEX IF NOT EXISTS covery_recent ON covery_activity(uid,stamp DESC)'
];
const initialized=new WeakSet();
async function setup(db){
 if(!initialized.has(db)){
  // Approved retirement of the previous standalone music service. Other UrySoft data is out of scope.
  const retired=['cv25_activity','cv25_google','cv25_sessions','cv25_users'];
  await db.batch([...schema,...retired.map(name=>'DROP TABLE IF EXISTS '+name)].map(q=>db.prepare(q)));
  const check=await db.prepare("SELECT count(*) AS remaining FROM sqlite_master WHERE type='table' AND name IN ('cv25_activity','cv25_google','cv25_sessions','cv25_users')").first();
  if(!check||Number(check.remaining)!==0)fail('unavailable',503);
  initialized.add(db)
 }
}
const bytes=s=>new TextEncoder().encode(s);
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',bytes(s)));
const proof=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const day=86400000;
function fail(error='invalid',status=400){throw {error,status}}
function requireValue(test){if(!test)fail()}
function email(s){
 requireValue(typeof s==='string'&&s.length<=254&&/^[\x21-\x7e]+$/.test(s.trim())&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim()));
 return s.toLowerCase().trim();
}
function text(s,n){requireValue(typeof s==='string'&&s.length<=n&&!/[\x00-\x1f]/.test(s));return s.trim()}
function photo(s){requireValue(s===''||typeof s==='string'&&s.length<=114000&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(s));return s}
function track(v){return typeof v==='string'&&/^[a-zA-Z0-9]{2,20}$/.test(v)&&!/^L[a-f0-9]{18}$/.test(v)&&!['constructor','prototype','toString','valueOf','hasOwnProperty'].includes(v)}
function musicDelta(patch){
 requireValue(patch&&typeof patch==='object'&&!Array.isArray(patch));
 const result={};
 const array=(a,n,fn)=>Array.isArray(a)&&a.length<=n&&a.every(fn);
 const range=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 const styles=v=>array(v,12,x=>range(x,0,10));
 for(const [k,v] of Object.entries(patch)){
  let ok=false;
  switch(k){
   case 'lang':ok=['auto','es','ca','en'].includes(v);break;
   case 'theme':ok=['auto','dark','light'].includes(v);break;
   case 'eq':ok=range(v,-1,50);break;
   case 'catalogMode':case 'repeat':ok=range(v,0,2);break;
   case 'fade':ok=range(v,0,30000);break;
   case 'novelty20':ok=range(v,0,100);break;
   case 'bands':ok=array(v,5,x=>range(x,-2000,2000))&&v.length===5;break;
   case 'styles':ok=styles(v);break;
   case 'f':case 'hidden':ok=array(v,30000,track);break;
   case 'blocked':case 'follow':case 'dates':ok=array(v,10000,x=>text(x,400));break;
   case 'crossPick':ok=array(v,2,x=>text(x,300)===x)&&v.length===2;break;
   case 'tracks':ok=array(v,400,x=>Array.isArray(x)&&x.length===7&&track(x[0])&&x.slice(1,6).every(y=>typeof y==='string'&&y.length<=180&&!/[\x00-\x1f]/.test(y))&&range(x[6],0,86400));break;
   case 'stars':ok=v&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([id,x])=>track(id)&&range(x,1,5));break;
   case 'lists':ok=array(v,500,x=>x&&text(x.name,120)&&Object.keys(x).length===2&&array(x.ids,30000,track));break;
   case 'savedRadios':ok=array(v,300,x=>x&&text(x.name,120)&&Object.keys(x).length===2&&styles(x.styles));break;
   case 'manual':case 'manualEQ':case 'noDiscovery':case 'moreTakes21':case 'normalize':case 'preload':case 'unmetered24':case 'level':case 'fragments':case 'remixes':case 'noHistory':case 'crossShort':case 'crossRemix':case 'crossDetails':ok=typeof v==='boolean';break;
  }
  requireValue(ok);result[k]=v;
 }
 return result;
}
// The app first stretches a password with 600000 rounds. A new random salt is used here per registration.
async function derive(input,salt){
 requireValue(proof(input));
 const key=await crypto.subtle.importKey('raw',bytes(input),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:100000},key,256));
}
async function checkPassword(u,input){
 const test=await derive(input,u?.salt||random());
 let mismatch=0;const actual=u?.verifier||random();
 for(let i=0;i<64;i++)mismatch|=test.charCodeAt(i)^actual.charCodeAt(i);
 if(!u?.verifier||mismatch)fail('credentials',403);
}
function profile(u){return {id:u.id,email:u.email,alias:u.alias,photo:u.photo,password:!!u.verifier,google:!!u.google,sharing:!!u.sharing,epoch:u.epoch,wiped:u.wiped}}
function expiry(persistent){return Date.now()+(persistent?90*day:day)}
async function history(db,u){
 if(!u.sharing)return [];
 return (await db.prepare("SELECT stamp,track FROM covery_activity WHERE uid=? AND kind='play' ORDER BY stamp DESC LIMIT 2000").bind(u.id).all()).results.map(x=>[x.stamp,x.track]);
}
async function snapshot(db,u){return {profile:profile(u),music:JSON.parse(u.music),revision:u.revision,plays:await history(db,u)}}
async function newSession(db,u,remember){
 const token=random(),persistent=remember!==false?1:0,now=Date.now();
 await db.batch([
  db.prepare('DELETE FROM covery_sessions WHERE expires<=?').bind(now),
  db.prepare('DELETE FROM covery_google WHERE expires<=?').bind(now),
  db.prepare('INSERT INTO covery_sessions VALUES (?,?,?,?)').bind(await sha(token),u.id,expiry(persistent),persistent),
  db.prepare('UPDATE covery_users SET seen=? WHERE id=?').bind(now,u.id)
 ]);
 return json({token,...await snapshot(db,u)});
}
async function identify(request,db){
 const token=(request.headers.get('Authorization')||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!token)fail('expired',401);
 const key=await sha(token);
 const user=await db.prepare('SELECT u.*,s.expires,s.persistent FROM covery_users u JOIN covery_sessions s ON u.id=s.uid WHERE s.digest=? AND s.expires>?').bind(key,Date.now()).first();
 if(!user)fail('expired',401);
 return {user,key};
}
async function googleTicket(db,b){
 requireValue(proof(b.code)&&proof(b.secret));
 const g=await db.prepare('DELETE FROM covery_google WHERE hash=? AND challenge=? AND expires>? RETURNING subject,email').bind(await sha(b.code),await sha(b.secret),Date.now()).first();
 if(!g)fail('google',403);return g;
}
async function controller(request,env){
 const db=env.COMMENTS_DB,op=new URL(request.url).pathname.split('/').pop();
 if(request.method!=='POST'||(request.headers.has('Origin')&&!sameOrigin(request)))fail('denied',403);
 if(!db)fail('unavailable',503);
 if(!['login','register','exchange','google','logout','delete','link','profile','remember','clear','sync','activity'].includes(op))fail('missing',404);
 const b=await readBody(request,600000);
 requireValue(b&&typeof b==='object'&&!Array.isArray(b));await setup(db);
 const limited=async (scope,n,period=600000)=>{if(!await rateLimit(request,env,'covery:'+scope,n,period))fail('limit',429)};
 const find=(field,value)=>db.prepare('SELECT * FROM covery_users WHERE '+field+'=?').bind(value).first();
 if(op==='google'){
  if(!sameOrigin(request)||!env.GOOGLE_CLIENT_ID)fail('google',403);
  await limited('google',40);requireValue(proof(b.challenge));
  const result=await folderyGoogle(b.credential,env.GOOGLE_CLIENT_ID,b.challenge);
  if(!result)fail('google',403);
  const claims=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b.credential.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));
  if(claims.iat*1000<Date.now()-300000)fail('google',403);
  const code=random();
  await db.batch([db.prepare('DELETE FROM covery_google WHERE expires<=?').bind(Date.now()),db.prepare('INSERT INTO covery_google VALUES(?,?,?,?,?)').bind(await sha(code),b.challenge,result.sub,email(claims.email),Date.now()+150000)]);
  return json({code});
 }
 if(['login','register','exchange'].includes(op)){
  await limited('entry',50);
  let u=null,sub=null,salt=null,verifier=null,mail;
  if(op==='exchange'){
   const t=await googleTicket(db,b);sub=t.subject;mail=t.email;
   u=await find('google',sub);
   if(!u&&await find('email',mail))fail('linkRequired',409);
  }else{
   mail=email(b.email);await limited('email:'+await sha(mail),12);
   u=await find('email',mail);
   if(op==='login')await checkPassword(u,b.proof);
   else{
    if(u)fail('exists',409);
    salt=random();verifier=await derive(b.proof,salt);
   }
  }
  if(!u){
   const id=random().slice(0,32),now=Date.now();
   const created=await db.prepare('INSERT OR IGNORE INTO covery_users(id,email,alias,photo,google,salt,verifier,sharing,created,seen) VALUES(?,?,?,?,?,?,?,?,?,?) RETURNING *').bind(id,mail,text(b.alias??'',60),photo(b.photo??''),sub,salt,verifier,b.sharing===true?1:0,now,now).first();
   if(!created)fail('exists',409);u=created;
  }
  return newSession(db,u,b.remember);
 }
 const {user:u,key}=await identify(request,db);
 const q=(sql,...args)=>db.prepare(sql).bind(...args);
 if(op==='logout'){await q('DELETE FROM covery_sessions WHERE digest=?',key).run();return json({ok:true})}
 if(op==='remember'){
  await q('UPDATE covery_sessions SET persistent=?,expires=? WHERE digest=?',b.remember===true?1:0,expiry(b.remember===true),key).run();return json({ok:true});
 }
 if(op==='delete'||op==='link'){
  await limited('sensitive',15);
  if(op==='link'){
   if(!u.verifier||u.google)fail();
   await checkPassword(u,b.proof);
   const t=await googleTicket(db,b);
   if(t.email!==u.email)fail('different',409);
   if(await find('google',t.subject))fail('exists',409);
   await q('UPDATE covery_users SET google=? WHERE id=?',t.subject,u.id).run();
   return json({profile:profile(await find('id',u.id))});
  }
  if(b.code){
   const t=await googleTicket(db,b);
   if(!u.google||t.subject!==u.google)fail('different',403);
  }else await checkPassword(u,b.proof);
  await db.batch([q('DELETE FROM covery_activity WHERE uid=?',u.id),q('DELETE FROM covery_sessions WHERE uid=?',u.id),q('DELETE FROM covery_google WHERE subject=? OR email=?',u.google,u.email),q('DELETE FROM covery_users WHERE id=?',u.id)]);
  return json({deleted:true});
 }
 if(op==='profile'){
  const sets=[],values=[];
  for(const [k,fn] of Object.entries({photo,alias:s=>text(s,60)})){
   if(Object.hasOwn(b,k)){sets.push(k+'=?');values.push(fn(b[k]))}
  }
  if(typeof b.sharing==='boolean'&&b.sharing!==!!u.sharing){sets.push('sharing=?','epoch=epoch+1');values.push(+b.sharing)}
  if(sets.length)await q('UPDATE covery_users SET '+sets.join(',')+' WHERE id=?',...values,u.id).run();
  return json({profile:profile(await find('id',u.id))});
 }
 if(op==='clear'){
  await db.batch([q('UPDATE covery_users SET epoch=epoch+1,wiped=epoch+1 WHERE id=?',u.id),q('DELETE FROM covery_activity WHERE uid=?',u.id)]);
  return json({profile:profile(await find('id',u.id))});
 }
 if(op==='activity'){
  if(!u.sharing||u.epoch!==b.epoch)return json({skipped:true,profile:profile(u)});
  requireValue(Array.isArray(b.events)&&b.events.length<=32);
  const now=Date.now();
  const statements=b.events.map(e=>{
   requireValue(e&&['play','favorite','unfavorite'].includes(e.kind)&&track(e.track)&&typeof e.nonce==='string'&&/^[0-9a-f]{32}$/.test(e.nonce)&&Number.isSafeInteger(e.stamp));
   const stamp=Math.min(now,Math.max(u.created,e.stamp));
   return q('INSERT OR IGNORE INTO covery_activity SELECT id,?,?,?,?,?,? FROM covery_users WHERE id=? AND sharing=1 AND epoch=?',e.nonce,stamp,e.kind,e.track,text(e.title,180),text(e.artist,160),u.id,u.epoch);
  });
  statements.push(q('DELETE FROM covery_activity WHERE uid=? AND rowid IN (SELECT rowid FROM covery_activity WHERE uid=? ORDER BY stamp DESC LIMIT -1 OFFSET 2000)',u.id,u.id));
  await db.batch(statements);return json({ok:true});
 }
 if(op==='sync'){
  const patch=musicDelta(b.patch??{});
  if(Object.keys(patch).length){
   const next=JSON.stringify({...JSON.parse(u.music),...patch});
   if(bytes(next).length>480000)fail('size',413);
   const fresh=await q('UPDATE covery_users SET music=?,revision=revision+1,seen=? WHERE id=? AND revision=? RETURNING *',next,Date.now(),u.id,Number.isSafeInteger(b.revision)?b.revision:-1).first();
   if(!fresh)return json({conflict:true,...await snapshot(db,await find('id',u.id))});
   return json(await snapshot(db,fresh));
  }
  const ops=[];
  if(u.persistent&&u.expires<Date.now()+80*day)ops.push(q('UPDATE covery_sessions SET expires=? WHERE digest=?',expiry(true),key));
  if(u.seen<Date.now()-300000)ops.push(q('UPDATE covery_users SET seen=? WHERE id=?',Date.now(),u.id));
  if(ops.length)await db.batch(ops);
  return json(await snapshot(db,u));
 }
 fail('missing',404);
}
function errorResponse(e){return json({error:e.error||'unavailable'},Number.isInteger(e.status)?e.status:503)}
export async function covery({request,env}){try{return await controller(request,env)}catch(e){return errorResponse(e)}}

export async function coveryAdmin({request,env}){
 try{
  if((request.method!=='GET'&&(request.method!=='POST'||!sameOrigin(request)))||!await authorize(request,env))fail('unauthorized',401);
  const db=env.COMMENTS_DB;await setup(db);
  const params=request.method==='POST'?new URLSearchParams(await readBody(request,1500)):new URL(request.url).searchParams,id=params.get('id'),page=Math.min(100000,Math.max(0,parseInt(params.get('page'),10)||0));
  if(id){
   requireValue(/^[\da-f]{32}$/.test(id));
   const data=await db.prepare('SELECT stamp,kind,track,title,artist FROM covery_activity WHERE uid=? ORDER BY stamp DESC,nonce LIMIT 51 OFFSET ?').bind(id,page*50).all();
   return json({activity:data.results.slice(0,50),more:data.results.length>50});
  }
  const pattern='%'+(params.get('q')||'').slice(0,120)+'%';
  const query=' FROM covery_users u WHERE email LIKE ? OR alias LIKE ?';
  const count=await db.prepare('SELECT COUNT(*) AS n'+query).bind(pattern,pattern).first();
  const rows=await db.prepare("SELECT id,email,alias,sharing,created,seen,google IS NOT NULL AS linked,(SELECT COUNT(*) FROM covery_activity WHERE uid=u.id AND kind='play') AS plays"+query+' ORDER BY seen DESC,id LIMIT 50 OFFSET ?').bind(pattern,pattern,page*50).all();
  return json({total:count.n,users:rows.results});
 }catch(e){return errorResponse(e)}
}
