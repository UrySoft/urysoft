'use strict';
const el=id=>document.getElementById(id), video=document.querySelector('video');
const ctx=cast.framework.CastReceiverContext.getInstance(), manager=ctx.getPlayerManager();
let settings={},source='',last='',duration=0,castPage=0,castSince=0,heading='',appLabel='';
// The badge is a fixed local asset of the receiver. A phone cannot supply
// artwork or markup here. Existing senders have no tvLayer field.
const displayChannel='urn:x-cast:com.urysoft.castery.display';
const tvBadge=el('tv-badge');
let probeOwner='',probeId='',movieId='',locked=false,armed=false,lastReport=0,waitingAt=-1,waitCount=0,hadPlayback=false;
const supportsBuffer=typeof manager.setMediaPlaybackInfoHandler==='function';
const bufferChoices=[30,60,120,180,300,450,600];
let configuredBuffer=-1,configuredFor='',mediaReady=false,nativePeak=-1;
const bufferOverlay=el('buffer-overlay');
let overlayData=null,overlayAt=0,overlayHistory=[],lastTvAhead=-1,overlayPaint=0;
const overlayColors=['#68dfc7','#8ec2ff','#ffc078'];
const overlayNumber=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?Math.min(max,v):-1;
function resetOverlay(){
 overlayData=null;overlayAt=0;overlayHistory=[];lastTvAhead=-1;overlayPaint=0;
 if(bufferOverlay)bufferOverlay.hidden=true;
}
function acceptOverlay(o,who){
 if(!movieId||probeId!==movieId||who!==probeOwner||o.layerId!==movieId)return false;
 const now=Date.now();
 overlayData={graphs:o.graphs===true,speeds:o.speeds===true,lang:['es','ca','en'].includes(o.lang)?o.lang:'en',
  reserve:[overlayNumber(o.drive,86400),overlayNumber(o.phone,86400),lastTvAhead<0?-1:lastTvAhead/1000],
  goals:[overlayNumber(o.driveGoal,1200),overlayNumber(o.phoneGoal,1200),configuredFor===movieId?configuredBuffer:-1],
  rates:[overlayNumber(o.read,10000),overlayNumber(o.prepare,1000),overlayNumber(o.send,10000)]};
 overlayAt=now;
 if(!overlayHistory.length||now-overlayHistory[overlayHistory.length-1].at>=900){
  overlayHistory.push({at:now,values:overlayData.reserve.slice()});
  overlayHistory=overlayHistory.filter(v=>now-v.at<=60000).slice(-61);
 }
 renderOverlay(manager.getPlayerState(),true);return true;
}
const reserveText=v=>v<0?'—':clock(v).replace(/^0(?=\d:)/,'');
function renderOverlay(state,force=false){
 if(!bufferOverlay)return;
 try{
  const now=Date.now(),d=overlayData;
  const show=!!d&&(d.graphs||d.speeds)&&movieId&&['PLAYING','BUFFERING'].includes(state)&&!video.ended;
  bufferOverlay.hidden=!show;
  if(!show||(!force&&now-overlayPaint<1800)||typeof bufferOverlay.getContext!=='function')return;
  overlayPaint=now;
  d.reserve[2]=lastTvAhead<0?-1:lastTvAhead/1000;
  d.goals[2]=configuredFor===movieId?configuredBuffer:-1;
  const stale=now-overlayAt>6500,values=stale?[-1,-1,d.reserve[2]]:d.reserve,rates=stale?[-1,-1,-1]:d.rates;
  if(stale&&(!overlayHistory.length||now-overlayHistory[overlayHistory.length-1].at>=1800)){
   overlayHistory.push({at:now,values:values.slice()});overlayHistory=overlayHistory.filter(v=>now-v.at<=60000).slice(-61);
  }
  // 1920-wide reference: safe area 77 px; 1574 px of indicators; 18 px
  // gap; 174x74 original badge. At every screen width the baseline and height match.
  const w=1574,h=74,gw=d.speeds?828:w,sw=d.graphs?722:w,sx=d.graphs?852:0;
  if(bufferOverlay.width!==w)bufferOverlay.width=w;
  if(bufferOverlay.height!==h)bufferOverlay.height=h;
  const c=bufferOverlay.getContext('2d');if(!c)return;
  c.clearRect(0,0,w,h);
  const l=({es:['Drive','Móvil','TV'],ca:['Drive','Mòbil','TV'],en:['Drive','Phone','TV']})[d.lang];
  function label(s,x,y,size,color='#eef5f7',weight=500,align='left'){
   c.font=weight+' '+size+'px Arial, sans-serif';c.textBaseline='middle';c.textAlign=align;c.fillStyle=color;c.fillText(s,x,y);
  }
  function line(x1,y1,x2,y2,color,width=1){
   c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.stroke();
  }
  function dot(x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()}
  function panel(x,width){
   c.fillStyle='rgba(9,17,23,.82)';
   // roundRect is not available on all older Cast receiver browser versions.
   if(typeof c.roundRect==='function'){
    c.beginPath();c.roundRect(x+.5,.5,width-1,h-1,7);c.fill();c.strokeStyle='rgba(215,230,237,.18)';c.lineWidth=1;c.stroke();
   }else{c.fillRect(x,0,width,h);c.strokeStyle='rgba(215,230,237,.18)';c.lineWidth=1;c.strokeRect(x+.5,.5,width-1,h-1)}
  }
  if(d.graphs){
   panel(0,gw);const cell=gw/3;
   for(let k=0;k<3;k++){
    const xx=k*cell+14,ww=cell-28,left=xx,right=xx+ww,top=33,bottom=h-10;
    if(k)line(k*cell,12,k*cell,h-12,'rgba(226,237,243,.14)');
    label(l[k],xx,17,16,'#c3d1d8',600);
    const goal=d.goals[k]>0?' / '+reserveText(d.goals[k]):'';
    c.font='500 15px Arial, sans-serif';const goalW=goal?c.measureText(goal).width:0;
    if(goal)label(goal,right,17,15,'#a5bac6',500,'right');
    label(reserveText(values[k]),right-goalW-(goal?8:0),17,21,k===2&&values[k]>=0&&d.goals[k]>0&&values[k]<d.goals[k]*.2?'#ffc078':'#f2f7fa',700,'right');
    // Goal line is exactly the configured target; do not silently rescale it
    // because an earlier sample exceeded the target. Unknown goal has no goal line.
    const max=d.goals[k]>0?d.goals[k]:Math.max(1,...overlayHistory.map(p=>p.values[k]));
    if(d.goals[k]>0)line(left,top,right,top,'rgba(205,223,231,.24)');
    line(left,bottom,right,bottom,'rgba(205,223,231,.19)');
    let runs=[],run=[];
    for(const p of overlayHistory){
     const value=p.values[k];if(value<0){if(run.length)runs.push(run);run=[];continue}
     const px=left+(right-left)*Math.max(0,Math.min(1,1-(now-p.at)/60000));
     run.push([px,bottom-(bottom-top)*Math.min(1,value/max)]);
    }
    if(run.length)runs.push(run);
    for(const points of runs){
     if(points.length>1&&typeof c.createLinearGradient==='function'){
      const grad=c.createLinearGradient(0,top,0,bottom);grad.addColorStop(0,overlayColors[k]+'3c');grad.addColorStop(1,overlayColors[k]+'03');
      c.beginPath();c.moveTo(points[0][0],bottom);for(const p of points)c.lineTo(p[0],p[1]);c.lineTo(points[points.length-1][0],bottom);c.closePath();c.fillStyle=grad;c.fill();
     }
     c.beginPath();for(let j=0;j<points.length;j++){const p=points[j];if(j)c.lineTo(p[0],p[1]);else c.moveTo(p[0],p[1])}c.strokeStyle=overlayColors[k];c.lineWidth=2.3;c.lineJoin='round';c.lineCap='round';c.stroke();
     if(values[k]>=0&&points===runs[runs.length-1])dot(points[points.length-1][0],points[points.length-1][1],2.7,overlayColors[k]);
    }
   }
  }
  if(d.speeds){
   panel(sx,sw);const cell=sw/3;
   for(let k=0;k<3;k++){
    const xx=sx+k*cell+14,raw=rates[k];
    if(k)line(sx+k*cell,12,sx+k*cell,h-12,'rgba(226,237,243,.14)');
    label(l[k],xx,18,16,'#c3d1d8',600);
    const value=raw<0?'—':raw.toFixed(1),decimal=d.lang==='en'?value:value.replace('.',',');
    label(decimal,xx,42,28,'#f3f7fa',700);
    c.font='700 28px Arial, sans-serif';const n=c.measureText(decimal).width;
    if(raw>=0)label(k===1?'×':'MB/s',xx+n+6,45,15,'#afc0c9');
    const cx=sx+(k+1)*cell-44,cy=48,r=25;
    // Explicit, readable scale with headroom when throughput grows.
    const max=Math.max(k===1?4:10,Math.ceil(raw/(k===1?2:10))*(k===1?2:10)),progress=raw<0?0:Math.min(1,raw/max);
    c.beginPath();c.arc(cx,cy,r,Math.PI,0);c.lineWidth=5;c.lineCap='round';c.strokeStyle='#40535f';c.stroke();
    if(raw>=0){c.beginPath();c.arc(cx,cy,r,Math.PI,Math.PI*(1+progress));c.strokeStyle=overlayColors[k];c.stroke()}
    for(let j=0;j<=4;j++){const a=Math.PI*(1+j/4);line(cx+Math.cos(a)*(r-8),cy+Math.sin(a)*(r-8),cx+Math.cos(a)*(r-4),cy+Math.sin(a)*(r-4),'rgba(217,232,241,.62)')}
    if(raw>=0){const a=Math.PI*(1+progress);line(cx,cy,cx+Math.cos(a)*(r-7),cy+Math.sin(a)*(r-7),'#f5f8fb',1.8);dot(cx,cy,2.4,'#e6edf2')}
    label('0',cx-r-2,61,10,'#99acb8',500,'center');label(String(max),cx+r+2,61,10,'#99acb8',500,'center');
   }
  }
 }catch(ignored){bufferOverlay.hidden=true} // telemetry must never prevent playback
}

