// All user-supplied values go through textContent.
export function coveryPanel(request){
 const el=id=>document.getElementById('cv-'+id);
 const make=(tag,label)=>{const n=document.createElement(tag);n.textContent=label??'';return n};
 const time=stamp=>new Date(stamp).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'});
 function action(label,fn){const b=make('button',label);b.type='button';b.onclick=fn;return b}
 let generation=0,term='',page=0;
 function clear(){generation++;el('data').replaceChildren();el('filter').reset();el('status').textContent='';page=0;term=''}
 async function render(account=null,offset=0){
  const g=++generation,box=el('data'),status=el('status');
  box.replaceChildren();status.textContent='Cargando…';
  try{
   const data=await request('covery','POST',account?{id:account.id,page:offset}:{q:term,page:offset});
   if(g!==generation)return;
   box.append(action("Catálogo y sugerencias",()=>catalog()),action("Enlaces y uso",metrics131));const table=make('table'),head=table.createTHead().insertRow(),body=table.createTBody();
   const labels=account?['Fecha','Acción','Tema','Intérprete']:['Cuenta','Registro','Último uso','Actividad compartida','Escuchas'];
   for(const s of labels)head.append(make('th',s));
   const row=cells=>{const tr=body.insertRow();for(const cell of cells)tr.insertCell().append(cell instanceof Node?cell:String(cell))};
   if(account){
    status.textContent=account.email+' · Últimas actividades guardadas';
    box.append(action('Volver a las cuentas',()=>render(null,page)));
    const kinds={play:'Reproducción',favorite:'Añadió a favoritos',unfavorite:'Quitó de favoritos'};
    for(const ev of data.activity)row([time(ev.stamp),kinds[ev.kind]||ev.kind,ev.title,ev.artist]);
   }else{
    page=offset;status.textContent=data.total+' cuentas · Pulsa el nombre para consultar su actividad.';
    for(const u of data.users){
     const link=action(u.alias||u.email,()=>render(u));link.title=u.email;
     const name=make('div');name.append(link,make('div',u.alias?u.email:''),make('small',u.linked?'Google vinculado':'Correo sin verificar'));
     row([name,time(u.created),time(u.seen),u.sharing?'Activada':'Desactivada',u.plays]);
    }
   }
   const wrap=make('div');wrap.className='cv-scroll';wrap.append(table);
   box.append(body.rows.length?wrap:make('p',account?'Sin actividad guardada.':'Sin cuentas para esta búsqueda.'));
   if(offset>0)box.append(action('Anterior',()=>render(account,offset-1)));
   if(account?data.more:data.total>(offset+1)*50)box.append(action('Siguiente',()=>render(account,offset+1)));
  }catch(e){if(g===generation)status.textContent='No se han podido consultar las cuentas.'}
 }
 async function catalog(page=0,decision={}){
  const g=++generation,box=el('data'),status=el('status');
  status.textContent='Cargando catálogo…'
  try{
   const data=await request('covery','POST',{catalog:'1',page,...decision})
   if(g!==generation)return
   status.textContent='Catálogo de distribución y revisiones'
   box.replaceChildren(action('Ver cuentas',()=>render()),make('h2','Covery '+data.baseline.version))
   const metrics=make('div');metrics.className='cv-metrics'
   for(const [name,value] of Object.entries(data.baseline.metrics)){
    const metric=make('div');metric.append(make('strong',value.toLocaleString('es-ES')),make('span',name));metrics.append(metric)
   }
   box.append(metrics)
   box.append(make('p',data.health?.lastRun?'Última sincronización · '+time(data.health.lastRun)+' · '+data.health.added+' altas de '+data.health.checked+' candidatas · '+data.health.sources+' de 6 búsquedas completadas':'Primera sincronización pendiente'))
   box.append(make('h3','Altas en la nube antes del filtro local'))
   for(const row of data.growth)box.append(make('p',row.date+' · '+row.n))
   box.append(make('h2','Sugerencias e historial'))
   if(!data.rows.length)box.append(make('p','Sin sugerencias'))
   for(const row of data.rows){
    const card=make('article'),pending=row.status==='pending',inputs=[]
    card.className='cv-review';card.append(make('h3',row.performer+' · '+row.track),make('p',time(row.decided||row.created)+' · '+({pending:'Pendiente',accepted:'Aceptada',rejected:'Rechazada'})[row.status]))
    const values=JSON.parse(row.body||row.proposal),prior=JSON.parse(row.old)||[]
    for(const [i,title] of ['Título','Artista','Álbum','Año'].entries()){
     const label=make('label',title+' · '+(prior[i]||'—')+' → ')
     const input=make('input');input.value=values[i];input.disabled=!pending;input.maxLength=i===3?4:180;inputs.push(input);label.append(input);card.append(label,make('br'))
    }
    if(pending)for(const [key,name] of [['accepted','Aprobar cambios'],['rejected','Rechazar']])card.append(action(name,()=>catalog(page,{key:row.id,decision:key,values:JSON.stringify(inputs.map(i=>i.value))})))
    box.append(card,make('hr'))
   }
   if(page)box.append(action('Anterior',()=>catalog(page-1)))
   if(data.more)box.append(action('Siguiente',()=>catalog(page+1)))
  }catch{if(g===generation)status.textContent='No se pudo completar. Revisa los campos y actualiza la lista.'}
 }
 async function metrics131(){
  const g=++generation,box=el('data'),status=el('status')
  box.replaceChildren(action('Volver a las cuentas',()=>render(null,page)))
  status.textContent='Cargando…'
  try{
   const data=await request('covery','POST',{metrics:'1'})
   if(g!==generation)return
   status.textContent='Últimos 30 días · Solo cuentas que aceptaron estadísticas de uso'
   box.append(make('p','Se cuentan acciones, no personas. Abrir el menú no confirma un envío. Las aperturas se cuentan al recuperar el enlace en Covery.'))
   const labels={menu:'Menús de compartir abiertos',open:'Enlaces abiertos en Covery',install:'Primeras aperturas desde Google Play con enlace',listen:'Escuchas iniciadas desde enlaces',play:'Pistas reproducidas',artist:'Intérpretes',genre:'Estilos musicales',cast:'Reproducciones en Chromecast',effect:'Visualizaciones seleccionadas',feature:'Secciones abiertas'}
   for(const [k,name] of Object.entries(labels)){
    const rows=data.rows.filter(r=>r.kind===k)
    box.append(make('h3',name+' · '+(rows[0]?.overall||0)))
    for(const r of rows)box.append(make('p',(r.label||'Covery')+' · '+r.n))
   }
  }catch{if(g===generation)status.textContent='No se pudieron cargar las estadísticas'}
 }
 el('filter').onsubmit=e=>{e.preventDefault();term=el('search').value.trim();render()};
 return {load:()=>render(null,page),clear};
}

