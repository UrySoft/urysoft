'use strict';
// Castery presentation v2, compatible with v1. A LOAD always has priority over late status messages.
const cinema=(()=>{
 const get=id=>document.getElementById(id),root=get('cinema'),art=get('scene-art');
 const portraits=new Map();
 function reveal(){root.className=root.className.replace(' waiting-face','')}

 const clamp=x=>Math.max(0,Math.min(1,Number(x)||0));
 let job='',owner='',seq=0,timer,loading=false,finished=[];
 let serial=-1,modern=false,groupKey='',faces=[],piece=null,remote='',full=false,rev=0,largePortrait=null;
 const remoteImage=url=>typeof url==='string'&&url.length<=440&&/^https:\/\/(?:image\.tmdb\.org|images\.metahub\.space|m\.media-amazon\.com|static\.tvmaze\.com|images?\.cinemeta\.strem\.io|images\.strem\.io)\/[^?#\\]+$/.test(url);
 function portraitHD(url){
  if(!remoteImage(url))return '';
  return url.replace(/^https:\/\/image\.tmdb\.org\/t\/p\/(?:w[0-9]+|h[0-9]+|original)\/([A-Za-z0-9_-]+[.](?:jpg|jpeg|png))$/,'https://image.tmdb.org/t/p/h632/$1');
 }
 function cancelPortrait(){
  if(largePortrait&&largePortrait.image){largePortrait.image.onload=null;largePortrait.image.onerror=null;largePortrait.image.removeAttribute('src')}
  largePortrait=null;
 }
 // Only the current actor's large card is upgraded. Keep thumbnails visible
 // immediately, and ignore abandoned requests at LOAD / actor change.
 function upgradePortrait(o,pic){
  const supplied=remoteImage(o.actorPhotoHD)?o.actorPhotoHD:portraitHD(o.actorPhoto);
  if(!supplied||largePortrait&&largePortrait.url===supplied&&largePortrait.serial===o.serial)return;
  cancelPortrait();
  const image=new Image(),request={image,url:supplied,serial:o.serial,applied:false};
  largePortrait=request;
  image.onload=()=>{
   if(largePortrait!==request||job!==o.id||serial!==o.serial||loading)return;
   if(image.naturalWidth<1||image.naturalHeight<1||image.naturalWidth>8192||image.naturalHeight>8192)return;
   if(!pic.hidden&&pic.naturalWidth>image.naturalWidth&&pic.naturalHeight>=image.naturalHeight)return;
   request.applied=true;
   pic.onload=()=>{if(largePortrait===request&&job===o.id&&serial===o.serial&&!loading){pic.hidden=false;reveal();portraits.set(o.actor,pic.src)}};
   pic.src=supplied;
  };
  image.onerror=()=>{if(largePortrait===request)request.applied=false};
  image.src=supplied;
 }
 function upgrade(url,external,version){
  const active=job;
  const image=new Image();
  image.onload=()=>{
   if(!job||job!==active||external&&remote!==url||!external&&(full||version!==rev))return;
   if(image.naturalWidth<1||image.naturalHeight<1||image.naturalWidth>8192||image.naturalHeight>8192)return;
   if(!art.hidden&&image.naturalWidth<art.naturalWidth&&image.naturalHeight<=art.naturalHeight)return;
   if(external)full=true;
   art.onload=null;art.src=url;art.hidden=false;
   art.className=image.naturalWidth<image.naturalHeight?'poster':'';
  };
  image.src=url;
 }
 function detail(o){
  if(!Number.isSafeInteger(o.revision)||!Number.isInteger(o.offset)||!Number.isInteger(o.size)||
    o.size<4||o.size>480000||o.size%4||typeof o.part!=='string'||o.part.length>16000||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(o.part))return false;
  if(o.offset===0&&o.revision>rev){
   rev=o.revision;piece={data:'',size:o.size};
  }
  if(!piece||o.revision!==rev||piece.size!==o.size||piece.data.length!==o.offset||o.offset+o.part.length>o.size)return false;
  piece.data+=o.part;
  if(piece.data.length===o.size){
   const data=piece.data;piece=null;
   if(!data.startsWith('/9j/')||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))return false;
   if(!full)upgrade('data:image/jpeg;base64,'+data,false,rev);
  }
  return true;
 }
 function lineup(o){
  const target=get('lineup');if(!target)return;
  const group=Array.isArray(o.group)?o.group.slice(0,8):[];
  const signature=JSON.stringify([o.serial,group.map(p=>p&&p.name)]);
  if(signature===groupKey){
   group.forEach((p,i)=>{
    const img=faces[i];
    if(!img||!p)return;
    const role=String(p.role||'').slice(0,58);
    if(img.caption.textContent!==role)img.caption.textContent=role;
    if(img.hidden&&remoteImage(p.photo)&&img.src!==p.photo&&!String(img.src||'').startsWith('data:'))img.src=p.photo;
   });
   return;
  }
  groupKey=signature;target.textContent='';faces=[];
  for(const person of group){
   const card=document.createElement('div'),image=new Image(),initial=document.createElement('i');
   const name=document.createElement('b'),role=document.createElement('small'),copy=document.createElement('div');
   card.className='member';name.textContent=String(person&&person.name||'').slice(0,54);
   role.textContent=String(person&&person.role||'').slice(0,58);
   initial.textContent=name.textContent.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('');
   image.caption=role;
   if(card.style){card.style.gridColumn=String(faces.length%4+1);card.style.gridRow=String(1+Math.floor(faces.length/4))}
   card.hidden=true;image.hidden=true;image.onload=()=>{if(groupKey===signature&&job===o.id){
    portraits.set(name.textContent,image.src);card.hidden=false;image.hidden=false;initial.hidden=true;
    if(serial===o.serial)reveal();
   }};
   if(portraits.has(name.textContent))image.src=portraits.get(name.textContent);
   else if(person&&remoteImage(person.photo))image.src=person.photo;
   faces.push(image);copy.append(name,role);card.append(image,initial,copy);target.appendChild(card);
  }
 }
 const set=(id,value)=>{
  const el=get(id),text=typeof value==='string'?value.slice(0,600):'';
  if(el.textContent!==text)el.textContent=text;
 };
 function deck(o,provider,waiting){
  if(!get('deck')){root.className='';return}
  const next=o.layout===2&&Number.isInteger(o.mode)&&o.mode>=0&&o.mode<=3&&Number.isSafeInteger(o.serial);
  modern=next;
  get('deck').hidden=!next;
  if(!next){root.className='';return}
  root.className='feature page'+o.mode;
  if(o.mode===3)lineup(o);
  if(remoteImage(o.backdrop)&&remote!==o.backdrop){remote=o.backdrop;upgrade(remote,true,0)}
  const changed=serial!==o.serial;
  if(changed){
   cancelPortrait();serial=o.serial;
   const picture=get('portrait');picture.hidden=true;picture.onload=null;picture.removeAttribute('src');
   get('deck-panel').className=serial%2?'odd':'even';
  }
  if(o.mode===3&&!faces.some(img=>!img.hidden))root.className+=' waiting-face';
  if(o.mode===2){
   const pic=get('portrait');
   if(pic.hidden){
    root.className+=' waiting-face';
    const url=portraits.get(o.actor)||(remoteImage(o.actorPhoto)?o.actorPhoto:'');
    if(url&&(changed||!pic.src)){
     pic.onload=()=>{if(job===o.id&&serial===o.serial&&!loading){pic.hidden=false;reveal()}};
     pic.src=url;
    }
   }
   upgradePortrait(o,pic);
  }
  if(changed||o.dates)set('actor-dates',o.dates);
  set('movie-name',o.title);set('movie-spec',o.details);
  const title=get('movie-name');
  title.style.fontSize=o.mode>=2?'':title.textContent.length>40?'3.34vw':'';
  set('deck-tag',o.tag);set('story-page',o.mode===2?o.bio:o.story);
  set('actor-name',o.actor);set('actor-role',o.role);set('actor-credits',o.credits);
  get('actor-name').style.fontSize=get('actor-name').textContent.length>23?'2.95vw':'';
  const step=Number.isInteger(o.step)&&o.step>=0&&o.step<=3?o.step:0;
  for(let i=0;i<4;i++){
   get('step'+i).className=i<step?'done':i===step?'live':'';
   set('step-text'+i,Array.isArray(o.steps)?o.steps[i]:'');
  }
  get('deck-progress').style.setProperty('--row',String(step));
  set('load-text',o.phase);set('load-count',o.amount);
  const bar=get('load-bar');
  bar.className=waiting?'wait':'';
  bar.style.width=waiting?'26%':(100*clamp(o.progress))+'%';
  const icon=get('deck-origin');if(icon.getAttribute('src')!==provider+'.svg')icon.src=provider+'.svg';
  for(const key of ['source','speed','label','factor'])set('deck-'+key,o[key]);
  const page=get('story-page');
  if(changed||page.scrollWidth>page.clientWidth){
   page.style.fontSize='';
   if(page.clientWidth&&page.scrollWidth>page.clientWidth)
    page.style.fontSize=(1.82*page.clientWidth/page.scrollWidth)+'vw';
  }
 }
 function clear(){
  cancelPortrait();portraits.clear();serial=-1;modern=false;groupKey='';faces=[];piece=null;remote='';full=false;rev=0;
  if(get('lineup'))get('lineup').textContent='';
  if(get('deck')){
   get('deck').hidden=true;
  for(const key of ['movie-name','movie-spec','deck-tag','story-page','actor-name','actor-role','actor-credits'])set(key,'');
  }
  for(const image of [art,get('portrait'),get('star-img0'),get('star-img1'),get('star-img2')]){
   if(!image)continue;
   image.onload=null;image.hidden=true;image.removeAttribute('src');
  }
  for(const key of ['title','details','story','phase','amount','source','label','speed','factor'])
   get('cine-'+key).textContent='';
  for(let i=0;i<3;i++){get('star'+i).hidden=true;get('star-name'+i).textContent=''}
 }
 function retire(){
  cancelPortrait();if(job)finished=[job,...finished.slice(0,9)];
  job='';owner='';seq=0;clearTimeout(timer);
 }
 function hide(){
  retire();loading=false;
  root.className=modern?'off feature '+(root.className.split(' ').find(x=>/^page[0-2]$/.test(x))||'page0'):'off';
  timer=setTimeout(()=>{if(!job){clear();root.className='off'}},500);
 }
 function load(){
  retire();loading=true;
  timer=setTimeout(hide,20000);
 }
 function playing(){if(loading)hide()}
 function receive(o,sender){
  if(!sender||!o||o.castery!==1||typeof o.id!=='string'||!/^[a-f0-9-]{36}$/.test(o.id)||
     !Number.isSafeInteger(o.seq)||o.seq<1||finished.includes(o.id)||loading)return false;
  if(job!==o.id){
   if(o.intro!=='state'||(owner&&owner!==sender))return false;
   retire();clear();owner=sender;job=o.id;
  }
  if(sender!==owner||o.seq<=seq)return false;
  seq=o.seq;
  if(o.intro==='cancel'){hide();return true}
  if(o.intro==='ready'){load();return true}
  if(o.intro==='detail')return detail(o);
  if(o.intro==='art'){
   if(!Number.isInteger(o.slot)||o.slot<0||o.slot>12||typeof o.jpeg!=='string'||
      o.jpeg.length>23336||!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(o.jpeg))return false;
   if(o.slot===0&&full)return true;
   if(o.slot>=5){
    if(o.serial!==serial||!root.className.startsWith('feature page3')||!faces[o.slot-5])return false;
    const tile=faces[o.slot-5],src='data:image/jpeg;base64,'+o.jpeg;
    if(tile.hidden&&tile.src!==src)tile.src=src;return true;
   }
   if(o.slot===4&&(!modern||o.serial!==serial||!root.className.startsWith('feature page2')))return false;
   if(o.slot===4&&largePortrait&&largePortrait.applied)return true;
   const img=o.slot===4?get('portrait'):o.slot===0?art:get('star-img'+(o.slot-1));
   img.onload=()=>{
    if(job!==o.id||o.slot===4&&o.serial!==serial)return;
    if(img===art)art.className=img.naturalWidth<img.naturalHeight?'poster':'';
    if(o.slot===4){if(loading)return;reveal();portraits.set(get('actor-name').textContent,img.src)}
    img.hidden=false;
   };
   img.src='data:image/jpeg;base64,'+o.jpeg;
   return true;
  }
  if(o.intro!=='state')return false;
  clearTimeout(timer);
  // Keep the job and sequence across transient loss. Cancel and LOAD still retire it immediately.
  if(o.layout===2){
   timer=setTimeout(()=>{
    root.className='feature recover';
    timer=setTimeout(hide,53000);
   },12000);
  }else timer=setTimeout(hide,25000);
  for(const key of ['title','details','story','phase','amount','source','label','speed','factor']){
   const value=typeof o[key]==='string'?o[key].slice(0,500):'';
   const node=get('cine-'+key);if(node.textContent!==value)node.textContent=value;
  }
  get('cine-title').style.fontSize=get('cine-title').textContent.length>42?'3.15vw':'';
  for(let i=0;i<3;i++){
   const name=Array.isArray(o.names)&&typeof o.names[i]==='string'?o.names[i].slice(0,44):'';
   get('star'+i).hidden=!name;
   if(get('star-name'+i).textContent!==name)get('star-name'+i).textContent=name;
  }
  const provider=['drive','dropbox'].includes(o.provider)?o.provider:'local';
  const origin=get('origin');if(origin.getAttribute('src')!==provider+'.svg')origin.src=provider+'.svg';
  const bar=get('reserve'),waiting=!Number.isFinite(o.progress)||o.progress<0;
  bar.className=waiting?'wait':'';bar.style.width=waiting?'26%':(100*clamp(o.progress))+'%';
  for(const key of ['read','build']){
   get('needle-'+key).style.transform='rotate('+180*clamp(o[key])+'deg)';
   get('arc-'+key).style.strokeDashoffset=258*(1-clamp(o[key]));
  }
  deck(o,provider,waiting);return true;
 }
 return {receive,load,playing,hide};
})();
