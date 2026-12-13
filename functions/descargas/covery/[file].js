const files = new Map([['Covery-1.0.0.apk', ['1.0.0',31618838]], ['Covery-1.1.1.apk', ['1.1.1',31640048]]]);
export async function onRequest({request,env}) {
  const name=new URL(request.url).pathname.split('/').pop();
  if(!files.has(name))return new Response(null,{status:404});
  const [version,size]=files.get(name);
  if(new URL(request.url).pathname !== '/descargas/covery/'+name) return new Response(null,{status:404});
  if(!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
  const headers = {'Content-Type':'application/vnd.android.package-archive','Content-Disposition':'attachment; filename="'+name+'"','Content-Length':String(size),'Cache-Control':'public, max-age=86400, immutable','X-Content-Type-Options':'nosniff'};
  const parts = await Promise.all(Array.from({length:6},(_,i)=>env.ASSETS.fetch(new URL('/descargas/covery/'+version+'/'+i+'.bin',request.url).href,{method:request.method})));
  if(parts.some((r,i)=>r.status!==200 || Number(r.headers.get('Content-Length'))!==Math.min(6000000,size-i*6000000))) return new Response('Download unavailable',{status:503,headers:{'Cache-Control':'no-store'}});
  if(request.method==='HEAD') return new Response(null,{headers});
  const stream=new FixedLengthStream(size);
  (async()=>{
    for(const part of parts) await part.body.pipeTo(stream.writable,{preventClose:true});
    await stream.writable.close();
  })().catch(()=>stream.writable.abort().catch(()=>{}));
  return new Response(stream.readable,{headers});
}