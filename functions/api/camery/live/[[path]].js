import {ensureSchema} from '../../../../server/camery-schema.js';
import {liveProfile} from '../../../../server/camery-live-profile.js';
import {resolveCatalog} from '../../../../server/camery-catalog.js';
import {liveRequest} from '../../../../server/camery-live-core.js';

const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
export async function onRequest(ctx){
  const {request}=ctx;
  const url=new URL(request.url);
  // A Pages preview or a fork must never provision live merchant products.
  if(url.origin!=='https://urysoft.pages.dev')return json({error:'LIVE_ORIGIN_REQUIRED'},403);
  const path=(ctx.params.path||[]).join('/');
  const status=path==='status'&&request.method==='GET';
  try {
    const settings=await liveProfile(ctx.env);
    if(!settings)return status?json({available:false}):json({error:'LIVE_PAYMENTS_NOT_AVAILABLE'},503);
    await ensureSchema(settings.PREMIUM_DB);
    const provision=path==='device/start'&&request.method==='POST'&&/^Bearer cp_[A-Za-z0-9_-]{43}$/.test(request.headers.get('Authorization')||'');
    const env=await resolveCatalog(settings,provision);
    if(status)return json({available:!!env,amountCents:600,currency:'EUR',interval:'YEAR'});
    if(!env)return json({error:'LIVE_PAYMENTS_NOT_AVAILABLE'},503);
    return await liveRequest({...ctx,env});
  }catch(error){
    return status?json({available:false}):json({error:error?.code||'PAYMENT_VERIFICATION_UNAVAILABLE'},503);
  }
}
