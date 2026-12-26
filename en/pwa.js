const $=i=>document.getElementById(i),ua=navigator.userAgent,alone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(e=>console.error('sw',e));

if(new URLSearchParams(location.search).has('shared'))(async()=>{
  history.replaceState(null,'','./');
  try{const c=await caches.open('shared'),files=[];
    for(const k of await c.keys()){const r=await c.match(k);files.push(new File([await r.blob()],decodeURIComponent(r.headers.get('X-Name')||'file'),{type:r.headers.get('Content-Type')||''}));await c.delete(k)}
    if(files.length)window.openFiles(files);else{$('hint').hidden=false;$('hint').textContent="The shared file was not received. Choose it again with \"Open file\"."}
  }catch(e){console.error(e)}
})();
window.launchQueue?.setConsumer(async p=>{if(p.files?.length)window.openFiles(await Promise.all(p.files.map(f=>f.getFile())))});

let ask=null;const btn=$('install'),hint=$('hint'),tell=t=>{hint.hidden=false;hint.textContent=t};
const inApp=/KAKAOTALK|FBAN|FBAV|Instagram|NAVER\(inapp|Line\//i.test(ua),ios=/iPhone|iPad|iPod/.test(ua)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
btn.hidden=alone();
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;btn.hidden=alone()});
addEventListener('appinstalled',()=>{btn.hidden=true;tell("Installed. Open it from the icon on your home screen.")});
btn.addEventListener('click',async()=>{
  if(ask){ask.prompt();const r=await ask.userChoice;ask=null;if(r.outcome!=='accepted')tell("Installation was cancelled. You can do it again from the browser menu.");return}
  if(inApp&&/Android/i.test(ua)){location.href=`intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;tell("Open this address in Chrome, then press \"Install app\".")}
  else if(ios)tell(inApp?"Open this address in Safari, then press Share → \"Add to Home Screen\".":"Press the Share button below → \"Add to Home Screen\". On iPhone, files cannot be received from the share menu: open the app, then use \"Open file\".");
  else tell("In the browser menu (⋮), press \"Add to Home screen\" or \"Install app\". If it is already installed, open it from your home screen.");
});

const N='https://cdn.jsdelivr.net/npm/',off=$('off');
const simd=()=>{try{return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]))}catch{return false}};
const NEED=[...['cmaps-etc.json','wasm.json','openjpeg_nowasm_fallback.js','jbig2_nowasm_fallback.js','ocr-kor.json','ocr-eng.json','ocr-chi_tra.json'].map(f=>new URL('lib/'+f,location.href.split(/[?#]/)[0]).href),
  N+'docx-preview@0.3.5/dist/docx-preview.min.js',N+'heic2any@0.0.4/dist/heic2any.min.js',N+'utif@3.1.0/UTIF.js',N+'tesseract.js-core@5.1.0/tesseract-core-'+(simd()?'simd-':'')+'lstm.wasm.js',
  N+'@audio/decode-wma@1.4.0/decode-wma.js',N+'@audio/decode-wma@1.4.0/src/wma.wasm.js',N+'@audio/decode-amr@1.3.1/decode-amr.js',N+'@audio/decode-amr@1.3.1/src/amr.wasm.js'];
let going=false;
async function prepare(){
  if(going||!('caches'in window))return;going=true;off.hidden=false;off.onclick=null;
  try{
    await navigator.serviceWorker?.ready;const c=await caches.open('later'),miss=[];for(const u of NEED){const r=await c.match(u);if(!r||r.type==='opaque')miss.push(u);else if(!partHash(u))fetch(u).then(r=>r.body?.cancel(),()=>{})}
    let done=NEED.length-miss.length,bad=0;const show=()=>off.textContent=`Downloading files for offline use… ${done}/${NEED.length} (do not close the app)`;
    if(miss.length){show();navigator.storage?.persist?.().catch(()=>{})}
    const one=async()=>{for(let u;u=miss.shift();){try{const r=await fetch(u,{mode:'cors'});if(!r.ok)throw Error(r.status);const h=partHash(u);if(h&&await partSum(await r.clone().arrayBuffer())!==h)throw Error('part changed');await c.put(u,r);done++;show()}catch(e){console.error('offline',u,e);bad++}}};
    await Promise.all([one(),one(),one()]);
    if(bad){off.textContent=`Files for offline use not yet downloaded: ${bad}. Connect to the internet and press here.`;off.onclick=prepare}
    else off.textContent="Ready to use without internet.";
  }catch(e){console.error(e);off.textContent="The files for offline use could not be saved. Check your storage, then press here.";off.onclick=prepare}
  going=false;
}
addEventListener('appinstalled',prepare);if(alone())prepare();addEventListener('online',()=>{if(alone())prepare()});
