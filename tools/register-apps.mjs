import {apps} from '../assets/catalog-admin.js';
import {readFileSync as read,writeFileSync as write,readdirSync,existsSync} from 'node:fs';
const catalog='assets/catalog-admin.js',origin='https://urysoft.pages.dev';
let source=read(catalog,'utf8'),map=read('sitemap.xml','utf8');
for(const id of readdirSync('apps').sort()){
 const path='/apps/'+id+'/',file='.'+path+'index.html';
 if(!/^[a-z0-9-]+$/.test(id)||!existsSync(file)||apps.some(x=>x.id===id||x.path===path))continue;
 let html=read(file,'utf8');
 if(!html.includes('rel="canonical" href="'+origin+path+'"')||/noindex/i.test(html)||!html.includes('data-app="'+id+'"'))continue;
 const name=html.match(/<title>([^<:|]+)/i)?.[1].trim()||id;
 if(!html.includes('site-insights.js')){
  if(!html.includes('</head>'))throw Error(file);
  write(file,html.replace('</head>','<script type="module" src="/assets/site-insights.js?v=coverage3"></script></head>'))
 }
 source=source.replace(/\n\];/,()=>',\n '+JSON.stringify({id,name,path})+'\n];');
 const entry='<url><loc>'+origin+path+'</loc></url>';
 map=map.replace(entry,'').replace(/\s*<url><loc>https:\/\/urysoft\.pages\.dev\/legacy\//,m=>'\n  '+entry+m)
}
if(source!==read(catalog,'utf8')){write(catalog,source);write('sitemap.xml',map)}
