'use strict';
const el=id=>document.getElementById(id), video=document.querySelector('video');
const ctx=cast.framework.CastReceiverContext.getInstance(), manager=ctx.getPlayerManager();
let settings={},source='',last='',duration=0,castPage=0,castSince=0,heading='',appLabel='';
function announce(state){
 const label=state?'Castery · '+state:'Castery';
 if(label===appLabel||typeof ctx.setApplicationState!=='function')return;
 try{ctx.setApplicationState(label);appLabel=label}catch(ignored){}
}
const clock=n=>{n=Math.max(0,Math.floor(n||0));return (n>=3600?Math.floor(n/3600)+':':'')+String(Math.floor(n/60)%60).padStart(2,'0')+':'+String(n%60).padStart(2,'0')};
function picture(img,url,missing,cover){
 img.hidden=true;img.removeAttribute('src');img.onload=()=>{img.hidden=false;if(missing)missing.hidden=true};
 img.onerror=()=>{img.hidden=true;if(missing)missing.hidden=false};
 if(cover&&typeof cover==='string'&&cover.length<=23336&&/^[A-Za-z0-9+/]+={0,2}$/.test(cover))img.src='data:image/jpeg;base64,'+cover;
 else if(typeof url==='string'&&url.startsWith('https://'))img.src=url;
}
function render(o){
 const loc=({es:['En pausa','Reparto','Restante'],ca:['En pausa','Repartiment','Restant'],en:['Paused','Cast','Remaining']})[o.lang]||['Paused','Cast','Remaining'];
 el('state').textContent=loc[0];heading=loc[1];last=loc[2];
 for(const name of ['title','meta','plot'])el(name).textContent=o[name]||'';
 picture(el('cover'),o.poster,null,o.posterJpeg);
 if(typeof o.posterFull==='string'&&/^https:\/\/(?:image\.tmdb\.org|images\.metahub\.space|m\.media-amazon\.com|static\.tvmaze\.com|images?\.cinemeta\.strem\.io|images\.strem\.io)\/[^?#\\]+$/.test(o.posterFull)){
  const large=new Image();
  large.onload=()=>{if(settings===o&&large.naturalWidth>0){el('cover').src=o.posterFull;el('cover').hidden=false}};
  large.src=o.posterFull;
 }
 castPage=0;castSince=0;renderPeople(o);
}
function renderPeople(o){
 const list=el('people');list.textContent='';
 const people=(Array.isArray(o.actors)?o.actors:[]).slice(0,32);
 const pages=Math.ceil(people.length/5);
 el('heading').textContent=heading+(pages>1?'   ·   '+(castPage+1)+' / '+pages:'');
 for(const actor of people.slice(castPage*5,castPage*5+5)){
  if(!actor||!actor.name)continue;
  const row=document.createElement('article'),img=new Image(),initials=document.createElement('i'),text=document.createElement('div');
  initials.textContent=String(actor.name).split(/\s+/).slice(0,2).map(x=>x[0]).join('');
  picture(img,actor.photo,initials);
  for(const key of ['name','role']){const label=document.createElement(key==='name'?'b':'small');label.textContent=actor[key]||'';text.appendChild(label)}
  row.append(img,initials,text);list.appendChild(row);
 }
 el('actors').hidden=!list.children.length;
}
function configure(o){settings=o&&o.castery===1?o:{};render(settings);refresh()}
function refresh(){
 const state=manager.getPlayerState();
 const paused=state==='PAUSED'&&!video.ended;
 const show=paused&&settings.pause===true;
 document.body.classList.toggle('card',show);el('pause').hidden=!show;

 if(!show){castSince=0;return;}
 const now=Date.now();
 if(!castSince)castSince=now;
 if(Array.isArray(settings.actors)&&settings.actors.length>5&&now-castSince>=7000){
  castPage=(castPage+1)%Math.ceil(Math.min(32,settings.actors.length)/5);castSince=now;renderPeople(settings);
 }
 const t=manager.getCurrentTimeSec()||0,d=manager.getDurationSec()||duration;
 el('time').textContent=clock(t);el('timeline').hidden=!Number.isFinite(d)||d<=0;
 el('fill').style.width=Math.min(100,t/d*100)+'%';el('left').textContent=last+'  '+clock(d-t);
}
manager.setMessageInterceptor(cast.framework.messages.MessageType.LOAD,req=>{
 announce("");
 if(typeof cinema!=="undefined")cinema.load();
 const media=req.media||{};source=media.contentId||'';duration=media.duration||0;
 configure(media.customData);return req;
});
ctx.addCustomMessageListener('urn:x-cast:com.urysoft.castery.display',event=>{
 let o=event.data;if(typeof o==='string')try{o=JSON.parse(o)}catch(e){return}
 if(o&&o.intro&&typeof cinema!=="undefined"){if(cinema.receive(o,event.senderId)){
   if(o.intro==='state')announce(({es:'Preparando vídeo',ca:'Preparant vídeo',en:'Preparing video'})[String(o.lang||(typeof tvLanguage==='string'?tvLanguage:'en')).slice(0,2)]||'Preparing video');
   if(o.intro==='cancel'||o.intro==='ready')announce("");
  }return;}
 if(o&&source&&source===o.source&&o.castery===1)configure(o);
});
for(const evt of ['playing','pause','ended','emptied','seeked','loadedmetadata'])video.addEventListener(evt,()=>setTimeout(refresh,0));
if(typeof cinema!=="undefined"){
 for(const event of ['playing','error','ended'])video.addEventListener(event,cinema.playing);
 video.addEventListener('loadeddata',()=>{if(video.paused)cinema.playing()});
}
ctx.start();
announce('');
setInterval(refresh,350);
