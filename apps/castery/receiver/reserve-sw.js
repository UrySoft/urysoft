'use strict';
// Retire the experimental cache on existing receivers. No fetch interception.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 try{for(const n of await caches.keys())if(n.startsWith('castery-tv-v2-'))try{await caches.delete(n)}catch(ignored){}}catch(ignored){}
 try{await self.clients.claim()}catch(ignored){}
 try{await self.registration.unregister()}catch(ignored){}
})()));
