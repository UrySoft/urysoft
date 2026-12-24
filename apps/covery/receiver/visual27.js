'use strict'
window.FX26=(()=>{
 let ac,stream,source,meter,bins,levels,activeTrack,attempt=0,token=0,angle=0,track='',style=0,previousAuto=false,base=-1
 const media=document.querySelector('video')

 let direct=null, peak=.05, bass=.01, kick=0
 const quiet=new Float32Array(80)
 function release(){
  if(!direct&&source)try{source.disconnect()}catch(e){}
  if(stream)stream.getTracks().forEach(x=>x.stop())
  if(!direct)source=meter=null
  stream=activeTrack=null
  peak=.05;bass=.01;kick=0
 }
 function stop(){
  token++;release();track='';previousAuto=false
  if(ac&&!direct){try{ac.close().catch(()=>{})}catch(e){}ac=null}
  document.getElementById('tv').className='glass22'
 }
 function analyse(){
  meter=ac.createAnalyser();meter.fftSize=2048;meter.smoothingTimeConstant=.12
  meter.minDecibels=-85;meter.maxDecibels=0
  bins=new Float32Array(meter.frequencyBinCount);levels=new Float32Array(80)
  source.connect(meter)
 }
 function spectrum(){
  meter.getFloatFrequencyData(bins)
  let top=0,low=0
  const hz=ac.sampleRate/meter.fftSize
  for(let i=0;i<80;i++){
   const a=Math.max(1,Math.floor(42*Math.pow(360,i/80)/hz)),b=Math.min(bins.length,Math.max(a+1,Math.ceil(42*Math.pow(360,(i+1)/80)/hz)))
   let db=-85
   for(let j=a;j<b;j++)db=Math.max(db,bins[j])
   const v=db<-75?0:Math.pow(10,db/20)
   levels[i]=v;top=Math.max(top,v)
   if(i<18)low=Math.max(low,v)
  }
  peak=Math.max(.015,peak*.982,top)
  kick=Math.max(kick*.54,Math.min(1,2.4*Math.max(0,low-bass)/peak))
  bass+=.18*(low-bass)
  for(let i=0;i<80;i++)levels[i]=Math.pow(levels[i]/peak,.55)
  levels.pulse=top?kick:0
  return levels
 }
 function sample(now){
  try{
   if(!media||!window.AudioContext)return null
   if(activeTrack&&activeTrack.readyState==='ended'){release();attempt=0}
   if(!ac)ac=new AudioContext()
   if(ac.state!=='running'){
    if(now>=attempt){attempt=now+1000;ac.resume().then(()=>attempt=0).catch(()=>{})}
    return null
   }
   if(!meter&&now>=attempt){
    attempt=now+1000
    if(media.captureStream)try{
     stream=media.captureStream()
     activeTrack=stream.getAudioTracks()[0]
     if(activeTrack&&!activeTrack.muted){source=ac.createMediaStreamSource(stream);analyse()}
     else release()
    }catch(e){release()}
    // Only attach a direct graph when the player already enforces CORS.
    if(!meter&&media.crossOrigin!=null&&media.readyState>=2&&!media.mediaKeys){
     source=direct=ac.createMediaElementSource(media)
     direct.connect(ac.destination);analyse()
    }
   }
   if(activeTrack&&activeTrack.muted){release();attempt=now+500;return null}
   if(!meter)return null
   return spectrum()
  }catch(e){attempt=now+3000;release();return null}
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
  let last=0,reactive=null,signalSeen=false,heard=-Infinity
  function draw(now){
   if(mine!==token||!canvas.isConnected)return
   if(!last||now-last>=40){
    let signal=status==='play'?sample(now):null
    if(signal&&signal.some(x=>x>0)){signalSeen=true;heard=now}
    if(now-heard>2500)signalSeen=false
    if(!signalSeen)signal=null
    if(reactive!==!!signal){
     reactive=!!signal
     badge.textContent=status!=='play'?'':reactive?'♫':m.lang==='es'?'Sin señal de audio':m.lang==='ca'?'Sense senyal d’àudio':'No audio signal'
    }
    const intensity=[0,1,2].includes(cfg.strength)?cfg.strength:1
    const energy=signal?signal.reduce((x,y)=>x+y,0)/signal.length:0
    angle+=Math.min(.1,(now-last)/1000)*(4*energy+1.4*(signal&&signal.pulse||0))*[.72,1,1.35][intensity]
    last=now
    coveryPaint(canvas,style,angle,false,full,signal||quiet,intensity)
   }
   if(status==='play')requestAnimationFrame(draw)
  }
  draw(performance.now())
 }
 return {display,stop}
})()

