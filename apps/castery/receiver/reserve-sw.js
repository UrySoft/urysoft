'use strict';
// Scoped to /apps/castery/receiver/. Only a client that starts an individual
// Castery session can read its temporary cached segments. Always fall back to
// the original network request if the cache cannot provide a full response.
const PREFIX='castery-tv-v2-';
const sessions=new Map();
const key=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
function validBase(s){
 try{
  const u=new URL(s),p=u.hostname.split('.').map(Number);
  return u.protocol==='http:'&&u.port&&!u.search&&!u.hash&&!u.username&&!u.password&&
   p.length===4&&p.every(n=>Number.isInteger(n)&&n>=0&&n<=255)&&
   (p[0]===10||p[0]===172&&p[1]>=16&&p[1]<=31||p[0]===192&&p[1]===168||p[0]===169&&p[1]===254||p[0]===100&&p[1]>=64&&p[1]<=127)&&
   /^\/[0-9a-f-]{36}\/$/.test(u.pathname)&&key.test(u.pathname.split('/')[1]);
 }catch(e){return false}
}
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 // Old caches left by a crash must not become persistent movie copies.
 for(const n of await caches.keys())if(n.startsWith(PREFIX))await caches.delete(n);
 await self.clients.claim();
})()));
self.addEventListener('message',e=>{
 const o=e.data,c=e.source;if(!o||!c||!c.id||!c.url||!c.url.startsWith(self.registration.scope)||!key.test(o.movie))return;
 if(o.type==='castery-reserve-start'&&validBase(o.base)&&typeof o.cache==='string'&&o.cache.startsWith(PREFIX+o.movie+'-')&&/^[0-9a-f]{8}$/.test(o.cache.slice(-8))&&o.cache.length===PREFIX.length+36+1+8){
  const before=sessions.get(c.id);
  if(before&&before.cache!==o.cache)e.waitUntil(caches.delete(before.cache));
  sessions.set(c.id,{movie:o.movie,base:o.base,cache:o.cache,at:Date.now()});
  c.postMessage({type:'castery-reserve-ready',movie:o.movie});
  // Purge abandoned sessions, without deleting another live client's cache.
  e.waitUntil((async()=>{
   const ids=new Set((await self.clients.matchAll({type:'window',includeUncontrolled:true})).map(v=>v.id));
   for(const [id,s] of sessions)if(id!==c.id&&!ids.has(id)){sessions.delete(id);await caches.delete(s.cache)}
   if(ids.size<=1&&sessions.has(c.id)&&sessions.get(c.id).cache===o.cache)for(const n of await caches.keys())if(n.startsWith(PREFIX)&&n!==o.cache&&sessions.has(c.id)&&sessions.get(c.id).cache===o.cache)await caches.delete(n);
  })());
 }
 if(o.type==='castery-reserve-stop'){
  const s=sessions.get(c.id);
  if(s&&s.movie===o.movie){sessions.delete(c.id);e.waitUntil(caches.delete(s.cache))}
 }
});
self.addEventListener('fetch',e=>{
 const s=sessions.get(e.clientId),req=e.request;
 if(!s||Date.now()-s.at>15000||req.method!=='GET'||req.headers.has('Range')||!req.url.startsWith(s.base)||!/^\d{1,8}\.(?:ts|m4s)$/.test(req.url.slice(s.base.length)))return;
 e.respondWith((async()=>{
  let found=null;
  try{const c=await caches.open(s.cache);found=await c.match(req.url);if(found&&found.status!==200)found=null}catch(ignored){}
  try{const c=await self.clients.get(e.clientId);if(c)c.postMessage({type:found?'castery-reserve-hit':'castery-reserve-miss',movie:s.movie,url:req.url})}catch(ignored){}
  return found||fetch(req);
 })());
});
