// 받아쓰기 일꾼: 음성 인식 모델(Whisper)을 화면과 따로 돌린다. 모델은 처음 한 번 내려받아 브라우저에 보관한다
import './parts.js';
const LIB='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';let pipe=null;
onmessage=async e=>{
  const m=e.data;
  try{
    if(m.k==='load'){
      const lib=await fetch(LIB).then(r=>{if(!r.ok)throw Error('network');return r.arrayBuffer()});if(await partSum(lib)!==partHash(LIB))throw Error('part changed');
      const{pipeline,env}=await import(LIB);env.allowLocalModels=false;if(m.hi)try{env.backends.onnx.webgpu.powerPreference='high-performance'}catch{}const F={};pipe=await pipeline('automatic-speech-recognition',m.id,{device:m.gpu?'webgpu':'wasm',dtype:m.dtype,progress_callback:p=>{
        if(p.status==='progress'&&/\.onnx/.test(p.file||'')){F[p.file]=p.loaded||0;postMessage({k:'down',n:Object.values(F).reduce((a,b)=>a+b,0)})}else if(p.status==='ready')postMessage({k:'ready'})}});
      postMessage({k:'loaded'});
    }else if(m.k==='run'){
      const r=await pipe(m.pcm,{language:m.lang,task:'transcribe',return_timestamps:true});
      postMessage({k:'done',L:(r.chunks||[]).map(c=>({s:c.timestamp?.[0]??0,e:c.timestamp?.[1]??null,t:c.text||''})),text:r.text||''});
    }
  }catch(x){postMessage({k:'fail',m:String(x?.message||x).slice(0,300)})}
};
postMessage({k:'up'});
