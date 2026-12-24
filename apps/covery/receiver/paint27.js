function coveryPaint(canvas,k,t,mini=false,large=false,levels=null,strength=1){
const power=[.63,1,1.22][strength]||1
const signal=levels?levels.reduce((a,b)=>a+b,0)/levels.length:0
if(levels)t+=signal*.47*power

let w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h||k<0)return
let d=Math.min(1.5,devicePixelRatio,1280/w);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
const c=canvas.getContext('2d');c.setTransform(d,0,0,d,0,0);c.globalAlpha=1;c.lineWidth=1;c.clearRect(0,0,w,h)
const {cos,sin,PI,exp,pow}=Math,beat=levels?Math.min(1,(levels.pulse||0)*power):pow(.5+.5*cos(t*5.8),6),amp=(x,u=t)=>levels?Math.min(.96,.025+levels[Math.min(levels.length-1,Math.floor(x*levels.length))]*power):Math.min(.97,power*(.08+.35*pow(.5+.5*sin(x*18-u*2.7),2)+.18*pow(.5+.5*cos(x*54+u*4),3)+.21*pow(.5+.5*sin(277*x+u*6),2)+.17*beat*exp(-3*x)))
if(levels){
 const zoom=.90+.10*beat+.10*Math.min(1,signal*2)
 c.translate(w*.5,h*.5);c.scale(zoom,zoom);c.translate(-w*.5,-h*.5)
 canvas.style.opacity=String(Math.min(1,.48+signal+.5*beat))
}
let g=c.createLinearGradient(0,0,w,0);['#9574ff','#dc9eff','#77caff','#63ffce'].forEach((v,i)=>g.addColorStop(i/3,v));c.fillStyle=c.strokeStyle=g
if(k>=5){
c.save()
const tau=2*PI,sz=Math.min(w,h),lw=mini?1:Math.max(1.25,sz/180),N=mini?46:180
function line(n,fn,color=g,width=lw,alpha=1){c.globalAlpha=alpha;c.strokeStyle=color;c.lineWidth=width;c.beginPath();for(let i=0;i<=n;i++){let [x,y]=fn(i/n);c.lineTo(x*w,y*h)}c.stroke()}
function dot(x,y,r,col,a=1){c.globalAlpha=a;c.fillStyle=col;c.beginPath();c.arc(x*w,y*h,r,0,tau);c.fill()}
function hue(v,l=66){return 'hsl('+v+',93%,'+l+'%)'}
function frac(x){return x-Math.floor(x)}
if(k===5){
let n=mini?22:96;for(let i=0;i<n;i++){let x=i/n,y=amp(x)*.49;line(1,u=>[x+.5/n,.5+(2*u-1)*y],hue(335+80*x),w/n*.64)}
}else if(k===6){
for(let j=0;j<20;j++){let v=j/19;line(N,x=>[x,.14+.78*v-.24*sin(x*14+t-3*v)*sin(x*PI)*(.6+v*.5)-.08*cos(28*x+v*5+t)*v],hue(183+101*v),lw*.75,.25+.75*v)}
}else if(k===7){
let n=mini?16:72,m=mini?8:Math.min(23,Math.floor(h*n/w)+2)
for(let x=0;x<n;x++)for(let y=0;y<m;y++){let a=amp(x/n);dot((x+.5)/n,1-(y+.5)/m,.37*Math.min(w/n,h/m),hue(181-150*y/m),y/m<a?1:.1)}
}else if(k===8){
for(let j=0;j<5;j++){let y=.18+.16*j;line(1,x=>[x,y],'#bb98ff',1,.26);for(let i=0;i<12;i++){let x=frac(i*.618+j*.29+t*(.04+j*.01));let a=amp(x,t+j);dot(x,y,sz*.052*a+1,hue(172+j*28));line(1,u=>[x-.04*a*u,y],hue(172+j*28),lw,.5)}}
}else if(k===9){
for(let j=0;j<16;j++){let u=t-.027*j;line(N*2,x=>[.5+.43*sin(tau*x*3+u*.64),.5+.41*sin(tau*x*4+u*.28)*(.84+.13*cos(u*3))],hue(170+j*7),lw,1/(1+j*.29))}
}else if(k===10){
for(let i=0;i<(mini?50:420);i++){let a=i*2.39996,r=frac(i*.373+t*.22),b=.54*r*r;line(1,x=>[.5+(b+x*.08*r)*cos(a),.5+(b+x*.08*r)*sin(a)],hue(180+100*frac(i*.38)),lw*r+.2,r)}
}else if(k===11){
for(let i=0;i<5;i++){let cy=.86-i*.13;line(N,x=>[x,cy-(.13+.035*i)*Math.abs(sin(x*9+i+t*.56))*(.48+.38*sin(31*x-t+i)+.14*sin(113*x+t))],['#ffb762','#ff8664','#fb619e','#c78afa','#897aff'][i],lw*1.6)}
}else if(k===12){
let n=mini?12:54;for(let i=0;i<n;i++){let a=amp(i/n),x=i/n; c.fillStyle=hue(210+100*a);c.globalAlpha=.84;c.fillRect(x*w,h*(.78-a*.73),w/n-1,h*a*.73);c.globalAlpha=.23;c.fillRect(x*w,h*.8,w/n-1,h*a*.21);dot(x+.5/n,.75-a*.73,lw,'#ffe9c2')}
}else if(k===13){
for(let i=0;i<8;i++){let p=frac(t*.32+i/8);line(100,x=>[.5+.48*p*cos(tau*x),.5+.47*p*sin(tau*x)],hue(195+125*p),lw*(1+2*p),sin(p*PI))}dot(.5,.5,sz*(.025+beat*.04),'#e6ccff')
}else if(k===14){
for(let j=0;j<3;j++)for(let i=0;i<N;i++){let x=i/N,y=.5+.3*sin(13*x+t*2+j*2.094)*sin(PI*x);dot(x,y,lw*(1.15+.7*cos(13*x+t*2+j*2.094)),['#ffd081','#f693ab','#9eeaff'][j]);if(i%6===0)line(1,z=>[x,y+z*(.5-y)],'#e4cbff',lw*.5,.34)}
}else if(k===15){
let n=mini?12:44;for(let j=0;j<n;j++){let x=j/n,y=.5+.35*sin(t*1.3+x*11)*(.55+.4*cos(x*9-t));line(1,z=>[x,.06+.88*z],'#7a92cc',lw,.26);line(1,z=>[x,y+(z-.5)*.11],hue(155+115*x),w/n*.69);dot(x,y,lw,'white')}
}else if(k===16){
for(let i=0;i<(mini?60:550);i++){let x=frac(i*.618034+t*.009),z=frac(i*.367+t*(.15+.06*cos(i)));dot(x,1-z,sz*.012*(1-z)+.6,hue(12+45*z,55+25*frac(i*.41)),(1-z)*(.7+.3*sin(i+t*4)))}
for(let j=0;j<4;j++)line(N,x=>[x,1-amp(x,t+j*.1)*.6],hue(20+j*9),lw,.5)
}else if(k===17){
for(let j=-13;j<=13;j++){let a=j*.041;line(1,z=>[.5+a*(.18+z),.34+.66*z],'#a069fb',lw,.55)}
for(let i=0;i<10;i++){let a=frac(i*.1+t*.23);line(1,x=>[x,.34+.65*a*a],'#c596ff',lw,.65)}
line(N,x=>[x,.34-.28*amp(x)],'#6af1dc',lw*2)
}else if(k===18){
let n=mini?8:24;for(let i=0;i<n;i++){let x=(i+.5)/n,y=.5+.32*sin(10*x+t*1.6)*sin(PI*x);let r=Math.min(w/n,h*.25)*(.23+.3*amp(x));dot(x,y,r*1.7,hue(173+x*130),.14);dot(x,y,r,hue(173+x*130),.95);dot(x-r*.32/w,y-r*.32/h,r*.24,'white',.8)}
}else if(k===19){
for(let j=0;j<9;j++){let u=t-j*.03;line(N*2,x=>{let a=tau*x,r=.23+.15*cos(5*a+u)*sin(3*a-u*.5)+.045*sin(a*22+u*3)+beat*.04;return [.5+r*cos(a),.5+r*sin(a)]},hue(320-15*j),lw,1-j*.09)}
}
c.restore();return
}

