import {liveFlag} from './live-flag.js';
const defaultProduct = 'premium';
const plan = 'annual';
const oauthUrl = 'https://oauth2.googleapis.com/token';
const publisher = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/';
const day = 86400000;
const encoder = new TextEncoder();
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
const hash = async input => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(input))), byte => byte.toString(16).padStart(2, '0')).join('');
const encodeJson = value => b64(encoder.encode(JSON.stringify(value)));
const response = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

export function evaluatePurchase(purchase, boundAccount, now, allowTestPurchases = false, product = defaultProduct) {
  if (purchase?.externalAccountIdentifiers?.obfuscatedExternalAccountId !== boundAccount) return { state: 'owner_mismatch' };
  if (purchase.testPurchase && !allowTestPurchases) return { state: 'test_purchase' };
  if (purchase.subscriptionState === 'SUBSCRIPTION_STATE_PENDING') return { state: 'pending_payment' };
  if (!['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED'].includes(purchase.subscriptionState)) return { state: 'free' };
  const eligible = (purchase.lineItems || []).filter(item =>
    item.productId === product && item.offerDetails?.basePlanId === plan && item.autoRenewingPlan
    && Date.parse(item.expiryTime) > now
  );
  const item = eligible.reduce((latest, item) => !latest || Date.parse(item.expiryTime) > Date.parse(latest.expiryTime) ? item : latest, null);
  if (!item) return { state: 'free' };
  if (!['ACKNOWLEDGEMENT_STATE_PENDING', 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'].includes(purchase.acknowledgementState)) return { state: 'free' };
  return {
    state: 'premium',
    expires: Date.parse(item.expiryTime),
    renewing: item.autoRenewingPlan.autoRenewEnabled === true,
    needsAcknowledgement: purchase.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING',
  };
}

let oauthCache;
async function accessToken(serviceAccount, now, fetcher) {
  if (oauthCache?.keyId === serviceAccount.private_key_id && oauthCache.expires > now + 60000) return oauthCache.accessToken;
  const pem = serviceAccount.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), char => char.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const iat = Math.floor(now / 1000);
  const claims = {
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: oauthUrl, iat, exp: iat + 300,
  };
  const packageToSign = encodeJson({ alg: 'RS256', typ: 'JWT', kid: serviceAccount.private_key_id }) + '.' + encodeJson(claims);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(packageToSign));
  const result = await fetcher(oauthUrl, {
    method: 'POST', redirect:'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: packageToSign + '.' + b64(signature) }),
  });
  if (!result.ok) throw new Error('Google token unavailable');
  const grant = await result.json();
  if (!grant.access_token || !Number.isFinite(grant.expires_in)) throw new Error('Google token invalid');
  oauthCache = { keyId: serviceAccount.private_key_id, expires: now + 1000 * grant.expires_in, accessToken: grant.access_token };
  return grant.access_token;
}

function serviceAccount(raw) {
  try {
    const value = JSON.parse(raw);
    if (value.type === 'service_account' && value.client_email && value.private_key_id && value.private_key) return value;
  } catch {}
  return null;
}

