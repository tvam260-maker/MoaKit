// 본 제품은 한글과컴퓨터의 ᄒᆞᆫ글 문서 파일(.hwp) 공개 문서를 참고하여 개발하였습니다.
// HWP 5.x (OLE + 레코드)와 HWPX (ZIP + XML)를 같은 모델로 해석한다.
// 모델: {chars[], paras[], fills[], heads:{num[],bul[]}, sections:[{page,outline,paras}], image(id)->Blob}
// 문단: {ps, brk, items:[{t,cs}|{table}|{img,w,inl}|{box:[문단]}|{note:[문단]}|{eq}|{brk}|{cold}]}
// brk는 쪽 또는 단이 바뀌는 곳이다. 한글이 파일에 기록한 줄 배치(세로 위치가 다시 위로 올라가는 줄)로 찾는다
const Hwp=(()=>{
const col=n=>n===0xffffffff?'':'#'+[n&255,n>>8&255,n>>16&255].map(x=>x.toString(16).padStart(2,'0')).join('');
class HwpError extends Error{}

/* ---------- OLE 복합 파일 ---------- */
function ole(buf){
  const v=new DataView(buf),u8=new Uint8Array(buf),ss=1<<v.getUint16(30,true),ms=1<<v.getUint16(32,true),per=ss/4;
  const off=s=>(s+1)*ss,ok=s=>s<0xfffffffa&&off(s)<buf.byteLength,i32=(s,i)=>off(s)+i*4+4<=buf.byteLength?v.getUint32(off(s)+i*4,true):0xffffffff;
  const difat=[];for(let i=0;i<109;i++)difat.push(v.getUint32(76+i*4,true));
  for(let s=v.getUint32(68,true),g=0;ok(s)&&g++<9999;s=i32(s,per-1))for(let i=0;i<per-1;i++)difat.push(i32(s,i));
  const fats=difat.filter(ok),next=s=>{const f=fats[Math.floor(s/per)];return f===undefined?0xffffffff:i32(f,s%per)};
  const chain=s=>{const r=[],seen=new Set();while(ok(s)&&!seen.has(s)){seen.add(s);r.push(s);s=next(s)}return r};
  const join=(list,at,size,src)=>{const o=new Uint8Array(list.length*size);list.forEach((s,i)=>o.set(src.subarray(at(s),at(s)+size),i*size));return o};
  const big=s=>join(chain(s),off,ss,u8);
  const dir=big(v.getUint32(48,true)),dv=new DataView(dir.buffer),ents=[];
  for(let p=0;p+128<=dir.length;p+=128){
    const n=dv.getUint16(p+64,true);let name='';for(let i=0;i+2<n;i+=2)name+=String.fromCharCode(dv.getUint16(p+i,true));
    ents.push({name,type:dir[p+66],l:dv.getUint32(p+68,true),r:dv.getUint32(p+72,true),c:dv.getUint32(p+76,true),s:dv.getUint32(p+116,true),size:dv.getUint32(p+120,true)});
  }
  const mini=big(ents[0].s),mf=big(v.getUint32(60,true)),mv=new DataView(mf.buffer),cut=v.getUint32(56,true),files={};
  const read=e=>{
    if(e.size>=cut)return big(e.s).slice(0,e.size);
    const l=[],seen=new Set();for(let s=e.s;s*4+4<=mf.length&&!seen.has(s);s=mv.getUint32(s*4,true)){seen.add(s);l.push(s)}
    return join(l,s=>s*ms,ms,mini).slice(0,e.size);
  };
  const seen=new Set(),todo=[[ents[0].c,'']];
  while(todo.length){const [i,path]=todo.pop(),e=ents[i];if(!e||seen.has(i))continue;seen.add(i);todo.push([e.l,path],[e.r,path]);if(e.type===1)todo.push([e.c,path+e.name+'/']);else files[path+e.name]=()=>read(e)}
  return files;
}

/* ---------- HWP 5.x ---------- */
const inflate=b=>{const r=pako.inflateRaw(b);if(!r)throw new HwpError('압축 해제에 실패했습니다.');return r};
class R{ // 레코드 데이터 읽기: 범위를 벗어나면 0
  constructor(b){this.b=b;this.v=new DataView(b.buffer,b.byteOffset,b.length);this.n=b.length}
  u8(o){return o<this.n?this.b[o]:0}u16(o){return o+2<=this.n?this.v.getUint16(o,true):0}
  u32(o){return o+4<=this.n?this.v.getUint32(o,true):0}i32(o){return this.u32(o)|0}
  str(o,n){let s='';for(let i=0;i<n;i++)s+=String.fromCharCode(this.u16(o+i*2));return s}
}
function records(b){
  const v=new DataView(b.buffer,b.byteOffset,b.length),root={kids:[],level:-1},st=[root];let p=0;
  while(p+4<=b.length){
    const h=v.getUint32(p,true);p+=4;let n=h>>>20;if(n===4095){if(p+4>b.length)break;n=v.getUint32(p,true);p+=4}
    const r={tag:h&1023,level:h>>>10&1023,d:new R(b.subarray(p,Math.min(p+n,b.length))),kids:[]};p+=n;
    while(st.length>1&&st.at(-1).level>=r.level)st.pop();
    st.at(-1).kids.push(r);st.push(r);
  }
  return root.kids;
}
async function undist(b){ // 배포용 문서 본문 복호화
  const v=new DataView(b.buffer,b.byteOffset,b.length),h=v.getUint32(0,true);
  if((h&1023)!==28)throw new HwpError('배포용 문서의 구조를 해석할 수 없습니다.');
  const d=b.slice(4,260);let seed=new DataView(d.buffer).getUint32(0,true);const pos=4+(seed&15);
  const rnd=()=>{seed=(Math.imul(seed,214013)+2531011)>>>0;return seed>>>16&0x7fff};
  for(let i=0,n=0,k=0;i<256;i++,n--){if(!n){k=rnd()&255;n=(rnd()&15)+1}if(i>=4)d[i]^=k}
  const c=b.slice(260,260+((b.length-260)&~15)),L=c.length;if(!L)return c;
  // WebCrypto에는 ECB가 없으므로 CBC로 풀고 앞 블록과의 XOR을 되돌린다
  const key=await crypto.subtle.importKey('raw',d.slice(pos,pos+16),'AES-CBC',false,['encrypt','decrypt']);
  const pad=new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv:c.slice(L-16)},key,new Uint8Array(0))),x=new Uint8Array(L+16);x.set(c);x.set(pad,L);
  const o=new Uint8Array(await crypto.subtle.decrypt({name:'AES-CBC',iv:new Uint8Array(16)},key,x));
  for(let i=16;i<L;i++)o[i]^=c[i-16];return o;
}
const ALIGN=['justify','left','right','center','justify','justify'],FMT=['DIGIT','CIRCLED_DIGIT','ROMAN_CAPITAL','ROMAN_SMALL','LATIN_CAPITAL','LATIN_SMALL','CIRCLED_LATIN_CAPITAL','CIRCLED_LATIN_SMALL','HANGUL_SYLLABLE','CIRCLED_HANGUL_SYLLABLE','HANGUL_JAMO','CIRCLED_HANGUL_JAMO','HANGUL_PHONETIC','IDEOGRAPH'];
const MM=[.1,.12,.15,.2,.25,.3,.4,.5,.6,.7,1,1.5,2,3,4,5];
function docInfo(recs){
  const m={chars:[],paras:[],fills:[],heads:{num:[],bul:[]}},bins=[],faces=[];let fn=[0,0];
  const walk=rs=>{for(const {tag,d,kids} of rs){
    if(tag===18){const a=d.u16(0);bins.push((a&15)===0?null:{id:d.u16(2),ext:d.str(6,d.u16(4)),raw:(a>>4&3)===2})}
    else if(tag===17)fn=[d.u32(4),d.u32(8)];else if(tag===19)faces.push(d.str(3,d.u16(1)));
    else if(tag===20){const side=i=>{const o=2+i*6;return d.u8(o)?`${Math.max(1,MM[d.u8(o+1)]*3.78||1).toFixed(1)}px ${d.u8(o)===8?'double':d.u8(o)===1?'solid':d.u8(o)===3?'dotted':d.u8(o)<8?'dashed':'solid'} ${col(d.u32(o+2))}`:''};
      m.fills.push({l:side(0),r:side(1),t:side(2),b:side(3),bg:d.u32(32)&1?col(d.u32(36)):''})}
    else if(tag===21){const a=d.u32(46);m.chars.push({fi:[d.u16(0),d.u16(2)],wd:d.u8(14),sp:d.u8(21)<<24>>24,size:d.i32(42)/100,i:a&1,b:a>>1&1,u:(a>>2&3)===1,sup:a>>15&1,sub:a>>16&1,s:(a>>18&7)>0,color:col(d.u32(52)),bg:col(d.u32(60))})}
    else if(tag===23){const lv=[];let o=0;for(let i=0;i<7;i++){const a=d.u32(o),n=d.u16(o+12);lv.push({fmt:FMT[a>>5&15]||'DIGIT',text:d.str(o+14,n),start:1});o+=14+n*2}
      o+=2;if(o+28<=d.n)lv.forEach((l,i)=>l.start=d.u32(o+i*4)||1);m.heads.num.push(lv)}
    else if(tag===24)m.heads.bul.push(d.str(12,1));
    else if(tag===25){const a=d.u32(0);m.paras.push({align:ALIGN[a>>2&7],head:['','OUTLINE','NUMBER','BULLET'][a>>23&3],level:a>>25&7,left:d.i32(4)/200,right:d.i32(8)/200,indent:d.i32(12)/200,before:d.i32(16)/200,after:d.i32(20)/200,lh:(a&3)===0?d.i32(24)/100:0,num:d.u16(30)-1})}
    walk(kids);
  }};walk(recs);for(const c of m.chars){c.font=fn[0]?faces[c.fi[0]]||'':'';c.latin=fn[1]?faces[fn[0]+c.fi[1]]||'':''}
  return [m,bins];
}
const cid=n=>String.fromCharCode(n>>>24,n>>16&255,n>>8&255,n&255);
// 같은 단계에 나열된 LIST_HEADER와 문단을 묶는다
function lists(kids){const o=[];let c=null;for(const k of kids){if(k.tag===72)o.push(c={h:k,ps:[...k.kids.filter(x=>x.tag===66)]});else if(k.tag===66&&c)c.ps.push(k)}return o}
// 줄 배치 기록 -> 쪽·단이 바뀌는 글자 위치
function breaks(segs,sec,p){
  const b=[];segs.forEach(([pos,v],i)=>{if(sec.v!==undefined&&v<sec.v-500){if(i)b.push(pos);else p.auto=1}sec.v=v});return b;
}
function para(r,sec,top){
  const d=r.d,p={ps:d.u16(8),brk:d.u8(11)&4,col:d.u8(11)&8,items:[]},T=r.kids.find(k=>k.tag===67)?.d,S=r.kids.find(k=>k.tag===68)?.d,ctrls=r.kids.filter(k=>k.tag===71);
  const runs=[];if(S)for(let o=0;o+8<=S.n;o+=8)runs.push([S.u32(o),S.u32(o+4)]);
  const G=top&&r.kids.find(k=>k.tag===69)?.d,segs=[];if(G)for(let o=0;o+36<=G.n;o+=36)segs.push([G.u32(o),G.i32(o+4)]);
  const bk=breaks(segs,sec,p);
  let ri=0,cs=runs[0]?.[1]??0,t='',ci=0;const flush=()=>{if(t)p.items.push({t,cs});t=''};
  const len=T?T.n>>1:0;
  for(let i=0;i<len;){
    while(bk.length&&bk[0]<=i){flush();p.items.push({brk:1});bk.shift()}
    while(ri+1<runs.length&&runs[ri+1][0]<=i){flush();cs=runs[++ri][1]}
    const c=T.u16(i*2);
    if(c>31){t+=String.fromCharCode(c);i++}
    else if(c===10){t+='\n';i++}else if(c===24){t+='-';i++}else if(c===30){t+='\u00a0';i++}else if(c===31){t+='\u2002';i++}
    else if(c===0||c===13||c>24){i++}
    else if(c===9){t+='\t';i+=8}
    else if((c>=4&&c<=8)||c===19||c===20)i+=8;
    else{i+=8;const k=ctrls[ci++];if(k){flush();control(k,p,sec)}}
  }
  flush();while(ci<ctrls.length)control(ctrls[ci++],p,sec);
  return p;
}
function control(k,p,sec){
  const id=cid(k.d.u32(0)),ps=l=>l.map(x=>para(x,sec));
  if(id==='tbl '){
    const ti=k.kids.findIndex(x=>x.tag===77);if(ti<0)return;const T=k.kids[ti].d;
    lists(k.kids.slice(0,ti)).forEach(l=>p.items.push({box:ps(l.ps),cap:1}));
    const cells=lists(k.kids.slice(ti+1)).map(({h:{d},ps:q})=>({c:d.u16(8),r:d.u16(10),cs:d.u16(12)||1,rs:d.u16(14)||1,w:d.u32(16)/100,h:d.u32(20)/100,fill:d.u16(32)-1,va:['top','middle','bottom'][d.u32(4)>>5&3]||'top',ps:ps(q)}));
    p.items.push({table:{rows:T.u16(4),cols:T.u16(6),w:k.d.u32(16)/100,cells}});
  }else if(id==='gso '){
    const w=k.d.u32(16)/100,inl=k.d.u32(4)&1,pics=[];
    const walk=x=>{for(const q of x.kids)if(q.tag===85)pics.push(q.d.u16(71));for(const l of lists(x.kids))p.items.push({box:ps(l.ps)});for(const q of x.kids)if(q.tag===76)walk(q)};
    walk(k);pics.forEach(i=>p.items.push({img:i,w:pics.length===1?w:0,h:pics.length===1?k.d.u32(20)/100:0,inl}));
  }else if(id==='fn  '||id==='en  ')p.items.push({note:lists(k.kids).flatMap(l=>ps(l.ps))});
  else if(id==='eqed'){const e=k.kids.find(x=>x.tag===88)?.d;if(e)p.items.push({eq:e.str(6,e.u16(4))})}
  else if(id==='atno'&&sec.hf&&(k.d.u32(4)&15)===0)p.items.push({pno:1,cs:p.items.at(-1)?.cs??0});
  else if(id==='head'||id==='foot'){if(!sec[id]){sec.hf=1;sec[id]=lists(k.kids).flatMap(l=>ps(l.ps));sec.hf=0}}
  else if(id==='pgnp'){const a=k.d.u32(4)>>8&15,c=o=>{const x=k.d.u16(o);return x>32?String.fromCharCode(x):''};if(a)sec.pn={top:a<4||a===7||a===9,at:[,'left','center','right','left','center','right','right','right','left','left'][a]||'center',l:c(10),r:c(12)}}
  else if(id==='atno'){if((k.d.u32(4)&15)>2)p.items.push({t:String(k.d.u16(8)),cs:p.items.at(-1)?.cs??0})}
  else if(id==='secd'){const g=k.kids.find(x=>x.tag===73)?.d;sec.outline=k.d.u16(18)-1;if(g){const L=g.u32(36)&1;sec.page={w:g.u32(L?4:0)/100,h:g.u32(L?0:4)/100,l:g.u32(8)/100,r:g.u32(12)/100,t:(g.u32(16)+g.u32(24))/100,b:(g.u32(20)+g.u32(28))/100,hd:g.u32(16)/100,ft:g.u32(20)/100}}}
  else if(id==='cold')p.items.push({cold:{n:Math.min(8,k.d.u16(4)>>2&255)||1,gap:k.d.u16(6)/100}});
}
async function hwp5(buf){
  const f=ole(buf),H=f.FileHeader?.();
  if(!H||!String.fromCharCode(...H.slice(0,17)).startsWith('HWP Document File'))throw new HwpError('한글 문서가 아닙니다.');
  const fl=new R(H).u32(36),z=fl&1,dist=fl>>2&1;
  if(fl&2)throw new HwpError('암호가 걸린 문서는 열 수 없습니다. 한글에서 암호를 해제한 뒤 여세요.');
  if(fl>>4&1)throw new HwpError('DRM 보안 문서는 열 수 없습니다.');
  const un=b=>z?inflate(b):b,[m,bins]=docInfo(records(un(f.DocInfo())));
  m.sections=[];
  for(let i=0;;i++){
    const s=f[(dist?'ViewText':'BodyText')+'/Section'+i];if(!s)break;
    let b=s();if(dist)b=await undist(b);
    const sec={outline:0};sec.paras=records(un(b)).filter(r=>r.tag===66).map(r=>para(r,sec,1));m.sections.push(sec);
  }
  m.image=async id=>{const b=bins[id-1];if(!b)return null;const n='BinData/BIN'+b.id.toString(16).toUpperCase().padStart(4,'0'),k=Object.keys(f).find(x=>x.toUpperCase().startsWith(n.toUpperCase()+'.'));if(!k)return null;
    let d=f[k]();if(!b.raw)try{d=inflate(d)}catch{}return d};
  return m;
}

