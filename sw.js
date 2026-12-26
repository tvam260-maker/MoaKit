// 파일을 고쳐 올릴 때마다 아래 VERSION을 바꾸면 이용자의 앱이 다음 실행 때 새로 받는다
const VERSION='6e39a5e963',CACHE='app-'+VERSION,LATER='later';
const CORE=["./", "manifest.webmanifest", "app.js", "pwa.js", "parser.js", "xlsx.js", "pptx.js", "epub.js", "web.js", "sub.js", "emb.js", "aud.js", "icons/icon-192.png", "lib/pdf.min.js", "lib/pdf.worker.min.js", "lib/jszip.min.js", "lib/pako.min.js", "lib/cmaps-ko.json", "lib/fonts.json", "lib/manual.json", "wide.html", "edit.js", "cut.js", "conv.js", "p2d.js", "book.js", "boot.js", "parts.js", "load.js", "side.js", "rec.js", "rec.html", "manifest-en.webmanifest", "lib/manual-en.json", "en/app.js", "en/aud.js", "en/book.js", "en/conv.js", "en/cut.js", "en/edit.js", "en/emb.js", "en/epub.js", "en/p2d.js", "en/parser.js", "en/pptx.js", "en/pwa.js", "en/sub.js", "en/ui.js", "en/web.js", "en/xlsx.js", "move.js", "en/move.js", "asr.js", "asr-w.js", "en/asr.js", "qcopy.js", "shelf.js", "marks.js", "wmemo.js", "upd.js", "aloud.js", "pairbox.js", "shot.js", "guard.js", "flat.js", "pair.html", "pair.js", "pair-read.js", "pair-align.js", "pair-lex.js", "pair-ai.js"];
// Word 표시 모듈은 미리 받아 두고(실패해도 설치는 된다), OCR·HEIC·TIFF 모듈은 처음 쓸 때 저장한다
importScripts('parts.js');
const EXTRA=['https://cdn.jsdelivr.net/npm/docx-preview@0.3.5/dist/docx-preview.min.js'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(CACHE);await c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})));
  await Promise.allSettled(EXTRA.map(u=>part(new Request(u),partHash(u))));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('app-')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url),mine=u.origin===location.origin;
  if(r.method==='POST'&&mine&&u.pathname.endsWith('/share')){e.respondWith(receive(r));return}
  if(r.method!=='GET')return;
  if(mine){e.respondWith((async()=>{
    const c=await caches.open(CACHE),hit=r.mode==='navigate'&&!/(wide|rec|pair)\.html/.test(r.url)?await c.match('./'):await c.match(r,{ignoreSearch:true});if(hit)return hit;
    return keep(r)})());return}
  if(/^(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname))e.respondWith(keep(r));
});
// 지문이 있는 부품은 받은 것도 보관해 둔 것도 견주어 보고, 다르면 버린다
async function part(r,h){const l=await caches.open(LATER),same=async x=>{if(!x||x.type==='opaque'||!x.ok)return null;const b=await x.arrayBuffer();return await partSum(b)===h?new Response(b,{status:200,headers:{'Content-Type':x.headers.get('Content-Type')||'text/javascript','Access-Control-Allow-Origin':'*'}}):null};
  const old=await l.match(r.url),ok=await same(old);if(ok)return ok;if(old)await l.delete(r.url);
  const x=await fetch(r.url,{mode:'cors',credentials:'omit',cache:old?'reload':'default'});if(!x.ok)return x;const y=await same(x);if(!y){console.error('part changed',r.url);return Response.error()}
  l.put(r.url,y.clone()).catch(()=>{});return y}
async function keep(r){const h=partHash(r.url);if(h)return part(r,h);const l=await caches.open(LATER),hit=await l.match(r.url);if(hit)return hit;const x=await fetch(r);if(x.ok||x.type==='opaque')l.put(r.url,x.clone()).catch(()=>{});return x}
// 공유 시트에서 온 파일을 기기 안에 잠시 두고 앱 화면으로 넘긴다
async function receive(r){
  try{const f=(await r.formData()).getAll('files').filter(x=>x instanceof File&&x.size),c=await caches.open('shared');for(const k of await c.keys())await c.delete(k);
    let i=0;for(const x of f)await c.put('shared-'+String(i++).padStart(3,'0'),new Response(x,{headers:{'Content-Type':x.type||'application/octet-stream','X-Name':encodeURIComponent(x.name||'file')}}))}catch(e){console.error(e)}
  return Response.redirect('./?shared=1',303);
}