const paypal='https://api-m.paypal.com';
const site='https://urysoft.pages.dev/apps/castery/';
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(s);
const validPrice=p=>p?.currency_code==='EUR'&&/^6(?:\.0{1,2})?$/.test(p.value);
const approval=data=>data.links?.find(l=>l.rel==='approve'&&l.href.startsWith('https://www.paypal.com/'))?.href;
export function planOK(data){
 const c=data.billing_cycles;
 return data.status==='ACTIVE'&&c?.length===1&&c[0].frequency?.interval_unit==='YEAR'&&c[0].frequency.interval_count===1&&
 c[0].tenure_type==='REGULAR'&&c[0].total_cycles===0&&validPrice(c[0].pricing_scheme?.fixed_price)&&
 Number(data.payment_preferences?.setup_fee?.value||0)===0&&(!Number(data.taxes?.percentage)||data.taxes?.inclusive===true);
}
export function paid(data,planId,binding,now){
 if(data.plan_id!==planId||data.custom_id!==binding)return {state:'free'};
 if(['APPROVAL_PENDING','APPROVED'].includes(data.status))return {state:'pending',approve:approval(data)};
 if(!['ACTIVE','CANCELLED'].includes(data.status))return {state:'free'};
 const info=data.billing_info,last=info?.last_payment;
 if(!last||!validPrice(last.amount))return {state:data.status==='ACTIVE'?'pending':'free'};
 const start=new Date(last.time),end=new Date(start);end.setUTCFullYear(end.getUTCFullYear()+1);
 if(start.getUTCMonth()!==end.getUTCMonth())end.setUTCDate(0);
 if(!(start.getTime()<=now&&end.getTime()>now))return {state:'free'};
 return {state:'premium',expires:end.getTime()};
}
const product='URYSOFT-CASTERY-PREMIUM';
const title='Castery Premium';
async function resolveAnnual(db,api,create){
 const read=()=>db.prepare("SELECT plan_id FROM castery_catalog WHERE product_id=?").bind(product).first();
 if(create)await db.prepare("CREATE TABLE IF NOT EXISTS castery_catalog (product_id TEXT PRIMARY KEY, plan_id TEXT NOT NULL)").run();
 let id=(await read())?.plan_id;
 if(!id&&create){
  let item;
  try{item=await api('catalogs/products/'+product)}
  catch(e){
   if(e.status!==404)throw e;
   await api('catalogs/products',{id:product,name:title,type:'SERVICE',category:'SOFTWARE',description:'Calidad original compatible y marca opcional en Castery.',home_url:site},'castery-product-v1');
   item=await api('catalogs/products/'+product);
  }
  if(item.id!==product||item.name!==title||item.type!=='SERVICE')throw Error('product');
  const list=await api('billing/plans?product_id='+product+'&page_size=20&total_required=true');
  if(!Array.isArray(list.plans)||list.plans.length>1||Number(list.total_pages)>1)throw Error('catalog');
  id=list.plans[0]?.id;
  if(!list.plans.length)id=(await api('billing/plans',{
   product_id:product,name:title+' · 6 EUR al año',status:'ACTIVE',
   billing_cycles:[{frequency:{interval_unit:'YEAR',interval_count:1},tenure_type:'REGULAR',sequence:1,total_cycles:0,pricing_scheme:{fixed_price:{value:'6.00',currency_code:'EUR'}}}],
   payment_preferences:{auto_bill_outstanding:false,payment_failure_threshold:1}
  },'castery-annual-6-eur-v1')).id;
 }
 if(!/^P-[A-Z0-9]{8,40}$/.test(id))throw Error('plan');
 if(create){
  const full=await api('billing/plans/'+id);
  if(!planOK(full)||full.id!==id||full.product_id!==product||full.quantity_supported||full.payment_preferences?.auto_bill_outstanding)throw Error('offer');
  await db.prepare("INSERT OR IGNORE INTO castery_catalog(product_id,plan_id) VALUES(?,?)").bind(product,id).run();
  if((await read())?.plan_id!==id)throw Error('conflict');
 }
 return id;
}
async function paypalCall(env,data,create,now,fetcher,recover=false,ip=""){

 if(!uuid(data.key)||(!create&&!/^I-[A-Z0-9]{6,30}$/.test(data.id)))return response({error:'invalid'},400);
 const shared=!env.CASTERY_PAYPAL_PLAN;
 const db=env.CASTERY_LIVE_DB||env.STORAGEY_LIVE_DB;
 const enabled=shared?env.STORAGEY_LIVE_PAYMENTS==='enabled'&&liveFlag(env,'STORAGEY','SELLER_READY')&&db?.prepare&&
    (env.CASTERY_PAYPAL_ENABLED===undefined||env.CASTERY_PAYPAL_ENABLED==='yes'):env.CASTERY_PAYPAL_ENABLED==='yes';
 const client=shared?env.STORAGEY_LIVE_PAYPAL_CLIENT_ID:env.CASTERY_PAYPAL_CLIENT;
 const secret=shared?env.STORAGEY_LIVE_PAYPAL_CLIENT_SECRET:env.CASTERY_PAYPAL_SECRET;
 if(!enabled||!client||!secret)return response({error:'offline'},503);
 if(recover){
  if(!db?.prepare)return response({error:'offline'},503);
  if(typeof data.email!=='string'||data.email.length>254||!/^\S+@\S+\.\S+$/.test(data.email)||typeof data.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(data.date))return response({error:'invalid'},400);
  await db.prepare("CREATE TABLE IF NOT EXISTS castery_limits (bucket TEXT PRIMARY KEY, attempts INTEGER, expiry INTEGER)").run();
  const window=Math.floor(now/3600000);
  for(const [name,max] of [['ip:'+ip,24],['sub:'+data.id,6]]){
   const bucket=await hash('recover:'+window+':'+name);
   const row=await db.prepare("INSERT INTO castery_limits(bucket,attempts,expiry) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts").bind(bucket,now+7200000).first();
   if(!row||row.attempts>max)return response({error:'limit'},429);
  }
  await db.prepare("DELETE FROM castery_limits WHERE expiry < ?").bind(now).run();
 }
 const binding=await hash('castery:'+data.key);
 const auth=await fetcher(paypal+'/v1/oauth2/token',{method:'POST',redirect:'manual',headers:{Authorization:'Basic '+btoa(client+':'+secret),'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});
 if(!auth.ok)throw Error();
 const token=(await auth.json()).access_token;
 if(!token)throw Error();
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=representation'};
 const api=async(path,body,requestId)=>{
  const r=await fetcher(paypal+'/v1/'+path,{headers:requestId?{...headers,'PayPal-Request-Id':requestId}:headers,redirect:'manual',...(body?{method:'POST',body:JSON.stringify(body)}:{})});
  if(!r.ok)throw Object.assign(Error(),{status:r.status});
  return r.json();
 };
 const planId=shared?await resolveAnnual(db,api,create):env.CASTERY_PAYPAL_PLAN;
 const call=(path,opts)=>api('billing/'+path,opts&&JSON.parse(opts.body),opts&&data.key);
 if(create){
  if(!shared&&!planOK(await call('plans/'+encodeURIComponent(planId))))throw Error();
  const sub=await call('subscriptions',{method:'POST',headers:{...headers,'PayPal-Request-Id':data.key},body:JSON.stringify({plan_id:planId,custom_id:binding,application_context:{brand_name:'UrySoft',shipping_preference:'NO_SHIPPING',user_action:'SUBSCRIBE_NOW',return_url:site+'ok/',cancel_url:site+'cancel/'}})});
  if(!/^I-[A-Z0-9]{6,30}$/.test(sub.id)||!approval(sub))throw Error();
  return response({id:sub.id,approve:approval(sub)});
 }
 let sub;
 try{sub=await call('subscriptions/'+data.id)}catch(e){if([400,404,422].includes(e.status))return response({state:'free'});throw e}
 let owner=binding;
 if(recover||sub.custom_id!==binding){
  if(!db?.prepare||sub.id!==data.id||!sub.custom_id)return response({state:'free'});
  const sid=await hash('subscription:'+data.id+':'+sub.custom_id);
  if(recover){
   const last=Date.parse(sub.billing_info?.last_payment?.time);
   if(sub.subscriber?.email_address?.trim().toLowerCase()!==data.email.toLowerCase()||!Number.isFinite(last)||Math.abs(Date.parse(data.date+'T12:00:00Z')-last)>36*3600000||!Number.isFinite(Date.parse(data.date)))return response({state:'free'});
  }else{
   await db.prepare("CREATE TABLE IF NOT EXISTS castery_grants (sid TEXT, binding TEXT, expiry INTEGER, PRIMARY KEY(sid,binding))").run();
   const grant=await db.prepare("SELECT expiry FROM castery_grants WHERE sid=? AND binding=?").bind(sid,binding).first();
   if(!grant||grant.expiry<=now)return response({state:'free'});
  }
  owner=sub.custom_id;
 }
 const entitlement=paid(sub,planId,owner,now);
 if(entitlement.state==='premium'){
  const last=Date.parse(sub.billing_info.last_payment.time);
  const timestamp=t=>new Date(t).toISOString().replace(/\.\d{3}Z$/,'Z');
  const q=new URLSearchParams({start_time:timestamp(last-86400000),end_time:timestamp(Math.min(now,last+86400000))});
  const list=await call('subscriptions/'+data.id+'/transactions?'+q);
  if(!list.transactions?.some(x=>x.status==='COMPLETED'&&validPrice(x.amount_with_breakdown?.gross_amount)&&Math.abs(Date.parse(x.time)-last)<3600000))return response({state:'free'});
  if(recover){
   const sid=await hash('subscription:'+data.id+':'+sub.custom_id);
   await db.prepare("CREATE TABLE IF NOT EXISTS castery_grants (sid TEXT, binding TEXT, expiry INTEGER, PRIMARY KEY(sid,binding))").run();
   await db.prepare("DELETE FROM castery_grants WHERE expiry<=?").bind(now).run();
   await db.prepare("INSERT OR REPLACE INTO castery_grants(sid,binding,expiry) VALUES(?,?,?)").bind(sid,binding,entitlement.expires).run();
  }
 }
 return response(entitlement);
}
export async function handle({request,env,params},fetcher=fetch,now=Date.now()){
 if(request.method!=='POST'||!request.headers.get('content-type')?.startsWith('application/json'))return response({error:'json'},400);
 try{
  const raw=await request.text();if(raw.length>6500)return response({error:'size'},413);
  const data=JSON.parse(raw),action=params.action;
  if(action==='subscribe'||action==='paypal'||action==='recover'){
   if(new URL(request.url).origin!=='https://urysoft.pages.dev')return response({error:'origin'},403);
   return await paypalCall(env,data,action==='subscribe',now,fetcher,action==='recover',request.headers.get('CF-Connecting-IP')||'unknown');
  }
  const google=serviceAccount(env.CASTERY_PLAY_SERVICE_ACCOUNT||env.GOOGLE_PLAY_SERVICE_ACCOUNT);
  const ready=!!google&&env.CASTERY_PLAY_ENABLED==='yes';
  if(action==='ready')return response({play:ready});
  if(action!=='play'||!ready)return response({error:'offline'},503);
  if(!uuid(data.account)||typeof data.token!=='string'||!/^[!-~]{12,4096}$/.test(data.token))return response({error:'invalid'},400);
  const headers={Authorization:'Bearer '+await accessToken(google,now,fetcher)};
  const base=publisher+'com.urysoft.relay/purchases/',token=encodeURIComponent(data.token);
  const lookup=async()=>{
   const r=await fetcher(base+'subscriptionsv2/tokens/'+token,{headers,redirect:'manual'});
   if([404,410].includes(r.status))return {state:'free'};
   if(!r.ok)throw Error();
   return evaluatePurchase(await r.json(),data.account,now,env.CASTERY_PLAY_TEST==='yes');
  };
  let state=await lookup();
  if(state.state==='pending_payment')return response({state:'pending'});
  if(state.state!=='premium')return response({state:'free'});
  if(state.needsAcknowledgement){
   const ack=await fetcher(base+'subscriptions/premium/tokens/'+token+':acknowledge',{method:'POST',headers:{...headers,'Content-Type':'application/json'},redirect:'manual',body:'{}'});
   if(!ack.ok){state=await lookup();if(state.state!=='premium'||state.needsAcknowledgement)throw Error();}
  }
  return response({state:'premium',expires:state.expires});
 }catch{return response({error:'verification_failed'},503);}
}
