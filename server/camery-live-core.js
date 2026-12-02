import {paypal,paidEntitlement,PaymentError} from './camery-live-paypal.js';
import {storageyGoogle as cameryGoogle} from './storagey-google.js';
import {sha256,randomToken,issueCameryLicense} from './camery-live-license.js';
import {validAgreement,recordAgreement} from './camery-live-agreement.js';
import {receiptCookie,receiptSession,storedConfirmation,createConfirmation,confirmationResponse} from './camery-live-confirmation.js';
const origin='https://urysoft.pages.dev';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const bad=(code,status=400)=>{throw new PaymentError(code,status)};
async function body(request){
  if(Number(request.headers.get('Content-Length')||0)>20000)bad('BODY_TOO_LARGE',413);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))bad('JSON_REQUIRED',415);
  const raw=await request.text();if(raw.length>20000)bad('BODY_TOO_LARGE',413);
  try{const value=JSON.parse(raw);if(!value||typeof value!=='object'||Array.isArray(value))bad('INVALID_JSON');return value}catch{bad('INVALID_JSON')}
}
async function reconcile(env,row,force=false,now=Date.now()){
  if(!row?.subscription_id)return row;
  if(!force&&now-row.verified_at<60000)return row;
  const api=paypal(env),subscription=await api.subscription(row.subscription_id,row.account_id,row.plan_id);
  let transactions=['ACTIVE','CANCELLED','SUSPENDED','EXPIRED'].includes(subscription.status)?await api.transactions(row.subscription_id,now):[];
  if(transactions.length){
    const sales=transactions.filter(sale=>typeof sale.id==='string'&&/^[A-Z0-9-]{5,64}$/i.test(sale.id));
    if(sales.length)await env.PREMIUM_DB.batch(sales.map(sale=>env.PREMIUM_DB.prepare('INSERT OR IGNORE INTO camery_sales(sale_id,subscription_id) VALUES(?,?)').bind(sale.id,row.subscription_id)));
    const reversed=await env.PREMIUM_DB.prepare('SELECT sale_id FROM camery_reversals WHERE subscription_id=?').bind(row.subscription_id).all();
    const excluded=new Set(reversed.results.map(event=>event.sale_id));
    transactions=transactions.filter(sale=>!excluded.has(sale.id));
  }
  const entitlement=paidEntitlement(subscription,transactions,now);
  const until=entitlement.paidThrough?Date.parse(entitlement.paidThrough):0;
  await env.PREMIUM_DB.prepare('UPDATE camery_checkouts SET status=?,paid_until=?,verified_at=? WHERE account_id=? AND subscription_id=? AND verified_at<=?').bind(subscription.status,until,now,row.account_id,row.subscription_id,now).run();
  return env.PREMIUM_DB.prepare('SELECT * FROM camery_checkouts WHERE account_id=?').bind(row.account_id).first();
}
export const LICENSE_FORMAT=3;
export const checkoutHash=code=>sha256('com.urysoft.camery:checkout:v3:'+code);
export async function deviceInput(request){
  if(request.method!=='POST')bad('METHOD_NOT_ALLOWED',405);
  if(!/^Bearer cp_[A-Za-z0-9_-]{43}$/.test(request.headers.get('Authorization')||''))bad('DEVICE_TOKEN_REQUIRED',401);
  const data=await body(request);
  if(data.licenseFormat!==LICENSE_FORMAT)bad('UPDATE_REQUIRED',426);
  return data;
}
export async function liveRequest({request,env,params,deviceData}){
  const path=(params.path||[]).join('/'),now=Date.now();
  if(!env.PREMIUM_DB||!env.CAMERY_GOOGLE_CLIENT_ID||!env.CAMERY_LICENSE_PRIVATE_KEY||env.CAMERY_PREMIUM_ENABLED!=='live'||env.PAYPAL_ENVIRONMENT!=='live')return json({error:'PREMIUM_NOT_AVAILABLE'},503);
  const receiptGet=path==='receipt'&&request.method==='GET';
  if(request.method!=='POST'&&!receiptGet)return json({error:'METHOD_NOT_ALLOWED'},405);
  const suppliedOrigin=request.headers.get('Origin');
  if(path!=='webhook'&&suppliedOrigin&&suppliedOrigin!==origin)return json({error:'ORIGIN_NOT_ALLOWED'},403);
  const db=env.PREMIUM_DB;
  async function checkoutResponse(value,row){const response=json(value);response.headers.set('Set-Cookie',await receiptCookie(db,row,now));return response;}
  async function receiptFor(accountId,requestId){
    if(requestId){const frozen=await storedConfirmation(db,accountId,requestId);if(frozen)return confirmationResponse(frozen.document_html);}
    let row=await db.prepare('SELECT * FROM camery_checkouts WHERE account_id=?').bind(accountId).first();
    if(!row||requestId&&row.request_id!==requestId)bad('CONFIRMATION_NOT_FOUND',404);
    const frozen=await storedConfirmation(db,accountId,row.request_id);if(frozen)return confirmationResponse(frozen.document_html);
    row=await reconcile(env,row,true,now);
    return confirmationResponse(await createConfirmation(db,row,now));
  }
  try{
    if(receiptGet){const session=await receiptSession(db,request,now);return await receiptFor(session.account_id,session.request_id);}
    const isDevice=['device/start','device/status'].includes(path);
    const data=isDevice?(deviceData||await deviceInput(request)):await body(request);
    if(path==='webhook'){
      const api=paypal(env);if(!await api.verifyWebhook(request.headers,data))bad('INVALID_WEBHOOK',401);
      if(typeof data.id!=='string'||data.id.length>100)bad('INVALID_EVENT');
      if(await db.prepare('SELECT event_id FROM camery_webhooks WHERE event_id=?').bind(data.id).first())return json({ok:true});
      const sub=data.event_type?.startsWith('BILLING.SUBSCRIPTION.')?data.resource?.id:data.resource?.billing_agreement_id;
      let row=typeof sub==='string'?await db.prepare('SELECT * FROM camery_checkouts WHERE subscription_id=?').bind(sub).first():null;
      const isReversal=['PAYMENT.SALE.REFUNDED','PAYMENT.SALE.REVERSED'].includes(data.event_type);
      const sale=isReversal?(data.resource?.sale_id||(data.event_type==='PAYMENT.SALE.REVERSED'?data.resource?.id:null)):null;
      if(sale&&/^[A-Z0-9-]{5,64}$/i.test(sale)){
        if(!row)row=await db.prepare('SELECT c.* FROM camery_checkouts c JOIN camery_sales s ON s.subscription_id=c.subscription_id WHERE s.sale_id=?').bind(sale).first();
        if(!row){
          // A refund can arrive before the first completed-sale event, without a subscription ID.
          const subscription=await api.saleSubscription(sale);
          if(subscription)row=await db.prepare('SELECT * FROM camery_checkouts WHERE subscription_id=?').bind(subscription).first();
        }
        if(row)await db.prepare('INSERT OR IGNORE INTO camery_reversals(subscription_id,sale_id) VALUES(?,?)').bind(row.subscription_id,sale).run();
      }
      if(!row)return json({ok:true});
      await reconcile(env,row,true,now);
      await db.prepare('INSERT OR IGNORE INTO camery_webhooks(event_id,processed_at) VALUES(?,?)').bind(data.id,now).run();
      return json({ok:true});
    }
    const ip=await sha256(env.PAYPAL_CLIENT_SECRET+':camery:'+request.headers.get('CF-Connecting-IP')+':'+Math.floor(now/3600000));
    const rate=await db.prepare('INSERT INTO camery_limits(bucket,count,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<120 RETURNING count').bind(ip,now+7200000).first();
    if(!rate)bad('TRY_LATER',429);
    await db.prepare('DELETE FROM camery_limits WHERE expires<?').bind(now).run();
    if(isDevice){
      const token=request.headers.get('Authorization')?.match(/^Bearer (cp_[A-Za-z0-9_-]{43})$/)?.[1];
      if(!token)bad('DEVICE_TOKEN_REQUIRED',401);
      const device=await sha256(token);
      if(path==='device/start'){
        const code=randomToken(),hash=await checkoutHash(code),mode=data.mode==='restore'?'restore':'subscribe',lang=['ca','en'].includes(data.lang)?data.lang:'es';
        await db.prepare('DELETE FROM camery_challenges WHERE expires_at<?').bind(now).run();
        await db.prepare('INSERT OR IGNORE INTO camery_devices(device_id,created_at) VALUES(?,?)').bind(device,now).run();
        await db.batch([
          db.prepare('DELETE FROM camery_challenges WHERE device_id=?').bind(device),
          db.prepare('INSERT INTO camery_challenges(code_hash,device_id,mode,lang,expires_at) VALUES(?,?,?,?,?)').bind(hash,device,mode,lang,now+900000)
        ]);
        return json({url:origin+'/camery/premium-real/?lang='+lang+'#'+code,expiresAt:now+900000});
      }
      const registered=await db.prepare('SELECT account_id FROM camery_devices WHERE device_id=?').bind(device).first();
      if(!registered?.account_id)return json({state:'awaiting_google',license:null});
      let row=await db.prepare('SELECT * FROM camery_checkouts WHERE account_id=?').bind(registered.account_id).first();
      try{row=await reconcile(env,row,false,now)}catch(e){if(e.code==='SUBSCRIPTION_OWNER_MISMATCH'||!row?.verified_at)throw new PaymentError('PAYMENT_VERIFICATION_UNAVAILABLE',503)}
      const license=row?await issueCameryLicense(env,device,registered.account_id,row.paid_until,row.verified_at,now):null;
      const pending=row?.status==='APPROVAL_PENDING'||(row?.status==='ACTIVE'&&!row.paid_until);
      return json({state:license?'premium':pending?'pending_payment':'free',license,paidThrough:row?.paid_until||null,renewing:row?.status==='ACTIVE',environment:'live'});
    }
    if(!/^[A-Za-z0-9_-]{43}$/.test(data.code||''))bad('INVALID_LINK');
    const codeHash=await checkoutHash(data.code);
    let challenge=await db.prepare('SELECT * FROM camery_challenges WHERE code_hash=? AND expires_at>?').bind(codeHash,now).first();
    if(!challenge)bad('LINK_EXPIRED',410);
    if(path==='session')return json({googleClientId:env.CAMERY_GOOGLE_CLIENT_ID,nonce:codeHash,mode:challenge.mode,environment:'live',signedIn:!!challenge.account_id});
    if(path==='receipt'){if(!challenge.account_id)bad('GOOGLE_SIGN_IN_REQUIRED',401);return await receiptFor(challenge.account_id);}
    if(path==='google'){
      if(challenge.account_id)bad('ALREADY_USED',409);
      const identity=await cameryGoogle(data.credential,env.CAMERY_GOOGLE_CLIENT_ID,codeHash);if(!identity)bad('GOOGLE_SIGN_IN_FAILED',401);
      const account=await sha256('com.urysoft.camery:google:live:'+identity.sub);
      const [consumed,linked]=await db.batch([
        db.prepare('UPDATE camery_challenges SET account_id=? WHERE code_hash=? AND account_id IS NULL AND expires_at>? RETURNING device_id').bind(account,codeHash,now),
        db.prepare('UPDATE camery_devices SET account_id=? WHERE device_id=(SELECT device_id FROM camery_challenges WHERE code_hash=? AND account_id=? AND expires_at>?) RETURNING device_id').bind(account,codeHash,account,now)
      ]);
      if(!consumed.results.length||!linked.results.length)bad('ALREADY_USED',409);
      const row=await db.prepare('SELECT * FROM camery_checkouts WHERE account_id=?').bind(account).first();
      return json({ok:true,mode:challenge.mode,hasSubscription:!!row?.subscription_id});
    }
    if(path==='checkout'){
      if(!challenge.account_id||challenge.mode!=='subscribe')bad('GOOGLE_SIGN_IN_REQUIRED',401);
      let row=await db.prepare('SELECT * FROM camery_checkouts WHERE account_id=?').bind(challenge.account_id).first();
      row=await reconcile(env,row,true,now);
      if(row?.paid_until>now)return await checkoutResponse({alreadyPremium:true},row);
      if(!validAgreement(data))bad('TERMS_ACCEPTANCE_REQUIRED',400);
      if(row?.subscription_id){
        if(row.status==='APPROVAL_PENDING'&&row.approval_url&&now-row.created_at<86400000){await recordAgreement(db,challenge.account_id,row.request_id,data.lang,now);return await checkoutResponse({url:row.approval_url},row);}
        // Never start another automatic subscription while one may still renew.
        if(!['CANCELLED','EXPIRED'].includes(row.status))bad('EXISTING_SUBSCRIPTION_REQUIRES_REVIEW',409);
        await db.prepare('DELETE FROM camery_checkouts WHERE account_id=? AND subscription_id=?').bind(row.account_id,row.subscription_id).run();row=null;
      }
      if(!row){
        const reservation=await db.prepare('INSERT OR IGNORE INTO camery_checkouts(account_id,request_id,created_at) VALUES(?,?,?) RETURNING *').bind(challenge.account_id,crypto.randomUUID(),now).first();
        row=reservation||await db.prepare('SELECT * FROM camery_checkouts WHERE account_id=?').bind(challenge.account_id).first();
      }
      if(now-row.created_at>48*3600000)bad('CHECKOUT_REQUIRES_REVIEW',409);
      await recordAgreement(db,challenge.account_id,row.request_id,data.lang,now);
      const result=await paypal(env).create(challenge.account_id,row.request_id,data.lang);
      await db.prepare('UPDATE camery_checkouts SET subscription_id=?,plan_id=?,approval_url=?,status=? WHERE account_id=? AND request_id=?').bind(result.id,result.planId,result.approvalUrl,'APPROVAL_PENDING',challenge.account_id,row.request_id).run();
      return await checkoutResponse({url:result.approvalUrl},row);
    }
    return json({error:'NOT_FOUND'},404);
  }catch(e){
    return json({error:e instanceof PaymentError?e.code:'REQUEST_FAILED'},e instanceof PaymentError?e.status:500);
  }
}