if(k<2){
let n=mini?15:k?52:80,dx=w/n,rows=mini?7:large?36:14,dy=h/rows
for(let i=0;i<n;i++){let x=i/n,a=amp(x),y=h*(1-a)
if(k===0){c.beginPath();c.roundRect?c.roundRect(i*dx+dx*.13,y,dx*.74,h-y,dx*.35):c.rect(i*dx+dx*.13,y,dx*.74,h-y);c.fill()}
else{for(let j=0;j<a*rows;j++){c.fillStyle=j/rows>.71?'#ff746d':j/rows>.47?'#ffca57':'#63edba';c.fillRect(i*dx+1,h-(j+1)*dy,dx*.8,dy*.75)}c.fillStyle='#ffedbe';c.fillRect(i*dx+1,Math.max(0,h*(1-Math.max(a,amp(x,t-.18),amp(x,t-.38)))-dy*1.6),dx*.8,dy*.42)}
}return}
if(k===3){let r=Math.min(w,h)*.343;c.translate(w/2,h/2)
if(large||mini){c.fillStyle='#161127';c.beginPath();c.arc(0,0,r*.94,0,2*PI);c.fill();for(let j=0;j<20;j++){c.strokeStyle='#c7b5ff28';c.beginPath();c.arc(0,0,r*(.38+j*.029),0,2*PI);c.stroke()}c.fillStyle='#c5a5ff';c.beginPath();c.arc(0,0,r*.35,0,2*PI);c.fill();c.fillStyle='#271847';for(let j=-2;j<=2;j++){let v=r*[.08,.14,.21,.14,.08][j+2];c.fillRect(j*r*.083-r*.023,-v,r*.046,v*2)}}
let n=mini?36:144;for(let i=0;i<n;i++){c.rotate(2*PI/n);c.fillStyle='hsl('+(211+63*sin(2*PI*i/n+t*.42))+',94%,74%)';c.fillRect(-r*1.8/n,-r,r*3.6/n,-r*(.042+.43*amp(i/n)))}return}
if(k===2){for(let j=0;j<14;j++){let u=t-j*.018;c.globalAlpha=j<2?.98:.14;c.strokeStyle=j%2?'#61f5dc':'#ce99ff';c.lineWidth=mini?1:j<2?2:1;c.beginPath();for(let i=0;i<=w;i+=2){let x=i/w,y=h*(.5+(.21+.11*beat)*sin(PI*x)*(.76*sin(x*28+u*4+j%2*1.6)+.46*cos(x*52-u*3)+.18*sin(x*131+u*5)));c.lineTo(i,y)}c.stroke()}c.globalAlpha=1;return}
for(let j=0;j<38;j++){c.beginPath();for(let i=0;i<=w+4;i+=4){let x=i/w;c.lineTo(i,h*(.53+.22*sin(x*8+t*.85+j*.057)+.105*cos(x*14-t*.74+j*.04)+.005*(j-19)+beat*.04*cos(10*x)))}c.globalAlpha=.12;c.lineWidth=h*.035;c.stroke()}c.globalAlpha=.8
for(let i=0;i<120;i++){let x=(i*.618+t*.016)%1,y=.5+.4*sin(i*25+t*.42);c.beginPath();c.arc(x*w,y*h,mini?.35:1.45*(.6+.4*sin(t+i)),0,7);c.fill()}c.globalAlpha=1
}

