'use strict';
// Temporary receiver-side compressed segment cache. It never counts bytes
// merely sent by the mobile. A service-worker hit is required before the
// extra contiguous media is reported as an actionable local reserve.
(function(root){
 const PREFIX='castery-tv-v2-';
 const key=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
 const MiB=1048576;
 const hostname=h=>{
  const p=h.split('.').map(Number);
  return p.length===4&&p.every(n=>Number.isInteger(n)&&n>=0&&n<=255)&&
   (p[0]===10||p[0]===172&&p[1]>=16&&p[1]<=31||p[0]===192&&p[1]===168||p[0]===169&&p[1]===254||p[0]===100&&p[1]>=64&&p[1]<=127);
 };
 function manifestURL(value,id){
  try{
   const u=new URL(value);return u.protocol==='http:'&&hostname(u.hostname)&&u.port&&key.test(id)&&
    /^\/[0-9a-f-]{36}\/(?:film|main)\.m3u8$/.test(u.pathname)&&key.test(u.pathname.split('/')[1])&&!u.search&&!u.hash&&!u.username&&!u.password?u:null;
  }catch(e){return null}
 }
 function parse(text){
  if(typeof text!=='string'||text.length>2e6||!/^#EXTM3U\s/.test(text)||!/#EXT-X-ENDLIST(?:\r?\n|$)/.test(text))return [];
  const result=[];let dur=0,start=0;
  for(const raw of text.split(/\r?\n/)){
   const l=raw.trim();if(l.startsWith('#EXTINF:')){dur=Number(l.slice(8).split(',')[0]);continue}
   if(!l||l[0]==='#')continue;
   if(!/^\d{1,8}\.(?:ts|m4s)$/.test(l)||!Number.isFinite(dur)||dur<=0||dur>180||result.length>=50000)return [];
   if(+l.split('.')[0]!==result.length)return [];
   result.push({file:l,start,end:start+dur});start+=dur;dur=0;
  }
  return result;
 }
 function indexAt(parts,t){
  let lo=0,hi=parts.length;while(lo<hi){const m=(lo+hi)>>1;if(parts[m].end<=t+.001)lo=m+1;else hi=m}return lo;
 }
 // Native ranges and cached segments overlap. Extend only through every
 // adjacent cached segment; never sum totals or leap across missing media.
 function contiguous(parts,entries,position,native){
  if(native<0||!Number.isFinite(position))return 0;
  const nativeEnd=position+native/1000;let end=nativeEnd;
  for(let i=indexAt(parts,end);i<parts.length;i++){
   const p=parts[i];if(p.start>end+.06||!entries.has(i))break;end=Math.max(end,p.end);
  }
  return Math.max(0,Math.round((end-nativeEnd)*1000));
 }
 class TvReserve{
  constructor(env=root){
   this.env=env;this.generation=0;this.state='disabled';this.entries=new Map();this.parts=[];this.hits=0;this.nativePeak=-1;
   this.sw=env.navigator&&env.navigator.serviceWorker;
   if(this.sw&&this.sw.addEventListener)this.sw.addEventListener('message',e=>this.message(e));
  }
  message(e){
   const o=e.data;if(!o||o.movie!==this.id||!this.id||e.source!==this.sw.controller)return;
   if(o.type==='castery-reserve-ready')this.ack=Date.now();
   if(o.type==='castery-reserve-hit'){this.ack=Date.now();this.hits++;if(this.state!=='limited')this.state='active'}
   if(o.type==='castery-reserve-miss'&&typeof o.url==='string'){
    const i=this.indexes&&this.indexes.get(o.url);if(i!==undefined)this.forget(i);
   }
  }
  forget(i){if(this.entries.has(i)){this.bytes=Math.max(0,this.bytes-this.entries.get(i));this.entries.delete(i)}}
  stop(){
   ++this.generation;
   if(this.abort)this.abort.abort();this.abort=null;
   const name=this.name,id=this.id,sw=this.sw;
   if(id&&sw&&sw.controller)try{sw.controller.postMessage({type:'castery-reserve-stop',movie:id})}catch(e){}
   if(name&&this.env.caches)try{this.env.caches.delete(name).catch(()=>{})}catch(e){}
   this.id=null;this.name=null;this.cache=null;this.parts=[];this.entries=new Map();this.indexes=new Map();
   this.ack=0;this.lastPing=0;this.reconciled=0;this.retryAt=0;this.hits=0;this.nativePeak=-1;this.bytes=0;this.running=false;this.state='disabled';
  }
  async start(url,id,target,enabled){
   this.stop();
   const u=manifestURL(url,id);
   if(!enabled||!u)return;
   u.pathname=u.pathname.replace(/main\.m3u8$/,'film.m3u8');
   const g=this.generation;
   this.id=id;this.url=u.href;this.base=new URL('.',u).href;this.name=PREFIX+id+'-'+Math.random().toString(16).slice(2,10).padEnd(8,'0');this.target=target;this.startedAt=Date.now();
   const name=this.name;
   if(!this.sw||!this.env.caches||!this.env.fetch||!this.env.AbortController){this.state='unsupported';return}
   this.state='verifying';
   try{
    let timeout;
    try{await Promise.race([(async()=>{await this.sw.register('reserve-sw.js?v=16483',{scope:'./'});if(this.sw.ready)await this.sw.ready})(),
      new Promise((resolve,reject)=>{timeout=setTimeout(()=>reject(Error('worker timeout')),12000)})])}finally{clearTimeout(timeout)}
    if(g!==this.generation)return;
    const cache=await this.env.caches.open(name);
    if(g!==this.generation){await this.env.caches.delete(name);return}
    this.cache=cache;
    // A conservative fallback when the device does not expose its quota.
    this.budget=256*MiB;
    try{
     if(this.env.navigator.storage&&this.env.navigator.storage.estimate){
      const e=await this.env.navigator.storage.estimate();
      if(Number.isFinite(e.quota)&&Number.isFinite(e.usage))this.budget=Math.max(0,Math.min(1024*MiB,Math.floor((e.quota-e.usage)*.8)-32*MiB));
     }
    }catch(e){}
    if(g!==this.generation)return;
    if(this.budget<8*MiB){this.state='limited';return}
    const abort=this.abort=new this.env.AbortController();const kill=setTimeout(()=>abort.abort(),12000);
    let response,txt;try{response=await this.env.fetch(this.url,{cache:'no-store',credentials:'omit',signal:abort.signal});if(!response.ok)throw Error('manifest');txt=await response.text()}finally{clearTimeout(kill)}
    if(g!==this.generation)return;
    this.parts=parse(txt);if(!this.parts.length)throw Error('playlist');
    this.indexes=new Map(this.parts.map((p,i)=>[this.base+p.file,i]));
    this.ping();
   }catch(e){if(g===this.generation){this.state='unsupported';this.parts=[]}}
  }
  ping(){
   if(!this.id||!this.cache||!this.sw.controller||Date.now()-this.lastPing<2500)return;
   this.lastPing=Date.now();
   try{this.sw.controller.postMessage({type:'castery-reserve-start',movie:this.id,base:this.base,cache:this.name})}catch(e){}
  }
  async reconcile(g){
   if(!this.cache||Date.now()-(this.reconciled||0)<5000)return;
   this.reconciled=Date.now();
   try{
    const keys=new Set((await this.cache.keys()).map(k=>k.url));
    if(g===this.generation)for(const i of this.entries.keys())if(!keys.has(this.base+this.parts[i].file))this.forget(i);
   }catch(e){if(g===this.generation){this.entries.clear();this.bytes=0;this.state='limited'}}
  }
  async tick(position,native,state){
   if(!this.id)return;
   if(native>=0)this.nativePeak=Math.max(this.nativePeak,native);
   if(!this.cache||!this.parts.length||!['PLAYING','BUFFERING'].includes(state)||!Number.isFinite(position))return;
   this.ping();
   const now=Date.now(),g=this.generation,name=this.name,cache=this.cache;
   // If the worker is unavailable, the player remains on its original route.
   if(!this.ack||now-this.ack>9000){if(now-this.startedAt>15000)this.state='unsupported';return}
   if(this.running||native<4000||now<(this.retryAt||0))return;
   this.running=true;
   try{
    await this.reconcile(g);if(g!==this.generation)return;
    for(const i of [...this.entries.keys()]){
     if(this.parts[i].end<position-2){
      await this.cache.delete(this.base+this.parts[i].file);
      if(g!==this.generation)return;this.forget(i);
     }
    }
    const limit=position+this.target;
    let i=indexAt(this.parts,position+native/1000);
    while(i<this.parts.length&&this.entries.has(i))i++;
    if(i===this.parts.length||this.parts[i].start>=limit)return;
    if(this.bytes>=this.budget){this.state='limited';return}
    const url=this.base+this.parts[i].file,abort=this.abort=new this.env.AbortController(),kill=setTimeout(()=>abort.abort(),12000);
    try{
     // Sender returns 503 immediately if the segment is not already prepared.
     const r=await this.env.fetch(url+'?reserve=1',{cache:'no-store',credentials:'omit',signal:abort.signal});
     if(g!==this.generation)return;
     if(r.status===503){this.retryAt=Date.now()+1000;return}
     if(!r.ok||r.status!==200)throw Error('segment');
     const len=Number(r.headers.get('Content-Length'));
     if(!Number.isFinite(len)||len<=0||len>this.budget-this.bytes){this.state='limited';try{await r.body.cancel()}catch(e){}return}
     await cache.put(url,r);
     if(g!==this.generation){await this.env.caches.delete(name);return}
     this.entries.set(i,len);this.bytes+=len;
     this.state=this.hits?'active':'verifying';
    }finally{clearTimeout(kill)}
   }catch(e){if(g===this.generation){this.state='limited';this.retryAt=Date.now()+3000}}
   finally{if(g===this.generation)this.running=false}
  }
  snapshot(position,native){
   const valid=this.hits>0&&this.ack&&Date.now()-this.ack<=9000;
   const extra=valid?contiguous(this.parts,this.entries,position,native):0;
   return {ahead:native<0?-1:native+extra,nativeAhead:native,cacheAhead:extra,cacheHits:this.hits,nativePeak:this.nativePeak,reserveState:this.state};
  }
 }
 root.TVReserve=TvReserve;
 if(typeof module!=='undefined')module.exports={TvReserve,parse,contiguous,manifestURL,indexAt};
})(typeof globalThis!=='undefined'?globalThis:this);
