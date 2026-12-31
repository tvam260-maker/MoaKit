// 파일을 고쳐 올릴 때마다 아래 VERSION을 바꾸면 이용자의 앱이 다음 실행 때 새로 받는다
const VERSION='0b6e1f0ace',CACHE='app-'+VERSION,LATER='later';
const CORE=["./", "manifest.webmanifest", "app.js", "pwa.js", "parser.js", "xlsx.js", "pptx.js", "epub.js", "web.js", "sub.js", "emb.js", "aud.js", "icons/icon-192.png", "lib/pdf.min.js", "lib/pdf.worker.min.js", "lib/jszip.min.js", "lib/pako.min.js", "lib/cmaps-ko.json", "lib/fonts.json", "lib/manual.json", "wide.html", "edit.js", "cut.js", "conv.js", "p2d.js", "unmix.js", "book.js", "boot.js", "parts.js", "load.js", "side.js", "rec.js", "rec.html", "manifest-en.webmanifest", "lib/manual-en.json", "en/app.js", "en/aud.js", "en/book.js", "en/conv.js", "en/cut.js", "en/edit.js", "en/emb.js", "en/epub.js", "en/p2d.js", "en/parser.js", "en/pptx.js", "en/pwa.js", "en/sub.js", "en/ui.js", "en/web.js", "en/xlsx.js", "move.js", "en/move.js", "asr.js", "asr-w.js", "en/asr.js", "qcopy.js", "shelf.js", "marks.js", "wmemo.js", "upd.js", "aloud.js", "pairbox.js", "zipbox.js", "savedir.js", "wait.js", "lzh.js", "shot.js", "guard.js", "flat.js", "pair.html", "guide.html", "pair.js", "pair-read.js", "pair-align.js", "pair-lex.js", "pair-ai.js"];
// 처음 쓸 때 받는 이 앱의 파일과 지문. tests/check.py --fix가 적는다
const LIB={'icons/apple-180.png':'bOhMFCNGvE+abuWuKAMpgvAWqGROibIzkvVwFpYcovc=',
'icons/icon-512.png':'oBKEghXxfdhEbbZekJmWWsWaO9BxxHGM7rhTOYEMpbE=',
'icons/maskable-512.png':'RKD/RXx7dLmTvHU+FiJadCdwXWvlspdKWEuy5A6PbIc=',
'lib/LICENSE.txt':'OwOCILaYVksri0gscuIWh2g2QluZrQCLJ6jHE+Q+Egg=',
'lib/cmaps-etc.json':'PfdiRbe79Uvsx3FeqIhMHX279f8i8rKVdih1+1dWXtw=',
'lib/guide/aloud-1.webp':'N37R4s7lTPZIgbW5apkE3YzMswyApgFwJXNKHfn9cD8=',
'lib/guide/aloud-2.webp':'kWmYZiTkKagQ91A8pNsFr8N0J0tE0H3otmpj8vkCcOk=',
'lib/guide/ask.webp':'WkdXG7Rn011Fd4vNpaH53dJwy/RhQ+Vgjm/wW1FO5zA=',
'lib/guide/audio-1.webp':'Q3Ewdz4rt6ySCI8Gj6NEvMIJhrwYHe1MEuiVhakz47s=',
'lib/guide/audio-2.webp':'9vVafgIZDpnVpXIUxifes/c8XMxx3C1isaG/osDoyT0=',
'lib/guide/audio-3.webp':'XQoVRhT3sgeUEwhHfenRprTv4jL60SmpBgDG50LWqQM=',
'lib/guide/conv-1.webp':'wmca/wIZdGAEHrPnfXiZiNKT4wmKU1XooRUdnHDJ8Nw=',
'lib/guide/conv-2.webp':'JozTu11lgyLp5exxg5eROrBI+0WV6KYB+kvpCOMCjEw=',
'lib/guide/doc.webp':'6/D/vJ8sV0NXeuXUlSXD+qzh8sy0Jv2jXj1YndjmSLE=',
'lib/guide/edit-1.webp':'gqHoB1Rvw5BvUxCM09h3dF/FT41qxMEeX9+YeMpe7WU=',
'lib/guide/edit-2.webp':'Tf+X1GzQmhPYuAh4IRFkCM7kkpjIuVV4F+Yg6MgYCEg=',
'lib/guide/edit-3.webp':'Cz4HDFT89fJKzET8pCixrdK0wKgmcX+vr0xJl+SDAgc=',
'lib/guide/find-1.webp':'NgTD5zAYKkrKHoEpSDsfOI31wz9zS5Ol7Jk+y8tiJy8=',
'lib/guide/hero.webp':'TyMst8j24kT7pxBW7baeUmw7eoYWdDJX3MF2Eh6FmDE=',
'lib/guide/home.webp':'uJAezP0w4+KA422F1nyRfcMuD+lOGO4ONrzQATdNADk=',
'lib/guide/info.webp':'1u9GShDeVHfwziBoO959Zg+8ibu3ysVGdHIfPxpYSnY=',
'lib/guide/keep-1.webp':'AVhaq3kUl/gLPUjzqb/ness9KIh1jEqbegkQ4AaFFd0=',
'lib/guide/keep-2.webp':'PFV0pqhaicR73klqI1hrvTG3uSkwlcNmzMOUKrrHd+A=',
'lib/guide/keep-3.webp':'0xHa9a3cB/YgP2FWytsRBCncHcaIY+Bh2NpAYwpzxHc=',
'lib/guide/mark-1.webp':'sURPlUDkj3z0J/+YinrTBlVGLz2aDhJfXen+VwD3TZ4=',
'lib/guide/mark-2.webp':'EQfp6ftGVlgU1ochWkHjCri5cPZ/CevhVZUnqX4htaA=',
'lib/guide/mark-3.webp':'fgF/iSMNr4w1wbCNGC5RGJAB/8M7tRL8MWvsx19kPjk=',
'lib/guide/mark-4.webp':'kEf6lOSnXSlQvESVRN2NjF8EBO13J0VrauFwtaK/Itg=',
'lib/guide/media-1.webp':'LFUZtqPle18ve7ar5hjbpFEwXQaLZeX/vE5VVJWIbyc=',
'lib/guide/media-2.webp':'6N6Q+MAsd4O49CJIJGf2XVCyqJuYO6Q6Z4JnrOsA8kg=',
'lib/guide/moa-1.webp':'4Xd+eQhRq32EKKBYg6jYhUMYzG/RXAoUneJzBI9zFMk=',
'lib/guide/moa-2.webp':'PpcARXSQ3BO4tndoXgWFXw5kJwtouqyNPGQ6FJ+nKiE=',
'lib/guide/move.webp':'EJZYmZGBhIbMKLKtbraPG++NjWnXzoGL1mnDo5k9qVA=',
'lib/guide/ocr-1.webp':'KYUPLkrLa+wb9TARn1LKdWGXhp2J70KgtYoinUvKhfM=',
'lib/guide/ocr-2.webp':'voQW333EtBuSK/kzk9gn4/2O8jgaVgBwlasWkqBwR28=',
'lib/guide/ocr-3.webp':'x5EWTwfVlSwA2XxYitWCl8TU5lyFhr9wQGLXzJwKkn8=',
'lib/guide/pair-1.webp':'8WRCHyFATXOwdeRr6rkdehIaVQ5P/m3Kkmx/LDdY+Bs=',
'lib/guide/pair-2.webp':'87RMdlS22HGYiN9uqMUu0E22WYvGXXhMBk39KM1D9ww=',
'lib/guide/pair-3.webp':'oQIb+5N+HzOpd1NrPSpbtN+oNMDXzWi3FGsXp9kmdvc=',
'lib/guide/pc.webp':'9UIOm49hcmeN6EUukFkHEssQCKR1LYNTF7zxPzWnpV0=',
'lib/guide/shot-1.webp':'40A9nkxYeOQl5xUOT2OYZsu9U64A51J3sV5eeD6E/aI=',
'lib/guide/shot-2.webp':'0ESSoEXX4Gv87JMOnURwI9zGK7C+TfRHFR/aNvUvznQ=',
'lib/guide/shot-3.webp':'ntwMqbvMQUBvRZblQdXokIDXXu1wlgB5WiVWPDwbfvU=',
'lib/guide/view-1.webp':'Sac2NoAJB2ofbs4v7f/Tcmx8dTstcc3dyh3TEbgzwxg=',
'lib/guide/view-2.webp':'bOyKlO+bsq1W8qfVxvIlLBucf3jXBri4Q7GWNpPVOg0=',
'lib/guide/view-3.webp':'utjqF8b8EjIVMPqqJfS7diYZn4v/rAQk0L+VkoWoHXg=',
'lib/guide/view-4.webp':'B76csTJ3tcGJWxBw9onzLKz075eaYgK6L7Yj6KfrLUA=',
'lib/guide/write-1.webp':'61pNnm9j1ODp6OGQNLmqR4Jz7VA03YgwnOIZs+pvL5k=',
'lib/guide/write-2.webp':'omIfDidAJLWiTvEvNoMCHKscAnHWVgSxyRBsCthvYAc=',
'lib/guide/zip.webp':'vXlLE6FiiPOyYWlbJHMN0O2TBxpaqA4berxgowXRCJU=',
'lib/hanzi.json':'FuGjFC3sYoCWmiaQtl0/qauen2VpRtxZExqRfq9DGVY=',
'lib/jbig2_nowasm_fallback.js':'BMeVpmV6RVOmS3geo+hSViA9kTw7cbcrhfo84AYi9Fg=',
'lib/ocr-chi_sim.json':'am6IUunvVbfeZuKKiZavOKKf+atNrbvfjoTkrBPKVTQ=',
'lib/ocr-chi_tra.json':'mVN80+yrNTcr6hdy+77sf5ebqbpSoDRCXH5mQHlkfAE=',
'lib/ocr-eng.json':'FRb8STCKJvtvZk7J5AYXilm+qw/7RxpqbeX1yjoIyeg=',
'lib/ocr-kor.json':'0ZoYe6KHyNela7xYfgyQw337+8bLdfmzysU4Xk4Iro0=',
'lib/openjpeg_nowasm_fallback.js':'D5mEGYGdpEkdgwIiKqni/ySUaFZBqipsIcN2DCnz4xk=',
'lib/wasm.json':'ZLBwRnnVq1ABqq3Y5EtNH/s0+YoFvGrWO3ONeB9vT9k='};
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
    const c=await caches.open(CACHE),hit=r.mode==='navigate'&&!/(wide|rec|pair|guide)\.html/.test(r.url)?await c.match('./'):await c.match(r,{ignoreSearch:true});if(hit)return hit;
    return own(r)})());return}
  if(/^(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname))e.respondWith(keep(r));
});
// 지문이 있는 부품은 받은 것도 보관해 둔 것도 견주어 보고, 다르면 버린다
async function part(r,h){const l=await caches.open(LATER),same=async x=>{if(!x||x.type==='opaque'||!x.ok)return null;const b=await x.arrayBuffer();return await partSum(b)===h?new Response(b,{status:200,headers:{'Content-Type':x.headers.get('Content-Type')||'text/javascript','Access-Control-Allow-Origin':'*'}}):null};
  const old=await l.match(r.url),ok=await same(old);if(ok)return ok;if(old)await l.delete(r.url);
  const x=await fetch(r.url,{mode:'cors',credentials:'omit',cache:old?'reload':'default'});if(!x.ok)return x;const y=await same(x);if(!y){console.error('part changed',r.url);return Response.error()}
  l.put(r.url,y.clone()).catch(()=>{});return y}
