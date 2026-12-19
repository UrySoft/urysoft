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
const post=(action,body,env,fetcher)=>handle({request:new Request('https://example.invalid/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),params:{action},env},fetcher,now);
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
