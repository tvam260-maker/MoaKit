const Asr=(()=>{
  class AsrError extends Error{}
  const WIN=30,RATE=16000,MODELS={small:{id:'onnx-community/whisper-small',gpu:410,cpu:250},base:{id:'onnx-community/whisper-base',gpu:165,cpu:77}};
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
  function stop(){W?.terminate();W=null;have='';wait?.no(Error('cancel'));wait=null}
  async function gpu(){try{const a=await navigator.gpu?.requestAdapter();return a?a.features.has('shader-f16')?2:1:0}catch{return 0}}
  async function ready(model,on){
    if(W&&have===model)return;stop();const g=await gpu(),M=MODELS[model],need=(g?M.gpu:M.cpu)*1e6;
    if(!await kept(model)){const s=await navigator.storage?.estimate?.().catch(()=>null);if(s?.quota&&s.quota-s.usage<need*1.3)throw new AsrError(`There is not enough storage for the speech model (about ${Math.round(need/1e6)} MB).`)}
    navigator.storage?.persist?.().catch(()=>{});
    on({k:'boot'});W=new Worker(new URL('asr-w.js',document.baseURI),{type:'module'});
    await new Promise((ok,no)=>{wait={ok,no};W.onerror=e=>{e.preventDefault?.();const w=wait;wait=null;W?.terminate();W=null;have='';w?.no(new AsrError("The speech module could not be loaded. Check your internet connection and start again."))};
      W.onmessage=e=>{const m=e.data;if(m.k==='down')return down?.(Math.min(1,m.n/need));if(m.k==='ready')return down?.(1);const w=wait;wait=null;if(m.k==='fail'){w?.no(Error(m.m))}else w?.ok(m)}});
    down=p=>on({k:'down',p,mb:Math.round(need/1e6)});
    try{await ask({k:'load',id:M.id,gpu:!!g,dtype:g?{encoder_model:g>1?'fp16':'q4',decoder_model_merged:'q4'}:'q8'})}
    catch(e){if(e.message==='cancel'||e instanceof AsrError)throw e;console.error(e);stop();throw new AsrError(/fetch|network|load/i.test(e.message)?"The speech model could not be downloaded. Check your Wi-Fi and start again.":`The speech model could not run on this device (${e.message.slice(0,80)}). Try the base model.`)}
    finally{down=null}
    have=model;await caches.open('moakit-asr').then(c=>c.put('/'+model,new Response('1'))).catch(()=>{});
  }
  const kept=async model=>{try{return!!await(await caches.open('moakit-asr')).match('/'+model)}catch{return false}};
  const forget=async()=>{stop();await caches.delete('transformers-cache');await caches.delete('moakit-asr')};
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
      else{const t0=performance.now(),r=await ask({k:'run',pcm:X,lang:job.lang},[X.buffer]),took=(performance.now()-t0)/1000,{L,next}=settle(r.L,len,end);
        const last=rec.cues.at(-1)?.e||0;for(const c of L){const s=Math.max(last,a+c.s);if(a+c.e>s)rec.cues.push({s:+s.toFixed(2),e:+(a+c.e).toFixed(2),t:c.t})}
        rec.t=end?S.dur:a+Math.max(1,next);const q=took/Math.max(5,len);n++;rec.spent=(rec.spent||0)+took;
        if(n>2){best=best?Math.min(best,q):q;hot=q>best*1.7?hot+1:0}
        await job.save();on({k:'got',p:rec.t/S.dur,q});if(rec.t>=S.dur-.3)break;
        if(hot>1){hot=0;await nap(60,'cool')}else await nap(job.pace==='slow'?Math.max(2,took):Math.max(.2,took*.2),'rest')}
    }
    if(rec.t>=S.dur-.3){rec.done=true;await job.save()}
  }
  const srt=C=>{const T=t=>{const m=Math.round(t*1000),p=(x,n=2)=>String(x).padStart(n,'0');return`${p(Math.floor(m/36e5))}:${p(Math.floor(m/6e4)%60)}:${p(Math.floor(m/1000)%60)},${p(m%1000,3)}`};return C.map((c,i)=>`${i+1}\n${T(c.s)} --> ${T(c.e)}\n${c.t}\n`).join('\n')};
  return{run,ready,stop,srt,settle,tidy,source,gpu,kept,forget,MODELS,AsrError};
})();
