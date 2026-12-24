// Cut.load(file) → m {kind,dur,video}, Cut.make([{m,a,b}]) → {blob,ext,starts}
const Cut=(()=>{
  class CutError extends Error{}
  const{bytes,u32,u64,cc,boxes,kid,moovOf}=Emb.box,bad=t=>{throw new CutError(t)},rest=()=>new Promise(r=>setTimeout(r)),LIST=['MP3','MP4','M4A','MOV','M4V'];

  /* ---------- MP3 ---------- */
  const BR1=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],BR2=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160],SR=[44100,48000,32000];
  function frame(b,p){ // 머리 4바이트 → {n:길이, v1, sr, mono, side}
    if(b[p]!==0xFF||(b[p+1]&0xE6)!==0xE2)return null;const v=b[p+1]>>3&3,bi=b[p+2]>>4,si=b[p+2]>>2&3;if(v===1||bi===0||bi===15||si===3)return null;
    const v1=v===3,sr=SR[si]/(v1?1:v===2?2:4),br=(v1?BR1:BR2)[bi],mono=b[p+3]>>6===3;
    return{n:Math.floor((v1?144:72)*br*1000/sr)+(b[p+2]>>1&1),v1,sr,mono,side:v1?(mono?17:32):mono?9:17,crc:!(b[p+1]&1),br};
  }
  async function mp3(f,prog){
    let p=0,h=await bytes(f,0,10);while(cc(h,0).startsWith('ID3')){p+=10+(h[6]<<21|h[7]<<14|h[8]<<7|h[9])+(h[5]&16?10:0);h=await bytes(f,p,p+10);if(h.length<10)break}
    let end=f.size;const tail=await bytes(f,Math.max(0,end-128),end);if(tail[0]===84&&tail[1]===65&&tail[2]===71)end-=128;
    let cap=65536,off=new Float64Array(cap),size=new Uint16Array(cap),n=0,k=null,miss=0,lastR=Date.now();
    while(p+4<=end){
      const at=p,b=await bytes(f,at,Math.min(end,at+4194304));let q=0,more=false;
      while(q+4<=b.length){
        const x=frame(b,q),same=x&&(!k||x.v1===k.v1&&x.sr===k.sr&&x.mono===k.mono);
        if(!same){q++;miss++;continue}
        if(q+x.n+4>b.length&&at+b.length<end&&q>0){more=true;break}
        if(at+q+x.n>end)  {q=b.length;break}
        if((!n||miss)&&q+x.n+4<=b.length&&!frame(b,q+x.n)){q++;miss++;continue} // 우연히 맞은 값이 아닌지 다음 조각으로 확인
        if(!k){k=x;const s=cc(b,q+4+x.side),v=cc(b,q+36);if(s==='Xing'||s==='Info'||v==='VBRI'){q+=x.n;miss=0;continue}}
        if(n===cap){cap*=2;const o=new Float64Array(cap),z=new Uint16Array(cap);o.set(off);z.set(size);off=o;size=z}
        off[n]=at+q;size[n++]=x.n;q+=x.n;miss=0;
      }
      if(!more&&q<b.length&&at+b.length>=end)break;p=at+Math.max(1,q);prog?.(p/end);if(Date.now()-lastR>40){await rest();lastR=Date.now()}
    }
    if(!n)bad("No audio was found in this MP3.");const T=(k.v1?1152:576)/k.sr;return{kind:'mp3',f,off,size,n,k,T,dur:n*T};
  }
  // 같은 규격이면서 need바이트를 담을 수 있는 빈(무음) 조각
  function blank(k,h,need){const L=k.v1?BR1:BR2;for(let i=1;i<15;i++){const b=h.slice(0,4);b[1]|=1;b[2]=b[2]&0x0C|i<<4;const x=frame(b,0);if(x.n>=4+k.side+need){const o=new Uint8Array(x.n);o.set(b);return o}}bad("This kind of MP3 cannot be cut.")}
  async function mp3Make(C){
    const k=C[0].m.k;C.forEach((c,i)=>{const x=c.m.k;if(x.sr!==k.sr||x.v1!==k.v1)bad(`File ${i+1} has a different sample rate (${x.sr.toLocaleString()} Hz) from the first file (${k.sr.toLocaleString()} Hz), so they cannot be joined.`);if(x.mono!==k.mono)bad(`File ${i+1} is ${x.mono?"mono":"stereo"} and the first file is ${k.mono?"mono":"stereo"}, so they cannot be joined.`)});
    const parts=[],sizes=[],starts=[];
    for(const{m,a,b}of C){
      const i0=Math.min(m.n-1,Math.max(0,Math.floor(a/m.T+1e-6))),i1=Math.min(m.n,Math.max(i0+1,Math.ceil(b/m.T-1e-6)));starts.push(i0*m.T);
      if(i0){ // 앞 조각에 남겨 둔 소리 정보를 무음 조각에 실어 첫 소리가 깨지지 않게 한다
        const h=await bytes(m.f,m.off[i0],m.off[i0]+12),s=4+(h[1]&1?0:2),back=k.v1?h[s]<<1|h[s+1]>>7:h[s];
        if(back){let got=[],g=0;for(let j=i0-1;j>=0&&g<back&&i0-j<12;j--){const d=await bytes(m.f,m.off[j],m.off[j]+m.size[j]),y=d.subarray(4+(d[1]&1?0:2)+k.side);got.unshift(y);g+=y.length}
          const all=new Uint8Array(g);let q=0;for(const y of got){all.set(y,q);q+=y.length}const t=all.subarray(Math.max(0,g-back)),o=blank(k,h,back);o.set(t,o.length-t.length);parts.push(o);sizes.push(o.length)}
      }
      let s=i0;for(let i=i0;i<i1;i++){sizes.push(m.size[i]);if(i+1===i1||m.off[i+1]!==m.off[i]+m.size[i]){parts.push(m.f.slice(m.off[s],m.off[i]+m.size[i]));s=i+1}}
    }
    const h=await bytes(C[0].m.f,C[0].m.off[0],C[0].m.off[0]+4),x=blank(k,h,120),v=new DataView(x.buffer),o=4+k.side,tot=sizes.reduce((a,b)=>a+b,x.length);
    x.set([88,105,110,103],o);v.setUint32(o+4,7);v.setUint32(o+8,sizes.length);v.setUint32(o+12,tot);
    let sum=x.length,j=0;for(let i=0;i<100;i++){const g=Math.floor(i*sizes.length/100);while(j<g)sum+=sizes[j++];x[o+16+i]=Math.min(255,Math.floor(sum*256/tot))}
    return{blob:new Blob([x,...parts],{type:'audio/mpeg'}),ext:'mp3',starts,dur:sizes.length*C[0].m.T};
  }

  /* ---------- MP4 읽기 ---------- */
  const V=['avc1','avc3','hvc1','hev1','av01','vp09','vp08','mp4v','dvh1','dvhe'],A=['mp4a','ac-3','ec-3','Opus','fLaC','alac','samr','sawb','.mp3'],KO={avc1:'H.264',avc3:'H.264',hvc1:'HEVC',hev1:'HEVC',av01:'AV1',vp09:'VP9'};
  async function mp4(f){
    const b=await moovOf(f);if(!b)bad("The index of this video was not found. The file may not have been saved completely.");
    const root={a:0,z:b.length},mv=kid(b,root,'mvhd');if(!mv)bad("This video cannot be read.");if(kid(b,root,'mvex'))bad("This MP4 is fragmented for streaming, so it cannot be cut or joined.");
    const mts=u32(b,mv.a+(b[mv.a]?20:12)),head=await bytes(f,0,40),qt=cc(head,4)==='ftyp'&&/qt  /.test(String.fromCharCode(...head)),chap=new Set(),L=[];let odd='';
    const all=[...boxes(b,0,b.length)].filter(x=>x.t==='trak');for(const t of all){const c=kid(b,t,'tref.chap');if(c)for(let q=c.a;q+4<=c.z;q+=4)chap.add(u32(b,q))}
    for(const t of all){
      const tk=kid(b,t,'tkhd'),md=kid(b,t,'mdia.mdhd'),hd=kid(b,t,'mdia.hdlr'),mi=kid(b,t,'mdia.minf'),st=mi&&kid(b,mi,'stbl'),sd=st&&kid(b,st,'stsd');if(!tk||!md||!hd||!sd||chap.has(u32(b,tk.a+(b[tk.a]?20:12))))continue;
      const type=cc(b,hd.a+8),e=[...boxes(b,sd.a+8,sd.z)][0];if(!e)continue;if(/^enc[vat]$/.test(e.t))bad("This file is copy-protected, so it cannot be cut or joined.");
      const role=type==='vide'&&V.includes(e.t)&&!L.some(x=>x.role==='v')?'v':type==='soun'&&A.includes(e.t)?'a':['sbtl','text','subt'].includes(type)&&['tx3g','wvtt'].includes(e.t)?'t':'';if(!role){if(type==='vide'||type==='soun')odd||=e.t;continue}
      const v1=b[md.a],ts=u32(b,md.a+(v1?20:12));let shift=0;const el=kid(b,t,'edts.elst');if(el){const v=b[el.a],n=u32(b,el.a+4);let q=el.a+8;for(let i=0;i<n;i++,q+=v?20:12){const d=v?u64(b,q):u32(b,q),m=v?(u32(b,q+8)===0xFFFFFFFF?-1:u64(b,q+8)):u32(b,q+4)|0;if(m<0)shift+=d/mts;else{shift-=m/ts;break}}}
      const tab=k=>kid(b,st,k),z=tab('stsz'),z2=tab('stz2'),co=tab('stco')||tab('co64'),big=co?.t==='co64',sc=tab('stsc'),tt=tab('stts'),ct=tab('ctts'),ss=tab('stss');if(!(z||z2)||!co||!sc||!tt)bad("The index of this video is damaged.");
      const N=u32(b,(z||z2).a+8),fix=z?u32(b,z.a+4):0,fs=z2?b[z2.a+7]:0;if(!N)continue;
      const off=new Float64Array(N),size=new Uint32Array(N),dts=new Float64Array(N+1),cts=new Int32Array(N),key=new Uint8Array(N),sdi=new Uint8Array(N);
      for(let i=0;i<N;i++)size[i]=z?fix||u32(b,z.a+12+i*4):fs===16?b[z2.a+12+i*2]<<8|b[z2.a+13+i*2]:fs===8?b[z2.a+12+i]:b[z2.a+12+(i>>1)]>>(i&1?0:4)&15;
      {const nc=u32(b,co.a+4),ns=u32(b,sc.a+4);let i=0,e=0;for(let c=0;c<nc&&i<N;c++){while(e+1<ns&&u32(b,sc.a+8+(e+1)*12)<=c+1)e++;let o=big?u64(b,co.a+8+c*8):u32(b,co.a+8+c*4);for(let k=u32(b,sc.a+12+e*12);k>0&&i<N;k--,i++){off[i]=o;sdi[i]=u32(b,sc.a+16+e*12);o+=size[i]}}if(i<N)bad("The index of this video is damaged.")}
      {let i=0,T=0;for(let k=0,q=tt.a+8,n=u32(b,tt.a+4);k<n;k++,q+=8){const d=u32(b,q+4);for(let c=u32(b,q);c>0&&i<N;c--)  {dts[i++]=T;T+=d}}for(;i<=N;i++)dts[i]=T}
      if(ct){let i=0;for(let k=0,q=ct.a+8,n=u32(b,ct.a+4);k<n;k++,q+=8){const d=u32(b,q+4)|0;for(let c=u32(b,q);c>0&&i<N;c--)cts[i++]=d}}
      if(ss)for(let k=0,n=u32(b,ss.a+4);k<n;k++){const i=u32(b,ss.a+8+k*4)-1;if(i<N)key[i]=1}else key.fill(1);
      L.push({role,b,tk,md,hd,mi,st,sd,e,ts,shift,N,off,size,dts,cts,key,sdi,sync:!!ss,at:i=>(dts[i]+cts[i])/ts+shift,till:i=>(dts[i+1]+cts[i])/ts+shift});
    }
    const v=L.find(t=>t.role==='v');if(!L.some(t=>t.role!=='t'))bad(`This file's format (${odd||"Unknown"}) cannot be cut or joined.`);
    let dur=0;for(const t of L)if(t.role!=='t'&&(!v||t===v))for(let i=Math.max(0,t.N-40);i<t.N;i++)dur=Math.max(dur,t.till(i));
    return{kind:'mp4',f,b,mv,mts,qt,L,v,dur};
  }
  // 화면 압축 설정(SPS·PPS)과 소리 설정 꺼내기
  const sub=(b,e,skip,t)=>{for(const x of boxes(b,e.a+skip,e.z))if(x.t===t)return b.subarray(x.a,x.z);return null},same=(x,y)=>x&&y&&x.length===y.length&&x.every((v,i)=>v===y[i]);
  function conf(t){const h=/^avc/.test(t.e.t)?'avcC':/^h[ve][vc]1$/.test(t.e.t)?'hvcC':'';return h&&sub(t.b,t.e,78,h)}
  function sets(t){
    const c=conf(t),N=[];if(!c)return null;const nl=c[c.length&&/^avc/.test(t.e.t)?4:21]&3;const put=d=>{const n=d.length,h=[];for(let i=nl;i>=0;i--)h.push(n>>>i*8&255);N.push(...h,...d)};
    if(/^avc/.test(t.e.t)){let p=6;const go=n=>{for(;n>0;n--){const l=c[p]<<8|c[p+1];put(c.subarray(p+2,p+2+l));p+=2+l}};go(c[5]&31);go(c[p++])}
    else{let p=23;for(let a=c[22];a>0;a--){let n=c[p+1]<<8|c[p+2];p+=3;for(;n>0;n--){const l=c[p]<<8|c[p+1];put(c.subarray(p+2,p+2+l));p+=2+l}}}
    return{nl,d:new Uint8Array(N)};
  }
  function asc(t){const{b,e}=t;let p=-1;for(let i=e.a;i+4<e.z;i++)if(cc(b,i)==='esds'){p=i+8;break}if(p<0)return b.subarray(e.a+16,e.a+28);
    const tag=()=>{const k=b[p++];let l=0,c;do{c=b[p++];l=l<<7|c&127}while(c&128);return[k,l]};let[k]=tag();if(k===3){const g=b[p+2];p+=3+(g&128?2:0)+(g&64?b[p]+1:0)+(g&32?2:0);[k]=tag()}if(k===4){p+=13;const[q,l]=tag();if(q===5)return b.subarray(p,p+l)}return b.subarray(e.a+16,e.a+28)}
  function check(C){ // 합칠 수 있는지. 화면 설정만 다르면 열쇠 장면마다 설정을 넣어 해결한다
    const M=C.map(c=>c.m),F=M[0],a0=F.L.find(t=>t.role==='a'),v0=F.v,nm=i=>`File ${i+1}`,wh=t=>[t.b[t.e.a+24]<<8|t.b[t.e.a+25],t.b[t.e.a+26]<<8|t.b[t.e.a+27]],mat=t=>t.b.subarray(t.tk.a+(t.b[t.tk.a]?52:40),t.tk.a+(t.b[t.tk.a]?88:76));let inband=false;
    M.forEach((m,i)=>{if(!i||m===F)return;const v=m.v,a=m.L.find(t=>t.role==='a');
      if(!v!==!v0)bad(`${nm(i)} is ${v?"video":"audio"} and the first file is ${v0?"video":"audio"}. Only files of the same kind can be joined.`);
      if(v){const[w,h]=wh(v),[W,H]=wh(v0);if(w!==W||h!==H)bad(`${nm(i)} has a different picture size (${w}×${h}) from the first file (${W}×${H}), so they cannot be joined.`);if(conf(v)||conf(v0)?/^avc/.test(v.e.t)!==/^avc/.test(v0.e.t)||!conf(v)||!conf(v0):v.e.t!==v0.e.t)bad(`${nm(i)} uses different compression (${KO[v.e.t]||v.e.t}) from the first file (${KO[v0.e.t]||v0.e.t}), so they cannot be joined.`);if(!same(mat(v),mat(v0)))bad(`${nm(i)} was filmed in a different direction (portrait or landscape) from the first file, so they cannot be joined.`);
        const c=conf(v),c0=conf(v0);if(c&&!same(c,c0)){if(sets(v).nl!==sets(v0).nl||c0[1]!==c[1]&&!/^avc/.test(v.e.t))bad(`${nm(i)} has different video settings from the first file, so they cannot be joined.`);inband=true}}
      if(!a!==!a0)bad(`${a?"The first file":nm(i)} has no sound, so they cannot be joined.`);
      if(a&&(a.e.t!==a0.e.t||!same(asc(a),asc(a0))))bad(`${nm(i)} has a different sound format from the first file, so they cannot be joined.`)});
    return{inband,keep:M.every(m=>m===F)?null:[v0,a0].filter(Boolean)};
  }

  /* ---------- MP4 쓰기 ---------- */
  const cat=P=>{let n=0;for(const p of P)n+=p.length;const o=new Uint8Array(n);n=0;for(const p of P){o.set(p,n);n+=p.length}return o},be=(...x)=>{const o=new Uint8Array(x.length*4),v=new DataView(o.buffer);x.forEach((n,i)=>v.setUint32(i*4,n));return o},hi=n=>Math.floor(n/4294967296);
  const box=(t,...P)=>{const d=cat(P),o=new Uint8Array(d.length+8);new DataView(o.buffer).setUint32(0,o.length);for(let i=0;i<4;i++)o[4+i]=t.charCodeAt(i);o.set(d,8);return o},tableBox=(t,ver,n,L,pre=[])=>{const o=new Uint8Array(4+pre.length*4+4+L.length*4),v=new DataView(o.buffer);v.setUint32(0,ver<<24);pre.forEach((x,i)=>v.setUint32(4+i*4,x));v.setUint32(4+pre.length*4,n);for(let i=0,q=8+pre.length*4;i<L.length;i++,q+=4)v.setUint32(q,L[i]);return box(t,o)};
  const raw=(b,x)=>b.subarray(x.a-8,x.z),patch=(b,x,v0,v1,n)=>{const d=b.slice(x.a,x.z),v=new DataView(d.buffer);if(d[0]){v.setUint32(v1,hi(n));v.setUint32(v1+4,n>>>0)}else v.setUint32(v0,Math.min(n,0xFFFFFFFF));return d};
  function rle(n,at){const L=[];let k=0,c=0,p;for(let i=0;i<n;i++){const v=at(i);if(c&&v===p)c++;else{if(c){L.push(c,p);k++}p=v;c=1}}if(c){L.push(c,p);k++}return[k,L]}
  function mp4Make(C){
    const{inband,keep}=check(C),F=C[0].m,TR=(keep||F.L).map(t=>({t,ts:t.ts,runs:[],size:[],d:[],c:[],key:[],last:0,B:null}));
    let O=0;const all=[],starts=[];
    C.forEach(({m,a,b},k)=>{
      const v=m.v;let T0=a,k0=0;const End=Math.min(b,m.dur);
      if(v){k0=-1;for(let i=0;i<v.N;i++)if(v.key[i]&&(k0<0||v.at(i)<=a+.002))k0=i;else if(v.key[i])break;if(k0<0)k0=0;T0=a<=0&&k0===0?Math.min(0,v.at(0)):v.at(k0)}
      let L=End-T0;if(v){L=0;for(let i=k0;i<v.N&&v.at(i)<End+2;i++)if(v.at(i)<End-1e-3)L=Math.max(L,v.till(i)-T0)}if(!(L>0))bad("The part to cut is too short.");starts.push(T0);
      for(const o of TR){
        const t=keep?m.L.find(x=>x.role===o.t.role):m.L[F.L.indexOf(o.t)];let i0=0,i1=0;
        if(t===v){i0=k0;for(let i=k0;i<t.N&&t.at(i)<End+2;i++)if(t.at(i)<End-1e-3)i1=i+1}
        else{while(i0<t.N&&t.till(i0)<=T0+1e-4)i0++;if(!k&&i0&&t.role==='a')i0--;i1=i0;while(i1<t.N&&t.at(i1)<T0+L-1e-4)i1++}
        if(i1<=i0)continue;
        const S=o.ts/t.ts,q=x=>S===1?x:Math.round(x*S);let base=Math.round((O+t.shift-T0)*o.ts);if(o.B===null)o.B=-(q(t.dts[i0])+base);base+=o.B;
        const pre=inband&&t===v?sets(t).d:null;let run=null,e=-1;
        for(let i=i0;i<i1;i++){
          let d=q(t.dts[i])+base,c=q(t.cts[i]);const had=o.d.length;if(had){const min=t===v?o.d[had-1]+1:o.last;if(d<min){c=t===v?c-(min-d):c;d=min}}
          o.d.push(d);o.c.push(c);o.key.push(t.key[i]);o.last=d+Math.max(1,q(t.dts[i+1])-q(t.dts[i]));const p=pre&&t.key[i]?pre:null;o.size.push(t.size[i]+(p?p.length:0));
          if(run&&!p&&t.off[i]===e&&run.sdi===t.sdi[i]&&run.n<4096){run.n++;run.z=t.off[i]+t.size[i]}else{run={k,f:m.f,a:t.off[i],z:t.off[i]+t.size[i],n:1,p,sdi:keep?1:t.sdi[i],at:0};o.runs.push(run);all.push(run)}e=t.off[i]+t.size[i];
        }
      }
      O+=L;
    });
    // 자료: 원본의 조각을 순서대로 늘어놓는다. 사이가 조금 뜨면 그대로 함께 옮긴다
    all.sort((x,y)=>x.k-y.k||x.a-y.a);const parts=[];let pos=0,g=null;const close=()=>{if(g){parts.push(g.f.slice(g.a,g.z));pos+=g.z-g.a}g=null};
    for(const r of all){if(g&&(r.p||g.k!==r.k||r.a>g.z+4096||r.a<g.a))close();if(r.p){r.at=pos;parts.push(r.p);pos+=r.p.length}if(!g)g={k:r.k,f:r.f,a:r.a,z:r.a};if(!r.p)r.at=pos+(r.a-g.a);g.z=Math.max(g.z,r.z)}close();
    const big=pos>4.2e9,use=TR.filter(o=>o.d.length),durM=Math.round(O*F.mts);
    const moov=add=>box('moov',box('mvhd',patch(F.b,F.mv,16,24,durM)),...use.map(o=>{
      const{t}=o,b=t.b,n=o.d.length,end=o.last,stop=Math.max(end,...Array.from({length:Math.min(40,n)},(_,i)=>o.d[n-1-i]+o.c[n-1-i]+end-o.d[n-1])),md=o.B>=0?o.B:0,wait=o.B<0?Math.round(-o.B/o.ts*F.mts):0,long=Math.max(1,Math.min(durM-wait,Math.round((stop-md)/o.ts*F.mts)));
      const ed=[...(wait?[wait,0xFFFFFFFF,65536]:[]),long,md,65536],neg=o.c.some(x=>x<0),[tn,tt]=rle(n,i=>(i+1<n?o.d[i+1]:o.last)-o.d[i]),[cn,ct]=rle(n,i=>o.c[i]),sc=[];
      let sn=0,p='';o.runs.forEach((r,i)=>{const x=r.n+':'+r.sdi;if(x!==p){sc.push(i+1,r.n,r.sdi);sn++;p=x}});const ks=[];if(t.sync)o.key.forEach((x,i)=>{if(x)ks.push(i+1)});
      const co=big?o.runs.flatMap(r=>[hi(r.at+add),(r.at+add)%4294967296]):o.runs.map(r=>r.at+add);
      return box('trak',box('tkhd',patch(b,t.tk,20,28,durM)),box('edts',tableBox('elst',0,ed.length/3,ed)),box('mdia',box('mdhd',patch(b,t.md,16,24,end)),raw(b,t.hd),box('minf',...[...boxes(b,t.mi.a,t.mi.z)].filter(x=>['vmhd','smhd','sthd','nmhd','gmhd','dinf'].includes(x.t)&&(x.t!=='gmhd'||x.z-x.a<4000)&&x.a>=t.mi.a&&!(x.a>t.st.a&&x.z<=t.st.z)).map(x=>raw(b,x)),
        box('stbl',keep?box('stsd',be(0,1),raw(b,t.e)):raw(b,t.sd),tableBox('stts',0,tn,tt),...(ct.length===2&&!ct[1]?[]:[tableBox('ctts',neg?1:0,cn,ct)]),...(t.sync?[tableBox('stss',0,ks.length,ks)]:[]),tableBox('stsc',0,sn,sc),tableBox('stsz',0,n,o.size,[0]),tableBox(big?'co64':'stco',0,o.runs.length,co)))));
    }));
    const V0=!!F.v,ftyp=box('ftyp',new TextEncoder().encode((V0?'isom':'M4A ')+'\0\0\x02\0'+'isomiso2mp41'+(V0?'avc1':'M4A ')+(F.qt?'qt  ':''))),mh=be(1,0x6D646174,hi(pos+16),(pos+16)>>>0),len=moov(0).length;
    return{blob:new Blob([ftyp,moov(ftyp.length+len+16),mh,...parts],{type:V0?'video/mp4':'audio/mp4'}),ext:V0?'mp4':'m4a',starts,dur:O};
  }
  const cache=new WeakMap();
  async function load(f,type,prog){let m=cache.get(f);if(!m){m=type==='MP3'?await mp3(f,prog):await mp4(f);cache.set(f,m)}return m}
  async function make(C){if(C.some(c=>c.m.kind!==C[0].m.kind))bad("MP3 cannot be joined with MP4 or M4A. Choose files of the same format.");return C[0].m.kind==='mp3'?mp3Make(C):mp4Make(C)}
  return{load,make,CutError,can:t=>LIST.includes(t)};
})();
