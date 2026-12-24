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
 castPage=0;castSince=0;
 if(Array.isArray(o.actors))o.actors.slice(0,32).forEach((a,i)=>{
  if(a&&typeof a.photo==='string'&&a.photo.startsWith('https://'))acceptFace(i,a.name,a.photo);
 });
 renderPeople(o);
}
const readyFaces=new Map();
let arrival=0,painted=[];
function acceptFace(i,name,url){
 const actor=settings.actors&&settings.actors[i];
 if(!actor||!name||actor.name!==name||i<0||i>=32||!url)return;
 const old=readyFaces.get(i);
 if(old&&old.name===name&&(old.ready||old.url===url))return;
 const img=new Image(),record={img,name,url,ready:false};
 readyFaces.set(i,record);
 img.onload=()=>{
  if(readyFaces.get(i)!==record||!img.naturalWidth)return;
  record.order=++arrival;record.ready=true;renderPeople(settings);
 };
 img.onerror=()=>{if(readyFaces.get(i)===record)readyFaces.delete(i)};
 img.src=url;
}
function visiblePeople(o){
 return (Array.isArray(o.actors)?o.actors:[]).slice(0,32).map((actor,i)=>({actor,face:readyFaces.get(i)}))
  .filter(x=>x.actor&&x.face&&x.face.ready&&x.face.name===x.actor.name).sort((a,b)=>a.face.order-b.face.order);
}
function renderPeople(o){
 const list=el('people');
 const people=visiblePeople(o);
 const pages=Math.ceil(people.length/10);
 if(castPage>=pages)castPage=0;
 el('heading').textContent=heading+(pages>1?'   ·   '+(castPage+1)+' / '+pages:'');
 const page=people.slice(castPage*10,castPage*10+10);
 if(painted.some((face,i)=>!page[i]||page[i].face!==face)){list.textContent='';painted=[]}
 for(const [i,{actor,face}] of page.entries()){
  if(painted[i]===face){
   if(face.role.textContent!==(actor.role||''))face.role.textContent=actor.role||'';
   continue;
  }
  painted.push(face);
  const row=document.createElement('article'),text=document.createElement('div');
  for(const key of ['name','role']){const label=document.createElement(key==='name'?'b':'small');label.textContent=actor[key]||'';if(key==='role')face.role=label;text.appendChild(label)}
  row.append(face.img,text);list.appendChild(row);
 }
 el('actors').hidden=!list.children.length;
}
function configure(o){settings=o&&o.castery===1?o:{};render(settings);refresh()}
// Copy before resizing the decoder surface. Keep the native video visible
// through the transparent aperture if a receiver cannot read decoded frames.
let frameAt=null,tries=0;
function resetStill(){
 frameAt=null;tries=0;el('still').hidden=true;
}
function freeze(){
 const canvas=el('still');
 if(video.seeking||video.readyState<2||!video.videoWidth||!video.videoHeight){resetStill();return}
 if(frameAt!==video.currentTime){resetStill();frameAt=video.currentTime}
 if(!canvas.hidden||tries>=3)return;
 tries++;
 try{
  const w=canvas.width=Math.min(960,video.videoWidth);
  const h=canvas.height=Math.max(1,Math.round(video.videoHeight*w/video.videoWidth));
  const pen=canvas.getContext('2d');
  pen.drawImage(video,0,0,w,h);
  const data=pen.getImageData(0,0,w,h).data;
  for(let n=0;n<data.length;n+=64){
   if(data[n+3]&&Math.max(data[n],data[n+1],data[n+2])>12){canvas.hidden=false;return}
  }
 }catch(e){canvas.hidden=true}
}
video.addEventListener('seeking',resetStill);
video.addEventListener('emptied',resetStill);
video.addEventListener('playing',resetStill);
function refresh(){
 const state=manager.getPlayerState();
 const paused=state==='PAUSED'&&!video.ended;
 const show=paused&&settings.pause===true;
 if(show)freeze();else resetStill();
 document.body.classList.toggle('card',show);el('pause').hidden=!show;

 if(!show){castSince=0;return;}
 const now=Date.now();
 if(!castSince)castSince=now;
 if(visiblePeople(settings).length>10&&now-castSince>=10000){
  castPage=(castPage+1)%Math.ceil(visiblePeople(settings).length/10);castSince=now;renderPeople(settings);
 }
 const t=manager.getCurrentTimeSec()||0,d=manager.getDurationSec()||duration;
 el('time').textContent=clock(t);el('timeline').hidden=!Number.isFinite(d)||d<=0;
 el('fill').style.width=Math.min(100,t/d*100)+'%';el('left').textContent=last+'  '+clock(d-t);
}
manager.setMessageInterceptor(cast.framework.messages.MessageType.LOAD,req=>{
 arrival=0;readyFaces.clear();resetStill();announce("");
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
 if(o&&o.castery===1&&source&&source===o.faceSource&&Number.isInteger(o.faceIndex)){
  const url=typeof o.jpeg==='string'&&o.jpeg.length<=23336&&/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(o.jpeg)?'data:image/jpeg;base64,'+o.jpeg:
   typeof o.photo==='string'&&o.photo.length<=460&&o.photo.startsWith('https://')?o.photo:'';
  acceptFace(o.faceIndex,o.name,url);return;
 }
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
