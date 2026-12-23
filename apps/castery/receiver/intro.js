'use strict';
// Castery presentation v2, compatible with v1. A LOAD always has priority over late status messages.
const cinema=(()=>{
 const get=id=>document.getElementById(id),root=get('cinema'),art=get('scene-art');
 const clamp=x=>Math.max(0,Math.min(1,Number(x)||0));
 let job='',owner='',seq=0,timer,loading=false,finished=[];
 let serial=-1,modern=false;
 const set=(id,value)=>{
  const el=get(id),text=typeof value==='string'?value.slice(0,600):'';
  if(el.textContent!==text)el.textContent=text;
 };
 function deck(o,provider,waiting){
  if(!get('deck')){root.className='';return}
  const next=o.layout===2&&Number.isInteger(o.mode)&&o.mode>=0&&o.mode<=2&&Number.isSafeInteger(o.serial);
  modern=next;
  get('deck').hidden=!next;
  if(!next){root.className='';return}
  root.className='feature page'+o.mode;
  const changed=serial!==o.serial;
  if(changed){
   serial=o.serial;
   const picture=get('portrait');picture.hidden=true;picture.onload=null;picture.removeAttribute('src');
   get('deck-panel').className=serial%2?'odd':'even';
  }
  set('movie-name',o.title);set('movie-spec',o.details);
  const title=get('movie-name');
  title.style.fontSize=o.mode===2?'':title.textContent.length>40?'3.34vw':'';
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
  serial=-1;modern=false;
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
  if(job)finished=[job,...finished.slice(0,9)];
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
  if(o.intro==='art'){
   if(!Number.isInteger(o.slot)||o.slot<0||o.slot>4||typeof o.jpeg!=='string'||
      o.jpeg.length>23336||!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(o.jpeg))return false;
   if(o.slot===4&&(!modern||o.serial!==serial||root.className!=='feature page2'))return false;
   const img=o.slot===4?get('portrait'):o.slot===0?art:get('star-img'+(o.slot-1));
   img.onload=()=>{
    if(job!==o.id||o.slot===4&&o.serial!==serial)return;
    if(img===art)art.className=img.naturalWidth<img.naturalHeight?'poster':'';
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
