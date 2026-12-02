import {liveFlag} from './live-flag.js';

// This is the SPKI SHA-256 of the live UrySoft authority embedded in the Android viewer.
export const SIGNING_AUTHORITY='e9867c5f6f0e0a1860c3fe5ad0a05eb092de784a2b5eaa6c6b41c6ac4746bbc6';
let verifiedKey=null;
export async function checkedKey(encoded,expected=SIGNING_AUTHORITY){
  if(!encoded||typeof encoded!=='string'||encoded.length>8000)return false;
  if(verifiedKey?.encoded===encoded&&verifiedKey?.expected===expected)return true;
  try{
    const der=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    const alg={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
    const priv=await crypto.subtle.importKey('pkcs8',der,alg,true,['sign']);
    const {n,e,kty}=await crypto.subtle.exportKey('jwk',priv);
    const pub=await crypto.subtle.importKey('jwk',{kty,n,e},alg,true,['verify']);
    const spki=await crypto.subtle.exportKey('spki',pub);
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',spki)),b=>b.toString(16).padStart(2,'0')).join('');
    if(digest!==expected)return false;
    verifiedKey={encoded,expected};
    return true;
  }catch{return false;}
}

export async function liveProfile(env,expected=SIGNING_AUTHORITY){
  if(env.CAMERY_LIVE_PAYMENTS==='disabled'||env.STORAGEY_LIVE_PAYMENTS!=='enabled'||
    !liveFlag(env,'STORAGEY','SELLER_READY')||!liveFlag(env,'STORAGEY','GOOGLE_PUBLIC'))return null;
  const db=env.CAMERY_LIVE_DB||env.STORAGEY_LIVE_DB;
  const client=env.STORAGEY_LIVE_PAYPAL_CLIENT_ID;
  const secret=env.STORAGEY_LIVE_PAYPAL_CLIENT_SECRET;
  const google=env.STORAGEY_LIVE_GOOGLE_CLIENT_ID;
  const key=env.STORAGEY_LIVE_LICENSE_PRIVATE_KEY;
  if(!db?.prepare||!client||!secret||!google||!await checkedKey(key,expected))return null;
  return {
    PREMIUM_DB:db,CAMERY_PREMIUM_ENABLED:'live',PAYPAL_ENVIRONMENT:'live',CAMERY_LIVE_PAYMENTS:'enabled',
    PAYPAL_CLIENT_ID:client,PAYPAL_CLIENT_SECRET:secret,
    CAMERY_GOOGLE_CLIENT_ID:google,CAMERY_LICENSE_PRIVATE_KEY:key
  };
}
