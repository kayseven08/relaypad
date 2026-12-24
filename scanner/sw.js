// Cache the public scanner only. Manager status, tokens and input never enter it.
const root=new URL('./',self.location.href)
const prefix='relaypad-scan:'+root.pathname+':'
const name=prefix+'2'
const assets=['./','index.html','scan.js','target.js','jsQR.js','manifest.webmanifest','icon-192.png','icon-512.png']
  .map(file=>new URL(file,root).href)
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(name).then(cache=>cache.addAll(assets)).then(()=>self.skipWaiting()))
})
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==name)
    .map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
})
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||!assets.includes(event.request.url))return
  event.respondWith((async()=>{
    const cache=await caches.open(name)
    try{
      const response=await fetch(event.request)
      if(response.ok)await cache.put(event.request,response.clone()).catch(()=>{})
      return response
    }catch{
      return await cache.match(event.request)||Response.error()
    }
  })())
})
