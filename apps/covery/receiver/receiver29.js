'use strict'
;(()=>{
 const el=document.getElementById('tv')
 let last='',update=null
 function wait(){
  if(last==='idle')return
  if(window.FX26)FX26.stop()
  el.innerHTML='<div id="wait"><div>'+Glass22.wave+'Covery</div><b>by UrySoft</b><small>Tribute and Cover Bands</small></div>'
  last='idle';update=null
 }
 wait()
 if(!window.cast||!cast.framework)return
 const ctx=cast.framework.CastReceiverContext.getInstance()
 const player=ctx.getPlayerManager()
 function sync(){
  const item=player.getMediaInformation()
  if(!item||!item.customData||!item.customData.id){wait();return}
  const current=item.customData
  if(update&&current.id!==update.id)update=null
  const m=update||current,s=player.getPlayerState()
  const status=s==='PLAYING'?'play':s==='BUFFERING'||s==='LOADING'?'buffer':'pause'
  const stamp=JSON.stringify([m,status])
  if(stamp!==last){
   document.documentElement.lang=['es','en','ca'].includes(m.lang)?m.lang:'en'
   Glass22.draw(el,m,status);last=stamp
   try{if(window.FX26)FX26.display(el,m,status)}catch(e){el.className='glass22';Glass22.draw(el,m,status)}
  }
  const pos=player.getCurrentTimeSec(),duration=player.getDurationSec()
  Glass22.progress(el,Number.isFinite(pos)?pos:0,Number.isFinite(duration)&&duration>0?duration:m.duration)
 }
 ctx.addCustomMessageListener('urn:x-cast:com.urysoft.covery.now',evt=>{
  try{
   const msg=typeof evt.data==='string'?JSON.parse(evt.data):evt.data
   if(msg&&msg.bands27){
    if(player.getPlayerState()==='PLAYING')FX26.receive(msg,player.getCurrentTimeSec())
    return
   }
   const item=player.getMediaInformation()
   if(!item||!item.customData||!msg||msg.id!==item.customData.id||!Array.isArray(msg.next)||msg.next.length>3)return
   update=msg;sync()
  }catch(ignored){}
 })
 ctx.start()
 setInterval(sync,500)
})()

