import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash,randomBytes} from 'node:crypto';
import {fixture} from './covery-fixture.mjs';
import {onRequest as accounts} from '../functions/api/covery/[[path]].js';
import {onRequest as bureau} from '../functions/api/admin/covery.js';
const {env,db}=fixture(),root='https://covery.test';
const call=async(op,body={},token='',status=200)=>{
 const admin=op.startsWith('admin/'),headers={'Content-Type':'application/json',Origin:root,Authorization:'Bearer '+token};
 const request=new Request(root+'/api/'+(admin?'':'covery/')+op,{method:admin?'GET':'POST',headers,body:admin?undefined:JSON.stringify(body)});
 const r=await (admin?bureau:accounts)({env,request}),value=await r.json();assert.equal(r.status,status,op+' '+(value.error||''));assert.equal(r.headers.get('Cache-Control'),'no-store');return value;
};
const hash=x=>createHash('sha256').update(x).digest('hex'),rnd=()=>randomBytes(32).toString('hex');
const auth={email:'Test@example.test',proof:rnd(),sharing:true};
const a=await call('register',auth);assert.equal(a.profile.email,'test@example.test');assert.equal(a.profile.alias,'');
const b=await call('register',{...auth,sharing:false,email:'b@example.test',alias:'B'});
await call('register',auth,'',409);await call('login',{...auth,proof:rnd()},'',403);
const a2=await call('login',auth);assert.notEqual(a.token,a2.token);
await call('sync',{},'',401);
const patch={theme:'light',lang:'ca',f:['JZGm2'],bands:[0,1,-1,2,-2],lists:[{name:'Metal',ids:['JZGm2']}],savedRadios:[{name:'Rock',styles:[4]}]};
await call('sync',{patch,revision:0},a.token);
assert.deepEqual((await call('sync',{},a2.token)).music,patch);
assert.deepEqual((await call('sync',{},b.token)).music,{});
assert.ok((await call('sync',{patch:{theme:'dark'},revision:0},a2.token)).conflict);
for(const value of [{f:['L'+'1'.repeat(18)]},{added:[{url:'file:///test'}]},{lists:[{name:'Bad',ids:['javascript:invalid']}]}])await call('sync',{patch:value,revision:1},a.token,400);
const p=await call('profile',{alias:'Alex',photo:'data:image/jpeg;base64,/9j/AAAA'},a.token);assert.equal(p.profile.alias,'Alex');
assert.equal((await call('sync',{},a2.token)).profile.photo,p.profile.photo);
await call('profile',{photo:'https://test.invalid/tracker'},a.token,400);
const ev={nonce:rnd().slice(0,32),kind:'play',stamp:Date.now(),track:'JZGm2',title:'Song',artist:'Band'};
await call('activity',{events:[ev,ev],epoch:0},a.token);
assert.equal((await call('sync',{},a2.token)).plays.length,1);
assert.ok((await call('activity',{events:[ev],epoch:0},b.token)).skipped);
await call('admin/covery',{},a.token,401);
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...publicKey.export({format:'jwk'}),kid:'k',alg:'RS256'};
const orig=globalThis.fetch;
globalThis.fetch=async url=>{assert.equal(String(url),'https://www.googleapis.com/oauth2/v3/certs');return Response.json({keys:[jwk]})};
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function credential(email,sub,nonce,overrides={}){
 const iat=Math.floor(Date.now()/1000);
 const body=encode({kid:'k',alg:'RS256'})+'.'+encode({email,email_verified:true,sub,nonce,iat,exp:iat+3600,iss:'accounts.google.com',aud:env.GOOGLE_CLIENT_ID,...overrides});
 return body+'.'+sign('RSA-SHA256',Buffer.from(body),privateKey).toString('base64url');
}
const owner=credential(env.COMMENTS_ADMIN_EMAIL,'owner','n');
const review=async(body,status=200)=>{
 const r=await bureau({env,request:new Request(root+'/api/admin/covery',{method:'POST',headers:{Origin:root,Authorization:'Bearer '+owner,'Content-Type':'application/json'},body:JSON.stringify({catalog:'1',...body})})});
 assert.equal(r.status,status);return r.json()
}
const proposal={track:'wV5xk',performer:'AEVUM',before:['Poker Face','','',''],values:['Poker Face','Lady Gaga','The Fame','2008']};
await call('suggest',proposal,'',401);
await call('suggest',proposal,a.token);
assert.equal((await call('reviews',{seq:0},b.token)).rows.length,0);
const edit={decision:'accepted',key:1,values:JSON.stringify(proposal.values)};
assert.equal((await review({})).rows[0].status,'pending');
assert.equal((await review(edit)).rows[0].status,'accepted');
await review(edit,409);
assert.deepEqual((await call('reviews',{seq:0},b.token)).rows[0].values,proposal.values);
assert.equal((await call('reviews',{seq:1},b.token)).rows.length,0);
await call('suggest',proposal,a.token);
await review({key:2,decision:'rejected'});
assert.equal((await call('reviews',{seq:0},b.token)).rows.length,1);
const cachedFetch=globalThis.fetch;
const cover={id:'ab123',title:'Example Cover',is_available:true,is_streamable:true,is_stream_gated:false,duration:200,user:{handle:'artist',name:'Artist'},permalink:'/artist/example',created_at:'2026-01-03',access:{stream:true}};
const queries=[];
globalThis.fetch=async url=>{
 const u=new URL(url);assert.equal(u.origin,'https://api.audius.co');queries.push(u.searchParams.get('query'));
 return Response.json({data:[
  cover,cover,{...cover,id:'ab124',title:'Example カバー'},
  {...cover,id:'ab125',title:'Example AI cover'},
  {...cover,id:'ab126',title:'Example Skit Cover'},
  {...cover,id:'ab127',title:'Example Cover Lyrics'},
  {...cover,id:'ab128',title:'Another Cover',is_stream_gated:true},
  {...cover,id:'ab129',title:'Future Cover',created_at:'2099-01-01'},
  {...cover,id:'ab130',title:'Private Cover',is_unlisted:true},
 ]});
};
const collection=await call('daily');
assert.equal(collection.added,2);
assert.equal(collection.sources,10);
assert.equal(new Set(queries).size,10);
assert.ok(queries.includes('カバー'));
assert.ok((await call('daily')).next>Date.now());
const feed=await call('feed');
assert.deepEqual(feed.items.map(t=>t.id).sort(),['ab123','ab124']);
assert.equal((await call('feed',{seq:feed.seq})).items.length,0);
assert.equal((await review({})).health.added,2);
globalThis.fetch=cachedFetch;
console.log('PASS suggestion to Bureau, independent account, single approval, rejection, delta, daily catalogue and permissions')
assert.equal((await call('admin/covery',{},owner)).total,2);
const query=await bureau({env,request:new Request(root+'/api/admin/covery',{method:'POST',headers:{Origin:root,Authorization:'Bearer '+owner,'Content-Type':'application/json'},body:JSON.stringify({q:'Alex',page:0})})});
assert.equal((await query.json()).total,1);
assert.equal((await call('admin/covery?id='+a.profile.id,{},owner)).activity[0].artist,'Band');
assert.ok(!/verifier|salt|digest|token|photo/.test(JSON.stringify(await call('admin/covery',{},owner))));
async function ticket(email,sub){
 const secret=rnd(),challenge=hash(secret),credentialToken=credential(email,sub,challenge);
 const {code}=await call('google',{challenge,credential:credentialToken});return {code,secret};
}
for(const bad of [{aud:'other'},{email_verified:false},{nonce:'wrong'},{iat:1}]){
 const challenge=rnd();await call('google',{challenge,credential:credential(auth.email,'s',challenge,bad)},'',403);
}
const key=await ticket(auth.email,'s');
await call('exchange',{...key,secret:rnd()},'',403);await call('exchange',key,'',409);
await call('link',{...await ticket('diff@example.test','wrong'),proof:auth.proof},a.token,409);
assert.equal((await call('link',{...await ticket(auth.email,'s'),proof:auth.proof},a.token)).profile.google,true);
const t=await ticket(auth.email,'s'),g=await call('exchange',t);
assert.equal(g.profile.id,a.profile.id);await call('exchange',t,'',403);
const c=await call('exchange',await ticket('new@example.test','new'));
assert.equal(c.profile.password,false);await call('delete',await ticket('new@example.test','new'),c.token);
await call('clear',{},a.token);
assert.ok((await call('activity',{events:[ev],epoch:0},a2.token)).skipped);
assert.deepEqual((await call('sync',{},a2.token)).plays,[]);
await call('activity',{events:[ev],epoch:1},a.token);
await call('remember',{remember:false},a2.token);await call('logout',{},a2.token);
await call('sync',{},a2.token,401);await call('delete',{proof:rnd()},a.token,403);
await call('delete',{proof:auth.proof},a.token);
await call('sync',{},g.token,401);await call('sync',{},a.token,401);
assert.equal((await call('admin/covery',{},owner)).total,1);await call('sync',{},b.token);
assert.equal(db.prepare('SELECT count(*) n FROM covery_activity').get().n,0);
assert.equal(db.prepare('SELECT count(*) n FROM covery_sessions').get().n,1);
globalThis.fetch=orig;
console.log('PASS accounts, per-device tokens, privacy, history, erasure, conflicts, admin-only, signed test Google proofs, nonce, audience, binding and replay.');
