// All user-supplied values go through textContent.
export function coverifyPanel(request){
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
   const data=await request('coverify','POST',account?{id:account.id,page:offset}:{q:term,page:offset});
   if(g!==generation)return;
   const table=make('table'),head=table.createTHead().insertRow(),body=table.createTBody();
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
 el('filter').onsubmit=e=>{e.preventDefault();term=el('search').value.trim();render()};
 return {load:()=>render(null,page),clear};
}
