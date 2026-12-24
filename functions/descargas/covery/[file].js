const files = new Map([['Covery-1.0.0.apk', ['1.0.0',31618838]], ['Covery-1.1.1.apk', ['1.1.1',31640048]], ['Covery-1.2.0.apk',['1.2.0',32234163]], ['Covery-1.3.2.apk',['1.3.2',32320561]]]);
export async function onRequest({request,env}) {
  const name=new URL(request.url).pathname.split('/').pop();
  if(!files.has(name))return new Response(null,{status:404});
  const [version,size]=files.get(name);
  if(new URL(request.url).pathname !== '/descargas/covery/'+name) return new Response(null,{status:404});
  if(!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
  const headers = {'Content-Type':'application/vnd.android.package-archive','Content-Disposition':'attachment; filename="'+name+'"','Content-Length':String(size),'Cache-Control':'public, max-age=86400, immutable','X-Content-Type-Options':'nosniff'};
  if(request.method==='HEAD')return new Response(null,{headers});
  // Static bindings can stream a part without a Content-Length header.
  const chunks=await Promise.all(Array.from({length:6},async (_,i)=>{
    const part=await env.ASSETS.fetch(new URL('/descargas/covery/'+version+'/'+i+'.bin',request.url).href);
    if(part.status!==200)return null;
    const bytes=await part.arrayBuffer();
    return bytes.byteLength===Math.min(6000000,size-i*6000000)?new Uint8Array(bytes):null;
  }));
  if(chunks.some(x=>!x))return new Response('Download unavailable',{status:503,headers:{'Cache-Control':'no-store'}});
  const stream=new FixedLengthStream(size);
  const writer=stream.writable.getWriter();
  (async()=>{for(const chunk of chunks)await writer.write(chunk);await writer.close()})().catch(()=>writer.abort().catch(()=>{}));
  return new Response(stream.readable,{headers});
}