// 이 앱의 파일: 보관해 둔 것의 지문이 이 판의 것과 같을 때만 쓰고, 다르면 새로 받는다. 받을 수 없으면(인터넷 없음) 있던 것을 쓴다
async function own(r){const u=r.url.split(/[?#]/)[0],h=LIB[u.slice(new URL('./',location).href.length)];if(!h)return fetch(r);
  const l=await caches.open(LATER),old=await l.match(u);if(old&&old.headers.get('X-Sum')===h)return old;
  const wrap=(b,x)=>new Response(b,{headers:{'Content-Type':x.headers.get('Content-Type')||'application/octet-stream','X-Sum':h}}),put=y=>{l.put(u,y.clone()).catch(()=>{});return y};
  if(old){const b=await old.clone().arrayBuffer();if(await partSum(b)===h)return put(wrap(b,old))}
  let x;try{x=await fetch(u,{cache:'no-cache'})}catch(e){if(old)return old;throw e}
  if(!x.ok)return old||x;const b=await x.clone().arrayBuffer();return await partSum(b)===h?put(wrap(b,x)):x}
async function keep(r){const h=partHash(r.url);if(h)return part(r,h);const l=await caches.open(LATER),hit=await l.match(r.url);if(hit)return hit;const x=await fetch(r);if(x.ok||x.type==='opaque')l.put(r.url,x.clone()).catch(()=>{});return x}
// 공유 시트에서 온 파일을 기기 안에 잠시 두고 앱 화면으로 넘긴다
async function receive(r){
  try{const f=(await r.formData()).getAll('files').filter(x=>x instanceof File&&x.size),c=await caches.open('shared');for(const k of await c.keys())await c.delete(k);
    let i=0;for(const x of f)await c.put('shared-'+String(i++).padStart(3,'0'),new Response(x,{headers:{'Content-Type':x.type||'application/octet-stream','X-Name':encodeURIComponent(x.name||'file')}}))}catch(e){console.error(e)}
  return Response.redirect('./?shared=1',303);
}
