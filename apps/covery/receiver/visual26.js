'use strict'
window.FX26=(()=>{
 let ac,stream,source,meter,bins,levels,activeTrack,attempt=0,token=0,angle=0,track='',style=0,previousAuto=false,base=-1
 const media=document.querySelector('video')
 function release(){
  if(source)try{source.disconnect()}catch(e){}
  if(stream)stream.getTracks().forEach(x=>x.stop())
  source=meter=stream=activeTrack=null
 }
 function stop(){
  token++;release();track='';previousAuto=false
  if(ac){try{ac.close().catch(()=>{})}catch(e){}ac=null}
  document.getElementById('tv').className='glass22'
 }
 // Analyze a local, read-only media copy. Never route the Cast player through the analyser.
 function sample(now){
  try{
   if(!media||!media.captureStream||!window.AudioContext)return null
   if(activeTrack&&activeTrack.readyState==='ended')release()
   if(!meter&&now>=attempt){
    attempt=now+4000
    if(!stream)stream=media.captureStream()
    activeTrack=stream.getAudioTracks()[0]
    if(!activeTrack)return null
    if(!ac)ac=new AudioContext()
    if(ac.state==='suspended')ac.resume().catch(()=>{})
    source=ac.createMediaStreamSource(stream)
    meter=ac.createAnalyser();meter.fftSize=1024;meter.smoothingTimeConstant=.72
    source.connect(meter);bins=new Uint8Array(meter.frequencyBinCount);levels=new Float32Array(80)
   }
   if(!meter||activeTrack.muted||ac.state!=='running')return null
   meter.getByteFrequencyData(bins)
   for(let i=0;i<80;i++){
    let a=Math.floor(Math.pow(400,i/80)),b=Math.ceil(Math.pow(400,(i+1)/80)),v=0
    for(let j=a;j<b;j++)v=Math.max(v,bins[j])
    levels[i]=v/255
   }
   return levels
  }catch(e){attempt=now+8000;release();return null}
 }
 function tint(root,canvas){
  const pic=root.querySelector('.gtArt img')
  if(!pic)return
  function read(){
   try{
    const c=document.createElement('canvas');c.width=c.height=6
    const g=c.getContext('2d');g.drawImage(pic,0,0,6,6)
    const d=g.getImageData(0,0,6,6).data
    let best=0,hue=0
    for(let i=0;i<d.length;i+=4){
     const r=d[i],v=d[i+1],b=d[i+2],x=Math.max(r,v,b)-Math.min(r,v,b)
     if(x>best){best=x;hue=Math.atan2(1.732*(v-b),2*r-v-b)*180/Math.PI}
    }
    if(best>16)canvas.style.filter='hue-rotate('+(hue-226)+'deg)'
   }catch(e){}
  }
  if(pic.complete)read();else pic.addEventListener('load',read,{once:true})
 }
 function display(root,m,status){
  if(!m.visual26){stop();return}
  const cfg=m.visual26,mode=[0,1,2].includes(cfg.mode)?cfg.mode:1,full=mode===2
  const selected=Number.isInteger(cfg.style)&&cfg.style>=0&&cfg.style<20?cfg.style:0
  if(!cfg.auto||!previousAuto||base!==selected)style=selected
  else if(track!==m.id)style=(style+1)%20
  if(track!==m.id){release();attempt=0;angle=0}
  track=m.id;base=selected;previousAuto=!!cfg.auto
  const mine=++token
  root.className='glass22 fx26'
  root.querySelector('.gtLogo i').insertAdjacentHTML('afterend',window.brand26)
  if(!mode){release();return}
  const orbit=style===3&&!full
  root.classList.add(full?'full':'integrated')
  const canvas=document.createElement('canvas'),bar=root.querySelector('.gtMeter')
  canvas.className='viz'
  if(orbit){root.classList.add('orbit');root.querySelector('.gtArt').appendChild(canvas)}
  else bar.parentNode.insertBefore(canvas,bar)
  if(full){
   const line=document.createElement('div'),b=document.createElement('strong')
   line.className='track';b.textContent=m.title||'Covery';line.appendChild(b)
   line.appendChild(document.createTextNode('  ·  '+(m.user||'')))
   bar.parentNode.insertBefore(line,bar)
  }
  if(cfg.tint)tint(root,canvas)
  const badge=document.createElement('small');root.querySelector('.gtState').appendChild(badge)
  let last=0,reactive=null,signalSeen=false
  function draw(now){
   if(mine!==token||!canvas.isConnected)return
   if(!last||now-last>=40){
    let signal=status==='play'?sample(now):null
    if(signal&&signal.some(x=>x>0))signalSeen=true
    if(!signalSeen)signal=null
    if(reactive!==!!signal){
     reactive=!!signal
     badge.textContent=status!=='play'?'':reactive?'':m.lang==='es'?'Ambiental':m.lang==='ca'?'Ambient':'Ambient'
    }
    const intensity=[0,1,2].includes(cfg.strength)?cfg.strength:1
    const energy=signal?signal.reduce((x,y)=>x+y,0)/signal.length:.38
    angle+=Math.min(.1,(now-last)/1000)*(.36+1.7*energy)*[.72,1,1.35][intensity]
    last=now
    coveryPaint(canvas,style,angle,false,full,signal,intensity)
   }
   if(status==='play')requestAnimationFrame(draw)
  }
  draw(performance.now())
 }
 return {display,stop}
})()
