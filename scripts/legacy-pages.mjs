// Run from the repository root after changing the Legacy catalog.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {legacyApps,pages} from '../assets/catalog-admin.js';
const origin='https://urysoft.pages.dev';
const rows=JSON.parse(readFileSync('legacy/index.html','utf8').match(/const rows=(.*);/)[1]);
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const json=s=>JSON.stringify(s).replaceAll('<','\\u003c');
for(const row of rows){
 const [id,name,list,video,apk]=row, path='/legacy/'+id+'/',url=origin+path;
 const file=legacyApps.find(a=>a.path===path)?.file;
 if(!file||file!==apk+'-Legacy-1.0.0.apk'||!existsSync('legacy/downloads/'+file))throw Error(id);
 const info=row.slice(-3),screens=list.split(' ').map(k=>'/legacy/media/'+id+'-'+k+'.webp'),icon='/legacy/media/'+id+'-icon.webp';
 for(const image of [...screens,icon])if(!existsSync('.'+image))throw Error(image);
 const title=esc(name)+' para Android | UrySoft Legacy';
 const desc=esc(info[0].length>159?info[0].slice(0,156).replace(/\s+\S*$/,'')+'…':info[0]);
 const crumbs=['UrySoft','UrySoft Legacy',name].map((n,i)=>({'@type':'ListItem',position:i+1,name:n,item:[origin+'/',origin+'/legacy/',url][i]}));
 mkdirSync('.'+path,{recursive:true});
 writeFileSync('.'+path+'index.html',`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${desc}"><link rel="canonical" href="${url}">
<meta property="og:url" content="${url}"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:image" content="${origin+icon}"><link rel="icon" href="${icon}">
<link rel="stylesheet" href="/legacy/detail.css"><script type="module" src="/assets/site-insights.js?v=coverage3"></script>
<script type="application/ld+json">${json({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs})}</script></head>
<body><header><a href="/"><img src="/assets/brand/logo-header-approved.svg?v=phoenix-2" alt="UrySoft" width="160"></a><select id="lang" aria-label="Idioma / Language"><option value="es">ES</option><option value="ca">CA</option><option value="en">EN</option></select><button aria-label="Tema / Theme">☀</button></header>
<main><a href="/legacy/#${id}">← UrySoft Legacy</a>
<article><img class="icon" src="${icon}" alt=""><h1>${esc(name)}</h1><p id="description">${esc(info[0])}</p>
<a class="download" href="/legacy/downloads/${file}" download>Descargar gratis · 1.0.0</a>
<p class="note" id="notice">Edición experimental sin anuncios ni pagos. Las funciones pueden variar respecto a la original.</p>
<a id="help" href="/ayuda/instalar-android/">Cómo instalar en Android</a></article>
<h2>La versión original</h2>${row.length>8?'<p id="original">'+esc(row[5])+'</p>':''}
${video?'<a id="video" href="https://www.youtube.com/watch?v='+video+'" rel="noopener" target="_blank">Vídeo original ↗</a>':''}
<div class="shots">${screens.map((s,i)=>'<a href="'+s+'" target="_blank" rel="noopener"><img src="'+s+'" loading="lazy" alt="'+esc(name)+' · '+(i+1)+'"></a>').join('')}</div>
<a href="/legacy/">← UrySoft Legacy</a></main>
<script type="module">import {init} from '/legacy/detail.js';init(${json(info)},${json(row.slice(5,8))})</script></body></html>`);
}
if(rows.length!==legacyApps.length)throw Error('Legacy catalog mismatch');
writeFileSync('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+pages.map(p=>'  <url><loc>'+origin+p.path+'</loc></url>').join('\n')+'\n</urlset>\n');
