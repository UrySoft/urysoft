import {pages} from '../catalog-admin.js?v=34';

const columns={views:'Vistas',entries:'Entradas',google:'Desde Google',engaged:'30 s visibles',downloads:'Descarga directa',play:'Google Play'};
const ratio=(n,total)=>total?(100*n/total).toLocaleString('es',{maximumFractionDigits:1}):'—';
function records(a){
 const counts=new Map(a.performance.map(r=>[r.path,r]));
 const catalog=new Map(pages.map(p=>[p.path,p]));
 for(const path of counts.keys())if(!catalog.has(path))catalog.set(path,{name:path,path});
 return [...catalog.values()].filter(p=>!a.filters.path||p.path===a.filters.path).map(p=>{
  const r={...p,...(counts.get(p.path)||{})};
  for(const key in columns)r[key]??=0;
  r.rate=ratio(r.downloads+r.play,r.views);
  return r;
 });
}
export function pageCSV(a){
 return [['Página','Ruta',...Object.values(columns),'Acciones por 100 vistas'],...records(a).map(r=>[r.name,r.path,...Object.keys(columns).map(k=>r[k]),r.rate])];
}
export function performancePanel(a,{make,table,kpi,select}){
 const box=document.querySelector('#performance'),data=records(a);
 const sum=k=>data.reduce((n,r)=>n+r[k],0);
 const cards=make('div',undefined,'kpis');
 cards.append(kpi('Entradas desde Google',sum('google')),kpi('Clics de descarga directa',sum('downloads')),kpi('Clics hacia Google Play',sum('play')),kpi('Páginas con vistas',data.filter(r=>r.views).length));
 const sort=make('select'),filter=make('select'),tools=make('div',undefined,'filters'),out=make('div',undefined,'table-scroll');
 for(const [k,v] of Object.entries(columns))sort.add(new Option(v,k));
 for(const [k,v] of [['all','Todas'],['app','Aplicaciones actuales'],['legacy','Fichas Legacy'],['empty','Sin vistas registradas']])filter.add(new Option(v,k));
 for(const [label,input] of [['Ordenar por',sort],['Mostrar',filter]]){const el=make('label',label);el.append(input);tools.append(el)}
 const draw=()=>{
  const rows=data.filter(r=>filter.value==='all'||(filter.value==='empty'?!r.views:filter.value==='legacy'?r.file:r.id&&!r.file)).sort((a,b)=>b[sort.value]-a[sort.value]);
  const peak=Math.max(1,...rows.map(r=>r[sort.value]));
  out.replaceChildren(rows.length?table(['Página',...Object.values(columns),'Acciones / 100 vistas'],rows.map(r=>{
   const button=make('button',r.name,'drill');button.onclick=()=>select(r.path);button.disabled=!pages.some(p=>p.path===r.path);
   const cells=Object.keys(columns).map(k=>{if(k!==sort.value)return r[k];const cell=make('span',r[k],'rank');cell.style.setProperty('--share',100*r[k]/peak+'%');return cell});
   return [button,...cells,r.rate];
  })):make('p','Sin páginas para esta selección.'));
 };
 sort.onchange=filter.onchange=draw;draw();
 const gap=data.filter(r=>r.id&&r.views>=30&&!r.downloads&&!r.play).sort((a,b)=>b.views-a.views)[0];
 box.replaceChildren(make('h2','De la visita a la descarga'),cards);
 if(gap)box.append(make('p',gap.name+' suma '+gap.views+' vistas sin clics de descarga ni de Google Play. Comprueba los enlaces y la visibilidad del botón en móvil.','seo-warn'));
 box.append(make('p','Pulsa una ficha para filtrar el panel. Las acciones suman clics directos y salidas a Google Play. Pueden repetirse y no confirman instalaciones. Google se estima por dominios de referencia reconocidos, sin distinguir campañas de resultados orgánicos.','note'),tools,out);
}

