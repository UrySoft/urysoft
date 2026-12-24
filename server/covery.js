import {normalize,resolve131,landing} from './links131.js';
import {baseline} from './covery-stats.js';
import {json,authorize,readBody,sameOrigin,rateLimit} from './admin-common.js';
import {folderyGoogle} from './foldery-google.js';

// One identity, many independent revocable device sessions. No shared tables with app billing.
const schema=[
 "CREATE TABLE IF NOT EXISTS covery_catalog_migration (step TEXT PRIMARY KEY)",
 "CREATE TABLE IF NOT EXISTS covery_schedule (id INTEGER PRIMARY KEY, due INTEGER, lastRun INTEGER, added INTEGER, checked INTEGER, sources INTEGER)",

 "CREATE TABLE IF NOT EXISTS covery_edits (id INTEGER PRIMARY KEY AUTOINCREMENT,uid TEXT REFERENCES covery_users(id) ON DELETE SET NULL,track TEXT NOT NULL,performer TEXT,old TEXT,proposal TEXT,status TEXT DEFAULT 'pending',created INTEGER,decided INTEGER)",
 "CREATE INDEX IF NOT EXISTS edits27 ON covery_edits(status,id)",
 "CREATE TABLE IF NOT EXISTS covery_changes (seq INTEGER PRIMARY KEY AUTOINCREMENT,edit INTEGER UNIQUE,track TEXT,body TEXT)",
 "CREATE TABLE IF NOT EXISTS covery_feed (seq INTEGER PRIMARY KEY AUTOINCREMENT,track TEXT UNIQUE,fingerprint TEXT UNIQUE,body TEXT,date TEXT)",

 "CREATE INDEX IF NOT EXISTS covery_dates ON covery_feed(date)",
 'CREATE TABLE IF NOT EXISTS covery_users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, alias TEXT NOT NULL DEFAULT \'\', photo TEXT NOT NULL DEFAULT \'\', google TEXT UNIQUE, salt TEXT, verifier TEXT, music TEXT NOT NULL DEFAULT \'{}\', revision INTEGER NOT NULL DEFAULT 0, sharing INTEGER NOT NULL DEFAULT 0, epoch INTEGER NOT NULL DEFAULT 0, wiped INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, seen INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS covery_sessions (digest TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES covery_users(id) ON DELETE CASCADE, expires INTEGER NOT NULL, persistent INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS covery_owner ON covery_sessions(uid)',
 'CREATE INDEX IF NOT EXISTS covery_expire ON covery_sessions(expires)',
 'CREATE TABLE IF NOT EXISTS covery_google (hash TEXT PRIMARY KEY, challenge TEXT NOT NULL UNIQUE, subject TEXT NOT NULL, email TEXT NOT NULL, expires INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS covery_links131 (code TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES covery_users(id) ON DELETE CASCADE,body TEXT NOT NULL,expires INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS covery_expiry131 ON covery_links131(expires)',
 'CREATE TABLE IF NOT EXISTS covery_opt131(uid TEXT PRIMARY KEY REFERENCES covery_users(id) ON DELETE CASCADE)',
 'CREATE TABLE IF NOT EXISTS covery_counts131(day TEXT,kind TEXT,label TEXT,total INTEGER NOT NULL,PRIMARY KEY(day,kind,label))',
 'CREATE TABLE IF NOT EXISTS covery_activity (uid TEXT NOT NULL REFERENCES covery_users(id) ON DELETE CASCADE, nonce TEXT NOT NULL, stamp INTEGER NOT NULL, kind TEXT NOT NULL, track TEXT NOT NULL, title TEXT NOT NULL, artist TEXT NOT NULL, PRIMARY KEY(uid,nonce))',
 'CREATE INDEX IF NOT EXISTS covery_recent ON covery_activity(uid,stamp DESC)',
 "UPDATE covery_schedule SET due=0 WHERE id=1 AND (lastRun IS NULL OR sources<6) AND NOT EXISTS(SELECT 1 FROM covery_catalog_migration WHERE step='pace3')",
 "INSERT OR IGNORE INTO covery_catalog_migration(step) VALUES('pace3')",
 "UPDATE covery_schedule SET due=0 WHERE id=1 AND NOT EXISTS(SELECT 1 FROM covery_catalog_migration WHERE step='catalog-breadth1')",
 "INSERT OR IGNORE INTO covery_catalog_migration(step) VALUES('catalog-breadth1')"

];
const initialized=new WeakSet();
async function setup(db){
 if(!initialized.has(db)){await db.batch(schema.map(q=>db.prepare(q)));initialized.add(db)}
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
function profile(u){return {id:u.id,email:u.email,alias:u.alias,photo:u.photo,password:!!u.verifier,google:!!u.google,usage:!!u.usage,sharing:!!u.sharing,epoch:u.epoch,wiped:u.wiped}}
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
 const user=await db.prepare('SELECT u.*,EXISTS(SELECT 1 FROM covery_opt131 WHERE uid=u.id) AS usage,s.expires,s.persistent FROM covery_users u JOIN covery_sessions s ON u.id=s.uid WHERE s.digest=? AND s.expires>?').bind(key,Date.now()).first();
 if(!user)fail('expired',401);
 return {user,key};
}
async function googleTicket(db,b){
 requireValue(proof(b.code)&&proof(b.secret));
 const g=await db.prepare('DELETE FROM covery_google WHERE hash=? AND challenge=? AND expires>? RETURNING subject,email').bind(await sha(b.code),await sha(b.secret),Date.now()).first();
 if(!g)fail('google',403);return g;
}
function reviewFields(arr,strict=true){
 requireValue(Array.isArray(arr)&&arr.length===4)
 const v=arr.map(x=>text(x,strict?180:350))
 requireValue(v[0]&&(!strict||!v[3]||(/^[0-9]{4}$/.test(v[3])&&+v[3]>=1000&&+v[3]<=new Date().getUTCFullYear())))
 return v
}
function cursor(value){
 const n=value??0;requireValue(Number.isSafeInteger(n)&&n>=0);return n
}
// The clock and fixed source list belong to the server. Callers cannot supply URLs or tracks.
async function refreshCatalog(db){
 const now=Date.now(),state=await db.prepare('SELECT due,lastRun FROM covery_schedule WHERE id=1').first();
 if(state?.due>now)return {next:state.due,lastRun:state.lastRun};
 const locked=await db.prepare('INSERT INTO covery_schedule(id,due) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET due=excluded.due WHERE due<=? RETURNING id').bind(now+3600000,now).first();
 if(!locked)return {busy:true};
 const core=['cover','tribute to','versión acústica','カバー','metal cover','cover song'];
 // Broader first pass, then cycle through styles and older pages without a full-catalog crawl.
 const extra=['acoustic cover','piano cover','guitar cover','cover en español','rock cover','jazz cover','soul cover','cover acústico','vocal cover','instrumental cover','кавер','커버'];
 const dayIndex=Math.floor(now/day),group=Math.floor(dayIndex%3);
 const terms=[...core.map(query=>({query,offset:0})),...extra.slice(group*4,group*4+4).map((query,i)=>({query,offset:i===3?75*(Math.floor(dayIndex/3)%3):0}))];
 const today=new Date(now).toISOString().slice(0,10),items=new Map();
 let sources=0,retryAt=now+3600000;const failures=[];
 await Promise.all(terms.map(async ({query,offset},i)=>{
  if(i)await new Promise(resolve=>setTimeout(resolve,i*1350));
  try{
   const u=new URL('https://api.audius.co/v1/tracks/search');
   u.search=new URLSearchParams({query,sort_method:'recent',limit:'75',offset:String(offset)});
   const response=await fetch(u.href,{signal:AbortSignal.timeout(12000),headers:{Accept:'application/json','User-Agent':'Covery/1.2.0 (+https://urysoft.pages.dev/apps/covery/)'}});
   if(!response.ok){
    const delay=response.headers.get('Retry-After');
    if(delay)retryAt=Math.max(retryAt,Number.isFinite(+delay)?now+(+delay*1000):Date.parse(delay)||0);
    failures.push(response.status);return
   }
   const data=(await response.json()).data;
   if(!Array.isArray(data))return;
   sources++;
   for(const x of data.slice(0,75)){
    if(!x||!track(x.id)||!x.is_available||!x.is_streamable||x.is_stream_gated!==false||x.is_delete||x.is_unlisted||!x.access?.stream||!x.user?.handle||!x.user.name||!Number.isFinite(x.duration)||x.duration<75||x.duration>900)continue;
    if(typeof x.title!=='string'||x.title.length<6||!/^\/(?!\/)/.test(x.permalink||'')||!/^\d{4}-\d\d-\d\d/.test(x.release_date||x.created_at||''))continue;
    if(!x.cover_original_artist&&!/(?:^|[^\p{L}\p{N}])(?:covers?|tribute to|tributo a|кавер|rendition|versi[oó]n ac[uú]stica)(?:$|[^\p{L}\p{N}])|カバー|커버/iu.test(x.title))continue;
    if(/karaoke|tutorial|official (?:music )?video|backing track|under cover|cover (?:art|image|photo|letter|story)|\b(?:ai cover|remix|mashup|skit|podcast|lesson|lyrics|lyric video|type beat|sped up|nightcore)\b/i.test(x.title)||/^(?:Podcasts|Audiobooks|Spoken Word|Comedy)$/i.test(x.genre||''))continue;
    const date=String(x.release_date||x.created_at).slice(0,10);
    if(date>today)continue;
    const slim={user:{name:x.user.name,handle:x.user.handle},access:{stream:true}};
    for(const k of ['id','title','duration','permalink','genre','release_date','created_at','license','is_available','is_streamable','is_stream_gated','cover_original_artist','cover_original_song_title'])slim[k]=x[k];
    const fp=(x.user.handle+'|'+x.title).normalize('NFKC').toLowerCase().trim();
    if(JSON.stringify(slim).length<5000)items.set(x.id,[x.id,fp,JSON.stringify(slim),today])
   }
  }catch(e){failures.push(e instanceof SyntaxError?'format':'connection')}
 }));
 if(!sources){
  await db.prepare('UPDATE covery_schedule SET due=? WHERE id=1').bind(retryAt).run();
  return {lastRun:state?.lastRun||null,failed:true,failures};
 }
 const rows=[...items.values()];let added=0;
 for(let i=0;i<rows.length;i+=20){
  const block=rows.slice(i,i+20);
  const statement='INSERT OR IGNORE INTO covery_feed(track,fingerprint,body,date) VALUES '+block.map(()=>'(?,?,?,?)').join(',');
  const result=await db.prepare(statement).bind(...block.flat()).run();
  added+=(result.meta||result).changes;
 }
 const next=sources===terms.length?(Math.floor(now/day)+1)*day:retryAt;
 await db.prepare('UPDATE covery_schedule SET due=?,lastRun=?,added=?,checked=?,sources=? WHERE id=1').bind(next,now,added,rows.length,sources).run();
 return {lastRun:now,added,checked:rows.length,sources,next,failures}
}
async function controller(request,env,defer){
 const db=env.COMMENTS_DB,op=new URL(request.url).pathname.split('/').pop();
 if((request.method==='GET'||request.method==='HEAD')&&op==='listen'){
  const code=new URL(request.url).searchParams.get('c')||''
  if(!/^[a-f0-9]{32}$/.test(code))return landing(request,'',null)
  await setup(db);return landing(request,code,await resolve131(db,code))
 }
 if(request.method!=='POST'||(request.headers.has('Origin')&&!sameOrigin(request)))fail('denied',403);
 if(!db)fail('unavailable',503);
 if(!['publish131','resolve131','metric131','feed','daily','reviews','suggest','login','register','exchange','google','logout','delete','link','profile','remember','clear','sync','activity'].includes(op))fail('missing',404);
 const b=await readBody(request,600000);
 requireValue(b&&typeof b==='object'&&!Array.isArray(b));await setup(db);
 const limited=async (scope,n,period=600000)=>{if(!await rateLimit(request,env,'covery:'+scope,n,period))fail('limit',429)};
 const find=(field,value)=>db.prepare('SELECT *,EXISTS(SELECT 1 FROM covery_opt131 WHERE uid=covery_users.id) AS usage FROM covery_users WHERE '+field+'=?').bind(value).first();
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
   if(b.usage===true){await db.prepare('INSERT OR IGNORE INTO covery_opt131 VALUES(?)').bind(id).run();u.usage=1}
  }
  return newSession(db,u,b.remember);
 }
 
 if(op==='daily')return json(await refreshCatalog(db))
 if(op==='feed'){
  const page=await db.prepare('SELECT seq,body FROM covery_feed WHERE seq>? ORDER BY seq LIMIT 75').bind(cursor(b.seq)).all()
  if(defer&&!b.seq)defer(refreshCatalog(db).catch(()=>{}))
  return json({seq:page.results.at(-1)?.seq||0,items:page.results.map(r=>JSON.parse(r.body))})
 }
 const {user:u,key}=await identify(request,db);
 if(op==='publish131'){
  await limited('publish131',80)
  const data=normalize(b);requireValue(data)
  const code=random().slice(0,32)
  await db.batch([db.prepare('DELETE FROM covery_links131 WHERE expires<?').bind(Date.now()),db.prepare('INSERT INTO covery_links131 VALUES(?,?,?,?)').bind(code,u.id,JSON.stringify(data),Date.now()+90*day)])
  return json({code})
 }
 if(op==='resolve131')return json({item:await resolve131(db,b.code)})
 if(op==='metric131'){
  if(!u.usage)return json({skipped:true})
  const kind=b.kind
  requireValue(['menu','open','install','listen','cast','effect','feature','genre','play','artist'].includes(kind))
  const label=text(b.label||'',120)
  if(kind==='effect')requireValue(/^(?:[1-9]|[1-9][0-9]|100)$/.test(label))
  await db.prepare('INSERT INTO covery_counts131(day,kind,label,total) SELECT ?,?,?,1 WHERE EXISTS(SELECT 1 FROM covery_opt131 WHERE uid=?) ON CONFLICT(day,kind,label) DO UPDATE SET total=total+1').bind(new Date().toISOString().slice(0,10),kind,label,u.id).run()
  return json({ok:true})
 }
 if(op==='suggest'){
  await limited('suggest',25);
  requireValue(track(b.track));
  const values=reviewFields(b.values),old=reviewFields(b.before,false);
  requireValue(JSON.stringify(old)!==JSON.stringify(values));
  await db.prepare('INSERT INTO covery_edits(uid,track,performer,old,proposal,created) VALUES(?,?,?,?,?,?)').bind(u.id,b.track,text(b.performer,100),JSON.stringify(old),JSON.stringify(values),Date.now()).run()
  return json({accepted:true})
 }
 if(op==='reviews'){
  const rows=await db.prepare('SELECT seq,track,body FROM covery_changes WHERE seq>? ORDER BY seq LIMIT 100').bind(cursor(b.seq)).all()
  return json({rows:rows.results.map(r=>({seq:r.seq,track:r.track,values:JSON.parse(r.body)}))})
 }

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
  await db.batch([q('DELETE FROM covery_links131 WHERE uid=?',u.id),q('DELETE FROM covery_opt131 WHERE uid=?',u.id),q("DELETE FROM covery_edits WHERE uid=? AND status!='accepted'",u.id),q('UPDATE covery_edits SET uid=NULL,old=NULL,proposal=NULL WHERE uid=?',u.id),q('DELETE FROM covery_activity WHERE uid=?',u.id),q('DELETE FROM covery_sessions WHERE uid=?',u.id),q('DELETE FROM covery_google WHERE subject=? OR email=?',u.google,u.email),q('DELETE FROM covery_users WHERE id=?',u.id)]);
  return json({deleted:true});
 }
 if(op==='profile'){
  if(typeof b.usage==='boolean')await q(b.usage?'INSERT OR IGNORE INTO covery_opt131 VALUES(?)':'DELETE FROM covery_opt131 WHERE uid=?',u.id).run();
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
   return json(await snapshot(db,{...fresh,usage:u.usage}));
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
export async function covery(ctx){try{return await controller(ctx.request,ctx.env,ctx.waitUntil?task=>ctx.waitUntil(task):null)}catch(e){return errorResponse(e)}}

export async function coveryAdmin({request,env}){
 try{
  if((request.method!=='GET'&&(request.method!=='POST'||!sameOrigin(request)))||!await authorize(request,env))fail('unauthorized',401);
  const db=env.COMMENTS_DB;await setup(db);
  const params=request.method==='POST'?new URLSearchParams(await readBody(request,5000)):new URL(request.url).searchParams,id=params.get('id'),page=Math.min(100000,Math.max(0,parseInt(params.get('page'),10)||0));
  if(params.get('metrics')==='1'){
   const since=new Date(Date.now()-29*day).toISOString().slice(0,10)
   const rows=await db.prepare('WITH totals AS (SELECT kind,label,SUM(total) AS n FROM covery_counts131 WHERE day>=? GROUP BY kind,label), ranks AS (SELECT *,ROW_NUMBER() OVER(PARTITION BY kind ORDER BY n DESC,label) AS pos,SUM(n) OVER(PARTITION BY kind) AS overall FROM totals) SELECT * FROM ranks WHERE pos<=15 ORDER BY kind,pos').bind(since).all()
   return json({rows:rows.results})
  }
  if(params.get('catalog')==='1'){
   if(params.get('decision')){
    requireValue(request.method==='POST');
    const accepted=params.get('decision')==='accepted',key=Number(params.get('key'));
    requireValue(key>0&&['accepted','rejected'].includes(params.get('decision')))
    const batch=[]
    if(accepted)batch.push(db.prepare("INSERT INTO covery_changes(edit,track,body) SELECT id,track,? FROM covery_edits WHERE id=? AND status='pending'").bind(JSON.stringify(reviewFields(JSON.parse(params.get('values')))),key))
    batch.push(db.prepare("UPDATE covery_edits SET status=?,decided=? WHERE id=? AND status='pending'").bind(params.get('decision'),Date.now(),key))
    const result=await db.batch(batch)
    if(!(result.at(-1).meta||result.at(-1)).changes)fail('conflict',409)
   }
   const rows=await db.prepare("SELECT e.id,e.track,e.performer,e.old,e.proposal,e.status,e.created,e.decided,c.body FROM covery_edits e LEFT JOIN covery_changes c ON e.id=c.edit ORDER BY (e.status='pending') DESC,e.id DESC LIMIT 26 OFFSET ?").bind(page*25).all()
   const growth=await db.prepare('SELECT date,count(*) AS n FROM covery_feed GROUP BY date ORDER BY date DESC LIMIT 30').all()
   const health=await db.prepare('SELECT lastRun,added,checked,sources FROM covery_schedule WHERE id=1').first()
   return json({baseline,health,growth:growth.results,rows:rows.results.slice(0,25),more:rows.results.length>25})
  }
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

