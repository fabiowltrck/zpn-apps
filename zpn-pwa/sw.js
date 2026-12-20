/* Z Polski Network V8.1.76 — inicialização cache-first.
 * O aplicativo é prioritariamente local. Atualizações são controladas por versão do SW.
 * Dados do usuário (localStorage/IndexedDB) NÃO são removidos aqui.
 */
const VERSION='zpn-v8-1-76-android-ajuste-1';
const APP_CACHE=VERSION+'-app';
const CDN_CACHE=VERSION+'-remote';
const CORE=['./','./index.html','./manifest.webmanifest','./icons/zpn-192.png','./icons/zpn-512.png','./icons/zpn-apple-180.png'];
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(APP_CACHE);
  await cache.addAll(CORE);
  // Sem download dos CDNs durante a instalação; não atrasar a ativação por servidores externos.
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const names=await caches.keys();
 // Limpar apenas caches ZPN antigos, nunca caches de outros apps.
 await Promise.all(names.filter(n=>n.startsWith('zpn-v')&&!n.startsWith(VERSION)).map(n=>caches.delete(n)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET')return;
 const url=new URL(req.url);
 const sameOrigin=url.origin===self.location.origin;
 if(sameOrigin){
  event.respondWith((async()=>{
   const cache=await caches.open(APP_CACHE);
   if(req.mode==='navigate'){
    // Abre primeiro a cópia instalada, sem esperar rede (inclui a rota / do PWA).
    const installed=await cache.match('./index.html');
    if(installed)return installed;
    const existing=await cache.match(req);
    if(existing)return existing;
    try{
     const res=await fetch(req);
     if(res.ok)await cache.put('./index.html',res.clone());
     return res;
    }catch(e){return Response.error();}
   }
   const stored=await cache.match(req);
   if(stored)return stored;
   try{
    const res=await fetch(req);
    if(res.ok)await cache.put(req,res.clone());
    return res;
   }catch(e){return Response.error();}
  })());
  return;
 }
 if(url.protocol==='https:'){
  event.respondWith((async()=>{
   const cache=await caches.open(CDN_CACHE);
   const cached=await cache.match(req);
   if(cached)return cached;
   try{
    // CDN somente na primeira utilização online; visitas seguintes recuperam do cache.
    const response=await fetch(req);
    if(response.ok||response.type==='opaque'){
     try{await cache.put(req,response.clone());}catch(e){}
    }
    return response;
   }catch(e){return Response.error();}
  })());
 }
});

/* Preparação oportunista: exige primeira abertura online. Nunca bloqueia a instalação. */
const ZPN_EXTERNAL_8156=[
 'https://cdn.tailwindcss.com',
 'https://cdn.jsdelivr.net/npm/chart.js',
 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
 'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap'
];
self.addEventListener('message',event=>{
 if(event.data?.type!=='ZPN_PREPARE_EXTERNAL_V8156')return;
 event.waitUntil((async()=>{
  const cache=await caches.open(CDN_CACHE);
  await Promise.allSettled(ZPN_EXTERNAL_8156.map(async url=>{
   if(await cache.match(url))return;
   const ctrl=new AbortController();
   const timeout=setTimeout(()=>ctrl.abort(),9000);
   try{
    const res=await fetch(new Request(url,{mode:'no-cors',credentials:'omit',signal:ctrl.signal}));
    if(res.ok||res.type==='opaque')await cache.put(url,res.clone());
   }catch(e){/* recurso ficará dependente da próxima utilização online */}
   finally{clearTimeout(timeout)}
  }));
 })());
});
