'use strict'
// Shared renderer for the registered receiver and Covery's full-screen view.
const Glass22=(()=>{
 const clean=s=>String(s==null?'':s).replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]))
 const wave='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.8" aria-hidden="true"><path d="M2 10v3 M6 6v11 M10 3v18 M14 8v7 M18 5v13 M22 10v3"/></svg>'
 const clock=v=>{
  v=Math.max(0,Math.floor(v))
  const pad=x=>('0'+x).slice(-2),m=Math.floor(v/60)%60
  return (v>=3600?Math.floor(v/3600)+':'+pad(m):m)+':'+pad(v%60)
 }
 function times(p,d){
  d=Number.isFinite(+d)&&d>0?Math.floor(d):0
  p=Number.isFinite(+p)?Math.max(0,Math.floor(p)):0
  if(d)p=Math.min(d,p)
  return [clock(p),d?clock(d-p):'–:––',d?clock(d):'–:––']
 }
 function vinyl(){return '<div class="vinyl22"><div class="record22"><i>'+wave+'</i></div></div>'}
 function photo(src){
  return typeof src==='string'&&/^https:\/\/[^/?#@\s]+\/[^"<>]*$/i.test(src)?'<img referrerpolicy="no-referrer" alt="" src="'+clean(src)+'">':''
 }
 function backup(image){
  let urls=[]
  try{urls=JSON.parse(image.dataset.others||'[]')}catch(e){}
  if(!image.dataset.triedSize&&/^https:\/\/cdn-images\.dzcdn\.net\/images\/(artist|cover)\//.test(image.src)&&image.src.includes('/500x500-')){
   image.dataset.triedSize=1;urls.push(image.src.replace('/500x500-','/250x250-'))
  }
  const next=urls.shift()
  if(!next||!photo(next)||next===image.src){image.remove();return}
  image.dataset.others=JSON.stringify(urls);image.src=next
 }
 function picture(src,other=[]){return vinyl()+photo(src).replace('<img ','<img data-others="'+clean(JSON.stringify(other.filter(Boolean)))+'" ')}
 function draw(root,t,state){
  const words=(es,ca,en)=>t.lang==='es'?es:t.lang==='ca'?ca:en
  const playing=words('Reproduciendo','En reproducció','Now playing')
  const s=state==='buffer'?words('Cargando','Carregant','Loading'):state==='fail'?words('Sin audio','Sense àudio','Unavailable'):state==='play'?playing:words('En pausa','En pausa','Paused')
  const up=Array.isArray(t.next)?t.next.slice(0,3):[]
  const credit=(name,img,label,round)=>'<div class="gtCredit"><div class="gtMini'+(round?' gtRound':'')+'">'+picture(img)+'</div><div><span>'+clean(label)+'</span><b>'+clean(name)+'</b></div></div>'
  const orig=t.guess?words('Posible artista','Possible artista','Possible artist'):words('Artista original','Artista original','Original artist')
  const queueTitle=words('A continuación','A continuació','Up next')
  const next=up.map((v,i)=>'<div class="gtItem"><span>0'+(i+1)+'</span><div><b>'+clean(v.title)+'</b><small>'+clean(v.user)+'</small></div></div>').join('')
  const pos=t.count>1?[t.position,t.count].join(' / '):''
  root.innerHTML='<div class="gtInner"><div class="gtTop"><div class="gtLogo">'+wave+'<div><strong>Covery</strong><small>by <b>UrySoft</b></small></div><i>Tribute and<br>Cover Bands</i></div><div class="gtState"><i></i>'+clean(s)+'</div></div>'+
   '<div class="gtBody"><div class="gtArt">'+picture(t.art,[t.freshArt,t.replica,t.artAlt])+'</div><div class="gtInfo"><div class="gtLabel">'+clean([t.list,t.style,t.date].filter(Boolean).join('   ·   ')||playing)+'</div><div class="gtTitle">'+clean(t.title||'Covery')+'</div><div class="gtUser">'+clean(t.user)+'</div>'+
   (t.venue?'<div class="gtVenue">'+clean(t.venue)+'</div>':'')+
   '<div class="gtRefs">'+(t.original?credit(t.original,t.artistPic,orig,true):'')+(t.album?credit(t.album,t.albumPic,words('Álbum de referencia','Àlbum de referència','Reference album'),false):'')+'</div></div></div>'+
   '<div class="gtMeter"><span>0:00</span><div class="gtRail"><div></div></div><b class="gtLeft">'+words('Quedan','Queden','Left')+' <span>–:––</span></b><small>'+words('Duración','Durada','Duration')+' <span>–:––</span></small></div>'+
   '<div class="gtUpcoming"><div><div class="gtLabel">'+(next?queueTitle:clean(t.source||'Covery'))+'</div><small>'+clean(pos||t.source||'')+'</small></div>'+(next||'<div class="gtItem"><small>'+clean(t.count?words('Fin de la cola','Fi de la cua','End of queue'):'')+'</small></div>')+'</div></div>'
  root.querySelectorAll('img').forEach(im=>{im.onerror=()=>backup(im);if(im.complete&&!im.naturalWidth)backup(im)})
 }
 function progress(root,p,d){
  const rail=root.querySelector('.gtRail')
  if(!rail)return
  p=Math.max(0,+p||0);d=Math.max(0,+d||0)
  rail.firstChild.style.width=(d?Math.min(100,p/d*100):0)+'%'
  const values=times(p,d)
  rail.previousSibling.textContent=values[0]
  rail.nextSibling.firstElementChild.textContent=values[1]
  rail.nextSibling.nextSibling.firstElementChild.textContent=values[2]
 }
 return {draw,progress,vinyl,photo,wave,times,backup}
})()
