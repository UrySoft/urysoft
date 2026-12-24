const types=['song','artist','album','list','radio','cross','event','original']
const ok=id=>typeof id==='string'&&/^[a-zA-Z0-9]{2,20}$/.test(id)&&!/^L[a-f0-9]{18}$/.test(id)&&!Object.hasOwn(Object.prototype,id)
const clean=(v,n=100)=>typeof v==='string'?v.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,n):''
function art(v){
 try{
  const u=new URL(v)
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/^(?:[a-z0-9-]+\.)*(?:audius\.co|archive\.org|monophonic\.digital|open-audio-validator\.com|figment\.io|jamendo\.com|wikimedia\.org|phish\.in|phish\.com|audiuscloud\.com|audiusprod\.com)$/.test(u.hostname)&&v.length<500?u.origin+u.pathname:''
 }catch{return ''}
}
export function normalize(b){
 const kind=b.kind;if(!types.includes(kind))return
 const item={kind,title:clean(b.title),artist:clean(b.artist),original:clean(b.original),image:art(b.image)}
 if(['song','artist','original','album'].includes(kind)){
  if(!ok(b.id))return
  item.id=b.id
 }else if(kind==='list'){
  if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>1200||!b.ids.every(ok))return
  item.ids=[...new Set(b.ids)]
 }else if(kind==='radio'){
  if(!Array.isArray(b.styles)||!b.styles.length||b.styles.length>12||!b.styles.every(i=>Number.isInteger(i)&&i>=0&&i<12))return
  item.styles=b.styles
 }else if(kind==='cross'){
  item.genre=clean(b.genre);item.short=b.short===true;item.remix=b.remix===true
 }else{
  const e=b.event
  if(!Array.isArray(e)||!/^20\d\d-\d\d-\d\d$/.test(e[1])||!/^https:\/\/(lineupatlas\.com|vocadb\.net|utaitedb\.net|commusicenter\.com|musicbrainz\.org|tributosbarcelona\.com|www\.salarazzmatazz\.com|www\.sala-apolo\.com|www\.ticketmaster\.(?:com|fr|co\.uk))\//.test(e[4]))return
  item.event=[clean(e[0]),e[1],clean(e[2]),clean(e[3]),clean(e[4],600),'',clean(e[6],12),-1,!!e[8]]
 }
 return item
}
export async function resolve131(db,key){
 if(!/^[a-f0-9]{32}$/.test(key||''))return null
 const row=await db.prepare('SELECT body FROM covery_links131 WHERE code=? AND expires>?').bind(key,Date.now()).first()
 return row?JSON.parse(row.body):null
}
const escape=s=>String(s||'').replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';')
export function landing(request,key,item){
 const lang=(request.headers.get('Accept-Language')||'es').slice(0,2)
 const l=(es,ca,en)=>lang==='ca'?ca:lang==='es'?es:en
 const title=escape(item?.title||l('Enlace no disponible','Enllaç no disponible','Link unavailable'))
 const desc=escape([item?.artist,item?.original].filter(Boolean).join(' · ')||'Covery · Tribute and Cover Bands')
 const img=escape(item?.image||'https://urysoft.pages.dev/apps/covery/icon.svg')
 const deep='intent://urysoft.pages.dev/api/covery/listen?c='+key+'#Intent;scheme=https;package=com.urysoft.covery;end'
 const store='https://play.google.com/store/apps/details?id=com.urysoft.covery'+(item?'&amp;referrer=cv%3D'+key:'')
 return new Response(`<!doctype html><html lang="${l('es','ca','en')}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta property="og:title" content="${title} · Covery"><meta property="og:description" content="${desc}"><meta property="og:image" content="${img}"><title>${title} · Covery</title><style>*{box-sizing:border-box}body{display:grid;place-items:center;min-height:100svh;margin:0;padding:24px;color:white;font:16px system-ui;background:radial-gradient(ellipse at top,#402762,#100e1b 74%)}main{width:min(420px,100%);min-width:0;text-align:center;overflow-wrap:anywhere}b{font-size:27px;letter-spacing:-1px}small{color:#86eacb}img{display:block;width:min(64%,250px);aspect-ratio:1;object-fit:cover;margin:24px auto;border-radius:20px;box-shadow:0 12px 40px #0005}h1{font-size:27px;line-height:1.15;margin-bottom:8px}p{color:#d7cce3;line-height:1.5}a{display:block;color:white;padding:13px;border-radius:24px;margin:9px auto}a.cta{background:#c9afff;color:#170e29;font-weight:bold;text-decoration:none}a.play{border:1px solid #aa8fea;text-decoration:none}</style><main><b>Covery</b> <small>by UrySoft</small><img alt="" src="${img}"><h1>${title}</h1><p>${desc}</p>${item?'<a class="cta" href="'+deep+'">'+l('Abrir en Covery','Obre a Covery','Open in Covery')+'</a>':''}<a class="play" href="${store}">${l('Descargar en Google Play','Baixa de Google Play','Get it on Google Play')}</a><p>${l('Necesitas Covery 1.3.1 o posterior. Si no se abre al instalar, vuelve a pulsar el enlace recibido.','Cal Covery 1.3.1 o posterior. Després d’instal·lar, torna a tocar l’enllaç si cal.','Requires Covery 1.3.1 or later. If needed, tap the shared link again after installing.')}</p><a href="/apps/covery/">${l('Ver la ficha y otras descargas','Fitxa i altres descàrregues','App details and other downloads')}</a></main></html>`,{status:item?200:404,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','Content-Security-Policy':"default-src 'none'; img-src https:; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}})
}
