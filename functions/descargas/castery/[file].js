import manifest from '../../../updates/castery.json';
export async function onRequest({request,env,params}){
 const file='Castery-'+manifest.versionName+'.apk';
 if(params.file!==file||manifest.status!=='published')return new Response(null,{status:404});
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
 const total=manifest.size,chunk=manifest.chunkSize;
 const range=request.headers.get('Range');
 let start=0,end=total-1;
 if(range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(!m||(!m[1]&&!m[2]))return new Response(null,{status:416});
  if(!m[1])start=Math.max(0,total-Number(m[2]));
  else {start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]));}
  if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+total}});
 }
 const headers={'Content-Type':'application/vnd.android.package-archive','Content-Disposition':'attachment; filename="'+file+'"','Content-Length':String(end-start+1),'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'};
 if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+total;
 let pos=start;
 const stream=request.method==='HEAD'?null:new ReadableStream({
  async pull(controller){
   const i=Math.floor(pos/chunk),url=new URL('/castery-files/'+file+'.'+i,request.url);
   const r=await env.ASSETS.fetch(new Request(url));
   if(!r.ok)throw Error('Missing part');
   const part=new Uint8Array(await r.arrayBuffer());
   if(part.length!==Math.min(chunk,total-i*chunk))throw Error('Wrong part size');
   const next=Math.min(end+1,(i+1)*chunk);
   controller.enqueue(part.subarray(pos-i*chunk,next-i*chunk));pos=next;
   if(pos>end)controller.close();
  }
 });
 return new Response(stream,{headers,status:range?206:200});
}