async function read(path){
 const r=await fetch(path,{credentials:'omit',cache:'no-cache',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Respuesta '+r.status);
 return {text:await r.text(),blocked:/noindex|\bnone\b/i.test(r.headers.get('x-robots-tag')||''),redirect:r.redirected};
}
async function inspect(page,origin,urls){
 const issues=[],row={...page,issues,title:'',description:'',links:[]},url=origin+page.path;
 if(!urls.has(url))issues.push('Añadir al mapa');
 try{
  const {text,blocked,redirect}=await read(page.path);
  // Template contents are inert. Never insert remote markup into the admin page.
  const template=document.createElement('template');template.innerHTML=text;
  const root=template.content,all=s=>[...root.querySelectorAll(s)],one=s=>root.querySelector(s);
  row.title=one('title')?.textContent.trim();
  row.description=one('meta[name=description]')?.content.trim();
  if(redirect)issues.push('Revisar redirección');
  if(!row.title||all('title').length!==1)issues.push('Revisar título');
  if(!row.description)issues.push('Falta descripción');
  if(all('h1').length!==1||!one('h1')?.textContent.trim())issues.push('Revisar encabezado principal');
  if(all('link[rel=canonical]').length!==1||one('link[rel=canonical]')?.getAttribute('href')!==url)issues.push('Corregir dirección canónica');
  if(blocked||all('meta[name=robots],meta[name=googlebot]').some(m=>/noindex|\bnone\b/i.test(m.content)))issues.push('Indexación bloqueada');
  if(!one('meta[property="og:image"]')?.content)issues.push('Falta imagen social');
  if(all('script[src*="site-insights.js"]').length!==1)issues.push('Revisar medición');
  const schemas=all('script[type="application/ld+json"]');
  if(!schemas.length)issues.push('Faltan datos estructurados');
  for(const s of schemas)try{JSON.parse(s.textContent)}catch{issues.push('Datos estructurados ilegibles')}
  for(const a of all('a[href]'))try{const u=new URL(a.getAttribute('href'),url);if(u.origin===origin&&u.pathname!==page.path)row.links.push(u.pathname)}catch{}
 }catch(e){issues.push('No se pudo revisar · '+e.message)}
 return row;
}
export async function review({origin,pages},active,{make,table,downloadCSV}){
 if(!active())return;
 const box=document.querySelector('#seo-results'),status=make('p','Leyendo mapa y reglas de rastreo…');
 box.replaceChildren(status);
 const [map,robots]=await Promise.all(['/sitemap.xml','/robots.txt'].map(p=>read(p).catch(()=>null)));
 const xml=new DOMParser().parseFromString(map?.text||'','application/xml');
 const urls=new Set([...xml.querySelectorAll('loc')].map(e=>e.textContent.trim()));
 const rows=[],queue=pages.slice();
 await Promise.all(Array.from({length:4},async()=>{
  while(active()&&queue.length){
   rows.push(await inspect(queue.shift(),origin,urls));
   status.textContent='Revisadas '+rows.length+' de '+pages.length;
  }
 }));
 if(!active())return;
 const incoming=new Set(rows.flatMap(r=>r.links));
 for(const r of rows){
  for(const [key,label] of [['title','Título'],['description','Descripción']])if(r[key]&&rows.some(x=>x!==r&&x[key]===r[key]))r.issues.push(label+' duplicado');
  if(r.path!=='/'&&!incoming.has(r.path))r.issues.push('Añadir enlace interno estático');
 }
 rows.sort((a,b)=>b.issues.length-a.issues.length||a.name.localeCompare(b.name));
 const count=rows.filter(r=>r.issues.length).length,extra=[...urls].filter(u=>!pages.some(p=>origin+p.path===u));
 const panel=make('section',undefined,'panel'),out=make('div',undefined,'table-scroll'),toggle=make('input'),label=make('label'),save=make('button','Exportar revisión'),controls=make('div',undefined,'filters');
 toggle.type='checkbox';label.append(toggle,' Solo incidencias');controls.append(label,save);
 const headers=['Página','Título publicado','Revisión técnica'];
 save.onclick=()=>downloadCSV([headers,...rows.map(r=>[origin+r.path,r.title,r.issues.join(' · ')||'Correcto'])],'urysoft-revision.csv');
 const draw=()=>out.replaceChildren(toggle.checked&&!count?make('p','Sin incidencias en las páginas.'):table(headers,rows.filter(r=>!toggle.checked||r.issues.length).map(r=>{
  const link=make('a',r.name);link.href=r.path;link.target='_blank';link.rel='noopener';
  return [link,r.title,make('span',r.issues.join(' · ')||'Correcto',r.issues.length?'seo-warn':'seo-good')];
 })));
 toggle.onchange=draw;draw();
 panel.append(make('h2',(rows.length-count)+' de '+rows.length+' páginas sin incidencias'),make('p',new Date().toLocaleString('es')+' · '+urls.size+' direcciones en el mapa · '+(robots?.text.includes(origin+'/sitemap.xml')?'Mapa anunciado en robots.txt':'Revisar robots.txt')+' · '+extra.length+' direcciones fuera del catálogo.','note'));
 panel.append(make('p','Revisión del contenido recibido sin ejecutar scripts. Comprueba títulos, descripciones, encabezados, enlaces, dirección canónica, etiquetas de exclusión, imagen social, formato de datos estructurados y medición. La indexación real se consulta en Google.','note'),controls,out);
 box.replaceChildren(panel);
}
