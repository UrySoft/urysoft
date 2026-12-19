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
    method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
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
const validPrice=p=>p?.currency_code==='EUR'&&p.value==='6.00';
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
async function paypalCall(env,data,create,now,fetcher){
 const planId=env.CASTERY_PAYPAL_PLAN;
 if(!uuid(data.key)||(!create&&!/^I-[A-Z0-9]{6,30}$/.test(data.id)))return response({error:'invalid'},400);
 if(!planId||!env.CASTERY_PAYPAL_CLIENT||!env.CASTERY_PAYPAL_SECRET||env.CASTERY_PAYPAL_ENABLED!=='yes')return response({error:'offline'},503);
 const binding=await hash('castery:'+data.key);
 const auth=await fetcher(paypal+'/v1/oauth2/token',{method:'POST',redirect:'error',headers:{Authorization:'Basic '+btoa(env.CASTERY_PAYPAL_CLIENT+':'+env.CASTERY_PAYPAL_SECRET),'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});
 if(!auth.ok)throw Error();
 const headers={Authorization:'Bearer '+(await auth.json()).access_token,'Content-Type':'application/json'};
 const call=async(path,opts={})=>{const r=await fetcher(paypal+'/v1/billing/'+path,{headers,redirect:'error',...opts});if(!r.ok)throw Error();return r.json()};
 if(create){
  if(!planOK(await call('plans/'+encodeURIComponent(planId))))throw Error();
  const sub=await call('subscriptions',{method:'POST',headers:{...headers,'PayPal-Request-Id':data.key},body:JSON.stringify({plan_id:planId,custom_id:binding,application_context:{brand_name:'UrySoft',shipping_preference:'NO_SHIPPING',user_action:'SUBSCRIBE_NOW',return_url:site+'ok/',cancel_url:site+'cancel/'}})});
  if(!approval(sub))throw Error();
  return response({id:sub.id,approve:approval(sub)});
 }
 const sub=await call('subscriptions/'+data.id);
 const entitlement=paid(sub,planId,binding,now);
 if(entitlement.state==='premium'){
  const last=Date.parse(sub.billing_info.last_payment.time);
  const q=new URLSearchParams({start_time:new Date(last-86400000).toISOString(),end_time:new Date(Math.min(now,last+86400000)).toISOString()});
  const list=await call('subscriptions/'+data.id+'/transactions?'+q);
  if(!list.transactions?.some(x=>x.status==='COMPLETED'&&validPrice(x.amount_with_breakdown?.gross_amount)&&Math.abs(Date.parse(x.time)-last)<3600000))return response({state:'free'});
 }
 return response(entitlement);
}
export async function handle({request,env,params},fetcher=fetch,now=Date.now()){
 if(request.method!=='POST'||!request.headers.get('content-type')?.startsWith('application/json'))return response({error:'json'},400);
 try{
  const raw=await request.text();if(raw.length>6500)return response({error:'size'},413);
  const data=JSON.parse(raw),action=params.action;
  if(action==='subscribe'||action==='paypal')return await paypalCall(env,data,action==='subscribe',now,fetcher);
  const google=serviceAccount(env.CASTERY_PLAY_SERVICE_ACCOUNT||env.GOOGLE_PLAY_SERVICE_ACCOUNT);
  const ready=!!google&&env.CASTERY_PLAY_ENABLED==='yes';
  if(action==='ready')return response({play:ready});
  if(action!=='play'||!ready)return response({error:'offline'},503);
  if(!uuid(data.account)||typeof data.token!=='string'||!/^[!-~]{12,4096}$/.test(data.token))return response({error:'invalid'},400);
  const headers={Authorization:'Bearer '+await accessToken(google,now,fetcher)};
  const base=publisher+'com.urysoft.relay/purchases/',token=encodeURIComponent(data.token);
  const lookup=async()=>{
   const r=await fetcher(base+'subscriptionsv2/tokens/'+token,{headers,redirect:'error'});
   if([404,410].includes(r.status))return {state:'free'};
   if(!r.ok)throw Error();
   return evaluatePurchase(await r.json(),data.account,now,env.CASTERY_PLAY_TEST==='yes');
  };
  let state=await lookup();
  if(state.state==='pending_payment')return response({state:'pending'});
  if(state.state!=='premium')return response({state:'free'});
  if(state.needsAcknowledgement){
   const ack=await fetcher(base+'subscriptions/premium/tokens/'+token+':acknowledge',{method:'POST',headers:{...headers,'Content-Type':'application/json'},redirect:'error',body:'{}'});
   if(!ack.ok){state=await lookup();if(state.state!=='premium'||state.needsAcknowledgement)throw Error();}
  }
  return response({state:'premium',expires:state.expires});
 }catch{return response({error:'verification_failed'},503);}
}