/* ---------- HWPX ---------- */
const kids=(e,n)=>e?[...e.children].filter(c=>c.localName===n):[],kid=(e,n)=>kids(e,n)[0],all=(e,n)=>[...e.getElementsByTagNameNS('*',n)],num=(e,a)=>+(e?.getAttribute(a)||0);
const xcol=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:/^#[0-9a-f]{8}$/i.test(c||'')&&!/^#ff/i.test(c)?'#'+c.slice(3):'';
async function hwpx(buf){
  const zip=await JSZip.loadAsync(buf),xml=async n=>{const f=zip.file(n);return f&&new DOMParser().parseFromString(await f.async('string'),'application/xml')};
  const man=await xml('META-INF/manifest.xml');if(man&&all(man,'encryption-data').length)throw new HwpError('암호가 걸린 문서는 열 수 없습니다. 한글에서 암호를 해제한 뒤 여세요.');
  const names=Object.keys(zip.files).filter(n=>/^Contents\/section\d+\.xml$/i.test(n)).sort((a,b)=>a.match(/\d+/)-b.match(/\d+/)),h=await xml('Contents/header.xml');
  if(!names.length||!h)throw new HwpError('한글(HWPX) 문서가 아닙니다.');
  const m={chars:[],paras:[],fills:[],heads:{num:[],bul:[]},sections:[]},set=(a,e,v)=>a[num(e,'id')]=v;
  const faces={};for(const e of all(h,'fontface')){const L=faces[e.getAttribute('lang')]={};for(const f of kids(e,'font'))L[f.getAttribute('id')]=f.getAttribute('face')}
  for(const e of all(h,'charPr'))set(m.chars,e,{font:faces.HANGUL?.[kid(e,'fontRef')?.getAttribute('hangul')]||'',latin:faces.LATIN?.[kid(e,'fontRef')?.getAttribute('latin')]||'',wd:num(kid(e,'ratio'),'hangul'),sp:num(kid(e,'spacing'),'hangul'),size:num(e,'height')/100,b:!!kid(e,'bold'),i:!!kid(e,'italic'),u:kid(e,'underline')?.getAttribute('type')==='BOTTOM',s:!['NONE','3D',null,undefined].includes(kid(e,'strikeout')?.getAttribute('shape')),sup:!!kid(e,'supscript'),sub:!!kid(e,'subscript'),color:xcol(e.getAttribute('textColor')),bg:xcol(e.getAttribute('shadeColor'))});
  for(const e of all(h,'paraPr')){
    const g=all(e,'margin').at(-1),l=all(e,'lineSpacing').at(-1),hd=kid(e,'heading'),q=n=>num(kid(g,n),'value')/(all(e,'switch').length?200:100),al=(kid(e,'align')?.getAttribute('horizontal')||'').toLowerCase();
    set(m.paras,e,{align:['left','right','center'].includes(al)?al:'justify',head:(hd?.getAttribute('type')||'').replace('NONE',''),level:num(hd,'level'),num:num(hd,'idRef'),left:q('left'),right:q('right'),indent:q('intent'),before:q('prev'),after:q('next'),lh:l?.getAttribute('type')==='PERCENT'?num(l,'value')/100:0});
  }
  for(const e of all(h,'borderFill')){const s=n=>{const b=kid(e,n),t=b?.getAttribute('type')||'NONE';return t==='NONE'?'':`${Math.max(1,parseFloat(b.getAttribute('width'))*3.78||1).toFixed(1)}px ${/DOUBLE/.test(t)?'double':t==='DOT'?'dotted':/DASH/.test(t)?'dashed':'solid'} ${xcol(b.getAttribute('color'))||'#000'}`};
    set(m.fills,e,{l:s('leftBorder'),r:s('rightBorder'),t:s('topBorder'),b:s('bottomBorder'),bg:xcol(all(e,'winBrush')[0]?.getAttribute('faceColor'))})}
  for(const e of all(h,'numbering')){const lv=[];for(const x of kids(e,'paraHead'))lv[num(x,'level')-1]={fmt:x.getAttribute('numFormat')||'DIGIT',text:x.textContent,start:num(x,'start')||1};set(m.heads.num,e,lv)}
  for(const e of all(h,'bullet'))set(m.heads.bul,e,e.getAttribute('char'));
  const P=(e,sec,top)=>{
    const p={ps:num(e,'paraPrIDRef'),brk:e.getAttribute('pageBreak')==='1',col:e.getAttribute('columnBreak')==='1',items:[],at:0};
    p.bk=breaks(top?kids(kid(e,'linesegarray'),'lineseg').map(l=>[num(l,'textpos'),num(l,'vertpos')]):[],sec,p);
    for(const r of kids(e,'run')){const cs=num(r,'charPrIDRef');for(const x of r.children)obj(x,p,cs,sec)}
    return p;
  },subs=(e,sec)=>kids(e,'subList').flatMap(s=>kids(s,'p').map(x=>P(x,sec)));
  const obj=(x,p,cs,sec)=>{
    const n=x.localName,w=num(kid(x,'sz'),'width')/100;
    if(n!=='t'&&n!=='ctrl')p.at+=8;
    if(n==='t'){
      let t='';const out=()=>{if(t)p.items.push({t,cs});t=''},put=(c,w)=>{while(p.bk?.length&&p.bk[0]<=p.at){out();p.items.push({brk:1});p.bk.shift()}t+=c;p.at+=w};
      const go=y=>{for(const c of y.childNodes){if(c.nodeType===3)for(let i=0;i<c.data.length;i++)put(c.data[i],1);else if(c.nodeType===1){const m={lineBreak:['\n',1],tab:['\t',8],nbSpace:['\u00a0',1],fwSpace:['\u2002',1],hyphen:['-',1]}[c.localName];if(m)put(...m);else if(c.localName!=='deleteBegin')go(c)}}};
      go(x);out();
    }
    else if(n==='secPr'){const g=all(x,'pagePr')[0],mg=kid(g,'margin');sec.outline=num(x,'outlineShapeIDRef');if(g){const L=g.getAttribute('landscape')==='NARROWLY';sec.page={w:num(g,L?'height':'width')/100,h:num(g,L?'width':'height')/100,l:num(mg,'left')/100,r:num(mg,'right')/100,t:(num(mg,'top')+num(mg,'header'))/100,b:(num(mg,'bottom')+num(mg,'footer'))/100,hd:num(mg,'top')/100,ft:num(mg,'bottom')/100}}}
    else if(n==='ctrl')for(const c of x.children){
      p.at+=8;if(c.localName==='colPr')p.items.push({cold:{n:Math.min(8,num(c,'colCount'))||1,gap:num(c,'sameGap')/100}});
      if(/^(foot|end)Note$/.test(c.localName))p.items.push({note:subs(c,sec)});
      else if(c.localName==='autoNum'&&sec.hf&&c.getAttribute('numType')==='PAGE')p.items.push({pno:1,cs});
      else if(c.localName==='header'||c.localName==='footer'){const k=c.localName.slice(0,4);if(!sec[k]){sec.hf=1;sec[k]=subs(c,sec);sec.hf=0}}
      else if(c.localName==='pageNum'&&!/^NONE$/.test(c.getAttribute('pos')||'NONE')){const o=c.getAttribute('pos'),x=c.getAttribute('sideChar')||'';sec.pn={top:/^TOP/.test(o),at:/CENTER/.test(o)?'center':/RIGHT|OUTSIDE/.test(o)?'right':'left',l:x,r:x}}
      else if(c.localName==='autoNum'&&!/PAGE|NOTE/.test(c.getAttribute('numType')))p.items.push({t:c.getAttribute('num')||'',cs});
    }
    else if(n==='tbl'){
      kids(x,'caption').forEach(c=>p.items.push({box:subs(c,sec),cap:1}));
      p.items.push({table:{rows:num(x,'rowCnt'),cols:num(x,'colCnt'),w,cells:kids(x,'tr').flatMap(r=>kids(r,'tc')).map(c=>{const a=kid(c,'cellAddr'),s=kid(c,'cellSpan');return{c:num(a,'colAddr'),r:num(a,'rowAddr'),cs:num(s,'colSpan')||1,rs:num(s,'rowSpan')||1,w:num(kid(c,'cellSz'),'width')/100,h:num(kid(c,'cellSz'),'height')/100,fill:num(c,'borderFillIDRef'),va:{CENTER:'middle',BOTTOM:'bottom'}[kid(c,'subList')?.getAttribute('vertAlign')]||'top',ps:subs(c,sec)}})}});
    }
    else if(n==='equation')p.items.push({eq:kid(x,'script')?.textContent||''});
    else if(n==='pic'){const i=kid(x,'img');if(i)p.items.push({img:i.getAttribute('binaryItemIDRef'),w,h:num(kid(x,'sz'),'height')/100,inl:kid(x,'pos')?.getAttribute('treatAsChar')==='1'});kids(x,'caption').forEach(c=>p.items.push({box:subs(c,sec),cap:1}))}
    else{kids(x,'drawText').forEach(d=>p.items.push({box:subs(d,sec)}));for(const c of x.children)if(kid(c,'sz')||['pic','rect','container','ellipse','polygon','curve','arc'].includes(c.localName))obj(c,p,cs,sec)}
  };
  for(const n of names){const d=await xml(n),sec={outline:0};sec.paras=kids(d.documentElement,'p').map(e=>P(e,sec,1));m.sections.push(sec)}
  const hpf=await xml('Contents/content.hpf'),items=hpf?all(hpf,'item'):[];
  m.image=async id=>{const h=items.find(i=>i.getAttribute('id')===id)?.getAttribute('href'),f=(h&&(zip.file(h)||zip.file('Contents/'+h)))||zip.file(new RegExp('^BinData/'+String(id).replace(/\W/g,'\\$&')+'\\.','i'))[0];return f?f.async('uint8array'):null};
  return m;
}

