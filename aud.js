// 브라우저가 재생하지 못하는 소리 파일을 WAV로 풀어 준다: AIFF(직접), WMA·AMR(해독 모듈), 3GP 안의 AMR
const Aud=(()=>{
  const CDN='https://cdn.jsdelivr.net/npm/@audio/',MOD={WMA:CDN+'decode-wma@1.4.0/decode-wma.js',AMR:CDN+'decode-amr@1.3.1/decode-amr.js'};
  const bytes=async(f,a,b)=>new Uint8Array(await f.slice(a,b).arrayBuffer()),txt=(b,a,z)=>String.fromCharCode(...b.subarray(a,z)),rest=()=>new Promise(r=>setTimeout(r));
  function wav(parts,ch,rate){
    const n=parts.reduce((s,p)=>s+(p.size??p.byteLength),0),h=new DataView(new ArrayBuffer(44)),w=(o,s)=>[...s].forEach((c,i)=>h.setUint8(o+i,c.charCodeAt(0)));
    w(0,'RIFF');h.setUint32(4,Math.min(0xFFFFFFFF,n+36),true);w(8,'WAVEfmt ');h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,ch,true);h.setUint32(24,rate,true);h.setUint32(28,rate*ch*2,true);h.setUint16(32,ch*2,true);h.setUint16(34,16,true);w(36,'data');h.setUint32(40,Math.min(0xFFFFFFFF,n),true);
    return new Blob([h,...parts],{type:'audio/wav'});
  }
  async function aiff(f){
    let p=12,C=null,S=null;const kind=txt(await bytes(f,8,12),0,4);
    while(p+8<=f.size&&!(C&&S)){const h=await bytes(f,p,p+8),n=new DataView(h.buffer).getUint32(4),t=txt(h,0,4);if(t==='COMM')C=await bytes(f,p+8,p+8+Math.min(n,64));else if(t==='SSND'){const o=new DataView((await bytes(f,p+8,p+12)).buffer).getUint32(0);S=[p+16+o,Math.min(f.size,p+8+n)]}p+=8+n+(n&1)}
    if(!C||!S)throw Error('AIFF');const v=new DataView(C.buffer),ch=v.getUint16(0),bits=v.getUint16(6),exp=v.getUint16(8)&0x7FFF,rate=Math.round(v.getUint32(10)*2**(exp-16383-31)),enc=kind==='AIFC'?txt(C,18,22):'NONE';
    const fl=/^fl32$/i.test(enc)?4:/^fl64$/i.test(enc)?8:0,le=enc==='sowt',w=fl||Math.ceil(bits/8);if(!fl&&!['NONE','twos','sowt','in24','in32'].includes(enc)||!ch||!rate||!w)throw Error('AIFF '+enc);
    const parts=[],step=Math.floor(4e6/(w*ch))*w*ch;
    for(let a=S[0];a<S[1];a+=step){
      const b=await bytes(f,a,Math.min(a+step,S[1])),n=Math.floor(b.length/w),o=new DataView(new ArrayBuffer(n*2)),d=new DataView(b.buffer);
      for(let i=0,q=0;i<n;i++,q+=w)o.setInt16(i*2,fl?Math.max(-1,Math.min(1,fl===4?d.getFloat32(q):d.getFloat64(q)))*32767:w===1?d.getInt8(q)<<8:le?d.getInt16(q+w-2,true):d.getInt16(q),true);
      parts.push(new Blob([o]));
    }
    return wav(parts,ch,rate);
  }
  // 긴 녹음도 메모리를 넘지 않도록 조금씩 풀어 Blob으로 옮긴다
  async function module(f,type,prog,alive){
    const m=await import(MOD[type]),d=await m.decoder(),parts=[];let ch=0,rate=0,p=0,t=Date.now();
    const put=r=>{const c=r.channelData;if(!c?.length||!c[0].length)return;ch||=Math.min(2,c.length);rate||=r.sampleRate;const n=c[0].length,o=new Int16Array(n*ch);for(let k=0;k<ch;k++){const x=c[Math.min(k,c.length-1)];for(let i=0;i<n;i++)o[i*ch+k]=Math.max(-1,Math.min(1,x[i]))*32767}parts.push(new Blob([o]))};
    try{
      let step=type==='WMA'?262144:65536,first=step;
      if(type==='WMA'){const h=await bytes(f,16,24);first+=Math.min(f.size,new DataView(h.buffer).getUint32(0,true)+50)} // 머리 부분은 한 번에 넘긴다
      while(p<f.size){const z=Math.min(f.size,p+(p?step:first));put(d.decode(await bytes(f,p,z)));p=z;prog(p/f.size);if(Date.now()-t>40){await rest();t=Date.now()}if(!alive())throw Error('cancel')}
      put(d.flush());
    }finally{d.free()}
    if(!parts.length)throw Error('빈 소리');return wav(parts,ch,rate);
  }
  async function toWav(f,type,prog,alive){
    if(type==='AIFF')return aiff(f);if(type==='AMR'||type==='WMA')return module(f,type,prog,alive);
    if(['3GP','MP4','MOV','M4A'].includes(type)){const a=await Emb.amr(f);if(a)return module(a,'AMR',prog,alive)}
    return null;
  }
  return{toWav,MOD};
})();
