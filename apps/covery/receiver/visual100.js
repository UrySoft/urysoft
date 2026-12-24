'use strict'
window.FX26=(()=>{
 let ac,stream,source,meter,bins,levels,activeTrack,attempt=0,token=0,angle=0,track='',style=0,previousAuto=false,base=-1
 let media=document.querySelector('video'),sink=null,emptySince=0,preferDirect=false

 let direct=null, peak=.05, bass=.01, kick=0
 const quiet=new Float32Array(80)
 function release(){
  if(!direct&&source)try{source.disconnect()}catch(e){}
  if(stream)stream.getTracks().forEach(x=>x.stop())
  if(!direct){
   if(sink)try{sink.disconnect()}catch(e){}
   sink=source=meter=null;emptySince=0
  }
  stream=activeTrack=null
  peak=.05;bass=.01;kick=0
 }
 function stop(){
  mobile=null;token++;release();track='';previousAuto=false
  if(ac&&!direct){try{ac.close().catch(()=>{})}catch(e){}ac=null}
  document.getElementById('tv').className='glass22'
 }
 function analyse(){
  meter=ac.createAnalyser();meter.fftSize=2048;meter.smoothingTimeConstant=.12
  meter.minDecibels=-85;meter.maxDecibels=0
  bins=new Float32Array(meter.frequencyBinCount);levels=new Float32Array(80)
  source.connect(meter)
  if(ac.createGain){
   sink=ac.createGain();sink.gain.value=0;meter.connect(sink);sink.connect(ac.destination)
  }
 }
 function spectrum(){
  if(meter.getFloatFrequencyData)meter.getFloatFrequencyData(bins)
  else{
   const bytes=new Uint8Array(bins.length);meter.getByteFrequencyData(bytes)
   for(let i=0;i<bins.length;i++)bins[i]=-85+bytes[i]/3
  }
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
   if(!direct){
    const playing=Array.from(document.querySelectorAll('video,audio')).find(v=>!v.paused&&v.readyState>=2)
    if(playing&&playing!==media){release();media=playing;attempt=0;preferDirect=false}
   }
   if(!media||!window.AudioContext)return null
   if(activeTrack&&activeTrack.readyState==='ended'){release();attempt=0}
   if(!ac)ac=new AudioContext()
   if(ac.state!=='running'){
    if(now>=attempt){attempt=now+1000;ac.resume().then(()=>attempt=0).catch(()=>{})}
    return null
   }
   if(!meter&&now>=attempt){
    attempt=now+12000
    const eligible=media.crossOrigin!=null&&media.readyState>=2&&!media.mediaKeys
    if(media.captureStream&&!(preferDirect&&eligible))try{
     stream=media.captureStream()
     activeTrack=stream.getAudioTracks()[0]
     if(activeTrack&&!activeTrack.muted){source=ac.createMediaStreamSource(stream);analyse()}
     else release()
    }catch(e){release()}
    // Only attach a direct graph when the player already enforces CORS.
    if(!meter&&eligible){
     preferDirect=false
     source=direct=ac.createMediaElementSource(media)
     direct.connect(ac.destination);analyse()
    }
   }
   if(activeTrack&&activeTrack.muted){release();attempt=now+8000;return null}
   if(!meter)return null
   const data=spectrum()
   if(data.some(x=>x>0))emptySince=0
   else if(!emptySince)emptySince=now
   else if(!direct&&now-emptySince>4000){release();preferDirect=true;attempt=now+100}
   return data
  }catch(e){attempt=now+3000;release();return null}
 }
 function extract(img){
 let cv=document.createElement('canvas'),ctx=cv.getContext('2d');cv.width=cv.height=64;ctx.drawImage(img,0,0,64,64)
 let a=ctx.getImageData(0,0,64,64).data,m=new Map
 for(let i=0;i<a.length;i+=4){if(a[i+3]<170)continue;let rgb=[a[i],a[i+1],a[i+2]],key=rgb.map(v=>v>>5).join(''),v=m.get(key)||[0,0,0,0];v[3]++;rgb.forEach((x,j)=>v[j]+=x);m.set(key,v)}
 let pool=Array.from(m.values(),v=>{let rgb=v.slice(0,3).map(x=>x/v[3]),hi=Math.max(...rgb),lo=Math.min(...rgb);return {rgb,score:v[3]*(.45+(hi-lo)/85)*(hi<35?.16:1)}}).sort((a,b)=>b.score-a.score)
 let picked=[]
 for(let x of pool)if(picked.every(y=>Math.hypot(...y.map((v,i)=>v-x.rgb[i]))>77)){picked.push(x.rgb);if(picked.length===3)break}
 if(!picked.length)picked.push([165,165,165])
 while(picked.length<3)picked.push(picked[0].map(v=>v+(255-v)*picked.length*.32))
 return picked.map(x=>'#'+x.map(v=>Math.round(Math.min(255,v*Math.max(1,108/Math.max(1,...x))+(Math.max(...x)<18?52:0))).toString(16).padStart(2,'0')).join(''))
}

 function tint(root,canvas){
  const pic=root.querySelector('.gtArt img')
  if(!pic)return
  function load(){
   try{canvas.cover100=extract(pic);return}catch(e){}
   const src=pic.currentSrc||pic.src
   if(!src.startsWith('https://'))return
   const copy=new Image()
   copy.crossOrigin='anonymous'
   copy.onload=()=>{try{if(canvas.isConnected)canvas.cover100=extract(copy)}catch(e){}}
   copy.src=src
  }
  if(pic.complete&&pic.naturalWidth)load();else pic.addEventListener('load',load,{once:true})
 }
 let mobile=null
 function validBands(a){
  return Array.isArray(a)&&a.length===33&&a.every(x=>Number.isInteger(x)&&x>=0&&x<=255)
 }
 function expand(a){
  const data=new Float32Array(80)
  for(let i=0;i<80;i++){
   const x=i*31/79,j=Math.floor(x)
   data[i]=(a[j]+(a[Math.min(31,j+1)]-a[j])*(x-j))/255
  }
  data.pulse=a[32]/255
  return data
 }
 function receive(msg,pos){
  if(msg.id!==track||!validBands(msg.bands27))return
  if(!Number.isFinite(msg.ms)||!Number.isFinite(pos)||Math.abs(pos*1000-msg.ms)>1600)return
  const now=performance.now(),paired=validBands(msg.prior29)&&Number.isSafeInteger(msg.tick29)
  if(!mobile||now-mobile.at>850||mobile.paired!==paired)mobile={paired,q:[],at:now,offset:null,tick:-1}
  if(paired&&msg.tick29<=mobile.tick)return
  const q=mobile.q
  let t=now
  if(paired){
   const offset=now-msg.tick29
   if(mobile.offset===null||Math.abs(offset-mobile.offset)>250){mobile.offset=offset;q.length=0}
   mobile.offset+=Math.max(-3,Math.min(1,offset-mobile.offset))
   mobile.tick=msg.tick29;t=msg.tick29+mobile.offset
   q.push({t:t-50,v:expand(msg.prior29)})
  }
  q.push({t,v:expand(msg.bands27)})
  while(q.length>9)q.shift()
  mobile.at=now
 }
 const sampled=new Float32Array(80)
 function interpolate(now){
  const q=mobile.q,t=now-(mobile.paired?115:65)
  while(q.length>1&&q[1].t<=t)q.shift()
  const a=q[0],b=q[1]
  if(!b||a.t>=t)return a.v
  const f=(t-a.t)/(b.t-a.t)
  for(let i=0;i<80;i++)sampled[i]=a.v[i]+f*(b.v[i]-a.v[i])
  sampled.pulse=a.v.pulse+f*(b.v.pulse-a.v.pulse)
  return sampled
 }
 const smooth=new Float32Array(80)
 let heard=false,clock=0
 function display(root,m,status){
  if(!m.visual26){stop();return}
  const cfg=m.visual26,mode=[0,1,2].includes(cfg.mode)?cfg.mode:1,full=mode===2
  const selected=Number.isInteger(cfg.style)&&cfg.style>=0&&cfg.style<100?cfg.style:0
  if(!cfg.auto||!previousAuto||base!==selected)style=selected
  else if(track!==m.id)style=(style+1)%(cfg.count===100?100:20)
  if(status!=='play'||track!==m.id)mobile=null
  if(track!==m.id){release();attempt=0;angle=0;heard=false;clock=0;smooth.fill(0);smooth.pulse=0}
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
  let last=-Infinity,reactive=null
  function draw(now){
   if(mine!==token||!canvas.isConnected)return
   if(now-last>=(style<2?15:30)){
    const playing=status==='play'
    const dt=clock?Math.max(0,Math.min(65,now-clock)):33
    last=clock=now
    const age=mobile?now-mobile.at:Infinity
    const mic=playing&&age<850
    const signal=mic?interpolate(now):playing?sample(now):null
    if(!mic&&signal&&signal.some(x=>x>0))heard=true
    const source=!playing?'pause':mic?'mic':signal&&heard?'audio':'ambient'
    if(reactive!==source){
     reactive=source
     badge.textContent=!playing?'':mic?(m.lang==='es'?'Micrófono':m.lang==='ca'?'Micròfon':'Mic'):source==='ambient'?(m.lang==='es'?'Ambiental':'Ambient'):'♫'
    }
    const intensity=[0,1,2].includes(cfg.strength)?cfg.strength:1
    // Keep a single continuous motion clock across transport jitter and source changes.
    const gain=1
    const up=1-Math.exp(-dt/(mic?75:53)),down=1-Math.exp(-dt/(mic?245:190))
    let energy=0
    for(let i=0;i<80;i++){
     const x=i/80
     const target=source==='ambient'?.12+.32*Math.pow(.5+.5*Math.sin(18*x-angle*2.7),2)+.18*Math.pow(.5+.5*Math.cos(54*x+angle*4),3)+.14*Math.pow(.5+.5*Math.sin(177*x+angle*6),2):signal?signal[i]*gain:0
     const change=(target-smooth[i])*(target>smooth[i]?up:down)
     smooth[i]+=mic?Math.max(-dt*.0028,Math.min(dt*.0045,change)):change
     energy+=smooth[i]
    }
    const beat=signal?(signal.pulse||0)*gain:0
    smooth.pulse=(smooth.pulse||0)+(beat-(smooth.pulse||0))*(beat>smooth.pulse?up:down)
    if(playing)angle+=dt*.001*(energy/20+.58*smooth.pulse)*[.72,1,1.35][intensity]
    Studio100.paint(canvas,style,angle,false,full,smooth,intensity)
   }
   if(status==='play')requestAnimationFrame(draw)
  }
  draw(performance.now())
 }
 return {display,stop,receive}
})()

