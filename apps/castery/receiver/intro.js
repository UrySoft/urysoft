'use strict';
// Castery presentation v1. A LOAD always has priority over late status messages.
const cinema=(()=>{
 const get=id=>document.getElementById(id),root=get('cinema'),art=get('scene-art');
 const clamp=x=>Math.max(0,Math.min(1,Number(x)||0));
 let job='',owner='',seq=0,timer,loading=false,finished=[];
 function clear(){
  for(const image of [art,get('star-img0'),get('star-img1'),get('star-img2')]){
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
  retire();loading=false;root.className='off';
  timer=setTimeout(()=>{if(!job)clear()},500);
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
   if(!Number.isInteger(o.slot)||o.slot<0||o.slot>3||typeof o.jpeg!=='string'||
      o.jpeg.length>23336||!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(o.jpeg))return false;
   const img=o.slot===0?art:get('star-img'+(o.slot-1));
   img.onload=()=>{
    if(job!==o.id)return;
    if(img===art)art.className=img.naturalWidth<img.naturalHeight?'poster':'';
    img.hidden=false;
   };
   img.src='data:image/jpeg;base64,'+o.jpeg;
   return true;
  }
  if(o.intro!=='state')return false;
  clearTimeout(timer);timer=setTimeout(hide,25000);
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
  root.className='';return true;
 }
 return {receive,load,playing,hide};
})();
