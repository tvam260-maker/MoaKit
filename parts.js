// 밖에서 받아 쓰는 부품과 그 지문(SHA-256). 받은 것이 이 지문과 다르면 쓰지 않는다. 부품의 판을 바꾸면 지문도 함께 바꾼다(tests/check.py가 빠진 것을 알린다)
// 화면, 일꾼(worker), 서비스 워커(sw.js)가 함께 쓴다. 지문은 2026-12-27에 jsDelivr가 밝힌 값으로 적었고, 실제 파일과 맞는지는 tests/run.py가 인터넷이 되는 곳에서 확인한다
(()=>{
const N='https://cdn.jsdelivr.net/npm/',H={
'docx-preview@0.3.5/dist/docx-preview.min.js':'zwIBvGFRUu/Tlcph+IeApdGtEu3apYPUWrDE5AW5j9w=',
'heic2any@0.0.4/dist/heic2any.min.js':'CWPPpQ6eHn5q+SmkCoHj6Jimc/EnDq+mkX3RN+SWgWQ=',
'utif@3.1.0/UTIF.js':'4+dhFfSVceOWJMMxanazxMWyxcpRjf7EtmqfevjG0Fk=',
'tesseract.js-core@5.1.0/tesseract-core-lstm.wasm.js':'UOwzCIyT5pE1sJkXBywbLIy3frJWlG8Wcjz2qDx/jkk=',
'tesseract.js-core@5.1.0/tesseract-core-simd-lstm.wasm.js':'GHl+75a6t4djbEC1PvqkRc9cocl6vXNcT9jcPQNlKVk=',
'@audio/decode-wma@1.4.0/decode-wma.js':'MPGHSTNdUndtgTKZ/BvSKumxWyiUKjkMl1V9t93yeKA=',
'@audio/decode-wma@1.4.0/src/wma.wasm.js':'WlHZCmqzJ06tfYvOORKCjTsduheQxbCLMTIbD4a9G4A=',
'@audio/decode-amr@1.3.1/decode-amr.js':'Dv2EHg73OV9dUUVkQlphghLvw3buPHbgORFsfZFVb9s=',
'@audio/decode-amr@1.3.1/src/amr.wasm.js':'xPPq2lNoOJetJiUvKb9aXN5SYphVVHXWmqAzkBMOHwg=',
'@huggingface/transformers@3.8.1/dist/transformers.min.js':'qlACtw54l5jaJj9fmcYr0+j80MEZJYpJPEDBgGSDZfo=',
'@huggingface/transformers@3.8.1/dist/ort-wasm-simd-threaded.jsep.mjs':'CPuG7EM8eL+wMsXYSmi46OWo2BJo+jniQxQXmldnpbk=',
'@huggingface/transformers@3.8.1/dist/ort-wasm-simd-threaded.jsep.wasm':'xGZV6KlK/EUzjUyyuEBHX4jlAS1SRQmRblBQecAL+jk='};
const g=globalThis;
g.partHash=u=>{u=String(u).split(/[?#]/)[0];const h=u.startsWith(N)&&H[u.slice(N.length)];return h||''};
g.partList=()=>Object.keys(H).map(k=>N+k);
g.partSum=async b=>{const a=new Uint8Array(await crypto.subtle.digest('SHA-256',b));let s='';for(const x of a)s+=String.fromCharCode(x);return btoa(s)};
// 일꾼 안에서 부품을 받아 확인하고 싣는다. 클로드 링크로 연 화면은 일꾼이 밖의 글을 직접 받지 못하게 막으므로, 그때만 확인 없이 싣는다(strict가 아닐 때)
g.PARTW='const partIn='+(async(u,h,strict)=>{let r;try{r=await fetch(u)}catch(x){if(strict||!h)throw Error('network');return importScripts(u)}if(!r.ok)throw Error('network');const b=await r.arrayBuffer();let s='';for(const x of new Uint8Array(await crypto.subtle.digest('SHA-256',b)))s+=String.fromCharCode(x);if(btoa(s)!==h)throw Error('part changed: '+u);const w=URL.createObjectURL(new Blob([b],{type:'text/javascript'}));try{importScripts(w)}finally{URL.revokeObjectURL(w)}}).toString()+';\n';
// import()로 싣는 부품: 브라우저가 지문을 견주게 한다. 다른 모듈보다 먼저 적어야 한다
if(typeof document!=='undefined'&&document.currentScript&&HTMLScriptElement.supports?.('importmap')){const s=document.createElement('script');s.type='importmap';s.textContent=JSON.stringify({imports:{},integrity:Object.fromEntries(Object.entries(H).filter(([k])=>k.startsWith('@audio')).map(([k,v])=>[N+k,'sha256-'+v]))});document.currentScript.after(s)}
// 꺼낸 글자가 화면의 글자와 다른 PDF를 가린다. 글꼴의 유니코드 표가 잘못되면 '서울'이 '벧쀨'처럼 나온다. 우리말 글은 거의 모두 상용 한글 2,350자(KS X 1001)로 적으므로, 그 밖의 글자가 넷에 하나를 넘으면 믿지 않는다
let KS;g.badText=items=>{let n=0,r=0;for(const i of items)for(const c of i.str||'')if(c>='가'&&c<='힣'){n++;if(!KS){const b=[];for(let a=0xb0;a<0xc9;a++)for(let z=0xa1;z<0xff;z++)b.push(a,z);KS=new Set(new TextDecoder('euc-kr').decode(new Uint8Array(b)))}if(!KS.has(c))r++}return r>=8&&r>n*.25};
// 오래 걸리는 일을 하는 동안 화면을 떠나도 멈추지 않게 한다. moaStay.begin() → 끝낼 때 부를 함수, moaStay.rest() → 잠깐 쉬기
// 화면이 가려지면 브라우저는 requestAnimationFrame을 부르지 않아 pdf.js의 쪽 그리기가 멈추고, setTimeout은 1초나 1분에 한 번으로 늦어진다. 일하는 동안만 그 둘을 메시지로 대신한다
// 폰이 앱을 재우거나 끄는 것은 막지 못한다
if(typeof document!=='undefined')g.moaStay=(()=>{
  const ch=new MessageChannel,Q=[],W=new Map(),raf=window.requestAnimationFrame.bind(window),caf=window.cancelAnimationFrame.bind(window),soon=f=>{Q.push(f);ch.port2.postMessage(0)};let n=0,id=1e9,free=null,wake=null,on=false;ch.port1.onmessage=()=>Q.shift()?.();
  const light=()=>{if(n&&!document.hidden)navigator.wakeLock?.request('screen').then(l=>{if(!n||wake&&!wake.released)l.release();else wake=l}).catch(()=>{})};
  const set=()=>{on=true;window.requestAnimationFrame=f=>{if(!n)return raf(f);const k=++id,run=t=>{const w=W.get(k);if(!w)return;W.delete(k);caf(w.r);f(t??performance.now())};W.set(k,{run,r:raf(run)});if(document.hidden)soon(run);return k};window.cancelAnimationFrame=k=>{const w=W.get(k);w?(W.delete(k),caf(w.r)):caf(k)};
    document.addEventListener('visibilitychange',()=>{if(document.hidden)for(const w of[...W.values()])soon(w.run);else light()})};
  return{busy:()=>n,rest:()=>new Promise(soon),begin(){if(!on)set();if(!n++){light();navigator.locks?.request('moakit-work',{mode:'shared'},()=>n?new Promise(r=>free=r):0).catch(()=>{})}let done=false;return()=>{if(done)return;done=true;if(!--n){free?.();free=null;wake?.release().catch(()=>{});wake=null}}}}})();
})();
