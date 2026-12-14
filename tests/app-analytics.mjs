import assert from 'node:assert/strict';
import {normalizeEvent} from '../server/site-analytics.js';
import {apps} from '../assets/catalog-admin.js';
import {readFileSync} from 'node:fs';
for(const {path,id} of apps){
 const html=readFileSync('.'+path+'index.html','utf8');
 assert.equal(html.split('site-insights.js').length,2,path);
 for(const [event,from] of [['page',path],['engaged',path],['download',path],['download','/']]){
  const result=normalizeEvent({id:crypto.randomUUID(),path:from,target:id,event},new Request('https://urysoft.pages.dev/api/analytics'));
  assert.ok(result,path);
  if(event==='download')assert.equal(result.target,id)
 }
}