/* ---------- 화면 출력 ---------- */
const ROM=[[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
function label(n,f){
  const pick=s=>s[(n-1)%s.length],ch=(b,max)=>n<=max?String.fromCodePoint(b+n-1):String(n);
  switch(f){
    case'CIRCLED_DIGIT':return ch(0x2460,20);case'ROMAN_CAPITAL':case'ROMAN_SMALL':{let r='',x=n;for(const [v,s] of ROM)while(x>=v){r+=s;x-=v}return f==='ROMAN_SMALL'?r.toLowerCase():r}
    case'LATIN_CAPITAL':return pick('ABCDEFGHIJKLMNOPQRSTUVWXYZ');case'LATIN_SMALL':return pick('abcdefghijklmnopqrstuvwxyz');
    case'CIRCLED_LATIN_CAPITAL':return ch(0x24b6,26);case'CIRCLED_LATIN_SMALL':return ch(0x24d0,26);
    case'HANGUL_SYLLABLE':return pick('가나다라마바사아자차카타파하');case'CIRCLED_HANGUL_SYLLABLE':return ch(0x326e,14);
    case'HANGUL_JAMO':return pick('ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ');case'CIRCLED_HANGUL_JAMO':return ch(0x3260,14);
    case'HANGUL_PHONETIC':return pick('일이삼사오육칠팔구십');case'IDEOGRAPH':return pick('一二三四五六七八九十');default:return String(n)}
}
const mime=b=>b[0]===0x89?'image/png':b[0]===0xff&&b[1]===0xd8?'image/jpeg':b[0]===0x47&&b[1]===0x49?'image/gif':b[0]===0x42&&b[1]===0x4d?'image/bmp':b[0]===0x52&&b[8]===0x57?'image/webp':b[0]===0x3c?'image/svg+xml':'';
// read=false: 용지 모양의 쪽 목록, read=true: 문단을 자르지 않고 쪽 번호만 붙인 읽기용 목록. 두 목록의 길이는 같다
async function render(m,read){
  const el=(n,c)=>{const e=document.createElement(n);if(c)e.className=c;return e},notes=[],jobs=[],count={},cache=m.urls??={};let S=null,shown=0;
  const span=(t,cs)=>{const s=el(cs?.sup?'sup':cs?.sub?'sub':'span'),y=s.style;s.textContent=t;
    if(cs){if(cs.size)y.fontSize=`calc(${cs.size}pt*var(--fs,1))`;if(cs.b)y.fontWeight=700;if(cs.i)y.fontStyle='italic';const d=[cs.u&&'underline',cs.s&&'line-through'].filter(Boolean).join(' ');if(d)y.textDecoration=d;if(cs.color)y.color=cs.color;if(cs.bg&&cs.bg!=='#ffffff')y.background=cs.bg}
    return s};
  const image=it=>{const i=el('img');i.alt='그림';if(it.w)i.style.width=it.w+'pt';
    jobs.push((async()=>{const u=await(cache[it.img]??=m.image(it.img).then(b=>{const t=b&&mime(b);return t?URL.createObjectURL(new Blob([b],{type:t})):''}).catch(()=>''));if(!u){const x=el('span','miss');x.textContent='[표시할 수 없는 그림]';i.replaceWith(x);return}i.src=u;await i.decode?.().catch(()=>{})})());return i};
  const blocks=(ps,sec)=>{const f=document.createDocumentFragment();for(const p of ps)paraOut(p,sec,f);return f};
  const head=(s,sec)=>{
    if(!s?.head)return'';if(s.head==='BULLET'){const c=m.heads.bul[s.num]||'•';return /[\ue000-\uf8ff]/.test(c)?'•':c}
    const id=s.head==='OUTLINE'?sec.outline:s.num,lv=m.heads.num[id];if(!lv?.[s.level]?.text)return'';
    const c=count[s.head+id]??=[];c[s.level]=(c[s.level]??lv[s.level].start-1)+1;c.length=s.level+1;
    return lv[s.level].text.replace(/\^(\d)/g,(_,d)=>{const l=lv[d-1];return l?label(c[d-1]??l.start,l.fmt):''});
  };
  function paraOut(p,sec,out){
    const s=m.paras[p.ps];let q=null,cont=false;
    const line=()=>{if(q)return q;q=el('p');const y=q.style;if(s){y.textAlign=s.align;if(s.lh)y.lineHeight=Math.max(1.15,s.lh);
      const ind=s.indent<0?-s.indent:0;if(s.left+ind>0)y.marginLeft=`min(${s.left+ind}pt,18%)`;if(s.right>0)y.marginRight=`min(${s.right}pt,10%)`;if(s.indent&&!cont)y.textIndent=s.indent<0?`max(${s.indent}pt,-18%)`:s.indent+'pt';if(s.before>0&&!cont)y.marginTop=s.before+'pt';if(s.after>0)y.marginBottom=s.after+'pt'}
      out.append(q);return q};
    if(out.brk){if(p.brk)out.brk(true);else if(p.auto||p.col)out.brk()}
    const h=head(s,sec);if(h){const n=span(h+' ',m.chars[p.items.find(i=>i.t)?.cs]);n.classList.add('no');line().append(n)}
    for(const it of p.items){
      if(it.brk){if(out.brk){out.brk();if(!read){q=null;cont=true}}}
      else if(it.cold){if(out.cols){if(!read)q=null;out.cols(it.cold)}}
      else if('t' in it)line().append(span(it.t,m.chars[it.cs]));
      else if(it.eq!==undefined){const c=el('code');c.textContent=it.eq;line().append(c)}
      else if(it.note){const n=notes.push([it.note,sec]),a=el('sup','fn');a.textContent=n+')';line().append(a)}
      else if('img' in it){if(it.inl)line().append(image(it));else{q=null;const d=el('div','fig');d.append(image(it));out.append(d)}}
      else if(it.box){q=null;const d=el('div','box');d.append(blocks(it.box,sec));out.append(d)}
      else if(it.table){q=null;out.append(table(it.table,sec))}
    }
    if(!p.items.some(i=>!i.brk&&!i.cold))line().append(el('br'));
    out.end?.();
  }
  function table(t,sec){
    const w=el('div','tw'),T=el('table'),rows=[],cw=[];
    for(const c of t.cells)if(c.cs===1&&c.w)cw[c.c]=Math.max(cw[c.c]||0,c.w);
    const one=t.cells.length===1;if(!one&&t.w)T.style.width=t.w+'pt';else T.style.width='100%';
    const g=el('colgroup');for(let i=0;i<Math.min(t.cols,300);i++){const c=el('col');if(cw[i])c.style.width=one?'100%':cw[i]+'pt';g.append(c)}T.append(g);
    for(const c of t.cells){const r=rows[c.r]??=el('tr'),d=el('td'),f=m.fills[c.fill];d.colSpan=c.cs;d.rowSpan=c.rs;d.style.verticalAlign=c.va;
      if(f){d.style.borderLeft=f.l;d.style.borderRight=f.r;d.style.borderTop=f.t;d.style.borderBottom=f.b;if(f.bg)d.style.background=f.bg}
      d.append(blocks(c.ps,sec));r.append(d)}
    for(let i=0;i<Math.min(t.rows,20000);i++)T.append(rows[i]||el('tr'));w.append(T);return w;
  }
  const out=[];
  const putNotes=to=>{if(shown>=notes.length)return;const d=el('div','notes');for(;shown<notes.length;shown++){const f=blocks(...notes[shown]),p=f.querySelector('p'),a=el('sup','no');a.textContent=shown+1+') ';p?p.prepend(a):f.prepend(a);d.append(f)}to.append(d)};
  for(const s of m.sections){
    const g=s.page?.w?s.page:{w:595,h:842,l:57,r:57,t:57,b:57};
    let pg,cur,n=1,gap=0,ci=0,columns=[],fresh=true,late=0;
    const band=()=>{ci=0;if(read||n===1){cur=pg.body;return}const b=el('div','band');b.style.gap=gap+'pt';columns=Array.from({length:n},()=>el('div'));b.append(...columns);pg.body.append(b);cur=columns[0]};
    const page=()=>{if(pg&&!read)putNotes(pg.node);const node=el('div',read?'rs':'sheet'),body=el('div');node.append(body);pg={node,body,w:g.w,h:g.h};if(!read)node.style.cssText=`width:${g.w}pt;min-height:${g.h}pt;padding:${g.t}pt ${g.r}pt ${g.b}pt ${g.l}pt`;out.push(pg);fresh=true;band()};
    page();
    const sink={
      append(x){cur.append(x);fresh=false},
      brk(force){if(!force&&n>1&&ci<n-1){ci++;if(!read)cur=columns[ci];return}if(fresh&&!late)return;if(read&&!fresh){late++;ci=0}else page()},
      cols(c){if(c.n===n&&c.gap===gap)return;n=c.n;gap=c.gap;band()},
      end(){while(late){late--;page()}}
    };
    // 읽기용은 문단 시작에서 바뀌는 쪽은 바로, 문단 중간에서 바뀌는 쪽은 문단이 끝난 뒤에 넘긴다
    for(const p of s.paras){if(read&&(p.brk||p.auto||p.col)){const c=!p.brk&&n>1&&ci<n-1;if(c)ci++;else if(!fresh)page();paraOut({...p,brk:0,auto:0,col:0},s,sink)}else paraOut(p,s,sink)}
    if(!read)putNotes(pg.node);
  }
  if(read&&out.length)putNotes(out.at(-1).body);
  await Promise.all(jobs);
  return out;
}
const release=m=>Object.values(m.urls||{}).forEach(p=>p.then(u=>u&&URL.revokeObjectURL(u)));
async function parse(buf){
  const b=new Uint8Array(buf,0,Math.min(32,buf.byteLength));
  if(b[0]===0xD0&&b[1]===0xCF)return hwp5(buf);
  if(b[0]===0x50&&b[1]===0x4B)return hwpx(buf);
  if(String.fromCharCode(...b).startsWith('HWP Document File V'))throw new HwpError('한글 97 이전(3.x) 문서는 열 수 없습니다. 한글에서 HWPX로 다시 저장한 뒤 여세요.');
  throw new HwpError('HWP 또는 HWPX 파일이 아닙니다.');
}
return{parse,render,release,ole,label,HwpError};
})();