const validKey=id=>typeof id==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);
function answer(who,data){
 if(!who||typeof ctx.sendCustomMessage!=='function')return;
 try{ctx.sendCustomMessage(displayChannel,who,data)}catch(ignored){}
}
function prepareBadge(id,who,enabled){
 if(!who||!validKey(id)||!tvBadge)return;
 probeOwner=who;probeId=id;
 const ready=ok=>{
  if(id===probeId&&who===probeOwner)answer(who,{castery:1,probe:id,tvLayer:1,ready:ok,bufferControl:supportsBuffer?1:0});
 };
 if(!enabled||tvBadge.naturalWidth>0){ready(true);return}
 tvBadge.onload=()=>ready(tvBadge.naturalWidth>0);
 tvBadge.onerror=()=>{tvBadge.hidden=true;tvBadge.removeAttribute('src');ready(false)};
 tvBadge.src='badge-80.png';
}
function newMovie(data){
 movieId=data&&data.castery===1&&data.tvLayer===1&&validKey(data.layerId)?data.layerId:'';
 locked=!!movieId&&data.brandLocked===true;
 armed=false;lastReport=waitCount=0;waitingAt=-1;hadPlayback=false;mediaReady=false;nativePeak=-1;resetOverlay();
 if(tvBadge)tvBadge.hidden=true;
}
function showBadge(data,state){
 if(!tvBadge)return;
 if(movieId&&data&&data.layerId===movieId){
  armed=locked||data.brand===true;
  if(armed&&!tvBadge.getAttribute('src'))tvBadge.src='badge-80.png';
 }
 tvBadge.hidden=!armed||video.ended===true||!(state==='PLAYING'||state==='PAUSED'||state==='BUFFERING');
}
function playbackReport(reason){
 if(!movieId||probeId!==movieId||!probeOwner)return;
 const now=Date.now();
 if(reason==='playing'||reason==='loadedmetadata')mediaReady=true;
 if(reason==='tick'&&(!mediaReady||now-lastReport<2000))return;
 let ahead=-1,dropped=-1;
 try{
  const time=video.currentTime,b=video.buffered;
  if(mediaReady&&!video.seeking&&b&&Number.isFinite(time)){
   ahead=0;
   for(let i=0;i<b.length;i++)if(b.start(i)<=time+.03&&time<b.end(i)){
    ahead=Math.max(0,Math.round((b.end(i)-time)*1000));break;
   }
  }
  if(typeof video.getVideoPlaybackQuality==='function')dropped=video.getVideoPlaybackQuality().droppedVideoFrames;
 }catch(ignored){}
 lastTvAhead=ahead;nativePeak=Math.max(nativePeak,ahead);
 if(reason==='waiting'&&hadPlayback&&!video.seeking&&!video.paused){
  waitCount++;waitingAt=ahead;
 }
 if(reason==='playing')hadPlayback=true;
 lastReport=now;
 answer(probeOwner,{castery:1,layerId:movieId,tvStats:1,ahead,nativeAhead:ahead,nativePeak,cacheAhead:0,cacheHits:0,reserveState:'disabled',waitCount,waitingAt,dropped,bufferTarget:configuredFor===movieId?configuredBuffer:-1});
}
for(const ev of ['waiting','playing','error','loadedmetadata','seeked'])video.addEventListener(ev,()=>playbackReport(ev));
video.addEventListener('ended',()=>{if(tvBadge)tvBadge.hidden=true;resetOverlay()});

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
let painted=[];
function acceptFace(i,name,url){
 const actor=settings.actors&&settings.actors[i];
 if(!actor||!name||actor.name!==name||i<0||i>=32||!url)return;
 const old=readyFaces.get(i);
 if(old&&old.name===name&&(old.ready||old.url===url))return;
 const img=new Image(),record={img,name,url,ready:false};
 readyFaces.set(i,record);
 img.onload=()=>{
  if(readyFaces.get(i)!==record||!img.naturalWidth)return;
  record.ready=true;renderPeople(settings);
 };
 img.onerror=()=>{if(readyFaces.get(i)===record)readyFaces.delete(i)};
 img.src=url;
}
function visiblePeople(o){
 return (Array.isArray(o.actors)?o.actors:[]).slice(0,32).map((actor,i)=>({actor,face:readyFaces.get(i)}))
  .filter(x=>x.actor&&x.face&&x.face.ready&&x.face.name===x.actor.name);
}
function renderPeople(o){
 const list=el('people');
 const people=visiblePeople(o);
 const pages=Math.ceil(people.length/10);
 if(castPage>=pages)castPage=0;
 el('heading').textContent=heading+(pages>1?'   ·   '+(castPage+1)+' / '+pages:'');
 const page=people.slice(castPage*10,castPage*10+10);
 // Keep card nodes alive when an earlier credit finishes downloading.
 for(const face of painted)if(!page.some(x=>x.face===face))list.removeChild(face.row);
 painted=page.map(x=>x.face);
 for(const [i,{actor,face}] of page.entries()){
  if(!face.row){
   face.row=document.createElement('article');
   const text=document.createElement('div'),name=document.createElement('b');
   name.textContent=actor.name;face.role=document.createElement('small');
   text.append(name,face.role);face.row.append(face.img,text);
  }
  if(face.role.textContent!==(actor.role||''))face.role.textContent=actor.role||'';
  if(list.children[i]!==face.row)list.insertBefore(face.row,list.children[i]||null);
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
 showBadge(settings,state);playbackReport('tick');renderOverlay(state);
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
// Configure each load, without mutating defaults or forcing a different player.
if(supportsBuffer)manager.setMediaPlaybackInfoHandler((request,defaults)=>{
 configuredBuffer=-1;configuredFor='';
 const media=request.media||{},data=media.customData||{};
 const hls=/mpegurl/i.test(media.contentType||'')||/\.m3u8(?:[?#]|$)/i.test(media.contentId||'');
 if(!hls||data.castery!==1||data.tvLayer!==1||!validKey(data.layerId)||
    data.layerId!==probeId||!bufferChoices.includes(data.tvBufferTarget))return defaults;
 const target=data.tvBufferTarget,resume=Math.min(20,Math.max(5,Math.round(target/6)));
 // Legacy HLS player: require a meaningful amount before resuming.
 // Shaka: request a forward target and hysteresis on rebuffer.
 const config=Object.assign(new cast.framework.PlaybackConfig(),defaults);
 config.autoPauseDuration=Math.max(2,Math.floor(resume/2));
 config.autoResumeDuration=resume;
 config.autoResumeNumberOfSegments=Math.max(2,Math.ceil(resume/4));
 const shaka=defaults.shakaConfig||{};
 // Prioritize future video for long reserve goals. Keep a small amount of
 // already-played media for decoder safety and short seeks; Shaka enforces
 // its own segment-size minimum and actual SourceBuffer quota. This does
 // not change codec, bitrate, quality, selected player or the forward goal.
 const behind=target>=120?5:20;
 config.shakaConfig={...shaka,streaming:{...(shaka.streaming||{}),
  bufferingGoal:target,rebufferingGoal:resume,bufferBehind:behind}};
 configuredBuffer=target;configuredFor=data.layerId;
 return config;
});
manager.setMessageInterceptor(cast.framework.messages.MessageType.LOAD,req=>{
 readyFaces.clear();resetStill();announce("");
 if(typeof cinema!=="undefined")cinema.load();
 const media=req.media||{};source=media.contentId||'';duration=media.duration||0;
 newMovie(media.customData);configure(media.customData);return req;
});
ctx.addCustomMessageListener('urn:x-cast:com.urysoft.castery.display',event=>{
 let o=event.data;if(typeof o==='string')try{o=JSON.parse(o)}catch(e){return}
 if(o&&o.castery===1&&o.bufferOverlay===1){acceptOverlay(o,event.senderId);return;}
 if(o&&o.castery===1&&o.probe){prepareBadge(o.probe,event.senderId,o.brand===true);return;}
 if(o&&o.intro&&typeof cinema!=="undefined"){if(cinema.receive(o,event.senderId)){
   if(o.intro==='state')announce(({es:'Preparando vídeo',ca:'Preparant vídeo',en:'Preparing video'})[String(o.lang||(typeof tvLanguage==='string'?tvLanguage:'en')).slice(0,2)]||'Preparing video');
   if(o.intro==='cancel'||o.intro==='ready')announce("");
  }return;}
 if(o&&o.castery===1&&source&&source===o.faceSource&&Number.isInteger(o.faceIndex)){
  const url=typeof o.jpeg==='string'&&o.jpeg.length<=23336&&/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(o.jpeg)?'data:image/jpeg;base64,'+o.jpeg:
   typeof o.photo==='string'&&o.photo.length<=460&&o.photo.startsWith('https://')?o.photo:'';
  acceptFace(o.faceIndex,o.name,url);return;
 }
 if(o&&source&&source===o.source&&o.castery===1){
  if(o.layerOnly===true){
   if(movieId&&o.layerId===movieId&&event.senderId===probeOwner){
    locked=locked||o.brandLocked===true;settings.brand=locked||o.brand===true;
    showBadge(settings,manager.getPlayerState());
   }
   return;
  }
  if(movieId&&o.layerId!==movieId)return;
  if(movieId&&o.brandLocked===true)locked=true;
  configure(o);
 }
});
for(const evt of ['playing','pause','ended','emptied','seeked','loadedmetadata'])video.addEventListener(evt,()=>setTimeout(refresh,0));
if(typeof cinema!=="undefined"){
 for(const event of ['playing','error','ended'])video.addEventListener(event,cinema.playing);
 video.addEventListener('loadeddata',()=>{if(video.paused)cinema.playing()});
}
// Allow a short control-channel outage without disabling normal idle shutdown.
ctx.start({maxInactivity:30});
announce('');
// Retire only the experimental Castery worker; never register a new one.
// Access can throw on older receivers. Playback already started independently.
try{
 const sw=typeof navigator!=='undefined'&&navigator.serviceWorker;
 if(sw&&typeof sw.getRegistration==='function')sw.getRegistration().then(reg=>{
  if(!reg||typeof reg.scope!=='string'||!reg.scope.endsWith('/apps/castery/receiver/'))return;
  const active=reg.active||reg.waiting||reg.installing;
  if(active&&typeof active.scriptURL==='string'&&/\/apps\/castery\/receiver\/reserve-sw\.js(?:\?|$)/.test(active.scriptURL)&&typeof reg.update==='function')return reg.update();
 }).catch(()=>{});
}catch(ignored){}

setInterval(refresh,350);
