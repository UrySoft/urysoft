'use strict';
const el=id=>document.getElementById(id), video=document.querySelector('video');
const ctx=cast.framework.CastReceiverContext.getInstance(), manager=ctx.getPlayerManager();
let settings={},source='',last='',duration=0;
const clock=n=>{n=Math.max(0,Math.floor(n||0));return (n>=3600?Math.floor(n/3600)+':':'')+String(Math.floor(n/60)%60).padStart(2,'0')+':'+String(n%60).padStart(2,'0')};
function picture(img,url,missing,cover){
 img.hidden=true;img.removeAttribute('src');img.onload=()=>{img.hidden=false;if(missing)missing.hidden=true};
 img.onerror=()=>{img.hidden=true;if(missing)missing.hidden=false};
 if(cover&&typeof cover==='string'&&cover.length<=23336&&/^[A-Za-z0-9+/]+={0,2}$/.test(cover))img.src='data:image/jpeg;base64,'+cover;
 else if(typeof url==='string'&&url.startsWith('https://'))img.src=url;
}
function render(o){
 const loc=({es:['En pausa','Reparto','Restante'],ca:['En pausa','Repartiment','Restant'],en:['Paused','Cast','Remaining']})[o.lang]||['Paused','Cast','Remaining'];
 el('state').textContent=loc[0];el('heading').textContent=loc[1];last=loc[2];
 for(const name of ['title','meta','plot'])el(name).textContent=o[name]||'';
 picture(el('cover'),o.poster,null,o.posterJpeg);
 const list=el('people');list.textContent='';
 for(const actor of (Array.isArray(o.actors)?o.actors:[]).slice(0,5)){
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

 if(!show)return;
 const t=manager.getCurrentTimeSec()||0,d=manager.getDurationSec()||duration;
 el('time').textContent=clock(t);el('timeline').hidden=!Number.isFinite(d)||d<=0;
 el('fill').style.width=Math.min(100,t/d*100)+'%';el('left').textContent=last+'  '+clock(d-t);
}
manager.setMessageInterceptor(cast.framework.messages.MessageType.LOAD,req=>{
 if(typeof cinema!=="undefined")cinema.load();
 const media=req.media||{};source=media.contentId||'';duration=media.duration||0;
 configure(media.customData);return req;
});
ctx.addCustomMessageListener('urn:x-cast:com.urysoft.castery.display',event=>{
 let o=event.data;if(typeof o==='string')try{o=JSON.parse(o)}catch(e){return}
 if(o&&o.intro&&typeof cinema!=="undefined"){cinema.receive(o,event.senderId);return;}
 if(o&&source&&source===o.source&&o.castery===1)configure(o);
});
for(const evt of ['playing','pause','ended','emptied','seeked','loadedmetadata'])video.addEventListener(evt,()=>setTimeout(refresh,0));
if(typeof cinema!=="undefined"){
 for(const event of ['playing','error','ended'])video.addEventListener(event,cinema.playing);
 video.addEventListener('loadeddata',()=>{if(video.paused)cinema.playing()});
}
ctx.start();
setInterval(refresh,350);
