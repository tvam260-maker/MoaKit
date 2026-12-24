const Asr=(()=>{
  class AsrError extends Error{}
  const WIN=30,RATE=16000,MODELS={small:{id:'onnx-community/whisper-small',gpu:300,cpu:250},base:{id:'onnx-community/whisper-base',gpu:143,cpu:77},turbo:{id:'onnx-community/whisper-large-v3-turbo',gpu:760,big:true}};
  // 16비트(fp16) 계산은 일부 폰의 그래픽 장치에서 깨져 "!"만 나온다. 4비트 모델을 쓰고, 그래도 안 되면 CPU로 바꾼다
  const GPU={gpu:true,dtype:{encoder_model:'q4',decoder_model_merged:'q4'}},CPU={gpu:false,dtype:'q8'},SAMPLE='https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/jfk.wav';
  const junk=t=>/^[\s!！]{2,}$/.test(t||'')||/!{12,}/.test(t||''),ls=(k,v)=>{try{return v===undefined?localStorage.getItem(k):localStorage.setItem(k,v)}catch{return null}};
  const bytes=async(f,a,b)=>new Uint8Array(await f.slice(a,b).arrayBuffer());
  async function pcm(blob){
    const c=new OfflineAudioContext(1,RATE,RATE),b=await c.decodeAudioData(await blob.arrayBuffer()),n=b.numberOfChannels,o=new Float32Array(b.length);
    for(let k=0;k<Math.min(2,n);k++){const x=b.getChannelData(k);for(let i=0;i<o.length;i++)o[i]+=x[i]/Math.min(2,n)}return o;
  }
  // 파일 → {dur, get(a,b) → {x: 16kHz 소리, at: 실제 시작}}. 긴 파일도 필요한 부분만 푼다
  async function source(f,type,prog,alive){
    if(Cut.can(type)){const m=await Cut.load(f,type,p=>prog?.(p),alive);return{dur:m.dur,get:async(a,b)=>{const r=await Cut.make([{m,a,b:Math.min(b,m.dur)}]);return{x:await pcm(r.blob),at:r.starts?.[0]??a}}}}
    let w=f;if(['WMA','AMR','AIFF'].includes(type))w=await Aud.toWav(f,type,p=>prog?.(p),alive);
    if(['WMA','AMR','AIFF','WAV'].includes(type)){const g=await wav(w);if(g)return g}
    if(f.size>60e6)throw Object.assign(new AsrError("Only short files of this type can be transcribed. Convert it to MP3 first."),{skip:true});
    const x=await pcm(f);return{dur:x.length/RATE,get:async(a,b)=>({x:x.slice(Math.floor(a*RATE),Math.ceil(b*RATE)),at:a})};
  }
  async function wav(f){
    const h=await bytes(f,0,Math.min(f.size,1<<16)),v=new DataView(h.buffer),id=p=>String.fromCharCode(...h.subarray(p,p+4));let p=12,F=null;
    while(p+8<=h.length){const n=v.getUint32(p+4,true);if(id(p)==='fmt ')F={k:v.getUint16(p+8,true),ch:v.getUint16(p+10,true),r:v.getUint32(p+12,true),bits:v.getUint16(p+22,true)};
      if(id(p)==='data'){if(!F||F.k!==1||F.bits!==16||!F.ch||!F.r)return null;const at=p+8,B=F.ch*2,N=Math.floor((Math.min(f.size,at+n)-at)/B);
        return{dur:N/F.r,get:async(a,b)=>{const i=Math.floor(a*F.r),j=Math.min(N,Math.ceil(b*F.r)),H=new DataView(new ArrayBuffer(44)),w=(o,s)=>[...s].forEach((c,q)=>H.setUint8(o+q,c.charCodeAt(0))),L=(j-i)*B;
          w(0,'RIFF');H.setUint32(4,L+36,true);w(8,'WAVEfmt ');H.setUint32(16,16,true);H.setUint16(20,1,true);H.setUint16(22,F.ch,true);H.setUint32(24,F.r,true);H.setUint32(28,F.r*B,true);H.setUint16(32,B,true);H.setUint16(34,16,true);w(36,'data');H.setUint32(40,L,true);
          return{x:await pcm(new Blob([H,f.slice(at+i*B,at+j*B)])),at:a}}}}
      p+=8+n+(n&1)}
    return null;
  }
  // 같은 말이 되풀이되는 오류를 줄인다
  const tidy=t=>t.replace(/\s+/g,' ').trim().replace(/(.{1,24}?)\1{4,}/g,'$1');
  // 한 번 읽은 결과에서 쓸 문장과 다음에 읽을 자리를 정한다. 끝에서 잘린 문장은 버리고 그 앞에서 다시 읽는다
  function settle(L,len,end){
    L=L.map(c=>({s:Math.max(0,c.s),e:c.e,t:tidy(c.t)})).filter(c=>c.t&&c.s<len);let next=len;
    if(!end&&L.length){const z=L.at(-1),cut=z.e==null||z.e>=len-.6;if(cut&&L.length>1&&z.s>=5){L.pop();next=z.s}else if(!cut&&z.e>=5)next=z.e}
    for(const[i,c]of L.entries())c.e=Math.min(len,Math.max(c.s+.3,c.e??L[i+1]?.s??len));return{L,next};
  }
  let W=null,have='',wait=null,down=null;
  const ask=(m,move=[])=>new Promise((ok,no)=>{wait={ok,no};W.postMessage(m,move)});
  let gen=0;
  function kill(){rest();W?.terminate();W=null;have='';down=null;const w=wait;wait=null;w?.no(Error('cancel'))}
  function stop(){gen++;kill()}
  async function gpu(){if(ls('asrgpu')==='bad')return 0;try{return await navigator.gpu?.requestAdapter()?1:0}catch{return 0}}
  // 큰 모델은 그래픽 장치가 넉넉한 PC에서만 쓴다
  const PC=(()=>{const u=navigator.userAgent,d=navigator.userAgentData;return!(d?d.mobile||/Android/i.test(d.platform||''):/Android|iPhone|iPad|iPod|Mobile/i.test(u)||/Mac/.test(u)&&navigator.maxTouchPoints>1)})();
  async function roomy(){if(!PC||!await gpu())return false;try{const a=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});return!!a&&!a.info?.isFallbackAdapter&&a.limits.maxStorageBufferBindingSize>=4e8&&a.limits.maxBufferSize>=4e8}catch{return false}}
  // 진행 소식이 LIMIT초 동안 없으면 멈춘 것으로 본다. small·base는 그래픽 장치 대신 CPU로 다시 해 보고, turbo는 받은 파일을 남긴 채 알린다
  const LIMIT=240;let dog=0;
  const rest=()=>clearTimeout(dog),watch=(model,cfg)=>{rest();dog=setTimeout(()=>{const w=wait;if(!w)return;wait=null;kill();w.no(MODELS[model].big?new AsrError('Turbo did not get ready within 4 minutes on this computer, so it was stopped. The downloaded files are kept. Choose small, or press "Download the model" to try again.'):cfg.gpu?Error('slow'):new AsrError('Getting the speech model ready took too long, so it was stopped. Choose base, or close other apps and try again.'))},LIMIT*1000)};
  async function boot(model,cfg,on){
    const M=MODELS[model],need=(cfg.gpu?M.gpu:M.cpu)*1e6;kill();on({k:'boot'});
    W=new Worker(new URL('asr-w.js',document.baseURI),{type:'module'});
    await new Promise((ok,no)=>{wait={ok,no};W.onerror=e=>{e.preventDefault?.();const w=wait;wait=null;W?.terminate();W=null;have='';w?.no(new AsrError("The speech module could not be loaded. Check your internet connection and start again."))};
      W.onmessage=e=>{const m=e.data;if(down)watch(model,cfg);if(m.k==='down')return down?.(Math.min(1,m.n/need));if(m.k==='ready')return down?.(1);const w=wait;wait=null;if(m.k==='fail'){w?.no(Error(m.m))}else w?.ok(m)}});
    down=p=>on({k:'down',p,mb:Math.round(need/1e6),cpu:!cfg.gpu});watch(model,cfg);await ask({k:'load',id:M.id,hi:PC,...cfg});down=null;rest();have=model;
  }
  // 짧은 영어 녹음으로 제대로 알아듣는지 확인한다. 녹음을 받지 못하면 건너뛴다
  async function probe(model,cfg){let x;try{const r=await fetch(SAMPLE,{signal:AbortSignal.timeout?.(20000)});if(!r.ok)return true;x=await pcm(await r.blob())}catch{return true}if(!W)throw Error('cancel');watch(model,cfg);const r=await ask({k:'run',pcm:x,lang:'en'});rest();return/country|fellow|american/i.test(r.text)&&!junk(r.text)}
  async function ready(model,on){
    if(W&&have===model)return;const my=gen,M=MODELS[model],live=()=>{if(gen!==my)throw Error('cancel')},net=e=>/fetch|network/i.test(e.message);
    const say=e=>{console.error(e);kill();return e instanceof AsrError?e:new AsrError(net(e)?"The speech model could not be downloaded. Check your Wi-Fi and start again.":`The speech model could not run on this device (${e.message.slice(0,80)}). ${M.big?"Choose small.":"Try the base model."}`)};
    const old=await kept(model);if(old){try{await boot(model,old,on);return}catch(e){if(e.message==='cancel')throw e;throw say(e)}}
    const g=await gpu();navigator.storage?.persist?.().catch(()=>{});
    for(const cfg of M.big?[GPU]:g?[GPU,CPU]:[CPU]){
      live();const s=await navigator.storage?.estimate?.().catch(()=>null),need=(cfg.gpu?M.gpu:M.cpu)*1e6;if(s?.quota&&s.quota-s.usage<need*1.3)throw new AsrError(`There is not enough storage for the speech model (about ${Math.round(need/1e6)} MB).`);
      let ok=false;try{await boot(model,cfg,on);live();on({k:'test'});ok=await probe(model,cfg)}catch(e){live();if(e.message==='cancel')throw e;if(!cfg.gpu||e instanceof AsrError||net(e))throw say(e);console.error(e)}
      if(!ok&&M.big){live();kill();await drop(model);throw new AsrError("Turbo does not work properly on this computer's graphics processor. The downloaded files were removed. Choose small.")}
      live();if(ok||!cfg.gpu){const c=await caches.open('moakit-asr').catch(()=>null);await c?.put('/'+model,new Response(JSON.stringify(cfg)));await clean(M.id,cfg);if(!ok)console.warn('probe failed on cpu');return}
      ls('asrgpu','bad');kill();
    }
  }
  // 쓰지 않는 형식의 모델 파일은 지운다
  async function clean(id,cfg){try{const c=await caches.open('transformers-cache'),keep=cfg.gpu?/_q4\.onnx/:/_quantized\.onnx/;for(const r of await c.keys())if(r.url.includes(id)&&/\.onnx/.test(r.url)&&!keep.test(r.url))await c.delete(r)}catch(e){console.error(e)}}
  const drop=async model=>{try{await(await caches.open('moakit-asr')).delete('/'+model);const c=await caches.open('transformers-cache');for(const r of await c.keys())if(r.url.includes(MODELS[model].id+'/'))await c.delete(r)}catch(e){console.error(e)}};
  const kept=async model=>{try{const r=await(await caches.open('moakit-asr')).match('/'+model);if(!r)return null;const c=JSON.parse(await r.text());return c&&typeof c==='object'?c:null}catch{return null}};
  const forget=async()=>{stop();ls('asrgpu','');await caches.delete('transformers-cache');await caches.delete('moakit-asr')};
  // job: {f, type, rec, lang, model, pace, on, save, alive}
  async function run(job){
    const{rec,on,alive}=job,nap=async(s,k)=>{for(const z=Date.now()+s*1000;Date.now()<z&&alive();){on({k,left:Math.ceil((z-Date.now())/1000)});await new Promise(r=>setTimeout(r,Math.min(1000,Math.max(50,z-Date.now()))))}};
    on({k:'read'});const S=await source(job.f,job.type,()=>{},alive);if(!alive())return;rec.dur=S.dur;await ready(job.model,on);
    let best=0,n=0,hot=0;
    while(alive()&&rec.t<S.dur-.3){
      const b=await navigator.getBattery?.().catch(()=>null);if(b&&!b.charging&&b.level<=.15)throw new AsrError("Stopped because the battery is at 15% or less. Plug in the charger and continue.");
      const a=rec.t,z=Math.min(S.dur,a+WIN),end=z>=S.dur-.05;on({k:'work',p:a/S.dur});const{x,at:from}=await S.get(a,z);if(!alive())return;
      const skip=Math.max(0,Math.round((a-from)*RATE)),X=x.slice(skip,skip+WIN*RATE),len=Math.min(z-a,X.length/RATE);let e=0;for(let i=0;i<X.length;i+=8)e+=X[i]*X[i];
      if(X.length<RATE*.2||Math.sqrt(e*8/X.length)<.0015){rec.t=z}
      else{const t0=performance.now(),r=await ask({k:'run',pcm:X,lang:job.lang},[X.buffer]),took=(performance.now()-t0)/1000;if(junk(r.text)){if(MODELS[job.model].big){kill();await drop(job.model);throw new AsrError("Turbo does not work properly on this computer's graphics processor. The downloaded files were removed. Choose small.")}ls('asrgpu','bad');kill();await(await caches.open('moakit-asr')).delete('/'+job.model);throw new AsrError("Transcription does not work properly on this phone's graphics processor. Press \"Download the model\" again to switch to another method.")}const{L,next}=settle(r.L,len,end);
        const last=rec.cues.at(-1)?.e||0;for(const c of L){const s=Math.max(last,a+c.s);if(a+c.e>s)rec.cues.push({s:+s.toFixed(2),e:+(a+c.e).toFixed(2),t:c.t})}
        rec.t=end?S.dur:a+Math.max(1,next);const q=took/Math.max(5,len);n++;rec.spent=(rec.spent||0)+took;
        if(n>2){best=best?Math.min(best,q):q;hot=q>best*1.7?hot+1:0}
        await job.save();on({k:'got',p:rec.t/S.dur,q});if(rec.t>=S.dur-.3)break;
        if(hot>1&&!PC){hot=0;await nap(60,'cool')}else await nap(job.pace==='slow'?Math.max(2,took):Math.max(.2,took*.2),'rest')}
    }
    if(rec.t>=S.dur-.3){rec.done=true;await job.save()}
  }
  const srt=C=>{const T=t=>{const m=Math.round(t*1000),p=(x,n=2)=>String(x).padStart(n,'0');return`${p(Math.floor(m/36e5))}:${p(Math.floor(m/6e4)%60)}:${p(Math.floor(m/1000)%60)},${p(m%1000,3)}`};return C.map((c,i)=>`${i+1}\n${T(c.s)} --> ${T(c.e)}\n${c.t}\n`).join('\n')};
  return{run,ready,stop,roomy,PC,junk,srt,settle,tidy,source,gpu,kept,forget,MODELS,AsrError};
})();
