import {annualCameryPlan, PaymentError, paypal} from './camery-live-paypal.js';

export const PRODUCT = 'URYSOFT-CAMERY-PREMIUM';
export const WEBHOOK = 'https://urysoft.pages.dev/api/camery/live/webhook';
const PLAN_NAME = 'Camery Premium · 6 EUR al año';
const EVENTS = [
  'BILLING.SUBSCRIPTION.ACTIVATED', 'BILLING.SUBSCRIPTION.CANCELLED',
  'BILLING.SUBSCRIPTION.EXPIRED', 'BILLING.SUBSCRIPTION.SUSPENDED',
  'BILLING.SUBSCRIPTION.UPDATED', 'PAYMENT.SALE.COMPLETED',
  'PAYMENT.SALE.REFUNDED', 'PAYMENT.SALE.REVERSED'
];
const planShape = {
  product_id:PRODUCT, name:PLAN_NAME, status:'ACTIVE',
  billing_cycles:[{frequency:{interval_unit:'YEAR',interval_count:1},tenure_type:'REGULAR',sequence:1,total_cycles:0,pricing_scheme:{fixed_price:{value:'6.00',currency_code:'EUR'}}}],
  payment_preferences:{auto_bill_outstanding:false,payment_failure_threshold:1}
};

async function getOrCreateProduct(request){
  let product;
  try {
    product=await request('/v1/catalogs/products/'+PRODUCT);
  } catch(error) {
    if(error.providerStatus!==404)throw error;
    const created=await request('/v1/catalogs/products','POST',{
      id:PRODUCT,name:'Camery Premium',description:'Todas las cámaras sin la marca de agua UrySoft.',
      type:'SERVICE',category:'SOFTWARE',home_url:'https://urysoft.pages.dev/camery/premium-real/'
    },'camery-annual-product-v1');
    if(created?.id!==PRODUCT)throw new PaymentError('CAMERY_PRODUCT_MISMATCH',503);
    product=await request('/v1/catalogs/products/'+PRODUCT);
  }
  if(product?.id!==PRODUCT||product.name!=='Camery Premium'||product.type!=='SERVICE')throw new PaymentError('CAMERY_PRODUCT_MISMATCH',503);
}

async function provisionPlan(request){
  await getOrCreateProduct(request);
  const list=await request('/v1/billing/plans?'+new URLSearchParams({product_id:PRODUCT,page_size:'20',total_required:'true'}));
  if(!Array.isArray(list?.plans)||Number(list.total_pages)>1)throw new PaymentError('CAMERY_PLANS_UNAVAILABLE',503);
  const candidates=list.plans.filter(item=>item.name===PLAN_NAME);
  if(candidates.length>1)throw new PaymentError('CAMERY_PLAN_CONFLICT',503);
  let id=candidates[0]?.id;
  if(!id)id=(await request('/v1/billing/plans','POST',planShape,'camery-six-euros-year-plan-v1')).id;
  if(typeof id!=='string'||!/^P-[A-Z0-9]{8,40}$/.test(id))throw new PaymentError('CAMERY_PLAN_INVALID',503);
  const full=await request('/v1/billing/plans/'+id);
  if(!annualCameryPlan(full,id))throw new PaymentError('PLAN_DOES_NOT_MATCH_OFFER',503);
  return id;
}

async function provisionWebhook(request){
  const hooks=await request('/v1/notifications/webhooks');
  if(!Array.isArray(hooks?.webhooks))throw new PaymentError('CAMERY_WEBHOOKS_UNAVAILABLE',503);
  const existing=hooks.webhooks.filter(hook=>hook.url===WEBHOOK);
  if(existing.length>1)throw new PaymentError('CAMERY_WEBHOOK_CONFLICT',503);
  let hook=existing[0];
  if(!hook){
    const registered=await request('/v1/notifications/webhooks','POST',{
      url:WEBHOOK,event_types:EVENTS.map(name=>({name}))
    },'camery-billing-webhook-v1');
    if(!/^[A-Z0-9-]{8,60}$/i.test(registered?.id||''))throw new PaymentError('CAMERY_WEBHOOK_MISMATCH',503);
    hook=await request('/v1/notifications/webhooks/'+registered.id);
  }
  if(!hook||typeof hook.id!=='string'||!/^[A-Z0-9-]{8,60}$/i.test(hook.id)||hook.url!==WEBHOOK||!EVENTS.every(name=>hook.event_types?.some(event=>event.name===name||event.name==='*')))throw new PaymentError('CAMERY_WEBHOOK_MISMATCH',503);
  return hook.id;
}

const preparing=new WeakMap();
export async function resolveCatalog(env,allowProvision,send=fetch){
  if(!allowProvision)return readCatalog(env,false,send);
  const db=env.PREMIUM_DB;
  const inFlight=preparing.get(db);
  if(inFlight)return inFlight;
  const ready=readCatalog(env,true,send).finally(()=>preparing.delete(db));
  preparing.set(db,ready);
  return ready;
}
async function readCatalog(env,allowProvision,send){
  const db=env.PREMIUM_DB;
  const rows=await db.prepare("SELECT name,paypal_id FROM camery_catalog WHERE name IN ('plan','webhook')").all();
  const ids=new Map(rows.results.map(row=>[row.name,row.paypal_id]));
  const api=paypal(env,send);
  if(allowProvision){
    // Use fixed product and request IDs so a crash between provider and database is safe.
    for(const [name,provision] of [['plan',provisionPlan],['webhook',provisionWebhook]]){
      if(ids.has(name))continue;
      const id=await provision(api.request);
      await db.prepare('INSERT OR IGNORE INTO camery_catalog(name,paypal_id) VALUES(?,?)').bind(name,id).run();
      const stored=await db.prepare('SELECT paypal_id FROM camery_catalog WHERE name=?').bind(name).first();
      if(stored.paypal_id!==id)throw new PaymentError('CAMERY_CATALOG_CONFLICT',503);
      ids.set(name,id);
    }
  }
  if(!ids.get('plan')||!ids.get('webhook'))return null;
  return {...env,PAYPAL_PLAN_ID:ids.get('plan'),PAYPAL_WEBHOOK_ID:ids.get('webhook')};
}
