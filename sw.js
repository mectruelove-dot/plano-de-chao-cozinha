const CACHE='plano-de-chao-v51';
const SHELL=['./','./index.html','./styles.css?v=51','./seed-data.js?v=51','./app.js?v=51','./manifest.webmanifest','./sobre.html','./sobre.css?v=51','./fonts/barlow-condensed-700.woff2','./icons/icon.svg','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/atalho-foto.png','./icons/atalho-rotas.png','./icons/atalho-lancar.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE&&x!=='plano-share').map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// Fotos compartilhadas da galeria (Web Share Target): guarda e abre o app para escolher onde salvar.
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='POST'||u.origin!==location.origin||!u.pathname.endsWith('/share-target'))return;
e.respondWith((async()=>{let n=0;try{const f=await r.formData(),files=f.getAll('photos').filter(x=>x&&x.size),c=await caches.open('plano-share'),ts=Date.now();
for(const x of files){await c.put('./shared/'+ts+'-'+n,new Response(x,{headers:{'content-type':x.type||'image/jpeg','x-name':encodeURIComponent(x.name||'foto.jpg')}}));n++}}catch(err){}
return Response.redirect(new URL('./?share='+n,self.location).href,303)})())});
// Rede primeiro (até 3 s) para a versão nova aparecer logo; sem internet, usa o cache.
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||u.pathname.endsWith('/version.json'))return;
const nav=r.mode==='navigate',cached=()=>caches.match(r,{ignoreSearch:nav}).then(hit=>hit||(nav?caches.match('./index.html'):Response.error()));
e.respondWith(new Promise(done=>{let over=false;const t=setTimeout(()=>{over=true;cached().then(done)},3000);
fetch(r).then(res=>{if(res.ok){const c=res.clone();caches.open(CACHE).then(x=>x.put(r,c))}clearTimeout(t);if(!over)done(res)}).catch(()=>{clearTimeout(t);if(!over)cached().then(done)})}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const g=(e.notification.data&&e.notification.data.go)||'';e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{const w=l.find(c=>'focus'in c);if(w){if(g)w.postMessage({go:g});return w.focus()}return self.clients.openWindow(g?'./?go='+g:'./')}))});
