const prefix='ironlog-home:'+self.registration.scope+':';
const version=prefix+'1.6.2';
const files=['./','./index.html','./style.css','./app.js','./engine.js','./motion.js','./catalog.js','./sunrise.svg','./rest_alarm.wav','./icon-180.png','./icon-192.png','./icon-512.png','./app.webmanifest'];
const urls=files.map(f=>new URL(f,self.registration.scope).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version);
  await Promise.all(urls.map(async url=>{
    const response=await fetch(url,{credentials:'same-origin',cache:'reload'});
    if(!response.ok||new URL(response.url).origin!==location.origin||(!url.endsWith('/')&&!url.endsWith('html')&&response.headers.get('content-type')?.includes('text/html')))throw Error('Missing app file');
    await cache.put(url,response);
  }));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==version)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  const url=new URL(req.url);
  if(req.mode==='navigate')url.search='';
  if(req.method!=='GET'||!urls.includes(url.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(version);
    const match=await cache.match(url.href,{ignoreVary:true});
    if(match)return match;
    const response=await fetch(req);
    if(response.status===200&&!response.redirected){
      try{await cache.put(url.href,response.clone())}catch{}
    }
    return response;
  })());
});
