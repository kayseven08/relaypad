// Only immutable public UI assets belong here. Never cache manager replies or pairing URLs.
const root=new URL('./',self.location.href)
const prefix='relaypad-scan:'+root.pathname+':'
const name=prefix+'local-v4'
const assets=['./','scan.js','target.js','jsQR.js','manifest.webmanifest','icon-192.png','icon-512.png']
  .map(file=>new URL(file,root).href)

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(name)
    await Promise.all(assets.map(async url=>{
      const response=await fetch(url,{cache:'reload'})
      if(!response.ok || new URL(response.url).origin!==root.origin)throw Error('Cannot cache '+url)
      // Pages canonicalizes play.html to /play. Cache the final content without its redirect chain.
      const clean=response.redirected?new Response(response.body,{headers:response.headers}):response
      await cache.put(url,clean)
    }))
    await self.skipWaiting()
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==name)
    .map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
})
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return
  let url=event.request.url
  if(url===new URL('index.html',root).href)url=root.href
  if(url===new URL('play',root).href)url=new URL('play.html',root).href
  if(!assets.includes(url))return
  event.respondWith(caches.open(name).then(async cache=>await cache.match(url)||fetch(event.request)))
})
