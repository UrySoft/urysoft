import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {inScope,parent,marker,page,provisionOwner,reviewToken,linkReview,reserveReview,allowReviewUpload} from '../server/camery-review-drive.js';

const root='https://urysoft.pages.dev/api/camery/drive/';
function context(){
 const sql=new DatabaseSync(':memory:');
 function statement(s,args=[]){return {bind:(...p)=>statement(s,p),run:()=>sql.prepare(s).run(...args),first:()=>sql.prepare(s).get(...args)};}
 return {sql,db:{prepare:statement},now:10,env:{},request:new Request(root+'review'),hash:async s=>'hash:'+s,root};
}
const meta=(id,parents=[])=>({id,parents,appProperties:{cameryReview:'1'},capabilities:{canAddChildren:true},mimeType:'application/vnd.google-apps.folder'});
test('accepts only the designated folder or the marked child while it remains inside',()=>{
 assert.ok(inScope(meta(parent),parent));assert.ok(inScope(meta('child',[parent]),'child'));
 assert.ok(!inScope(meta('other'),parent));assert.ok(!inScope(meta('child',['elsewhere']),'child'));
 assert.ok(!inScope({...meta('child',[parent]),appProperties:{}},'child'));
 assert.ok(!inScope({...meta(parent),trashed:true},parent));
});
test('guest sessions never receive an owner token and ordinary camera linking is unaffected',async()=>{
 const ctx=context();assert.equal(await linkReview(ctx,'ticket'),null);
 assert.equal((await page(ctx,'review')).status,200);
 ctx.request=new Request(root+'review',{method:'POST',body:new URLSearchParams({code:'bad'})});
 assert.equal((await page(ctx,'review')).status,403);
 assert.equal(await provisionOwner({...ctx,device:'normal'}),null);
 ctx.sql.prepare('INSERT INTO camery_review_drive_owner(id,device,expires) VALUES (1,?,999)').run('setup');
 const seen=[];const google=async(_,url)=>{seen.push(url);return Response.json(meta(parent));};
 const sealed=async(_,value,binding,open)=>{assert.equal(binding,marker+':'+parent);return open?'fake-refresh':'encrypted';};
 assert.equal((await provisionOwner({...ctx,device:'setup',t:{access_token:'access',refresh_token:'fake-refresh'},google,sealed})).status,200);
 await assert.rejects(reviewToken({...ctx,folder:'other',sealed,google}),/unconfigured/);
 ctx.sql.exec('CREATE TABLE camery_drive_links(device TEXT, ticket TEXT, expires INTEGER, grant TEXT, folder TEXT)');
 const sid='x'.repeat(43);ctx.sql.prepare('INSERT INTO camery_review_drive_sessions(sid,expires) VALUES (?,100)').run('hash:'+sid);
 ctx.sql.prepare('INSERT INTO camery_drive_links(device,ticket,expires) VALUES (?,?,100)').run('camera','hash:ticket');
 ctx.request=new Request(root+'choose',{headers:{cookie:'camery_review='+sid}});
 const response=await linkReview({...ctx,google,sealed,token:async()=>({access_token:'test'})},'ticket');
 assert.equal(response.status,200);assert.doesNotMatch(await response.text(),/fake-refresh|encrypted/);
 const rec=ctx.sql.prepare('SELECT * FROM camery_drive_links').get();assert.equal(rec.folder,parent);assert.equal(rec.grant,marker);
 assert.equal(await linkReview({...ctx,google,sealed},'ticket'),null);
 assert.ok(seen.every(s=>s.startsWith('drive/v3/files/'+parent+'?')));
});
test('a guest can upload only reserved IDs within the daily and total limits',async()=>{
 const ctx=context();await page(ctx,'review');const max=32*1024*1024;
 for(const d of [1,2,3]){for(let i=0;i<5;i++){
  const id=d+'-'+i;assert.equal(await reserveReview(ctx.db,'a',id,d),true);
  assert.equal(await allowReviewUpload(ctx.db,'b',id,max,d),false);
  assert.equal(await allowReviewUpload(ctx.db,'a',id,max+1,d),false);
  assert.equal(await allowReviewUpload(ctx.db,'a',id,max,d),d<=2&&i<4);
 }}
 assert.equal(await allowReviewUpload(ctx.db,'a','1-1',max,1),true);
 assert.equal(await allowReviewUpload(ctx.db,'a','bogus',1,1),false);
});
