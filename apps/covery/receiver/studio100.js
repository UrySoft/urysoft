window.Studio100=(()=>{
function classic(canvas,k,t,mini=false,large=false,levels=null,strength=1){
const power=[.63,1,1.22][strength]||1
let w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h||k<0)return
let d=Math.min(1.5,devicePixelRatio,1280/w);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
const c=canvas.getContext('2d');c.setTransform(d,0,0,d,0,0);c.globalAlpha=1;c.lineWidth=1;c.clearRect(0,0,w,h)
const {cos,sin,PI,exp,pow}=Math,beat=levels?Math.min(1,(levels.pulse||0)*power):pow(.5+.5*cos(t*5.8),6),amp=(x,u=t)=>levels?Math.min(.96,.025+levels[Math.min(levels.length-1,Math.floor(x*levels.length))]*power):Math.min(.97,power*(.08+.35*pow(.5+.5*sin(x*18-u*2.7),2)+.18*pow(.5+.5*cos(x*54+u*4),3)+.21*pow(.5+.5*sin(277*x+u*6),2)+.17*beat*exp(-3*x)))
let g=c.createLinearGradient(0,0,w,0);['#9574ff','#dc9eff','#77caff','#63ffce'].forEach((v,i)=>g.addColorStop(i/3,v));c.fillStyle=c.strokeStyle=g
if(k>=5){
c.save()
const tau=2*PI,sz=Math.min(w,h),lw=mini?1:Math.max(1.25,sz/180),N=mini?46:128
function line(n,fn,color=g,width=lw,alpha=1){c.globalAlpha=alpha;c.strokeStyle=color;c.lineWidth=width;c.beginPath();for(let i=0;i<=n;i++){let [x,y]=fn(i/n);c.lineTo(x*w,y*h)}c.stroke()}
function dot(x,y,r,col,a=1){c.globalAlpha=a;c.fillStyle=col;c.beginPath();c.arc(x*w,y*h,r,0,tau);c.fill()}
function hue(v,l=66){return 'hsl('+v+',93%,'+l+'%)'}
function frac(x){return x-Math.floor(x)}
if(k===5){
let n=mini?22:96;for(let i=0;i<n;i++){let x=i/n,y=amp(x)*.49;line(1,u=>[x+.5/n,.5+(2*u-1)*y],hue(335+80*x),w/n*.64)}
}else if(k===6){
for(let j=0;j<20;j++){let v=j/19;line(N,x=>[x,.14+.78*v-(.08+.25*amp(x))*sin(x*14+t-3*v)*sin(x*PI)*(.6+v*.5)-.08*cos(28*x+v*5+t)*v],hue(183+101*v),lw*.75,.25+.75*v)}
}else if(k===7){
let n=mini?16:72,m=mini?8:Math.min(23,Math.floor(h*n/w)+2)
for(let x=0;x<n;x++)for(let y=0;y<m;y++){let a=amp(x/n);dot((x+.5)/n,1-(y+.5)/m,.37*Math.min(w/n,h/m),hue(181-150*y/m),y/m<a?1:.1)}
}else if(k===8){
for(let j=0;j<5;j++){let y=.18+.16*j;line(1,x=>[x,y],'#bb98ff',1,.26);for(let i=0;i<12;i++){let x=frac(i*.618+j*.29+t*(.04+j*.01));let a=amp(x,t+j);dot(x,y,sz*.052*a+1,hue(172+j*28));line(1,u=>[x-.04*a*u,y],hue(172+j*28),lw,.5)}}
}else if(k===9){
for(let j=0;j<16;j++){let u=t-.027*j;line(N*2,x=>[.5+.43*sin(tau*x*3+u*.64),.5+.41*sin(tau*x*4+u*.28)*(.58+.35*amp(x)+.13*cos(u*3))],hue(170+j*7),lw,1/(1+j*.29))}
}else if(k===10){
for(let i=0;i<(mini?50:420);i++){let a=i*2.39996,r=frac(i*.373+t*.22),b=.54*r*r;line(1,x=>[.5+(b+x*(.02+.18*amp(frac(i*.38)))*r)*cos(a),.5+(b+x*(.02+.18*amp(frac(i*.38)))*r)*sin(a)],hue(180+100*frac(i*.38)),lw*r+.2,r)}
}else if(k===11){
for(let i=0;i<5;i++){let cy=.86-i*.13;line(N,x=>[x,cy-(.06+.16*amp(x)+.025*i)*Math.abs(sin(x*9+i+t*.56))*(.48+.38*sin(31*x-t+i)+.14*sin(113*x+t))],['#ffb762','#ff8664','#fb619e','#c78afa','#897aff'][i],lw*1.6)}
}else if(k===12){
let n=mini?12:54;for(let i=0;i<n;i++){let a=amp(i/n),x=i/n; c.fillStyle=hue(210+100*a);c.globalAlpha=.84;c.fillRect(x*w,h*(.78-a*.73),w/n-1,h*a*.73);c.globalAlpha=.23;c.fillRect(x*w,h*.8,w/n-1,h*a*.21);dot(x+.5/n,.75-a*.73,lw,'#ffe9c2')}
}else if(k===13){
for(let i=0;i<8;i++){let p=frac(t*.32+i/8);line(100,x=>[.5+.48*p*cos(tau*x),.5+(.37+.11*amp(x))*p*sin(tau*x)],hue(195+125*p),lw*(1+2*p),sin(p*PI))}dot(.5,.5,sz*(.025+beat*.04),'#e6ccff')
}else if(k===14){
for(let j=0;j<3;j++)for(let i=0;i<N;i++){let x=i/N,y=.5+(.12+.26*amp(x))*sin(13*x+t*2+j*2.094)*sin(PI*x);dot(x,y,lw*(1.15+.7*cos(13*x+t*2+j*2.094)),['#ffd081','#f693ab','#9eeaff'][j]);if(i%6===0)line(1,z=>[x,y+z*(.5-y)],'#e4cbff',lw*.5,.34)}
}else if(k===15){
let n=mini?12:44;for(let j=0;j<n;j++){let x=j/n,y=.91-.82*amp(x);line(1,z=>[x,.06+.88*z],'#7a92cc',lw,.26);line(1,z=>[x,y+(z-.5)*.11],hue(155+115*x),w/n*.69);dot(x,y,lw,'white')}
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
for(let j=0;j<9;j++){let u=t-j*.03;line(N*2,x=>{let a=tau*x,r=.23+.15*cos(5*a+u)*sin(3*a-u*.5)+(.012+.065*amp(x))*sin(a*22+u*3)+beat*.04;return [.5+r*cos(a),.5+r*sin(a)]},hue(320-15*j),lw,1-j*.09)}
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
if(k===2){for(let j=0;j<14;j++){let u=t-j*.018;c.globalAlpha=j<2?.98:.14;c.strokeStyle=j%2?'#61f5dc':'#ce99ff';c.lineWidth=mini?1:j<2?2:1;c.beginPath();for(let i=0;i<=w;i+=2){let x=i/w,y=h*(.5+(.12+.18*amp(x)+.09*beat)*sin(PI*x)*(.76*sin(x*28+u*4+j%2*1.6)+.46*cos(x*52-u*3)+.18*sin(x*131+u*5)));c.lineTo(i,y)}c.stroke()}c.globalAlpha=1;return}
for(let j=0;j<38;j++){c.beginPath();for(let i=0;i<=w+4;i+=4){let x=i/w;c.lineTo(i,h*(.53+(.11+.19*amp(x))*sin(x*8+t*.85+j*.057)+.105*cos(x*14-t*.74+j*.04)+.005*(j-19)+beat*.04*cos(10*x)))}c.globalAlpha=.12;c.lineWidth=h*.035;c.stroke()}c.globalAlpha=.8
for(let i=0;i<120;i++){let x=(i*.618+t*.016)%1,y=.5+.4*sin(i*25+t*.42);c.beginPath();c.arc(x*w,y*h,mini?.35:1.45*(.6+.4*sin(t+i)),0,7);c.fill()}c.globalAlpha=1
}


const groups=['Actuales','Espejos','Discoteca','Jazz','Fuego','Viento','Agua','Surrealismo','Experimentales']
const names=('Espectro neón|Barras clásicas|Onda estéreo|Órbita|Aurora|Espejo solar|Relieve|Matriz|Pentagrama|Lazos de luz|Viaje estelar|Cordillera|Ciudad violeta|Ecos|Trenza|Mesa de mezcla|Brasas|Horizonte|Perlas|Flor de sonido|Cristal nocturno|Muelle de luz|Ecualizador de hielo|Órgano de neón|Código polar|Marquesina|Torres de cobre|Abanico doble|Ciudad bajo la lluvia|Espejo infinito|Bola de espejos|Láser Ibiza|Pista 1984|Túnel de club|Cabina doble|Acid house|Pulsera rave|Focos cruzados|Pirámide eléctrica|Confeti de medianoche|Blue Note|Contrabajo|Club de humo|Piano de cola|Agujas de latón|Síncopa|Escobillas|Vinilo ámbar|Saxo de cobre|Manhattan a las tres|Lenguas de fuego|Volcán|Sol fundido|Chimenea|Corona solar|Lava lenta|Pavesas|Dragón rojo|Hoguera|Fósforos|Seda al viento|Diente de león|Ciclón|Dunas|Cometas|Aurora boreal|Molinos|Lluvia diagonal|Plumas|Isobaras|Olas de cristal|Galería de burbujas|Gotas concéntricas|Medusa|Marea lunar|Cascada|Sonar|Arrecife|Géiser|Peces de luz|Ojo cósmico|Ovnis|Mandala mutante|Boca de monstruo|Planeta caramelo|Setas eléctricas|Agujero de gusano|Relojes blandos|Pulpo psicodélico|Flores alienígenas|ADN de luz|Osciloscopio|Cubo orbital|Huella digital|Radar de abanico|Partitura de píxeles|Esfera de puntos|Telar óptico|Catedral de cristal|Eclipse binario').split('|')
const family=n=>n<=20?0:Math.floor((n-1)/10)-1
let palettes=['9a7aff e396ff 62ffdf','6efad5 649aff ee9aff','ff35b9 974dff 3affff','ff9e56 ffdb91 72aac9','fc3544 ff7623 ffe081','7ed4ef b3a1ff dcfedc','2968ff 20d6e7 a4ffed','ff6d97 c576ff c2ff36','63fede 9470ff ffe499'].map(s=>s.split(' ').map(x=>'#'+x))

function draw(el,n,t,mini,large,levels,strength){
 if(n<=20)return classic(el,n-1,t,mini,large,levels,strength)
 const chosen=el.cover100,custom=!!chosen,power=[.63,1,1.22][strength]||1
 const band=x=>levels?Math.min(1,levels[Math.max(0,Math.min(79,Math.floor(x*80)))]*power):.45
 const bass=avg(0,20),mid=avg(20,54),high=avg(54,80)
 function avg(i,end){let v=0,start=i;for(;i<end;i++)v+=band(i/80);return v/(end-start)}
 const hit=levels?Math.min(1,levels.pulse*power||0):.45
 let w=Math.min(1280,Math.round(el.clientWidth*(mini?1:1.25))),h=Math.round(w*el.clientHeight/el.clientWidth);if(!w||!h)return
 if(el.width!==w||el.height!==h){el.width=w;el.height=h}
 let c=el.getContext('2d'),{sin:S,cos:C,PI,abs:A,pow:P,sqrt:Q}=Math,T=2*PI
 c.setTransform(w/600,0,0,h/270,0,0);c.clearRect(0,0,600,270);c.lineCap='round';c.lineJoin='round'
 let p=custom?chosen:palettes[family(n)],col=i=>p[Math.abs(i)%3],g=c.createLinearGradient(30,0,570,0)
 p.forEach((x,i)=>g.addColorStop(i/2,x))
 let loop=(N,f)=>{for(let i=0;i<N;i++)f(i,i/N)},frac=x=>x-Math.floor(x),r=i=>frac(S(75.31*i+5.9)*8953),a=x=>levels?.035+.92*band(x):.16+.42*P(.5+.5*S(17*x+t*2.7),2)+.23*P(.5+.5*C(39*x-t*3),2)+.16*S(150*x+t)**2,beat=P(.5+.5*S(4*t),4)
 function path(N,f,color=g,l=2,o=1,fill=false){c.beginPath();for(let i=0;i<=N;i++){let [x,y]=f(i/N,i);if(!i)c.moveTo(x,y);else c.lineTo(x,y)}c.globalAlpha=o;c.lineWidth=n<=30?l:l*(.68+.46*mid+.32*hit);if(fill){c.fillStyle=color;c.fill()}else{c.strokeStyle=color;c.stroke()}c.globalAlpha=1}
 function line(x,y,X,Y,k=g,l=2,o=1){path(1,u=>u?[X,Y]:[x,y],k,l,o)}
 function dot(x,y,d,k=g,o=1,b=0,v=d){c.beginPath();const gain=n<=30?1:.64+.48*band(x/600)+.35*high+.18*hit;c.ellipse(x,y,d*gain,v*gain,0,0,T);c.globalAlpha=o;if(b){c.strokeStyle=k;c.lineWidth=b;c.stroke()}else{c.fillStyle=k;c.fill()}c.globalAlpha=1}
 function box(x,y,W,H,k=g,o=1){c.globalAlpha=o;c.fillStyle=k;c.fillRect(x,y,W,n<=30?H:H*(.65+.65*band(x/600)+.18*bass));c.globalAlpha=1}
 function poly(x,y,d,N,b,k=g,l=2,o=1){path(N,u=>[x+d*C(T*u+b),y+d*S(T*u+b)],k,l,o)}
 function glow(x,y,d,k){let z=c.createRadialGradient(x,y,0,x,y,d);z.addColorStop(0,k);z.addColorStop(1,k+'00');dot(x,y,d,z,.55)}
 function ray(N,x,y,f){loop(N,(i,u)=>{let b=u*T+t*.2;f(i,u,b,C(b),S(b))})}
 if(n<=30){
 let N=[62,34,50,21,98,36,23,54,42,70][n-21],D=540/N
 let grad=c.createLinearGradient(0,140,0,18);p.forEach((v,i)=>grad.addColorStop(i/2,v))
 for(let flip=0;flip<2;flip++){
 c.save();if(flip){c.translate(0,n===22||n===29?245:270);c.scale(1,n===22||n===29?-.75:-1)}
 loop(N,(i,u)=>{let x=30+(i+.5)*D,H=112*a(u),y=135-H,k=col(i)
 switch(n){
 case 21:line(x,132,x,y,g,D*.61);break
 case 22:if(!flip)box(x-D*.33,y,D*.66,H,g);else loop(Math.floor(H/4),(j)=>line(x-4+3*S(t+j),135-4*j,x+4+3*S(t+j),135-4*j,g,2,1-j/37));break
 case 23:loop(Math.ceil(H/8),j=>box(x-D*.36,127-j*8,D*.72,6,p[Math.min(2,Math.floor(j/5))]));break
 case 24:line(x,126,x,y,grad,14);dot(x,y,4,'#ffffff');break
 case 25:line(x,132,x,y,k,i%4?1:4);dot(x,y-6,1.8,k);break
 case 26:loop(Math.ceil(H/11),j=>dot(x,128-j*11,4.2,g));break
 case 27:box(x-9,y,18,H,grad);line(x-9,y,x+8,y,p[2],3);line(x-9,y,x-9,133,p[2],1);break
 case 28:line(300+(u-.5)*140,133,x,110-H*.88,g,3);break
 case 29:box(x-D*.42,y,D*.84,H,g,.56);loop(Math.floor(H/7),j=>box(x-2,129-7*j,4,2,p[2],r(i*j)));break
 case 30:loop(4,j=>line(x,134-j*3,x,135-H*(1-j*.21),col(j),j===0?5:2,.25+j*.22));break
 }})
 if(flip){let z=c.createLinearGradient(0,135,0,0);z.addColorStop(0,'#08091444');z.addColorStop(1,'#080914ff');box(0,0,600,135,z)}
 c.restore()}
 line(22,135,578,135,g,1.3);return}
 switch(n){
 case 31:ray(28,0,0,(i,u,b,x,y)=>line(300,130,300+(175+155*bass)*x,130+(90+81*band(u))*y,col(i),2,.35));dot(300,130,95,'#100d24');loop(18,j=>loop(18,i=>{let x=i*10-85,y=j*10-85;if(x*x+y*y<8300)box(296+x,126+y,8,8,col(i+j),.24+.76*S(i*.4+t+j*.17)**2)}));break
 case 32:loop(3,j=>loop(17,(i,u)=>line(60+j*240,246,300+(155+130*high)*S(u*2-1+t*.3+j*2),17,col(j),1.5,.75)));break
 case 33:loop(10,j=>loop(13,i=>{let d=10+3*j;box(300+(i-6.5)*d,38+j*j*2.3,d-2,4+j*3,col(i+j),.2+.8*S(i+j+t)**2)}));break
 case 34:loop(26,(i,u)=>poly(300,135,(240+60*band(u))*frac(u+t*.13)**2+2,6,t*.3+u,col(i),3,.8));break
 case 35:for(let x of [154,446]){loop(14,i=>dot(x,135,26+6*i,g,.7,1.4));dot(x,135,27,g);line(x,135,x+86*C(t),135+86*S(t),'#fff',3)}loop(6,i=>box(270+i*10,175-90*a(i/6),6,90*a(i/6),col(i)));break
 case 36:loop(11,j=>path(160,u=>[20+560*u,135+(j-5)*10+(24+68*band(u))*S(u*14+t+j*.44)*S(PI*u)],col(j),4));break
 case 37:ray(96,0,0,(i,u,b,x,y)=>{let d=71+59*a(u);line(300+68*x,135+68*y,300+d*x,135+d*y,col(i),3);dot(300+57*x,135+57*y,1.4,g)});break
 case 38:loop(7,(i,u)=>{let x=44+i*85,X=300+(100+140*mid)*S(i+t);path(3,v=>v===0||v===1?[x,15]:[X+(v>.5?68:-68),245],col(i),1,.23,true);glow(x,20,24,col(i));line(x,16,X,240,col(i),2)});break
 case 39:loop(16,i=>{let d=18+i*(6+5*band(i/16));path(2,u=>u<.1?[300-d*1.52,135+d*.69]:u<.9?[300,135-d*.8]:[300+d*1.52,135+d*.69],col(i),3,.5+.48*S(i*.4+t))});break
 case 40:loop(240,i=>{c.save();c.translate(r(i)*600,270*frac(r(i+431)+t*.16));c.rotate(i+t);box(-3,-8,6,16,col(i),.8);c.restore()});break
 case 41:loop(5,j=>line(33,91+j*19,568,91+j*19,p[2],1.3));loop(11,i=>{let y=162-60*a(i/11),x=54+i*48;dot(x,y,12,col(i),1,0,8);line(x+11,y,x+11,y-62,col(i),3)});break
 case 42:loop(4,i=>path(150,u=>[30+540*u,68+i*44+(8+32*band(i/4))*S(u*PI)*S(t*4+i+u*PI*(i+1))],col(i),5-i*.8));for(let x of [30,570])box(x-3,40,6,194,g);break
 case 43:loop(36,j=>path(120,u=>[300+(40+70*mid+150*u)*S(u*6+t+j*.045),252-232*u+(6+18*bass)*S(u*10+j*.2)],g,1,.6));break
 case 44:loop(21,i=>{let x=38+25*i;box(x,55,23,85+87*a(i/21),i%4?p[1]:p[2]);if(![2,6].includes(i%7))box(x+16,55,14,63,'#0e1223')});break
 case 45:for(let x of [157,443]){loop(29,(i,u)=>{let b=3.65+2.2*u;line(x+108*C(b),191+108*S(b),x+120*C(b),191+120*S(b),i>23?p[0]:p[1],3)});let b=3.76+1.91*(x<300?bass:high)+.09*S(t*2+x);line(x,191,x+113*C(b),191+113*S(b),p[0],4);dot(x,191,9,p[1])}break
 case 46:loop(9,i=>{let x=54+i*61;loop(5,j=>dot(x,62+j*37,3+13*a((i+j)/12),col(i+j),.93, j%2?2:0))});break
 case 47:for(let x of [160,440])loop(60,(i,u)=>{let b=3.8+1.7*u+.2*S(t+x);line(x,220,x+(110+90*band(u))*C(b),220+(110+90*band(u))*S(b),g,1.3,.7)});break
 case 48:loop(23,j=>dot(258,135,28+j*4,g,.7,1));dot(258,135,29,p[0]);line(432,50,328+28*bass+8*S(t),169,p[1],7);dot(432,50,17,p[2]);dot(258+55*C(t),135+55*S(t),7,p[2]);break
 case 49:path(120,u=>[65+440*u,130+(32+78*mid)*S(T*u+t*.5)],g,12);loop(13,(i,u)=>dot(65+440*u,130+(32+78*mid)*S(T*u+t*.5),9,p[1],1,3));loop(12,i=>dot(508+i*4,130+70*S(t*.5),10+i*3,p[0],.85,2,9+i*4));break
 case 50:dot(412,75,43,p[1]);loop(27,(i,u)=>{let h=35+120*a(u);box(21+i*21,240-h,20,h,'#233047');loop(Math.floor(h/10),j=>{for(let x of [25,33])box(i*21+x,230-10*j,4,5,p[1],r(i*j+x))})});break
 case 51:loop(74,(i,u)=>{let x=40+520*u,h=218*a(u);for(let j=0;j<3;j++)path(24,v=>[x+v*14*S(t*3+v*5+u*18),245-h*v*(1-.28*j)],p[j],10-j*3,.83)});break
 case 52:path(4,u=>[[25,240],[250,146],[300,153],[350,146],[575,240]][4*u],p[0],3);loop(96,i=>{let u=frac(r(i)+t*.5);dot(300+(r(i+200)-.5)*360*u,151-(260+260*bass)*u*(1-u)+75*u*u,4-3*u,col(i))});break
 case 53:glow(300,125,94+52*bass,p[0]);loop(19,i=>{let y=9*i-81,w=Q(85**2-y*y);line(300-w,115+y,300+w,115+y,i<9?p[2]:p[0],7)});loop(14,j=>line(240+20*S(t+j),202+j*4,360+20*S(t+j),202+j*4,p[1],1));break
 case 54:loop(32,(i,x)=>{let d=1-A(x*2-1);path(50,u=>[180+x*240+30*u*S(12*u+t*4+i*.18),238-u*(38+155*d*(.4+band(x)))*(.92+.08*S(i+t*4))],col(i),5,.72)});loop(40,i=>{let u=frac(r(i)+t*.32);dot(300+(r(i+1)-.5)*282+23*S(u*9+t),245-u*210,2,col(i))});break
 case 55:glow(300,135,130,p[0]);ray(170,0,0,(i,u,b,x,y)=>{let d=74+a(u)*53;line(300+x*65,135+y*65,300+x*d,135+y*d,g,3)});dot(300,135,64,'#13091b');break
 case 56:loop(9,i=>{let x=55+60*i;path(90,u=>[x+(8+25*band(i/9))*S(12*u+i+t),25+220*u],col(i),6+13*a(i/9),.63);glow(x,135,45,p[0])});break
 case 57:loop(235,i=>{let u=frac(r(i)+.24*t),x=600*r(i+2)+28*S(t+u*6);line(x,268-u*256,x+6,258-u*256,col(i),1+i%4,1-u)});break
 case 58:loop(66,(i,u)=>dot(50+500*u,135+(40+44*bass)*S(10*u-t*2),3+30*u,col(i),.86,2));break
 case 59:for(let s of [-1,1])line(300-s*106,246,300+s*110,195,p[0],13);loop(17,(i,u)=>path(60,v=>[216+172*u+v*(84-172*u)+16*S(9*v+t+i),211-v*(88+80*a(u))],col(i),8,.75));break
 case 60:loop(19,(i,u)=>{let x=30+i*30,y=206-a(u)*137;line(x,y,x,239,p[1],4);glow(x,y,24,p[0]);dot(x,y,6,p[2],1,0,11)});break
 case 61:loop(40,i=>path(100,u=>[20+560*u,135+(38+58*mid)*S(u*6+t+i*.043)*S(PI*u)+i-20],g,1,.8));break
 case 62:line(178,260,150,132,p[2],3);ray(55,0,0,(i,u,b,x,y)=>{let d=69+10*S(i+t);line(150,132,150+d*x,132+d*y,g,1);dot(150+d*x,132+d*y,3,p[2])});loop(50,i=>{let x=245+326*frac(r(i)+t*.12),y=110+74*S(i+t);line(x,y,x+12,y-7,g);dot(x+12,y-7,4,p[1])});break
 case 63:loop(40,(i,u)=>dot(300+46*S(u*5+t),238-u*210,12+(126+90*bass)*u*u,g,.85,1.4,2+14*u));break
 case 64:loop(30,j=>path(100,u=>[600*u,75+j*5+(12+35*band(u))*S(8*u+t+j*.09)+14*C(16*u-t)],g,1.6));break
 case 65:loop(6,i=>{let x=60+92*i,y=69+32*S(i+t);poly(x,y,27,4,t*.08,col(i),5);path(70,u=>[x+14*S(u*10+t),y+26+112*u],col(i),2)});break
 case 66:loop(220,(i,u)=>{let y=105+44*S(10*u+t);line(20+560*u,y,20+560*u,y+100*a(u),g,4,.65)});break
 case 67:loop(5,i=>{let x=76+i*112,y=85+i%2*65;line(x,y,x,235,g,3);loop(3,j=>{let b=j*T/3+t+i;line(x,y,x+55*C(b),y+55*S(b),col(j),9)})});break
 case 68:loop(175,i=>{let v=frac(r(i)+t*.6),x=620*r(i+1)-90*v;line(x,v*290,x+24,v*290-51,col(i),1+i%3,.7)});break
 case 69:loop(3,j=>loop(45,(i,u)=>{let x=60+160*j+116*u,y=229-184*u+10*S(t+i*.13),d=46*S(PI*u);line(x-d,y-28,x+d,y+8,col(j),2)}));break
 case 70:loop(24,i=>path(140,u=>{let b=u*T,d=(i+1)*(4+.6*S(b*5+t)+.8*C(3*b-t));return [300+2*d*C(b),135+d*S(b)]},g,1.5));break
 case 71:loop(9,j=>path(160,u=>[600*u,112+j*11+(8+32*band(u))*S(14*u+t*2+j*.45)+9*C(22*u-t)],col(j),3));break
 case 72:loop(80,i=>{let x=r(i)*600,y=270*frac(r(i+1)-t*.1),d=4+r(i+3)*21;dot(x,y,d,g,.8,2);dot(x-d*.34,y-d*.5,d*.13,p[2])});break
 case 73:loop(7,i=>loop(5,j=>{let d=frac(j/5+t*.32+i*.17);dot(60+80*i,135+68*S(i*4),110*d,col(i),1-d,2,43*d)}));break
 case 74:loop(17,(i,u)=>path(60,v=>[210+180*u+12*S(v*9+t+i),113+v*(90+42*a(u))],g,2));loop(15,j=>path(70,u=>[300+(114-3*j)*C(PI*u),114-(95-5*j)*S(PI*u)],g,2));break
 case 75:dot(300,77,49,p[2]);loop(39,i=>{let d=18+(66+59*bass)*r(i),x=300+33*S(t+i);line(x-d,134+i*3,x+d,134+i*3,g,2,.95-i*.02)});break
 case 76:loop(98,i=>{let x=94+408*r(i),y=219*frac(t*.52+r(i+3));line(x,y,x,y+34,g,3,.8);dot(x,231+13*S(t+i),7,g,.45)});break
 case 77:loop(6,i=>dot(300,135,12+16*bass+i*19,g,.6,1));loop(33,i=>line(300,135,300+114*C(t-i*.016),135+114*S(t-i*.016),p[1],3,1-i/33));loop(13,i=>dot(300+90*S(8*i),135+61*C(i),4,p[2]));break
 case 78:function branch(x,y,b,d,m){let X=x+d*C(b),Y=y+d*S(b);line(x,y,X,Y,col(m),m+1);if(m>0)for(let s of [-1,1])branch(X,Y,b+.47*s+.11*S(t+x),d*.68,m-1)}loop(5,i=>branch(64+i*117,254,-1.57,44+30*a(i/5),4));break
 case 79:loop(26,(i,u)=>path(50,v=>[300+(u-.5)*550*v,243-(430+320*band(u)+170*S(t+i))*v*(1-v)],col(i),1.6,.7));break
 case 80:loop(48,i=>{let x=600*frac(r(i)+t*.09),y=132+87*S(i*.65+t+x*.01);dot(x,y,13,col(i),1,0,5);line(x-9,y,x-17,y+5,col(i),4);line(x-9,y,x-17,y-5,col(i),4)});break
 case 81:for(let s of [-1,1])path(100,u=>[90+420*u,135+s*(45+57*bass)*S(PI*u)],g,5);loop(22,i=>dot(300+42*S(t),135,10+i*2.7,col(i),.94,1.8));break
 case 82:loop(3,i=>{let x=105+i*195,y=80+31*S(t+i);path(3,u=>u===0||u===1?[x,y]:[x+(u<.5?-77:77),248],col(i),1,.25,true);dot(x,y-9,38,p[2],.76,0,28);dot(x,y,81,col(i),1,0,14);glow(x,240,30,col(i))});break
 case 83:loop(13,j=>path(240,u=>{let b=T*u,d=32+j*4+(13+24*mid)*S(8*b+t+j*.27+bass);return [300+d*C(b),135+d*S(b)]},col(j),2));break
 case 84:for(let s of [-1,1])loop(14,i=>{let x=104+i*30,y=135+s*(38+50*S(i*.24)+11*S(t));path(2,v=>[x+30*v,y-s*(8+31*band(i/14))*S(PI*v)],col(i),4)});break
 case 85:dot(300,135,77,g);loop(11,i=>{c.save();c.translate(300,135);c.rotate(-.27);dot(0,0,182+i*6,col(i),.75,2,22+10*S(t+i));c.restore()});dot(300+219*C(t),135-59*C(t)+18*S(t),14,p[2]);break
 case 86:loop(7,i=>{let x=58+i*80,y=198-115*a(i/7);line(x,y,x,242,g,12);path(60,u=>[x+44*C(PI*u),y-42*S(PI*u)],col(i),3,1,true);loop(3,j=>dot(x+18*j-18,y-14-j%2*11,5,'#fff'))});break
 case 87:loop(36,(i,u)=>{let d=frac(u+t*.22);dot(300+85*S(4*d+t),135+36*C(5*d+t),242*d*d,col(i),.9,2,148*d*d)});break
 case 88:loop(4,j=>{let x=93+j*137;path(90,u=>[x+51*C(u*T),125+77*S(u*T)+20*S(t+u*T*3+j)],col(j),5);line(x,125,x+40*C(t+j),125+42*S(t+j),g,4);dot(x,125,7,g)});break
 case 89:ray(8,0,0,(i,u,b,x,y)=>path(100,v=>[300+v*236*C(b+.6*S(7*v+t)),135+v*120*S(b+.6*S(7*v+t))],col(i),6));dot(300,135,35,p[1]);break
 case 90:loop(4,j=>{let x=93+j*139,y=126+36*S(t+j);ray(11,0,0,(i,u,b,X,Y)=>dot(x+40*X,y+40*Y,15+7*S(i+t),col(j),.8,3));dot(x,y,26,col(j+1))});break
 case 91:loop(54,(i,u)=>{let x=35+530*u,y=(34+60*band(u))*S(u*13+t);line(x,135-y,x,135+y,g,2,.64);dot(x,135-y,5,p[1]);dot(x,135+y,5,p[0])});break
 case 92:loop(16,i=>line(i*40,22,i*40,248,g,1,.15));loop(6,j=>path(300,u=>[600*u,135+(18+70*band(u))*S(u*28+t+j*.04)*C(11*u-t)+23*S(94*u-t)],g,2,.25+j*.13));break
 case 93:let vtx=Array.from({length:8},(_,i)=>{let x=i&1?1:-1,z=i&2?1:-1,y=i&4?1:-1;return[300+94*(x*C(t)-z*S(t)),135+68*y+(17+30*bass)*(x*S(t)+z*C(t))]});vtx.forEach(([x,y],i)=>{for(let m of [1,2,4])line(x,y,...vtx[i^m],col(m),3);dot(x,y,7,p[0])});break
 case 94:loop(20,i=>path(150,u=>{let b=u*5.6+t*.2,d=i*5+5;return[300+1.6*d*C(b)+17*S(3*b),132+d*S(b)]},g,2));break
 case 95:loop(66,(i,u)=>{let b=3.45+2.55*u,d=90+143*a(u);line(300+46*C(b),244+46*S(b),300+d*C(b),244+d*S(b),g,5)});break
 case 96:loop(18,j=>loop(32,i=>{if(r(i+j*32)>.76)box(560*frac(i/32-t*.14)+16,29+j*12,15,9,col(j),.94)}));break
 case 97:loop(19,j=>loop(32,(i,u)=>{let b=PI*(j+1)/20,z=S(b)*S(u*T+t);dot(300+115*S(b)*C(u*T+t),135+113*C(b),2+1.8*z+2*bass,col(j),.58+.4*z)}));break
 case 98:loop(36,(i,u)=>{line(26+u*540,29,575,37+190*u,g,2);line(575-540*u,241,26,231-190*u,g,2);dot(26+540*u,135+(20+58*band(u))*S(13*u+t),4,p[2])});break
 case 99:loop(13,(i,u)=>{let x=60+i*40,y=110-85*S(PI*u)+26*a(u);path(4,v=>[[x-17,240],[x-17,y+42],[x,y],[x+17,y+42],[x+17,240]][v*4],col(i),4);line(x,y,x,240,g,1)});break
 case 100:for(let s of [-1,1]){let x=300+s*122*C(t*.7),y=135+s*35*S(t*.7);glow(x,y,96+38*bass,s>0?p[1]:p[0]);dot(x,y,68,'#0b0918');dot(x,y,69,s>0?p[0]:p[1],1,4)}break
 }}

 function paint(el,k,t,mini=false,large=false,levels=null,strength=1){
  draw(el,k+1,t,mini,large,levels,strength)
  const pal=el.cover100
  if(!levels&&!pal)return
  const c=el.getContext('2d'),w=el.width,h=el.height
  c.save();c.setTransform(1,0,0,1,0,0)
  if(pal&&k<20){
   c.globalAlpha=1;c.globalCompositeOperation='source-in'
   const g=c.createLinearGradient(0,0,w,0);pal.forEach((v,i)=>g.addColorStop(i/2,v));c.fillStyle=g;c.fillRect(0,0,w,h)
  }
  if(levels){
   // Local highlights follow the corresponding frequency range without changing panel geometry.
   c.globalAlpha=1;c.globalCompositeOperation='source-atop'
   const light=c.createLinearGradient(0,0,w,0)
   for(let j=0;j<20;j++){
    const i=j*4,v=(levels[i]+levels[i+1]+levels[i+2]+levels[i+3])*.25
    light.addColorStop(j/19,'rgba(255,255,255,'+Math.min(.33,v*.29+(levels.pulse||0)*.05)+')')
   }
   c.fillStyle=light;c.fillRect(0,0,w,h)
  }
  c.restore()
 }
 return {names,paint}
})()
