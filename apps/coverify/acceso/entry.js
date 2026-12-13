'use strict';
const fragment=new URLSearchParams(location.hash.slice(1)),challenge=fragment.get('challenge');
history.replaceState(null,'',location.pathname);
const index=['es','ca','en'].indexOf(fragment.get('lang')||navigator.language.slice(0,2));
const t=s=>s.split('|')[index<0?2:index],info=document.getElementById('info');
document.documentElement.lang=['es','ca','en'][index<0?2:index];
document.getElementById('title').textContent=t('Confirma tu cuenta|Confirma el compte|Confirm your account');
function error(){info.textContent=t('Vuelve a Coverify e inténtalo otra vez.|Torna a Coverify i prova-ho de nou.|Return to Coverify and try again.')}
async function finish({credential}){
 try{
  const res=await fetch('/api/coverify/google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({challenge,credential})});
  const data=await res.json();if(!res.ok||!/^[a-f0-9]{64}$/.test(data.code))throw Error();
  document.getElementById('google').replaceChildren();info.textContent=t('Cuenta confirmada. Continúa en la aplicación.|Compte confirmat. Continua a l’aplicació.|Account confirmed. Continue in the app.');
  const link=document.getElementById('open');link.href='coverifylogin://finish?code='+data.code;link.textContent=t('Volver a Coverify|Torna a Coverify|Return to Coverify');link.hidden=false;
  link.onclick=()=>{setTimeout(()=>{link.removeAttribute('href');link.hidden=true},500)};
 }catch{error()}
}
async function start(){
 try{
  if(!/^[a-f0-9]{64}$/.test(challenge))throw Error();
  info.textContent=t('Continúa solo si has iniciado esta acción en Coverify.|Continua només si has iniciat aquesta acció a Coverify.|Only continue if you started this action in Coverify.');
  const config=await (await fetch('/api/comments/config')).json();
  if(!config.googleClientId)throw Error();
  const g=document.createElement('script');g.src='https://accounts.google.com/gsi/client';
  g.onerror=error;g.onload=()=>{
   google.accounts.id.initialize({client_id:config.googleClientId,nonce:challenge,auto_select:false,callback:finish});
   google.accounts.id.renderButton(document.getElementById('google'),{theme:'outline',shape:'pill',size:'large',text:'continue_with',locale:document.documentElement.lang});
  };document.head.append(g);
 }catch{error()}
}
start();
