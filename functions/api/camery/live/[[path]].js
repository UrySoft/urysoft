import {ensureSchema} from '../../../../server/camery-schema.js';
import {profileState} from '../../../../server/camery-live-profile.js';
import {resolveCatalog} from '../../../../server/camery-catalog.js';
import {deviceInput,LICENSE_FORMAT,liveRequest} from '../../../../server/camery-live-core.js';
import {PaymentError} from '../../../../server/camery-live-paypal.js';

const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
export async function onRequest(ctx){
  const {request}=ctx;
  const url=new URL(request.url);
  // A Pages preview or a fork must never provision live merchant products.
  if(url.origin!=='https://urysoft.pages.dev')return json({error:'LIVE_ORIGIN_REQUIRED'},403);
  const path=(ctx.params.path||[]).join('/');
  const status=path==='status'&&request.method==='GET';
  const diagnostics={available:false,licenseFormat:LICENSE_FORMAT,stage:'configuration'};
  try {
    let deviceData;
    if(path==='device/start'||path==='device/status')deviceData=await deviceInput(request);
    const profile=await profileState(ctx.env);
    diagnostics.stage=profile.stage;
    if(profile.authorityFingerprint)diagnostics.authorityFingerprint=profile.authorityFingerprint;
    if(!profile.settings)return status?json(diagnostics):json({error:'LIVE_PAYMENTS_NOT_AVAILABLE',stage:diagnostics.stage},503);
    diagnostics.stage='database';
    await ensureSchema(profile.settings.PREMIUM_DB);
    diagnostics.stage='catalog';
    const env=await resolveCatalog(profile.settings,path==='device/start'&&!!deviceData);
    diagnostics.stage=env?'ready':'catalog_pending';
    if(status)return json({...diagnostics,available:!!env,amountCents:600,currency:'EUR',interval:'YEAR'});
    if(!env)return json({error:'LIVE_PAYMENTS_NOT_AVAILABLE',stage:diagnostics.stage},503);
    return await liveRequest({...ctx,env,deviceData});
  }catch(error){
    if(error instanceof PaymentError&&error.status<500)return json({error:error.code,licenseFormat:LICENSE_FORMAT},error.status);
    const failure={error:error instanceof PaymentError?error.code:'PAYMENT_VERIFICATION_UNAVAILABLE',stage:diagnostics.stage};
    if(error instanceof PaymentError&&Number.isInteger(error.providerStatus)){
      failure.providerStatus=error.providerStatus;
      if(error.operation)failure.operation=error.operation;
      if(error.providerCode)failure.providerCode=error.providerCode;
    }
    return status?json({...diagnostics,...failure}):json(failure,503);
  }
}
