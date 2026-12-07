// The only stored value is the portable Atlas v1 fragment. No caller-supplied destinations.
export default {
  async fetch(request,env){
    const url=new URL(request.url),atlas=new URL(env.ATLAS_URL);
    const cors={'Access-Control-Allow-Origin':atlas.origin,'Vary':'Origin','Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store'};
    const response=(text,status=200)=>new Response(text,{status,headers:cors});
    if(request.method==='POST'&&url.pathname==='/links'){
      if(request.headers.get('Origin')!==atlas.origin)return response('Origin unavailable',403);
      if(!request.headers.get('Content-Type')?.startsWith('text/plain'))return response('Expected a view fragment',415);
      if(!(await env.CREATES.limit({key:request.headers.get('CF-Connecting-IP')||'unknown'})).success)return response('Please try again later',429);
      const reader=request.body?.getReader();if(!reader)return response('Missing view',400);
      const chunks=[];let size=0;
      for(;;){
        const {value,done}=await reader.read();if(done)break;
        size+=value.length;if(size>9007){await reader.cancel();return response('View too large',413)}
        chunks.push(new TextDecoder().decode(value));
      }
      const fragment=chunks.join(''),m=/^view=1\.([A-Za-z0-9_-]{1,9000})$/.exec(fragment);
      if(!m)return response('Unsupported view',400);
      try{
        const state=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));
        if(!Array.isArray(state.c)||state.c.length!==5||!state.c.every(Number.isFinite)||!Array.isArray(state.a))return response('Invalid view',400);
        const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fragment)));
        const id=Array.from(digest.slice(0,10),b=>b.toString(16).padStart(2,'0')).join('');
        const existing=await env.SHARES.get(id);
        if(existing&&existing!==fragment)return response('Use the portable link',409);
        if(!existing)await env.SHARES.put(id,fragment,{metadata:{report:state.r===1}});
        return response(id);
      }catch(e){return response(e instanceof SyntaxError||e.name==='InvalidCharacterError'?'Invalid view':'Use the portable link',e instanceof SyntaxError||e.name==='InvalidCharacterError'?400:503)}
    }
    if(!['GET','HEAD'].includes(request.method)||!/^\/[a-f0-9]{20}$/.test(url.pathname))return response('Link unavailable',404);
    const {value,metadata}=await env.SHARES.getWithMetadata(url.pathname.slice(1));
    if(!value)return response('This link is unavailable. If it was just created, try again shortly.',404);
    const title=metadata?.report?'Take a look at this 852LAB report on Hong Kong.':'Take a look at this analysis view of Hong Kong.';
    const brand='852LAB — Powered by Urban Genetics',image=new URL('assets/harbour-share.png',atlas).href,icon=new URL('assets/Favicon.png',atlas).href;
    atlas.hash=value;
    const page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' · 852LAB</title><link rel="icon" href="'+icon+'"><meta property="og:type" content="website"><meta property="og:url" content="'+url.origin+url.pathname+'"><meta property="og:site_name" content="852LAB"><meta property="og:title" content="'+title+'"><meta property="og:description" content="'+brand+'"><meta property="og:image" content="'+image+'"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"></head><body><p>'+brand+'</p><a href="'+atlas.href+'">'+title+'</a><script>location.replace(document.querySelector("a").href)</script></body></html>';
    return new Response(request.method==='HEAD'?null:page,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'public, max-age=86400','Referrer-Policy':'no-referrer'}});
  }
};
