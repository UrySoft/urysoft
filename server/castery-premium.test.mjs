import assert from 'node:assert/strict';
import {handle,paid,planOK,evaluatePurchase} from './castery-premium.js';
const now=Date.parse('2026-12-19T13:00:00Z'),time='2026-12-18T14:00:00Z',price={value:'6.00',currency_code:'EUR'},key=crypto.randomUUID();
const binding=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('castery:'+key))).toString('hex');
const plan={status:'ACTIVE',billing_cycles:[{tenure_type:'REGULAR',total_cycles:0,frequency:{interval_unit:'YEAR',interval_count:1},pricing_scheme:{fixed_price:price}}]};
assert(planOK(plan));assert(!planOK({...plan,taxes:{percentage:'12'}}));assert(!planOK({...plan,billing_cycles:[]}));
const sub={custom_id:binding,status:'ACTIVE',plan_id:'P-TEST',billing_info:{last_payment:{time,amount:price}}};
assert.equal(paid(sub,'P-TEST',binding,now).expires,Date.parse('2027-12-18T14:00:00Z'));
assert.equal(paid({...sub,status:'CANCELLED'},'P-TEST',binding,now).state,'premium');
for(const [id,b,t] of [['wrong',binding,now],['P-TEST','wrong',now],['P-TEST',binding,now+366*86400000]])assert.equal(paid(sub,id,b,t).state,'free');
const env={CASTERY_PAYPAL_ENABLED:'yes',CASTERY_PAYPAL_PLAN:'P-TEST',CASTERY_PAYPAL_CLIENT:'test',CASTERY_PAYPAL_SECRET:'test'};
const params={id:'I-TEST001',key};
const post=(action,body,env,fetcher)=>handle({request:new Request('https://urysoft.pages.dev/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),params:{action},env},fetcher,now);
const mock=async(url,opts)=>{
 if(url.endsWith('/token'))return Response.json({access_token:'test'});
 if(url.includes('/plans/'))return Response.json(plan);
 if(url.endsWith('/subscriptions')){
  const data=JSON.parse(opts.body);assert.equal(data.custom_id,binding);assert.equal(data.plan_id,'P-TEST');
  return Response.json({id:params.id,links:[{rel:'approve',href:'https://www.paypal.com/test'}]});
 }
 if(url.includes('/transactions?'))return Response.json({transactions:[{status:'COMPLETED',amount_with_breakdown:{gross_amount:price},time}]});
 return Response.json(sub);
};
assert.equal((await post('subscribe',params,{},mock)).status,503);
assert.equal((await (await post('subscribe',params,env,mock)).json()).id,params.id);
assert.equal((await (await post('paypal',params,env,mock)).json()).state,'premium');
assert.equal((await (await post('paypal',params,env,(url,o)=>url.includes('/transactions?')?Response.json({transactions:[]}):mock(url,o))).json()).state,'free');
const purchase={externalAccountIdentifiers:{obfuscatedExternalAccountId:key},subscriptionState:'SUBSCRIPTION_STATE_ACTIVE',acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',lineItems:[{productId:'premium',offerDetails:{basePlanId:'annual'},autoRenewingPlan:{autoRenewEnabled:true},expiryTime:'2027-12-19T00:00:00Z'}]};
assert(evaluatePurchase(purchase,key,now).needsAcknowledgement);
assert.equal(evaluatePurchase(purchase,'wrong',now).state,'owner_mismatch');
assert.equal(evaluatePurchase(purchase,key,now+366*86400000).state,'free');
assert.equal(evaluatePurchase({...purchase,testPurchase:{}},key,now).state,'test_purchase');
assert.equal(evaluatePurchase({...purchase,subscriptionState:'SUBSCRIPTION_STATE_PENDING'},key,now).state,'pending_payment');
assert.equal(evaluatePurchase({...purchase,lineItems:[]},key,now).state,'free');
console.log('PASS annual plan, payment verification, cancellation, refunds, expiry, owner, test and pending purchases, disabled checkout');
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const google={type:'service_account',client_email:'example@example.invalid',private_key_id:'test',private_key:Buffer.from(await crypto.subtle.exportKey('pkcs8',pair.privateKey)).toString('base64')};
const gEnv={CASTERY_PLAY_ENABLED:'yes',CASTERY_PLAY_SERVICE_ACCOUNT:JSON.stringify(google)};
let ack=0;
const gMock=async(url,o)=>{
 if(url.includes('oauth2.googleapis.com'))return Response.json({access_token:'test',expires_in:3600});
 if(url.endsWith(':acknowledge')){ack++;return new Response(null,{status:204});}
 assert(url.includes('com.urysoft.relay/purchases/subscriptionsv2/tokens/'));
 return Response.json(purchase);
};
const playData={account:key,token:'example-purchase-token'};
assert.equal((await (await post('ready',{}, {},gMock)).json()).play,false);
assert.equal((await (await post('ready',{},gEnv,gMock)).json()).play,true);
assert.equal((await (await post('play',playData,gEnv,gMock)).json()).state,'premium');
assert.equal(ack,1);
assert.equal((await (await post('play',{...playData,account:crypto.randomUUID()},gEnv,gMock)).json()).state,'free');
assert.equal(ack,1);
console.log('PASS simulated Google Play authorization, lookup, account binding and acknowledgement');
let saved,number=0,product,offer;
const db={prepare(sql){return {bind(...args){this.args=args;return this},async first(){return saved},async run(){if(sql.startsWith('INSERT'))saved??={plan_id:this.args[1]}}}}};
const live={STORAGEY_LIVE_DB:db,STORAGEY_LIVE_PAYMENTS:'enabled',STORAGEY_LIVE_SELLER_READY:'yes',STORAGEY_LIVE_PAYPAL_CLIENT_ID:'test',STORAGEY_LIVE_PAYPAL_CLIENT_SECRET:'test'};
const serve=async(url,o)=>{
 assert.equal(o.redirect,'manual');
 if(url.includes('/catalogs/products')){if(o.body)product=JSON.parse(o.body);return product?Response.json(product):new Response(null,{status:404})}
 if(url.includes('/plans?'))return Response.json({plans:[]});
 if(url.endsWith('/plans')){number++;offer={...JSON.parse(o.body),id:'P-TEST123456'};return Response.json(offer)}
 if(url.includes('/plans/'))return Response.json(offer);
 if(url.endsWith('/subscriptions')){assert.equal(JSON.parse(o.body).plan_id,offer.id);return Response.json({id:params.id,links:[{rel:'approve',href:'https://www.paypal.com/test'}]})}
 if(url.endsWith('/'+params.id))return Response.json({...sub,plan_id:offer.id,status:'APPROVAL_PENDING'});
 return mock(url,o);
};
for(let i=0;i<2;i++)assert.equal((await post('subscribe',params,live,serve)).status,200);
assert.equal(number,1);
assert.equal((await (await post('paypal',params,live,serve)).json()).state,'pending');
assert.equal((await post('subscribe',params,{...live,CASTERY_PAYPAL_ENABLED:'no'},serve)).status,503);
offer.product_id='wrong';assert.equal((await post('subscribe',params,live,serve)).status,503);
console.log('PASS dedicated catalog, reuse, pending, disabled, wrong product');

import {DatabaseSync} from 'node:sqlite';
const database=new DatabaseSync(':memory:');
const testEnv={...env,CASTERY_LIVE_DB:{prepare(sql){const stmt=database.prepare(sql);return {bind(...args){return {first:()=>stmt.get(...args),run:()=>stmt.run(...args)}},run:()=>stmt.run()}}}};
const recovered={id:params.id,key:crypto.randomUUID(),date:'2026-12-18',email:'User@example.org'};
let refunded=false;
const fake=async(url,o)=>{
 if(url.includes('/subscriptions/')){
  assert(!o.method||o.method==='GET');
  if(url.includes('/transactions?'))return refunded?Response.json({transactions:[]}):mock(url,o);
  return Response.json({...sub,id:params.id,subscriber:{email_address:'user@example.org'}});
 }
 assert(url.endsWith('/oauth2/token'));return mock(url,o);
};
const check=async (action,data)=> (await (await post(action,data,testEnv,fake)).json()).state;
assert.equal(await check('recover',{...recovered,date:'2025-01-01'}),'free');
assert.equal(await check('recover',{...recovered,email:'another@example.org'}),'free');
refunded=true;
assert.equal(await check('recover',recovered),'free');
refunded=false;
assert.equal(await check('recover',recovered),'premium');
const restart={id:params.id,key:recovered.key};
assert.equal(await check('paypal',restart),'premium');
assert.equal(await check('paypal',params),'premium');
assert.equal(await check('paypal',{...params,key:crypto.randomUUID()}),'free');
refunded=true;
assert.equal(await check('paypal',restart),'free');
for(let i=0;i<2;i++)await check('recover',recovered);
assert.equal((await post('recover',recovered,testEnv,fake)).status,429);
console.log('PASS PayPal restore, wrong email/date, missing payment, no billing, restart, original key, unknown key, refund, rate limit');

const cleanDb=new DatabaseSync(':memory:');
const freshEnv={...env,CASTERY_LIVE_DB:{prepare(sql){const stmt=cleanDb.prepare(sql);return {bind(...args){return {first:()=>stmt.get(...args),run:()=>stmt.run(...args)}},run:()=>stmt.run()}}}};
assert.equal((await (await post('paypal',restart,freshEnv,fake)).json()).state,'free');
assert.equal((await (await post('paypal',restart,freshEnv,async(url,o)=>url.includes('/subscriptions/')?new Response('',{status:404}):fake(url,o))).json()).state,'free');
console.log('PASS stale installation key on fresh database and missing subscription');
