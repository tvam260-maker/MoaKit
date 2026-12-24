// 동영상 파일 안에 든 글자 자막 꺼내기: MP4/MOV(tx3g·text·wvtt), MKV/WebM(SRT·ASS·WebVTT)
// Emb.find(file) → null | {tracks:[{label,lang,def,forced,cues}], pics:그림 자막 수, read(progress,alive)}
const Emb=(()=>{
  const dec=new TextDecoder(),B3={chi:'zh',zho:'zh',ger:'de',fre:'fr',dut:'nl',cze:'cs',gre:'el',per:'fa',rum:'ro',slo:'sk',may:'ms',und:''};
  const lang=c=>{c=(c||'').replace(/\0/g,'').trim();return c in B3?B3[c]:c};
  const nameOf=l=>{try{return l?new Intl.DisplayNames('ko',{type:'language'}).of(l):''}catch{return l}};
  const bytes=async(f,a,b)=>new Uint8Array(await f.slice(a,b).arrayBuffer());

  /* ---------- MP4 ---------- */
  const u32=(b,p)=>(b[p]<<24|b[p+1]<<16|b[p+2]<<8|b[p+3])>>>0,u64=(b,p)=>u32(b,p)*4294967296+u32(b,p+4),cc=(b,p)=>String.fromCharCode(b[p],b[p+1],b[p+2],b[p+3]);
  function*boxes(b,p,end){while(p+8<=end){let n=u32(b,p),h=8;if(n===1&&p+16<=end){n=u64(b,p+8);h=16}else if(!n)n=end-p;if(n<h||p+n>end)return;yield{t:cc(b,p+4),a:p+h,z:p+n};p+=n}}
  const kid=(b,x,path)=>{for(const t of path.split('.')){let f=null;for(const y of boxes(b,x.a,x.z))if(y.t===t){f=y;break}if(!f)return null;x=f}return x};
  async function moovOf(f){
    let p=0,moov=null;while(p+8<=f.size){const h=await bytes(f,p,p+16);let n=u32(h,0),k=8;if(n===1){n=u64(h,8);k=16}else if(!n)n=f.size-p;if(n<k)return null;if(cc(h,4)==='moov'){if(n>3e8)return null;moov=await bytes(f,p+k,p+n);break}p+=n}
    return moov;
  }
  function samples(b,st){
    const tab=k=>kid(b,st,k),z=tab('stsz'),z2=tab('stz2'),co=tab('stco')||tab('co64'),big=co?.t==='co64',sc=tab('stsc');if(!(z||z2)||!co||!sc)return null;
    const N=u32(b,(z||z2).a+8),fix=z?u32(b,z.a+4):0,fs=z2?b[z2.a+7]:0,size=i=>z?fix||u32(b,z.a+12+i*4):fs===16?b[z2.a+12+i*2]<<8|b[z2.a+13+i*2]:fs===8?b[z2.a+12+i]:b[z2.a+12+(i>>1)]>>(i&1?0:4)&15;
    const S=[],nc=u32(b,co.a+4),ns=u32(b,sc.a+4);let i=0,e=0;for(let c=0;c<nc&&i<N;c++){while(e+1<ns&&u32(b,sc.a+8+(e+1)*12)<=c+1)e++;let o=big?u64(b,co.a+8+c*8):u32(b,co.a+8+c*4);for(let k=u32(b,sc.a+12+e*12);k>0&&i<N;k--,i++){const n=size(i);S.push({o,n});o+=n}}
    return S;
  }
  async function mp4(f){
    const moov=await moovOf(f);if(!moov)return null;const b=moov,root={a:0,z:b.length},mv=kid(b,root,'mvhd'),mts=mv?u32(b,mv.a+(b[mv.a]?20:12)):1000,traks=[...boxes(b,0,b.length)].filter(x=>x.t==='trak'),chap=new Set();
    for(const t of traks){const c=kid(b,t,'tref.chap');if(c)for(let q=c.a;q+4<=c.z;q+=4)chap.add(u32(b,q))}
    const L=[];let pics=0;
    for(const t of traks){
      const tk=kid(b,t,'tkhd'),md=kid(b,t,'mdia.mdhd'),hd=kid(b,t,'mdia.hdlr'),st=kid(b,t,'mdia.minf.stbl');if(!tk||!md||!hd||!st)continue;
      const type=cc(b,hd.a+8),sd=kid(b,st,'stsd'),fmt=sd&&sd.z>sd.a+16?cc(b,sd.a+12):'';if(!['sbtl','text','subt','subp'].includes(type)||chap.has(u32(b,tk.a+(b[tk.a]?20:12))))continue;
      if(!['tx3g','text','wvtt'].includes(fmt)){if(fmt==='mp4s'||type==='subp')pics++;continue}
      const v1=b[md.a],ts=u32(b,md.a+(v1?20:12)),lc=b[md.a+(v1?32:20)]<<8|b[md.a+(v1?33:21)],code=lc>=0x400&&lc!==0x7FFF?[10,5,0].map(s=>String.fromCharCode((lc>>s&31)+96)).join(''):'';
      const nm=kid(b,t,'udta.name'),name=nm?dec.decode(b.subarray(nm.a,nm.z)).replace(/\0/g,'').trim():'';
      let shift=0;const el=kid(b,t,'edts.elst');if(el){const v=b[el.a],n=u32(b,el.a+4);let q=el.a+8;for(let i=0;i<n;i++,q+=v?20:12){const d=v?u64(b,q):u32(b,q),m=v?(u32(b,q+8)===0xFFFFFFFF?-1:u64(b,q+8)):u32(b,q+4)|0;if(m<0)shift+=d/mts;else{shift-=m/ts;break}}}
      const S=samples(b,st),tt=kid(b,st,'stts');if(!S||!tt)continue;
      let T=0,j=0;for(let k=0,q=tt.a+8,n=u32(b,tt.a+4);k<n;k++,q+=8){const d=u32(b,q+4);for(let c=u32(b,q);c>0&&j<S.length;c--,j++){S[j].s=T/ts+shift;T+=d;S[j].e=T/ts+shift}}
      const l=lang(code);L.push({label:name||nameOf(l),lang:l,def:!!(b[tk.a+3]&1),forced:false,cues:[],S,fmt});
    }
    const read=async(prog,alive)=>{
      for(const t of L){
        const S=t.S.filter(x=>x.n>2&&x.e>x.s).sort((x,y)=>x.o-y.o);let i=0;
        while(i<S.length){let j=i+1;while(j<S.length&&S[j].o-S[j-1].o-S[j-1].n<65536&&S[j].o+S[j].n-S[i].o<4e6)j++;const o=S[i].o,d=await bytes(f,o,S[j-1].o+S[j-1].n);if(!alive())return;
          for(;i<j;i++){const x=S[i],q=d.subarray(x.o-o,x.o-o+x.n);let s='';
            if(t.fmt==='wvtt'){for(const c of boxes(q,0,q.length))if(c.t==='vttc'){const y=kid(q,c,'payl');if(y)s+=(s&&'\n')+dec.decode(q.subarray(y.a,y.z))}s=Sub.plain(s)}
            else{const y=q.subarray(2,2+(q[0]<<8|q[1]));s=(y[0]===0xFE&&y[1]===0xFF?new TextDecoder('utf-16be'):y[0]===0xFF&&y[1]===0xFE?new TextDecoder('utf-16le'):dec).decode(y).replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trim()}
            if(s)t.cues.push({s:x.s,e:x.e,t:s})}
          prog(i/S.length)}
        t.cues.sort((x,y)=>x.s-y.s);delete t.S;
      }
    };
    return{tracks:L,pics,read};
  }

  // 옛 휴대폰 녹음(3GP): AMR 소리만 꺼내 AMR 파일로 만든다
  async function amr(f){
    const b=await moovOf(f);if(!b)return null;
    for(const t of boxes(b,0,b.length)){if(t.t!=='trak')continue;const st=kid(b,t,'mdia.minf.stbl'),sd=st&&kid(b,st,'stsd');if(!sd||sd.z<sd.a+16)continue;const k=cc(b,sd.a+12);if(k!=='samr'&&k!=='sawb')continue;
      const S=samples(b,st);if(!S?.length)return null;const P=[k==='samr'?'#!AMR\n':'#!AMR-WB\n'];let i=0;while(i<S.length){let j=i+1,e=S[i].o+S[i].n;while(j<S.length&&S[j].o===e)e+=S[j++].n;P.push(f.slice(S[i].o,e));i=j}return new Blob(P)}
    return null;
  }

  /* ---------- MKV·WebM ---------- */
  const ID={seg:0x18538067,info:0x1549A966,tracks:0x1654AE6B,cues:0x1C53BB6B,seek:0x114D9B74,cluster:0x1F43B675};
  const TOP=new Set([...Object.values(ID),0x1043A770,0x1941A469,0x1254C367]);
  function vint(b,p,keep){const c=b[p];if(!c)return null;const n=Math.clz32(c)-23;if(p+n>b.length)return null;let v=keep?c:c&(1<<8-n)-1,un=v===(1<<8-n)-1;for(let i=1;i<n;i++){v=v*256+b[p+i];if(b[p+i]!==255)un=false}return{v:!keep&&un?-1:v,n}}
  const head=(b,p)=>{const i=vint(b,p,true);if(!i||i.n>4)return null;const s=vint(b,p+i.n);return s&&{id:i.v,size:s.v,a:p+i.n+s.n}};
  function*els(b,p=0,end=b.length){while(p<end){const h=head(b,p);if(!h||h.size<0||h.a+h.size>end)return;yield{id:h.id,d:b.subarray(h.a,h.a+h.size)};p=h.a+h.size}}
  const num=d=>d.reduce((v,x)=>v*256+x,0),str=d=>dec.decode(d).replace(/\0+$/,''),one=(d,id)=>{for(const e of els(d))if(e.id===id)return e.d};
  const inflate=async d=>window.pako?pako.inflate(d):new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  async function mkv(f){
    const h0=await bytes(f,0,4096),e=head(h0,0);if(e?.id!==0x1A45DFA3)return null;const g=head(h0,e.a+e.size);if(g?.id!==ID.seg)return null;
    const base=g.a,end=g.size<0?f.size:Math.min(f.size,base+g.size),load=async(o,max=6e7)=>{const h=head(await bytes(f,o,o+12),0);return h&&h.size>=0&&h.size<max?{id:h.id,d:await bytes(f,o+h.a,o+h.a+h.size),next:o+h.a+h.size}:h&&{id:h.id,next:h.size<0?0:o+h.a+h.size}};
    let p=base,tracks=null,scale=1e6,first=0,cueAt=0;
    for(let k=0;k<200&&p<end;k++){const h=head(await bytes(f,p,p+12),0);if(!h)break;if(h.id===ID.cluster){first=p;break}if(h.size<0)break;const next=p+h.a+h.size;
      if(h.id===ID.tracks)tracks=(await load(p))?.d;else if(h.id===ID.info){const d=one((await load(p)).d||h0.subarray(0,0),0x2AD7B1);if(d)scale=num(d)}
      else if(h.id===ID.cues)cueAt=p;else if(h.id===ID.seek){for(const s of els((await load(p)).d||h0.subarray(0,0)))if(s.id===0x4DBB){const i=one(s.d,0x53AB),o=one(s.d,0x53AC);if(i&&o&&num(i)===ID.cues)cueAt=base+num(o)}}
      p=next}
    if(!tracks||!first)return null;const L=[];let pics=0;
    for(const t of els(tracks)){
      if(t.id!==0xAE)continue;const g=id=>one(t.d,id),type=num(g(0x83)||[0]);if(type!==17)continue;const codec=str(g(0x86)||new Uint8Array());
      const fmt=/^S_TEXT\/(ASS|SSA)|^S_(ASS|SSA)/.test(codec)?'ass':/WEBVTT/.test(codec)?codec[0]==='D'?'dvtt':'vtt':/^S_TEXT\/(UTF8|ASCII)/.test(codec)?'srt':'';if(!fmt){pics++;continue}
      let zip=null,ok=true;const ce=g(0x6D80);if(ce)for(const x of els(ce)){if(x.id!==0x6240)continue;const c=one(x.d,0x5034);if(!c){ok=false;continue}const al=num(one(c,0x4254)||[0]);if(al===0)zip={z:true};else if(al===3)zip={pre:one(c,0x4255)||new Uint8Array()};else ok=false}if(!ok){pics++;continue}
      const l=lang(str(g(0x22B59D)||new Uint8Array())||str(g(0x22B59C)||new Uint8Array([101,110,103]))),name=str(g(0x536E)||new Uint8Array());
      L.push({label:name&&nameOf(l)&&!name.includes(nameOf(l))?`${nameOf(l)} · ${name}`:name||nameOf(l),lang:l,def:num(g(0x88)||[1])===1,forced:num(g(0x55AA)||[0])===1,cues:[],no:num(g(0xD7)||[0]),fmt,zip,dd:num(g(0x23E383)||[0])/1e9});
    }
    const by=new Map(L.map(t=>[t.no,t])),tick=scale/1e9;
    // b: Block 내용(트랙 번호·상대 시각·표시 뒤에 자료), dur: 길이(초)
    async function add(b,cl,dur){
      const n=vint(b,0),t=n&&by.get(n.v);if(!t||b[n.n+2]&6)return;const rel=(b[n.n]<<8|b[n.n+1])<<16>>16,s=(cl+rel)*tick;let d=b.slice(n.n+3);
      if(t.zip?.z)d=await inflate(d);else if(t.zip?.pre){const q=new Uint8Array(t.zip.pre.length+d.length);q.set(t.zip.pre);q.set(d,t.zip.pre.length);d=q}
      let x=str(d);if(t.fmt==='ass'){let k=0;for(let i=0;i<8;i++)k=x.indexOf(',',k)+1;x=/\{[^}]*\\p[1-9]/.test(x)?'':Sub.assText(x.slice(k))}else{if(t.fmt==='dvtt')x=x.split('\n').slice(2).join('\n');x=Sub.plain(x.replace(/\r\n?/g,'\n').replace(/<br\s*\/?>/gi,'\n').replace(/\{\\[^}]*\}/g,''))}
      if(x)t.cues.push({s,e:dur?s+dur:t.dd?s+t.dd:0,t:x});
    }
    const group=async(d,cl)=>{const k=one(d,0xA1),q=one(d,0x9B);if(k)await add(k,cl,q?num(q)*tick:0)};
    // 색인(Cues)에 모든 자막의 위치가 있으면 그 자리만 읽는다
    async function quick(prog,alive){
      if(!cueAt)return false;const c=await load(cueAt);if(c?.id!==ID.cues||!c.d)return false;const J=[],has=new Set();
      for(const q of els(c.d)){if(q.id!==0xBB)continue;for(const x of els(q.d)){if(x.id!==0xB7)continue;const no=num(one(x.d,0xF7)||[0]);if(!by.has(no))continue;const r=one(x.d,0xF0);if(!r)return false;has.add(no);J.push([num(one(x.d,0xF1)),num(r),no])}}
      if(has.size<by.size)return false;const cl=new Map(),seen=new Set();let done=0;
      for(let i=0;i<J.length;i+=48){
        const ok=await Promise.all(J.slice(i,i+48).map(async([cp,rp])=>{
          if(!cl.has(cp))cl.set(cp,(async()=>{const b=await bytes(f,base+cp,base+cp+64),h=head(b,0);if(h?.id!==ID.cluster)return null;let q=h.a;for(let k=0;k<4;k++){const y=head(b,q);if(!y)return null;if(y.id===0xE7)return{a:base+cp+h.a,t:num(b.subarray(y.a,y.a+y.size))};q=y.a+y.size}return null})());
          const C=await cl.get(cp);if(!C)return false;const o=C.a+rp;if(seen.has(o))return true;seen.add(o);let b=await bytes(f,o,o+2048);const h=head(b,0);if(!h||h.size<0||h.size>1e6||h.id!==0xA0&&h.id!==0xA3)return false;if(h.a+h.size>b.length)b=await bytes(f,o,o+h.a+h.size);
          const d=b.subarray(h.a,h.a+h.size);if(h.id===0xA0)await group(d,C.t);else await add(d,C.t,0);return true}));
        if(ok.includes(false))return false;if(!alive())return true;prog((done+=48)/J.length)}
      return true;
    }
    // 색인이 없으면 처음부터 끝까지 훑되 그림·소리 자료는 건너뛴다
    async function walk(prog,alive){
      const C=1<<20;let buf=new Uint8Array(),at=0,p=first,cl=0,last=0;const need=async n=>{if(p>=at&&p+n<=at+buf.length)return;at=p;buf=await bytes(f,p,p+Math.max(C,n));if(!alive())throw new Error('cancel');const now=Date.now();if(now-last>250){last=now;prog(p/end)}};
      while(p<end){
        if(p<at||p+12>at+buf.length)await need(12);const h=head(buf,p-at);if(!h){p++;continue}const L=h.a-(p-at);
        if(h.id===ID.cluster){p+=L;continue}
        if(h.size<0){p+=L;continue}
        const tot=L+h.size;
        if(h.id===0xE7||h.id===0xA0&&h.size<1e6){if(h.id===0xA0){if(p+L+24>at+buf.length)await need(Math.min(tot,L+24));const q=head(buf,p-at+L);if(q?.id===0xA1){const n=vint(buf,q.a);if(n&&!by.has(n.v)){p+=tot;continue}}}
          await need(tot);const d=buf.subarray(p-at+L,p-at+tot);if(h.id===0xE7)cl=num(d);else await group(d,cl)}
        else if(h.id===0xA3){if(p+L+8>at+buf.length)await need(Math.min(tot,L+8));const n=vint(buf,p-at+L);if(n&&by.has(n.v)&&h.size<1e6){await need(tot);await add(buf.subarray(p-at+L,p-at+tot),cl,0)}}
        p+=tot;
      }
    }
    const read=async(prog,alive)=>{
      if(!L.length)return;if(!await quick(prog,alive).catch(()=>false)){L.forEach(t=>t.cues=[]);await walk(prog,alive)}
      for(const t of L){t.cues.sort((x,y)=>x.s-y.s);t.cues.forEach((c,i)=>{if(!c.e)c.e=Math.min(c.s+5,t.cues[i+1]?.s>c.s?t.cues[i+1].s:Infinity)})}
    };
    return{tracks:L,pics,read};
  }
  async function find(f){const b=await bytes(f,0,12);return u32(b,0)===0x1A45DFA3?mkv(f):['ftyp','moov','mdat','free','wide','skip'].includes(cc(b,4))?mp4(f):null}
  return{find,amr,box:{bytes,u32,u64,cc,boxes,kid,moovOf}};
})();
