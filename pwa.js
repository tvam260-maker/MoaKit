// 설치, 공유 받기, 파일 연결, 오프라인 실행. 문서는 서버로 보내지 않고 기기 안의 서비스 워커가 넘겨준다.
const $=i=>document.getElementById(i),ua=navigator.userAgent,alone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(e=>console.error('sw',e));

// 공유 시트로 받은 파일
if(new URLSearchParams(location.search).has('shared'))(async()=>{
  history.replaceState(null,'','./');
  try{const c=await caches.open('shared'),files=[];
    for(const k of await c.keys()){const r=await c.match(k);files.push(new File([await r.blob()],decodeURIComponent(r.headers.get('X-Name')||'file'),{type:r.headers.get('Content-Type')||''}));await c.delete(k)}
    if(files.length)window.openFiles(files);else{$('hint').hidden=false;$('hint').textContent='공유된 파일을 받지 못했습니다. ‘파일 열기’로 다시 골라 주세요.'}
  }catch(e){console.error(e)}
})();
// PC: 파일을 더블클릭하거나 ‘연결 프로그램’으로 열 때
window.launchQueue?.setConsumer(async p=>{if(p.files?.length)window.openFiles(await Promise.all(p.files.map(f=>f.getFile())))});

// 설치 단추
let ask=null;const btn=$('install'),hint=$('hint'),tell=t=>{hint.hidden=false;hint.textContent=t};
const inApp=/KAKAOTALK|FBAN|FBAV|Instagram|NAVER\(inapp|Line\//i.test(ua),ios=/iPhone|iPad|iPod/.test(ua)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
btn.hidden=alone();
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;btn.hidden=alone()});
addEventListener('appinstalled',()=>{btn.hidden=true;tell('설치했습니다. 홈 화면의 아이콘으로 여세요.')});
btn.addEventListener('click',async()=>{
  if(ask){ask.prompt();const r=await ask.userChoice;ask=null;if(r.outcome!=='accepted')tell('설치를 취소했습니다. 브라우저 메뉴에서 다시 할 수 있습니다.');return}
  if(inApp&&/Android/i.test(ua)){location.href=`intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;tell('Chrome에서 이 주소를 연 뒤 ‘앱으로 설치’를 누르세요.')}
  else if(ios)tell(inApp?'Safari에서 이 주소를 연 뒤 공유 단추 → ‘홈 화면에 추가’를 누르세요.':'아래 공유 단추 → ‘홈 화면에 추가’를 누르세요. 아이폰에서는 공유 메뉴로 파일을 받을 수 없어, 앱을 연 뒤 ‘파일 열기’로 골라야 합니다.');
  else tell('브라우저 메뉴(⋮)에서 ‘홈 화면에 추가’ 또는 ‘앱 설치’를 누르세요. 이미 설치했다면 홈 화면에서 여세요.');
});

// 인터넷 없이 쓰기: 설치하면 글자 추출·HEIC·TIFF·WMA·AMR·Word에 쓰는 파일까지 기기에 받아 둔다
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
    let done=NEED.length-miss.length,bad=0;const show=()=>off.textContent=`인터넷 없이 쓸 파일을 받는 중… ${done}/${NEED.length} (앱을 닫지 마세요)`;
    if(miss.length){show();navigator.storage?.persist?.().catch(()=>{})}
    const one=async()=>{for(let u;u=miss.shift();){try{const r=await fetch(u,{mode:'cors'});if(!r.ok)throw Error(r.status);const h=partHash(u);if(h&&await partSum(await r.clone().arrayBuffer())!==h)throw Error('part changed');await c.put(u,r);done++;show()}catch(e){console.error('offline',u,e);bad++}}};
    await Promise.all([one(),one(),one()]);
    if(bad){off.textContent=`인터넷 없이 쓸 파일 ${bad}개를 아직 받지 못했습니다. 인터넷에 연결한 뒤 여기를 누르세요.`;off.onclick=prepare}
    else off.textContent='인터넷 없이 쓸 준비가 되었습니다.';
  }catch(e){console.error(e);off.textContent='인터넷 없이 쓸 파일을 저장하지 못했습니다. 저장 공간을 확인한 뒤 여기를 누르세요.';off.onclick=prepare}
  going=false;
}
addEventListener('appinstalled',prepare);if(alone())prepare();addEventListener('online',()=>{if(alone())prepare()});
