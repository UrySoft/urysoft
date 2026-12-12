export function init(info,original){
 const root=document.documentElement,$=s=>document.querySelector(s);
 const read=k=>{try{return localStorage.getItem('urysoft-'+k)}catch{}};
 const save=(k,v)=>{try{localStorage.setItem('urysoft-'+k,v)}catch{}};
 function lang(value){
  const l=['es','ca','en'].includes(value)?value:'en',i=['es','ca','en'].indexOf(l);
  root.lang=$('#lang').value=l;
  const set=(s,...a)=>{if($(s))$(s).textContent=a[i]};
  set('#description',...info);set('#original',...original);
  set('.download',...['Descargar gratis','Descarrega de franc','Free download'].map(x=>x+' · 1.0.0'));
  set('h2','La versión original','La versió original','Original release');
  set('#video','Vídeo original ↗','Vídeo original ↗','Original video ↗');
  set('#notice','Edición experimental sin anuncios ni pagos. Las funciones pueden variar respecto a la original.','Edició experimental sense anuncis ni pagaments. Les funcions poden variar respecte de les originals.','Experimental release without ads or payments. Features may differ from the original.');
  set('#help','Cómo instalar en Android','Com instal·lar a Android','How to install on Android');
 }
 function theme(t){root.dataset.theme=t;$('button').textContent=t==='light'?'☾':'☀'}
 lang(read('lang')||navigator.language.slice(0,2));theme(read('theme')||(matchMedia('(prefers-color-scheme:light)').matches?'light':'dark'));
 $('#lang').onchange=e=>{lang(e.target.value);save('lang',root.lang)};
 $('button').onclick=()=>{theme(root.dataset.theme==='light'?'dark':'light');save('theme',root.dataset.theme)};
}
