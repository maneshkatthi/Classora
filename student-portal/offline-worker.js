// Vite injects CACHE and the exact static build allowlist.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(ASSETS.map(path => new Request(path, {cache:'reload'})))))
})
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    for(const name of await caches.keys()){
      if(name.startsWith('classora-shell-') && name!==CACHE) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const req=event.request
  const url=new URL(req.url)
  if(req.method!=='GET'||url.origin!==self.location.origin) return
  const navigation=req.mode==='navigate' && /^\/(?:index\.html|browse|subjects|dashboard|present\/[^/]+)?\/?$/.test(url.pathname)
  if(!navigation && (!ASSETS.includes(url.pathname)||url.search)) return
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE)
    const cached=await cache.match(navigation?'/index.html':url.pathname)
    return cached||fetch(req)
  })())
})
