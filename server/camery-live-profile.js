import {liveFlag} from './live-flag.js';

// Public authority shipped in UrySoft's published Storagey 4.1.5 (APK SHA-256 d54954bb00f57d302bda60064cee2143d145a75b6fad76a457022efbf9b26f38).
export const SIGNING_AUTHORITY='f6ae9e52163f8c13971a5a483f3ebea06b4e8f128b32248f5568ff8422880e92';
const PUBLIC_KEY='MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAs5GyzwPlVs2TyT+KOwrDsXIO4tTFWM6NzSy4cK0NiqOK14run0Eq++6jJZ5FYB9hyqmHrGTYLne5TFWQMUdqE3TiQAhFXbjpFk1w/0U7jPjD5hQfQTZRGMhWNo88ze1fyYBMpf5mdpJjxNHzjCp41C6SHeUEUp9Du64WfCo8d/CKkyrWPmQwcNMixMK3vQbVPjSWs+hZi6tVJQVB5UocWrVrGXWoxqTO2dzozpqcyb5HYd5qfy7yHeaWgv8VxpH9q1pQzKcH6jxrpjvgJV2rahMQIw0Q9dXY7iBrl/zsYTbJ36q5DFqTJEC8HF9NQdVTclCz/FU8wYMeMbPFAIcu0QIDAQAB';
const algorithm={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
const challenge=new TextEncoder().encode('UrySoft Camery: PayPal license authority check; format 3.');
const decode=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
const fingerprint=async spki=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',spki)),b=>b.toString(16).padStart(2,'0')).join('');
let lastAuthority=null;

async function observePublicFingerprint(pkcs8){
  try{
    const key=await crypto.subtle.importKey('pkcs8',pkcs8,algorithm,true,['sign']);
    const {n,e,kty}=await crypto.subtle.exportKey('jwk',key);
    const pub=await crypto.subtle.importKey('jwk',{kty,n,e},algorithm,true,['verify']);
    return await fingerprint(await crypto.subtle.exportKey('spki',pub));
  }catch{return null;}
}

async function inspectAuthority(encoded,publicKey){
  if(typeof encoded!=='string'||!encoded||encoded.length>8000)return {stage:'signer_missing'};
  if(lastAuthority?.encoded===encoded&&lastAuthority.publicKey===publicKey)return lastAuthority.result;
  let result;
  try{
    const raw=decode(encoded),spki=decode(publicKey);
    const priv=await crypto.subtle.importKey('pkcs8',raw,algorithm,false,['sign']);
    const trusted=await crypto.subtle.importKey('spki',spki,algorithm,false,['verify']);
    const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',priv,challenge);
    if(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',trusted,signature,challenge)){
      result={stage:'ready',authorityFingerprint:await fingerprint(spki)};
    }else{
      const actual=await observePublicFingerprint(raw);
      result=actual?{stage:'signer_mismatch',authorityFingerprint:actual}:{stage:'signer_mismatch'};
    }
  }catch{result={stage:'signer_unusable'};}
  lastAuthority={encoded,publicKey,result};
  return result;
}

export async function checkedKey(encoded,publicKey=PUBLIC_KEY){
  return (await inspectAuthority(encoded,publicKey)).stage==='ready';
}

export async function profileState(env,publicKey=PUBLIC_KEY){
  if(env.CAMERY_LIVE_PAYMENTS==='disabled'||env.STORAGEY_LIVE_PAYMENTS!=='enabled'||
    !liveFlag(env,'STORAGEY','SELLER_READY')||!liveFlag(env,'STORAGEY','GOOGLE_PUBLIC'))return {stage:'merchant_disabled'};
  const db=env.CAMERY_LIVE_DB||env.STORAGEY_LIVE_DB;
  const client=env.STORAGEY_LIVE_PAYPAL_CLIENT_ID;
  const secret=env.STORAGEY_LIVE_PAYPAL_CLIENT_SECRET;
  const google=env.STORAGEY_LIVE_GOOGLE_CLIENT_ID;
  const key=env.STORAGEY_LIVE_LICENSE_PRIVATE_KEY;
  if(!db?.prepare||!client||!secret||!google)return {stage:'configuration_incomplete'};
  const authority=await inspectAuthority(key,publicKey);
  if(authority.stage!=='ready')return authority;
  return {...authority,settings:{
    PREMIUM_DB:db,CAMERY_PREMIUM_ENABLED:'live',PAYPAL_ENVIRONMENT:'live',CAMERY_LIVE_PAYMENTS:'enabled',
    PAYPAL_CLIENT_ID:client,PAYPAL_CLIENT_SECRET:secret,
    CAMERY_GOOGLE_CLIENT_ID:google,CAMERY_LICENSE_PRIVATE_KEY:key
  }};
}

export async function liveProfile(env,publicKey=PUBLIC_KEY){
  return (await profileState(env,publicKey)).settings||null;
}
