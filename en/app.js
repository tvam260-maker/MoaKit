const $=i=>document.getElementById(i),main=$('main'),pages=$('pages'),text=$('text'),el=(n,c)=>{const e=document.createElement(n);if(c)e.className=c;return e};
const inWide=(()=>{try{return window.frameElement?.id==='wide'&&!!parent.viewer}catch{return false}})(),host=inWide?parent:window;
const store={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
const at=p=>new URL(p,document.baseURI).href,PX=96/72;

const LP='p,[data-p]',LEAF=root=>[...root.querySelectorAll(LP)].filter(p=>!p.querySelector(LP));

const textNodes=p=>{const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT),o=[];let t;while(t=w.nextNode())if(!/^(rt|rp)$/.test(t.parentNode.localName))o.push(t);return o}; // 한자 위 독음은 건너뛴다

/* ---------- 표시 모듈: 문서 종류에 맞는 것만 불러온다 ---------- */
const loads={},script=u=>loads[u]??=new Promise((ok,no)=>{const e=el('script'),h=partHash(u);if(h){e.integrity='sha256-'+h;e.crossOrigin='anonymous'}e.src=u;e.onload=ok;e.onerror=()=>{delete loads[u];e.remove();no(new Fail("The document module could not be loaded. Check your internet connection and open the file again."))};document.head.append(e)});
class Fail extends Error{}
const packs={};
const pack=n=>packs[n]??=fetch(at(`lib/${n}.json`)).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).catch(e=>{delete packs[n];throw e});
const bytes=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
class Data{ // 글자표·대체 글꼴·이미지 해독기는 필요할 때만 묶음 파일에서 꺼낸다
  async fetch({kind,filename}){
    for(const n of kind==='cMapUrl'?['cmaps-ko','cmaps-etc']:kind==='wasmUrl'?['wasm']:['fonts']){const d=(await pack(n))[filename];if(d)return bytes(d)}
    throw Error("Missing file: "+filename);
  }
}
let libP;const lib=()=>libP??=import(at('lib/pdf.min.js')).then(m=>{m.GlobalWorkerOptions.workerSrc=at('lib/pdf.worker.min.js');return m}).catch(()=>{libP=null;throw new Fail("The document module could not be loaded. Check your internet connection and reload the page.")});

/* ---------- 상태 ---------- */
let L,D=null,changes=false,P=[],V=[],mode='page',zoom=1,fit=true,job=0,hits=[],cur=0,target=null,timer;
const loaded=()=>!!D,isPdf=()=>D?.kind==='pdf',isX=()=>D?.kind==='xlsx',isE=()=>D?.kind==='epub',tabs=()=>isX()||isE(),isI=()=>D?.kind==='image',isV=()=>D?.kind==='video',pn=n=>isI()?'No. '+n:isV()?'':tabs()?P[n-1]?.name||'':'p. '+n,lo=()=>mode==='read'?.5:.2,clamp=z=>Math.min(4,Math.max(lo(),z));
function one(i,f){const t=$(i);let at=0;const go=()=>{if(Date.now()-at>300){at=Date.now();f()}};
  t.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();go()}});
  t.addEventListener('beforeinput',e=>{if(/^insert(LineBreak|Paragraph)$/.test(e.inputType)&&e.cancelable){e.preventDefault();go()}});
  t.addEventListener('input',e=>{if(!/[\r\n]/.test(t.value))return;const typed=!/Paste|Drop/.test(e.inputType||'');t.value=t.value.replace(/[\r\n]+/g,typed?'':' ');if(typed)go()})}
function say(t,info){clearTimeout(timer);$('msg').textContent=t;$('msg').className=info?'info':'';$('msg').hidden=!t;if(t&&info==='brief')timer=setTimeout(()=>say(''),2500)}
const fillable=()=>isFull()&&mode==='page'&&(isI()&&P.length===1||isV()&&!D.snd),covers=(w,h,W,H)=>{const k=[W/w,H/h];return fill?fill==='cover':Math.min(...k)/Math.max(...k)>=.7};
let fill='',covered=false;
function setZoom(z){
  const F=isFull(),W=main.clientWidth-(F?0:16),H=main.clientHeight-(F?0:16);covered=false;
  if(fit&&isV()&&!D.snd)z=fitVideo(W,H);
  else if(fit){
    z=mode==='read'?1:W/Math.max(...V.map(v=>v.w*v.f));
    if(isI()&&!F)z=Math.min(z,mode==='half'?4:2);
    if(fillable()){const p=P[0],k=[W/p.w,H/p.h];covered=covers(p.w,p.h,W,H);z=covered?Math.max(...k):Math.min(...k)}
    if(isX()&&mode==='page')z=Math.min(1,Math.max(.75,z)); // 넓은 시트는 줄이지 않고 옆으로 밀어서 본다
  }
  zoom=clamp(z);
  if(mode==='read')text.style.zoom=zoom;
  else if(isPdf()){pages.style.zoom=1;pages.style.setProperty('--gap','8px');pages.style.setProperty('--pad',F?'0px':'8px');pages.style.setProperty('--z',zoom);later()}
  else{pages.style.setProperty('--z',1);pages.style.zoom=zoom;pages.style.setProperty('--gap',8/zoom+'px');pages.style.setProperty('--pad',F?'0px':8/zoom+'px')}
  $('pct').textContent=Math.round(zoom*100)+'%';if(fit)styleSubs();
}

/* ---------- 원본 쪽 그리기: 화면 근처 쪽만 그리고 멀어지면 지운다 ---------- */
let rt,busy=-1;
const later=()=>{clearTimeout(rt);rt=setTimeout(pump,180)};
const io=new IntersectionObserver(es=>{for(const e of es){const p=V[e.target.dataset.i];if(!p||p.box!==e.target)continue;p.near=e.isIntersecting;if(D?.lazy)hang(p);else if(!p.near)drop(p)}pump()},{root:main,rootMargin:'80% 0px'});
// 그림이 많은 묶음(D.lazy): 멀어진 그림은 주소를 떼어 메모리를 돌려준다. 자리의 크기는 그대로라 화면이 움직이지 않는다
function hang(p){const i=p.box.querySelector('img');if(!i)return;const u=D.urls[p.n-1];if(!p.near)i.removeAttribute('src');else if(i.getAttribute('src')!==u)i.src=u}
function drop(p){if(!p.page)return;if(p.cv){p.cv.width=p.cv.height=0;p.cv=null}p.scale=0;p.tl=p.inner=null;p.box.replaceChildren()}
const want=p=>Math.min(zoom*p.f*PX*Math.min(devicePixelRatio||1,3),Math.sqrt(12e6/(p.w/PX*p.vp.height)));
async function pump(){
  if(busy===job||mode==='read'||!isPdf())return;const id=busy=job;
  try{for(;;){
    const mid=main.getBoundingClientRect().top+main.clientHeight/2,c=V.filter(p=>p.near&&!p.bad&&Math.abs(p.scale/want(p)-1)>.02);
    if(!c.length||id!==job||mode==='read')break;
    const dist=p=>{const r=p.box.getBoundingClientRect();return Math.max(r.top-mid,mid-r.bottom,0)};
    await draw(c.reduce((a,b)=>dist(b)<dist(a)?b:a),id).catch(e=>console.error(e));
  }}finally{if(busy===id)busy=-1}
  if(id!==job)pump();
}
async function draw(p,id){
  const s=want(p),vp=p.page.getViewport({scale:s}),cv=el('canvas');cv.width=Math.floor(p.w/PX*s);cv.height=Math.floor(vp.height);
  try{await p.page.render({canvas:cv,viewport:vp,transform:p.x?[1,0,0,1,-p.x/PX*s,0]:null}).promise}catch(e){p.bad=true;if(id===job)p.box.textContent="This page could not be displayed.";throw e}
  if(id!==job||!p.near){cv.width=cv.height=0;return}
  if(p.cv){p.cv.replaceWith(cv);p.cv.width=p.cv.height=0}else p.box.prepend(cv);
  p.cv=cv;p.scale=s;
  if(p.tl)return;
  const box=el('div','textLayer'),tl=new L.TextLayer({textContentSource:await content(P[p.n-1]),container:box,viewport:p.page.getViewport({scale:1})});
  await tl.render();if(id!==job||!p.near)return;
  const inner=el('div','full-w');inner.append(box);p.box.append(inner);p.tl=tl;p.inner=inner;await links(p,inner);paint();paintMarks();arrive(p.n);if(target&&rangeOf(target))reveal();
}
async function links(p,inner){
  for(const a of await p.page.getAnnotations().catch(()=>[])){
    if(a.subtype!=='Link'||!(a.url||a.dest))continue;
    const m=p.vp.transform,c=(x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]],r=[...c(a.rect[0],a.rect[1]),...c(a.rect[2],a.rect[3])],e=el('a','lk'),W=p.vp.width,H=p.vp.height;
    e.style.cssText=`left:${Math.min(r[0],r[2])/W*100}%;top:${Math.min(r[1],r[3])/H*100}%;width:${Math.abs(r[2]-r[0])/W*100}%;height:${Math.abs(r[3]-r[1])/H*100}%`;
    if(a.url){if(!/^(https?|mailto):/i.test(a.url))continue;e.href=a.url;e.target='_blank';e.rel='noopener';e.ariaLabel=a.url}
    else{e.href='#';e.ariaLabel="Go to a place in this document";e.addEventListener('click',async v=>{v.preventDefault();try{const d=typeof a.dest==='string'?await D.pdf.getDestination(a.dest):a.dest;if(d)toPage(typeof d[0]==='number'?d[0]+1:await D.pdf.getPageIndex(d[0])+1)}catch{}})}
    inner.append(e);
  }
}

function dress(v,i){
  const pdf=isPdf(),f=pdf?v.f:1;for(const [a,b] of [['--w',v.w],['--h',v.h],['--W',v.W],['--x',v.x]])v.box.style.setProperty(a,b*f+'px');
  v.box.style.setProperty('--f',v.f);if(!pdf)v.box.style.zoom=v.f;v.box.dataset.i=i;v.box.dataset.n=v.n;
}
function turn(p,W,H){
  const a=p.rot||0,m=p.node.firstElementChild,side=a%180;p.node.style.width=(side?H:W)+'px';p.node.style.height=(side?W:H)+'px';m.dataset.rot=a;
  m.style.cssText=a?`position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;transform:${a===90?`translate(${H}px,0)`:a===180?`translate(${W}px,${H}px)`:`translate(0,${W}px)`} rotate(${a}deg)`:'';
}
function fitVideo(W,H){
  const p=P[0];p.w0??=p.w;p.h0??=p.h;const side=(p.rot||0)%180,w=side?p.h0:p.w0,h=side?p.w0:p.h0;covered=fillable()&&covers(w,h,W,H);
  const a=covered?W:w,b=covered?H:h;turn(p,side?b:a,side?a:b);D.media.style.objectFit=covered?'cover':'contain';if(V[0]){Object.assign(V[0],{w:a,W:a,h:b});dress(V[0],0)}
  return covered?1:Math.min(W/w,H/h);
}
let spun=null; // 짧은 그림 여러 장에서 같은 그림을 이어서 돌리도록 기억한다
function rotate(){
  const n=isV()?1:spun&&spun.d===D&&spun.y===Math.round(main.scrollTop)?spun.n:here(),p=P[n-1],m=p.node.firstElementChild;p.w0??=p.w;p.h0??=p.h;const a=p.rot=((p.rot||0)+90)%360,W=p.w0,H=p.h0,side=a%180;
  p.w=side?H:W;p.h=side?W:H;turn(p,W,H);
  fit=true;if(isV()){setZoom(1);main.scrollTop=main.scrollLeft=0}else{layout();show();toPage(n);spun={d:D,n,y:Math.round(main.scrollTop)}}
}
let source=null,wide=null;
function placeWide(){if(!wide)return;const W=innerWidth,H=innerHeight,turn=(W>H)!==wide.land;wide.frame.style.cssText=`position:fixed;left:0;top:0;z-index:50;border:0;background:var(--bg);width:${turn?H:W}px;height:${turn?W:H}px;transform-origin:0 0;transform:${turn?`translate(${W}px,0) rotate(90deg)`:'none'}`}
async function openWide(){
  if(wide||!source)return;savePos();const o=posNow(),m=mode,frame=el('iframe'),me=wide={frame,land:innerWidth<=innerHeight,files:source};frame.id='wide';frame.title="Landscape view";frame.style.visibility='hidden';
  say("Preparing landscape view…",true);placeWide();frame.style.visibility='hidden';
  try{
    await new Promise((ok,no)=>{const t=setTimeout(()=>no(Error("Timed out")),20000),chk=setInterval(()=>{let v;try{v=frame.contentWindow?.viewer}catch(e){clearTimeout(t);clearInterval(chk);return no(e)}if(v){clearTimeout(t);clearInterval(chk);ok()}},60);frame.src=at('wide.html');document.body.append(frame)});
    const v=frame.contentWindow.viewer;await v.open(source);if(wide!==me)return;if(!v.state().files)throw Error("Could not open");await v.go(m,o);frame.style.visibility='';say('');frame.contentWindow.focus();
  }catch(e){console.error(e);if(wide===me){frame.remove();wide=null;say("Landscape view could not be opened. Turn on auto-rotate on your phone and hold it sideways.")}}
}
async function closeWide(){
  const w=wide;if(!w)return;const v=w.frame.contentWindow.viewer,x=v.state();wide=null;w.frame.remove();loadDocs();
  if(x.files!==w.files&&x.files)return open(own(x.files));if(!D)return;
  if(mkey){loadMarks(mkey.slice(5));paintMarks()}await moveTo(x.mode,x.pos);
}
async function moveTo(m,o){if(m!==mode)await setMode(m);$('rbar').hidden=true;if(o&&!isI()&&!isV())goPos(o);else if(!o)main.scrollTop=0}
const own=l=>l.map(f=>new File([f],f.name,{type:f.type,lastModified:f.lastModified}));
window.viewer={open:async f=>{const l=own(f);await open(l);if(D)source=f},go:moveTo,closeWide,state:()=>{savePos();return{mode,pos:D?posNow():null,files:source}}};
addEventListener('resize',placeWide);
$('rot').addEventListener('click',()=>{if(inWide)host.viewer.closeWide();else if(isI()||isV()&&!D.snd)rotate();else if(D&&!isV())openWide()});
const spin=([x,y,w,h],a)=>a===90?[1-y-h,x,h,w]:a===180?[1-x-w,1-y-h,w,h]:a===270?[y,1-x-w,h,w]:[x,y,w,h],rotOf=n=>P[n-1]?.rot||0,seen=m=>spin(m.rect,rotOf(m.n));
// 오른쪽 면부터 읽는 문서(고서, 일본 책): 문서의 지문을 적어 둔다
const rights=()=>{try{const a=JSON.parse(store.get('rtl')||'[]');return Array.isArray(a)?a:[]}catch{return[]}},right=()=>!!D&&rights().includes(D.key);
function layout(){
  io.disconnect();V.forEach(drop);
  // 가로로 긴 쪽이 있으면 그 쪽만 나누고(세로 표지는 그대로), 없으면 모든 쪽을 나눈다
  const wide=P.some(p=>p.w>p.h),x=isX(),cut=p=>mode==='half'&&(x?p.w>500:!wide||p.w>p.h),pdf=isPdf();
  V=P.flatMap(p=>(cut(p)?right()?[1,0]:[0,1]:[null]).map(k=>{
    const W=p.w,mid=p.cut||W/2,w=k===null?W:k?W-mid:mid,box=el('div',pdf?'pg':'pg fl');
    if(!pdf){const inner=el('div','full-w');inner.append(k===null&&mode==='page'?p.node:p.node.cloneNode(true));box.append(inner);if(mode==='half'&&p.counters)box.style.counterSet=p.counters}
    return{n:p.n,inner:isI()?box.firstChild:null,page:p.page,vp:p.vp,h:p.h,k,w,W,x:k===1?mid:0,f:1,box,scale:0};
  }));
  // 반쪽보기에서는 크기가 다른 쪽도 모두 화면 폭을 채우게 맞춘다
  if(mode==='half'){const m=Math.max(...V.map(v=>v.w));V.forEach(v=>v.f=x?Math.min(m/v.w,m/(main.clientWidth-16)*1.4):m/v.w)}
  V.forEach(dress);
  pages.replaceChildren(...V.map(v=>v.box));if(pdf||D.lazy)V.forEach(v=>io.observe(v.box));
}

/* ---------- 글자 추출과 문단 복원 ---------- */
const content=p=>p.tc??=p.page.getTextContent().then(async t=>{
  if(badText(t.items)){p.odd=true;for(const i of t.items)if(i.str){i.raw=i.str;i.str=''}} // 틀린 글자는 비워서 스캔한 쪽처럼 다룬다
  if(t.items.some(i=>/[\ue000-\uf8ff]/.test(i.str||'')))try{await unhide(p,t)}catch(e){console.error(e)}
  p.its=t.items.filter(i=>i.str!==undefined);return t});
const signs=new WeakMap();
async function unhide(p,t){
  const k=p.page._transport||p.page;let s=signs.get(k);if(!s)signs.set(k,s={pair:{},one:{},n:0,q:Promise.resolve()});
  await(s.q=s.q.then(async()=>{const L=await lib();await script(at('en/p2d.js'));const un=t.items.some(i=>[...i.str||''].some(c=>P2d.PUA.test(c)&&!s.pair[c]));let S=null;if(un&&s.n<8){s.n++;S=await P2d.learn(p.page,L.OPS);Object.assign(s.pair,P2d.pairs(S));for(const x of S)if(x.c)(s.one[x.u]??=new Set()).add(x.c)}else if(un)for(const i of t.items)if(i.str)i.str=i.str.replace(/[\ue000-\uf8ff]/g,c=>!s.pair[c]&&s.one[c]?.size===1?[...s.one[c]][0]:c);P2d.mend(t.items,S,s.pair)}));
}
const JOSA=/^(이|가|을|를|은|는|에|의|로|으로|와|과|도|만|에서|에는|에도|에게|부터|까지|라는|이라는|이란|처럼|보다|마다|이나|이며|이고|이다|입니다|인)(?=[\s,.)]|$)/;
function toLines(tc,p){
  let out=[],l=null,z=null; // z: 앞의 글자 조각
  // 펼친 면(한 쪽에 두 면): 가운데를 가로지르는 글자가 거의 없으면 왼쪽 면을 먼저 읽는다
  const its=tc.items.filter(i=>i.str?.trim()),mid=(p.page.view[0]+p.page.view[2])/2;
  const spread=p.page.rotate%360===0&&p.w>p.h&&its.filter(i=>i.transform[4]<mid-2&&i.transform[4]+i.width>mid+2).length<=its.length*.02;
  for(const i of tc.items){
    if(i.str===undefined)continue;
    const h=Math.hypot(i.transform[2],i.transform[3])||i.height,x=i.transform[4],y=i.transform[5];
    if(i.str.trim()){
      if(l&&(Math.abs(y-l.y)>Math.max(h,l.h)*.6||spread&&(l.x0<mid)!==(x<mid)))l=null;
      if(!l)out.push(l={t:'',x0:x,x1:x,y,h});
      if(z&&l.t.endsWith(' ')&&z.fontName!==i.fontName&&x-z.transform[4]-z.width<h*.3&&/[A-Za-z0-9.)\]%”’"']$/.test(z.str)&&JOSA.test(i.str))l.t=l.t.slice(0,-1);z=i;
  if(/^[」』]/.test(i.str)||/[「『]\s*$/.test(l.t))l.t=l.t.trimEnd();l.t+=i.str;l.x0=Math.min(l.x0,x);l.x1=Math.max(l.x1,x+i.width);if(h>l.h){l.h=h;l.y=y}
    }else if(l&&i.str)l.t+=' ';
    if(i.hasEOL)l=null;
  }
  if(spread)out=[...out.filter(l=>l.x0<mid),...out.filter(l=>l.x0>=mid)];
  return out;
}
const HEAD=/^\s*(\d{1,3}[.)]\s|\(\d{1,3}\)|[가-하][.)]\s|[①-⑳㉠-㉻]|[■□◆◇●○▶▷▪◦•※☞ㅇ]|[-–]\s|제\s?\d+\s?[조장절항])/;
const KO=/^[가-힣]/,KOE=/[가-힣]$/,bare=w=>w.replace(/^[^가-힣A-Za-z0-9]+|[^가-힣A-Za-z0-9]+$/g,'');
const BOUND=/^(다|에|를|을|은|는|의|로|으로|와|에서|에게|에는|에도|에서는|으로는|부터|까지|라는|라고|이라는|이라고|이라|이란|이다|이며|이고|이었다|이었던|이나|습니다|입니다|니다|었다|였다|하였다|였으며|었으며|였고|었고|에서의|에의|만을|만이|들은|들이|들의|들을)$/,ENDS=/(를|을|은|는|의|에|와|과|에서|으로|에게|부터|까지|하고|하며|하여|되어|하였고|라고|대한|위한|통한|의한|관한|따른|있던|했던)$/;
function joiner(pagesLines){
  const L=pagesLines.flat(),words=new Set(),trail=L.filter(l=>/\s$/.test(l.t)).length>L.length*.15;
  for(const l of L)for(const w of l.t.trim().split(/\s+/).slice(1,-1))words.add(bare(w));
  const cut=(a,b)=>[bare(a.trim().split(/\s+/).at(-1)),bare(b.trim().split(/\s+/)[0])],sure=(x,y)=>words.has(x+y)||BOUND.test(y);
  // 낱말 중간에서도 줄을 바꾸는 문서인가: 줄 사이에 걸친 낱말이나 조사가 확실히 보이는 비율로 정한다
  let glue=0,gap=0;for(const p of pagesLines)for(let i=1;i<p.length;i++)if(KOE.test(p[i-1].t)&&KO.test(p[i].t))sure(...cut(p[i-1].t,p[i].t))?glue++:gap++;
  const split=glue>(glue+gap)*.12&&(glue>1||gap<9&&glue>0);
  // 앞 조각과 뒤 조각의 길이, 그리고 각각 문서의 다른 곳에 나온 낱말인지로 고른다(논문 200쪽의 글로 맞춘 규칙)
  return(a,b)=>{if(/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]$/.test(a)&&/^[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/.test(b))return true;if(!KOE.test(a)||!KO.test(b))return false;if(trail)return true;const[x,y]=cut(a,b);if(sure(x,y))return true;if(!split)return false;
    const X=words.has(x),Y=words.has(y);if(x.length===1)return!(X&&Y);if(x.length===2)return X?y.length===1&&!Y:!ENDS.test(x)||!Y;return y.length===1&&!X&&!ENDS.test(x)};
}
function toParas(lines,glued){
  const gaps=lines.slice(1).map((l,i)=>lines[i].y-l.y).filter(g=>g>0).sort((a,b)=>a-b),mid=gaps[gaps.length>>1]||0,out=[];let a=null;
  lines.forEach((b,k)=>{
    let join=false;
    if(a){
      const g=a.y-b.y,h=Math.max(a.h,b.h);let right=a.x1;
      for(let j=Math.max(0,k-9);j<Math.min(lines.length,k+8);j++)if(Math.abs(lines[j].x0-a.x0)<h*4)right=Math.max(right,lines[j].x1);
      const full=a.x1>right-h*2;
      join=full&&!HEAD.test(b.t)&&Math.abs(a.h-b.h)<h*.15&&b.x0<a.x0+h*.8&&(g>0?g<Math.max(mid*1.35,h*1.2)&&g<h*3:!/[.?!。]\s*$/.test(a.t));
    }
    if(join){
      const p=out.at(-1);
      if(/[a-z]-\s*$/.test(p)&&/^[a-z]/.test(b.t))out[out.length-1]=p.replace(/-\s*$/,'')+b.t;
      else out[out.length-1]=p+(/\s$/.test(p)||/^\s/.test(b.t)||glued(p,b.t)?'':' ')+b.t;
    }else out.push(b.t);
    a=b;
  });
  return out.map(t=>t.replace(/\s+/g,' ').trim()).filter(Boolean);
}
let full=null;
const ensure=()=>full??=(isPdf()?pdfText():flowText()).catch(e=>{full=null;throw e});
async function pdfText(){
  const id=job,all=[];
  for(const p of P){if(id!==job)throw Error('stale');all.push(toLines(await content(p),p));if(P.length>20&&p.n%10===0)say(`Reading text… page ${p.n} of ${P.length}`,true)}
  if(id!==job)throw Error('stale'); // 마지막 쪽을 기다리는 사이에 다른 문서를 열었으면 적지 않는다
  if(P.length>20)say('');
  const g=joiner(all);
  all.forEach((l,i)=>P[i].paras=toParas(l,g));if(D){D.glue=g;const H=D.hist={};for(const l of all.flat()){const k=Math.round(l.h*2)/2;H[k]=(H[k]||0)+l.t.length}}
}
async function flowText(){
  const id=job,d=D,secs=d.kind==='epub'?d.book.chapters.map(c=>{const r=el('div','rs');r.append(Epub.plain(c.root));return r}):d.kind==='pptx'?await Ppt.read(d.deck):d.kind==='xlsx'?d.book.sheets.map(s=>{const r=el('div','rs');r.append(Xls.cards(s));return r}):d.kind==='hwp'?(await Hwp.render(d.model,true)).map(p=>p.node):(await docxPages(d,true)).map(s=>{const r=el('div','rs');r.append(s);return r});
  if(id!==job||d!==D)throw Error('stale');
  text.replaceChildren(...secs);
  P.forEach((p,i)=>p.sec=secs[Math.min(i,secs.length-1)]);
  secs.forEach((s,i)=>{s.dataset.n=Math.min(i+1,P.length);if(d.kind!=='epub'&&(d.kind==='xlsx'||s.textContent.trim()||s.querySelector('img,table')))label(s,i+1)});
}
const label=(s,n)=>{const h=el('div','pn');h.textContent=pn(n);s.prepend(h)};
const NOT={hwp:'.fn,.no,.miss,code',docx:'sup',pptx:'.miss',epub:'.miss,rt,rp'};
function strings(){ // [글자, 각주 여부]
  if(isPdf())return P.flatMap(p=>p.paras.map(t=>[t,false]));
  if(isX())return Xls.strings(D.book).map(t=>[t,false]);
  return LEAF(text).map(p=>{const c=p.cloneNode(true);c.querySelectorAll(NOT[D.kind]).forEach(e=>e.remove());return[c.textContent,!!p.closest('.notes,ol')]}).filter(x=>x[0].trim());
}
const hasText=()=>strings().length>0;
function fillText(){
  if(!isPdf()||text.childNodes.length)return;
  for(const p of P){const s=el('div','rs');s.dataset.n=p.n;label(s,p.n);for(const t of p.paras){const q=el('p');q.textContent=t;s.append(q)}p.sec=s;text.append(s)}
  const d=D,n=P.length,K=[];for(let a=0;a<n;a+=10)K.push([a,Math.min(n,a+10)]);if(K.length>1&&K.at(-1)[1]-K.at(-1)[0]<4){K.pop();K.at(-1)[1]=n}d.rich={K,done:[],q:Promise.resolve(),run:false};
}
const chunk=n=>D.rich.K.findIndex(([a,b])=>n>a&&n<=b),still=async d=>{for(let i=0;i<150&&D===d&&(drag||pinch||marking&&picked||!getSelection().isCollapsed);i++)await new Promise(r=>setTimeout(r,200))};
function enrich(n){
  const d=D,r=d.rich,k=chunk(n);if(k<0)return Promise.resolve();
  return r.done[k]??=r.q=r.q.then(async()=>{
    if(D!==d)return;const L=await lib();await script(at('en/p2d.js'));const S=P.slice(...r.K[k]);
    const{model}=await P2d.model(S,{content,joiner,glue:d.glue,hist:{...d.hist},head:HEAD,OPS:L.OPS,scale:2,alive:()=>D===d,prog(){}}),H=await P2d.html(model,b=>{const u=URL.createObjectURL(new Blob([b]));(d.urls??=[]).push(u);return u});if(D!==d)return;
    // 글자를 많이 잃었으면 바꾸지 않는다
    const len=s=>s.replace(/\s/g,'').length,was=S.reduce((a,p)=>a+p.paras.reduce((x,t)=>x+len(t),0),0),now=[...H.values()].flat().reduce((a,e)=>a+len(e.textContent)+[...e.querySelectorAll?.('img')||[]].length*400,0);if(now<was*.7)return console.warn("Pages kept as plain text",r.K[k]);
    await still(d);if(D!==d)return;const live=mode==='read'&&!text.hidden,keep=live?topText():null,h=hits[cur],ord=h?hits.filter((x,i)=>x.n===h.n&&i<cur).length:0;
    for(const p of S){const f=H.get(p.n)||[];p.sec.replaceChildren(p.sec.firstChild,...f);p.rich=true}
    corp=null;if(!live)return;keep?.();paintMarks();
    if(h&&$('q').value){const t=target;await search(false);if(D!==d||!hits.length)return;const g=hits.map((x,i)=>[x,i]).filter(([x])=>x.n===h.n);cur=(g[Math.min(ord,g.length-1)]||[0,Math.max(0,hits.findIndex(x=>x.n>=h.n))])[1];$('hits').textContent=`${cur+1}/${hits.length}`;target=t&&hits[cur];paint();if(target)reveal()}
  }).catch(e=>{if(D===d)console.error(e)});
}
function topText(){
  const y=main.getBoundingClientRect().top+8,v=P.find(p=>p.sec.getBoundingClientRect().bottom>y);if(!v)return null;const c=s=>s.replace(/\s+/g,''),L=LEAF(v.sec),e=L.find(p=>p.getBoundingClientRect().bottom>y),R=(e||v.sec).getBoundingClientRect(),f=Math.max(0,(y-R.top)/(R.height||1)),t=e?c(e.textContent):'',i=Math.floor(t.length*f),k=t.slice(i,i+14),was=e?R.top+f*R.height:R.top;
  return()=>{const N=k.length>3?[v,P[v.n-2]].filter(Boolean).flatMap(p=>LEAF(p.sec)).filter(p=>c(p.textContent).includes(k)):[],b=N[0];if(e?.isConnected&&!b){main.scrollTop+=e.getBoundingClientRect().top+f*e.getBoundingClientRect().height-was;return}
    if(b){const s=c(b.textContent),r=b.getBoundingClientRect();main.scrollTop+=r.top+s.indexOf(k)/s.length*r.height-was}else{const r=v.sec.getBoundingClientRect();main.scrollTop+=r.top+(e?0:0)-Math.min(was,y)}}
}
async function richer(){
  const d=D,r=d?.rich;if(!r||r.run||!isPdf())return;r.run=true;
  try{while(D===d&&mode==='read'){const k=chunk(here()),far=P.length<=60?1e9:1;let b=-1;r.K.forEach((_,i)=>{if(!r.done[i]&&Math.abs(i-k)<=far&&(b<0||Math.abs(i-k)<Math.abs(b-k)))b=i});if(b<0)break;await enrich(r.K[b][0]+1);await new Promise(x=>setTimeout(x,60))}}finally{r.run=false}
}

/* ---------- 열기 ---------- */
const sniff=(b,name)=>{
  if(/\.txt$/i.test(name))return null;
  const t=(a,z)=>String.fromCharCode(...b.subarray(a,z)),ext=(/\.(\w+)$/.exec(name)||[])[1]?.toLowerCase()||'';
  if(b[0]===0x89&&t(1,4)==='PNG')return['image','PNG'];if(b[0]===0xFF&&b[1]===0xD8)return['image','JPEG'];if(t(0,3)==='GIF')return['image','GIF'];if(t(0,2)==='BM'&&!/^(txt|md|markdown|html?)$/.test(ext))return['image','BMP'];
  if(t(0,4)==='RIFF')return t(8,12)==='WEBP'?['image','WebP']:t(8,12)==='WAVE'?['audio','WAV']:['video','AVI'];
  if(t(0,4)==='II*\0'||t(0,4)==='MM\0*')return['image','TIFF'];if(b[0]===0&&b[1]===0&&b[2]===1&&b[3]===0&&ext==='ico')return['image','ICO'];
  if(t(4,8)==='ftyp'){const k=t(8,12);return/^(hei|hev|mif1|msf1)/.test(k)?['image',/avif/.test(t(16,40))?'AVIF':'HEIC']:/^avi/.test(k)?['image','AVIF']:/^M4[AB]/.test(k)||/^(m4a|m4b|3ga)$/.test(ext)?['audio','M4A']:['video',/^qt/.test(k)?'MOV':/^3g/.test(k)?'3GP':'MP4']}
  if(b[0]===0x1A&&b[1]===0x45&&b[2]===0xDF)return['video',ext==='mkv'?'MKV':'WebM'];if(t(0,4)==='OggS')return[/^ogv$/.test(ext)?'video':'audio','OGG'];
  if(t(0,5)==='#!AMR')return['audio','AMR'];if(t(0,4)==='FORM'&&/^AIF[FC]$/.test(t(8,12)))return['audio','AIFF'];if(b[0]===0x30&&b[1]===0x26&&b[2]===0xB2&&ext==='wma')return['audio','WMA'];
  if(t(0,3)==='ID3'||b[0]===0xFF&&(b[1]&0xE0)===0xE0)return['audio',ext==='aac'?'AAC':'MP3'];if(t(0,4)==='fLaC')return['audio','FLAC'];
  if(['moov','mdat','wide','free'].includes(t(4,8)))return['video','MOV'];if(b[0]===0x30&&b[1]===0x26&&b[2]===0xB2)return['video','WMV'];if(t(0,3)==='FLV')return['video','FLV'];
  if(ext==='svg'&&/<(\?xml|svg|!)/.test(t(0,64)))return['image','SVG'];if(/^(mpg|mpeg|ts|vob)$/.test(ext))return['video',ext.toUpperCase()];return null;
};
const mb=n=>n>=1<<30?(n/(1<<30)).toFixed(2)+' GB':n>=1<<20?(n/(1<<20)).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB',clock=t=>{t=Math.max(0,Math.floor(t));const h=Math.floor(t/3600),m=Math.floor(t/60)%60,x=t%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0')};
const asImg=blob=>new Promise((ok,no)=>{const i=el('img'),u=URL.createObjectURL(blob);i.alt="Picture";i.draggable=false;i.onload=()=>ok({i,u});i.onerror=()=>{URL.revokeObjectURL(u);no(Error('decode'))};i.src=u});
async function decode(f,type){ // 브라우저가 못 여는 형식만 해독 모듈을 쓴다
  try{return[await asImg(type==='SVG'?new Blob([f],{type:'image/svg+xml'}):f)]}catch{}
  try{
    if(type==='HEIC'){say("Converting HEIC photo… This takes a few seconds.",true);await script('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js');return[await asImg([await heic2any({blob:f,toType:'image/jpeg',quality:.92})].flat()[0])]}
    if(type==='TIFF'){
      say("Converting TIFF image…",true);await script(at('lib/pako.min.js'));await script('https://cdn.jsdelivr.net/npm/utif@3.1.0/UTIF.js');const buf=await f.arrayBuffer(),out=[];
      for(const d of UTIF.decode(buf).slice(0,100)){UTIF.decodeImage(buf,d);if(!d.width||!d.height)continue;const c=el('canvas');c.width=d.width;c.height=d.height;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(d).buffer),d.width,d.height),0,0);out.push(await asImg(await new Promise(k=>c.toBlob(k))));c.width=0}
      if(out.length)return out}
  }catch(e){console.error(e);if(e instanceof Fail)throw e}
  throw new Fail(type==='HEIC'?"This HEIC photo could not be converted. Save or share it as JPEG from your gallery, then open it.":`This ${type} image cannot be opened. It may be damaged or not supported by this browser.`);
}
async function openImages(list){
  const pages=[],urls=[],info=[],lazy=list.length>12;
  for(const [f,type] of list){
    let got;try{got=await decode(f,type)}catch(e){if(list.length===1){urls.forEach(u=>URL.revokeObjectURL(u));throw e}info.push([f.name,"Not opened"]);continue}
    if(lazy&&pages.length%10===0)say(`Reading pictures… ${pages.length}/${list.length}`,true);
    for(const {i,u} of got){urls.push(u);const W=i.naturalWidth||800,H=i.naturalHeight||600,k=Math.min(1,1600/Math.max(W,H)),n=el('div','im');if(lazy)i.removeAttribute('src');n.append(i);n.style.width=W*k+'px';n.style.height=H*k+'px';pages.push({node:n,w:W*k,h:H*k,its:[],tc:Promise.resolve()});info.push([f.name,`${type}, ${W.toLocaleString()} × ${H.toLocaleString()}, ${mb(f.size)}`])}
  }
  if(!pages.length)throw new Fail("The chosen pictures could not be opened.");
  return{kind:'image',lazy,urls,info,meta:{},pages,failed:info.filter(x=>x[1]==="Not opened").length};
}
async function openVideo(f,kind,type,alive=()=>true,reuse=null,pre=null){
  const tries=[f,new Blob([f],{type:type==='MKV'||type==='WebM'?'video/webm':type==='MOV'||type==='3GP'?'video/mp4':''})];let conv='',why;
  if(['WMA','AMR'].includes(type))tries.length=0;
  for(let i=0;i<=tries.length;i++){
    let b=tries[i],k0=kind;if(!b&&pre){b=pre;conv=" → converted to WAV for playback";k0='audio'}
    if(!b){ // 브라우저가 못 여는 소리는 WAV로 풀어서 연다
      try{const t0=Date.now();if(['WMA','AMR'].includes(type))say("Converting audio…",true);b=await Aud.toWav(f,type,p=>{if(alive()&&Date.now()-t0>600)say(`Converting audio… ${Math.floor(p*100)}%`,true)},alive)}catch(e){if(e?.message==='cancel')throw e;console.error(e);why=e}
      if(!b)break;conv=" → converted to WAV for playback";k0='audio'}
    const u=URL.createObjectURL(b),v=reuse&&k0==='audio'?reuse:el(k0);v.controls=true;v.playsInline=true;v.preload='metadata';
    const ok=await new Promise(k=>{const t=setTimeout(()=>k(false),20000);v.onloadedmetadata=()=>{clearTimeout(t);k(true)};v.onerror=()=>{clearTimeout(t);k(false)};v.src=u});v.onloadedmetadata=v.onerror=null;
    if(!ok){v.removeAttribute('src');URL.revokeObjectURL(u);continue}
    if(k0!=='audio'&&!v.videoWidth){v.removeAttribute('src');v.load();URL.revokeObjectURL(u);if(kind==='video'){kind='audio';i=-1;continue}}
    const snd=k0==='audio'||!v.videoWidth,W=snd?360:v.videoWidth,H=snd?120:v.videoHeight,k=Math.min((main.clientWidth-16)/W,snd?1:(innerHeight-150)/H),n=el('div',snd?'vd snd':'vd');n.append(v);n.style.width=W*k+'px';n.style.height=H*k+'px';
    return{kind:'video',file:f,ftype:type,media:v,urls:[u],snd,info:[["Format",type+(snd?" (audio)":'')+conv],...(snd?[]:[["Picture size",`${v.videoWidth.toLocaleString()} × ${v.videoHeight.toLocaleString()}`]]),["Length",isFinite(v.duration)?clock(v.duration):"Unknown"],["File size",mb(f.size)]],meta:{},pages:[{node:n,w:W*k,h:H*k}]};
  }
  if(/import|fetch|module/i.test(why?.message||''))throw new Fail(`The ${type} decoder could not be loaded. Check your internet connection and open the file again.`);
  throw new Fail(kind==='audio'?`This ${type} audio file cannot be played. It may be copy-protected or in a rare format. Convert it to MP3, then open it.`:`This ${type} video cannot be played in this browser. Convert it to MP4 (H.264), then open it.`);
}
const idOld=async l=>{const p=[];for(const [f] of l)p.push(new Blob([f.name+'|'+f.size+'|']),f.slice(0,1<<20),f.slice(Math.max(0,f.size-(1<<16))));return digest(new Uint8Array(await new Blob(p).arrayBuffer()))};
// 소리·동영상·그림의 이름표: 이름·크기·앞뒤로 만들고, 그것이 같은데 가운데가 다른 파일을 만나면 따로 만든다. 먼저 쓰던 파일의 표시와 받아쓴 글은 그대로 이어진다
const idOf=async l=>{
  const id=await idOld(l),big=l.map(([f])=>f).filter(f=>f.size>(1<<20)+(1<<16));if(!big.length)return id;
  const sum=big.reduce((a,f)=>a+f.size,0),n=Math.max(4,Math.floor(64/big.length)),b=sum<=1<<26?big:big.flatMap(f=>Array.from({length:n},(_,i)=>{const a=Math.floor((f.size-65536)*(i+.5)/n);return f.slice(a,a+65536)}));
  const v=await digest(new Uint8Array(await new Blob(b).arrayBuffer())),a=await idb('fp:'+id).catch(()=>null);
  if(!a){await idb('fp:'+id,v).catch(()=>{});return id}return a===v?id:digest(new TextEncoder().encode(id+v))};

let subK=Math.min(2.5,Math.max(.6,+store.get('subk')||1));
async function addSubs(files){
  const d=D,first=d.subs?.length||0,bad=[],T=[];
  for(const f of files){
    let l=[];try{l=Sub.parse(new Uint8Array(await f.arrayBuffer()),f.name)}catch(e){console.error(e)}if(D!==d)return;if(!l.length)bad.push(f.name);
    for(const x of l)T.push({...x,label:x.label&&files.length+first<2?x.label:x.label&&l.length>1?`${x.label} · ${f.name}`:f.name});
  }
  if(T.length){pickSub(putSubs(T));showSubBar(true)}
  say(bad.length?`Subtitles could not be read: ${bad.join(', ')}. Only SMI, SRT, VTT and ASS subtitles can be opened.`:`Subtitles loaded. Lines: ${T[0]?.cues.length.toLocaleString()||0}`,bad.length?undefined:'brief');
}
function putSubs(T){
  const d=D,first=(d.subs??=[]).length;d.sub??=-1;d.shift??=0;if(!first)for(const t of d.media.textTracks)t.mode='disabled';
  for(const x of T){
    const tr=d.media.addTextTrack('subtitles',x.label,/^zh/.test(x.lang||'')?x.lang:(x.lang||'').slice(0,2)||'ko');tr.mode='hidden';
    d.subs.push({label:x.label,tr,cues:x.cues.map(c=>{const v=new VTTCue(c.s,c.e,c.t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'));tr.addCue(v);return{v,s:c.s,e:c.e}})});
  }
  shiftSubs(0);return first;
}
async function innerSubs(d){
  const alive=()=>D===d;let busy=false;
  try{
    const x=await Emb.find(d.file);if(!x||!alive())return;d.pics=x.pics;
    if(x.tracks.length){const t0=Date.now();await x.read(p=>{if(alive()&&Date.now()-t0>900){busy=true;say(`Reading the subtitles inside the video… ${Math.min(99,Math.floor(p*100))}%`,true)}},alive);if(!alive())return}
    const T=x.tracks.filter(t=>t.cues.length).map((t,i)=>({...t,label:`${t.label||"Subtitles "+(i+1)}${t.forced?" (partial)":''} · built-in`}));if(busy)say('');
    if(!T.length){if(x.pics&&!d.subs?.length)say("The subtitles inside this video are pictures and cannot be shown. Open a separate subtitle file.",'brief');return}
    const had=d.subs?.length,at=putSubs(T),rank=t=>(/^ko/.test(t.lang)?4:0)+(t.def?2:0)+(t.forced?0:1);
    if(had)pickSub(d.sub);else{let b=0;T.forEach((t,i)=>{if(rank(t)>rank(T[b]))b=i});pickSub(at+b);say(`Subtitles found inside the video: ${T.length}. Use the "Subtitles" button to switch or turn them off.`,'brief')}
  }catch(e){if(alive()&&e?.message!=='cancel'){console.error(e);if(busy)say('')}}
}
function pickSub(i){
  D.sub=i;D.subs.forEach((x,k)=>x.tr.mode=k===i?'showing':'hidden');
  $('slist').replaceChildren(...[...D.subs.map(x=>x.label),"Subtitles off"].map((t,k)=>{const o=el('option');o.value=k<D.subs.length?k:-1;o.textContent=t;return o}));$('slist').value=i;styleSubs();
}
function shiftSubs(x){
  D.shift=Math.round((D.shift+x)*10)/10;for(const t of D.subs)for(const c of t.cues){const s=Math.max(0,c.s+D.shift),e=Math.max(0,c.e+D.shift);if(s>c.v.endTime){c.v.endTime=e;c.v.startTime=s}else{c.v.startTime=s;c.v.endTime=e}}
  $('sat').textContent=D.shift?`${D.shift>0?'+':'−'}${Math.abs(D.shift).toFixed(1)} s`:"0 s";
}
function styleSubs(){
  if(!isV()||!D.subs?.length)return;const v=D.media,F=document.fullscreenElement===v,H=(F?Math.min(innerHeight,innerWidth*v.videoHeight/v.videoWidth):v.offsetHeight*zoom),W=F?innerWidth:v.offsetWidth*zoom;
  $('scss').textContent=`video::cue{font-size:${(Math.min(Math.max(16,H*.052),W/14)*subK/zoom).toFixed(2)}px;line-height:1.35;color:#fff;background:rgba(0,0,0,.62);font-family:system-ui,"Noto Sans KR",sans-serif}`;
}
function showSubBar(on){$('sbar').hidden=!on;$('sub').setAttribute('aria-pressed',on)}
$('sub').addEventListener('click',()=>{if(!isV())return;D.subs?.length?showSubBar($('sbar').hidden):$('sfile').click()});
$('sadd').addEventListener('click',()=>$('sfile').click());
$('sfile').addEventListener('change',e=>{const l=[...e.target.files];e.target.value='';if(l.length&&isV())D.snd?addText(l[0]):addSubs(l)});
$('slist').addEventListener('change',e=>pickSub(+e.target.value));
for(const[id,x]of[['searly',-.5],['slate',.5]])$(id).addEventListener('click',()=>shiftSubs(x));
for(const[id,x]of[['ssmall',-.15],['sbig',.15]])$(id).addEventListener('click',()=>{subK=Math.min(2.5,Math.max(.6,+(subK+x).toFixed(2)));store.set('subk',subK);styleSubs()});
document.addEventListener('fullscreenchange',()=>setTimeout(styleSubs,60));

let Q=null,rate=1,loop=+store.get('loop')||0; // Q: {list:[[파일,종류,형식]], i}, loop: 0 안 함 · 1 전체 · 2 한 곡
const LOOP=()=>["Repeat off",Q?.dir?"Repeat folder":"Repeat all","Repeat one"];let ab={},sent=-1,byUser=false; // sent: 되풀이하는 문장의 번호

function setRate(x){rate=x;$('rate').value=x;if(isV()){D.media.defaultPlaybackRate=D.media.playbackRate=x}}
function skipBy(x){if(!isV())return;const v=D.media,L=v.duration;v.currentTime=Math.max(0,isFinite(L)?Math.min(L-.05,v.currentTime+x):v.currentTime+x)}
function playAt(i,play=true){if(!Q||!Q.list[i])return;Q.want=i;return open([Q.list[i][0]],{i,play,pre:Q.pre?.i===i?Q.pre:null})}
const near=x=>{const n=Q?.list.length||0;let i=Q?.want??0;for(let k=0;k<n;k++){i+=x;if(loop===1)i=(i+n)%n;if(!Q.list[i]||!Q.bad?.has(i))break}return i}; // 재생할 수 없는 곡은 건너뛴다
function prevSong(){if(!Q)return;if(D.media.currentTime>3||!Q.list[near(-1)])D.media.currentTime=0;else playAt(near(-1))}
function tools(){
  const on=isV(),s=on&&D.snd;$('abar').hidden=!on;$('ocr').hidden=s;$('mnow').textContent=s?"Mark this part":"Mark this scene";
  for(const id of['aprev','anext'])$(id).hidden=!Q;const lp=!Q&&loop===1?0:loop;$('aloop').textContent=LOOP()[lp];$('aloop').setAttribute('aria-pressed',lp>0);$('adark').hidden=!s;$('acut').hidden=$('ajoin').hidden=!cutType();showAb();
  keepBtn();if(!on)showFlow(false,true);$('tbtn').hidden=!on;textBtn();$('plist').hidden=!Q;$('plist').className=s?'':'vid';document.body.classList.toggle('que',!!Q);if(!on)return;setRate(rate);
  if(Q){$('aprev').disabled=false;$('anext').disabled=!Q.list[near(1)];
    $('plist').replaceChildren(...Q.list.map(([f,,t],i)=>{const b=el('button'),li=el('li');b.textContent=`${i+1}. ${f.name.replace(/\.\w{2,4}$/,'')}`;b.className=i===Q.i?'on':'';if(i===Q.i)b.setAttribute('aria-current','true');if(Q.bad?.has(i))b.textContent+=" (cannot be played)";b.onclick=()=>playAt(i);li.append(b);return li}));
    const c=$('plist').children[Q.i];if(c){const a=c.getBoundingClientRect(),m=main.getBoundingClientRect();if(a.bottom>m.bottom||a.top<m.top)c.scrollIntoView({block:'nearest'})}}
  const M=navigator.mediaSession;if(M)try{M.metadata=new MediaMetadata({title:$('name').textContent});const A={seekbackward:()=>skipBy(-10),seekforward:()=>skipBy(10),play:()=>D?.media?.play().catch(()=>{}),pause:()=>{byUser=true;D?.media?.pause()},previoustrack:Q&&prevSong,nexttrack:Q&&(()=>playAt(near(1)))};for(const k in A)M.setActionHandler(k,A[k]||null)}catch{}
}
$('aback').addEventListener('click',()=>skipBy(-10));$('afwd').addEventListener('click',()=>skipBy(10));
$('aprev').addEventListener('click',prevSong);$('anext').addEventListener('click',()=>playAt(near(1)));
$('rate').addEventListener('change',e=>setRate(+e.target.value));
$('aloop').addEventListener('click',()=>{const c=!Q&&loop===1?0:loop;loop=c===0?2:c===2&&Q?1:0;store.set('loop',loop);tools()});
const clk1=t=>clock(t)+'.'+Math.floor(t*10%10);
function showAb(){const{a,b}=ab;$('abtn').textContent=b!=null?"Clear A–B":a!=null?"Set B (end)":"Set A (start)";$('abtn').setAttribute('aria-pressed',a!=null);$('abt').hidden=a==null;$('abt').textContent=a==null?'':b==null?`From ${clk1(a)} …`:`Repeating ${clk1(a)}–${clk1(b)}`}
$('abtn').addEventListener('click',()=>{
  if(!isV())return;if(ab.a==null&&sent>=0)setSent(-1);const t=D.media.currentTime;if(ab.b!=null)ab={};else if(ab.a==null)ab={a:t};else if(t<ab.a+.5)return say("The end must come after the start. Listen a little longer, then press again.",'brief');else{ab.b=t;D.media.currentTime=ab.a}showAb()});
function lap(){if(ab.b!=null&&isV()&&D.media.currentTime>=ab.b-.02)D.media.currentTime=ab.a;else if(sent>=0)lapSent()}
// 문장 반복: 지금 문장만 되풀이한다. 멀리 옮겨 들으면 옮긴 곳의 문장으로 바꾼다
function lapSent(){
  const c=isV()&&T?.cues[sent];if(!c)return;const v=D.media,t=v.currentTime,z=Math.max(c.s+.3,Math.min(c.e,T.cues[sent+1]?.s??c.e));
  if(t<c.s-.5||t>z+1.5){sent=Math.max(0,cueAt(T.cues,t));follow(true)}else if(t>=z-.02)v.currentTime=c.s}
function setSent(k){sent=k;if(k>=0){ab={};showAb()}$('trep').setAttribute('aria-pressed',k>=0)}
function goCue(k,play=true){const c=T?.cues[k];if(!c||!isV())return;hold=0;if(sent>=0)sent=k;D.media.currentTime=c.s+.01;if(play)D.media.play().catch(()=>{});follow(true)}
const nowCue=()=>sent>=0?sent:T?cueAt(T.cues,D.media.currentTime):-1;
$('trep').addEventListener('click',()=>{if(!isV()||!T?.cues.length)return;if(sent>=0)return setSent(-1);const k=Math.max(0,nowCue());setSent(k);goCue(k)});
$('tprev').addEventListener('click',()=>goCue(Math.max(0,nowCue()-1)));$('tnext').addEventListener('click',()=>goCue(nowCue()+1));
// 글을 보며 들을 때의 자판: 스페이스 재생·멈춤, ←→ 앞뒤 문장, R 문장 반복
addEventListener('keydown',e=>{
  if($('flow').hidden||!isV()||E||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||document.querySelector('dialog[open]')||!$('dark').hidden||e.target.closest?.('input,textarea,select,audio,video,button,a,label'))return;
  const v=D.media,f={Space:()=>v.paused?v.play().catch(()=>{}):v.pause(),ArrowLeft:()=>goCue(Math.max(0,nowCue()-1)),ArrowRight:()=>goCue(nowCue()+1),KeyR:()=>$('trep').click()}[e.code];if(f){e.preventDefault();f()}});
setInterval(()=>{if((ab.b!=null||sent>=0)&&isV()&&!D.media.paused)lap()},60);
main.addEventListener('timeupdate',e=>{if(!isV()||e.target!==D.media)return;lap();const v=D.media;if(Q&&loop!==2&&ab.b==null&&v.duration-v.currentTime<40)ready(near(1))},true);
main.addEventListener('ended',e=>{if(!isV()||e.target!==D.media)return;const v=D.media;if(sent>=0&&T?.cues[sent]){v.currentTime=T.cues[sent].s;v.play().catch(()=>{})}else if(ab.b!=null||loop===2){v.currentTime=ab.b!=null?ab.a:0;v.play().catch(()=>{})}else if(Q&&Q.list[near(1)])playAt(near(1))},true);
async function ready(i){
  const q=Q,x=q?.list[i];if(!x||q.pre?.i===i||i===q.i)return;const p=q.pre={i};
  try{const key=await idOf([x]);let blob=null;if(['WMA','AMR','AIFF'].includes(x[2]))blob=await Aud.toWav(x[0],x[2],()=>{},()=>Q===q&&q.pre===p);p.key=key;p.blob=blob}catch(e){if(e?.message!=='cancel')console.error(e)}
}
let lock=null,tapT=0,dimT;
async function dark(on){
  $('dark').hidden=!on;clearTimeout(dimT);
  if(!on){lock?.release?.().catch(()=>{});lock=null;if(document.fullscreenElement&&!isFull())document.exitFullscreen().catch(()=>{});return}
  hint("Double-tap to return");if(!document.fullscreenElement)document.documentElement.requestFullscreen?.({navigationUI:'hide'})?.catch(()=>{});
  try{lock=await navigator.wakeLock.request('screen')}catch(e){hint("This device cannot keep the screen on. Increase the screen timeout in your phone settings. Double-tap to return",9000)}
}
function hint(t,ms=2500){$('dark').textContent=t;clearTimeout(dimT);dimT=setTimeout(()=>$('dark').textContent='',ms)}
$('adark').addEventListener('click',()=>dark(true));

/* ---------- 오디오 텍스트: 1단계 받아쓰기, 2단계 보며 듣기 ---------- */
const copy=async s=>{try{await navigator.clipboard.writeText(s);return true}catch{return false}};
const rowsOf=(pre,good)=>new Promise(ok=>{const o=indexedDB.open('viewer',1),R={};o.onupgradeneeded=()=>o.result.createObjectStore('kv');o.onerror=()=>ok(R);o.onsuccess=()=>{const t=o.result.transaction('kv'),c=t.objectStore('kv').openCursor(IDBKeyRange.bound(pre,pre.slice(0,-1)+';',false,true));c.onsuccess=()=>{const x=c.result;if(!x)return;if(good(x.value))R[x.key.slice(pre.length)]=x.value;x.continue()};t.oncomplete=t.onabort=()=>{o.result.close();ok(R)}}});
const asrAll=()=>rowsOf('asr:',v=>v?.cues?.length);
const asrMod=async()=>{await cutter();await script(at('en/asr.js'))},canAsr=(()=>{try{return top===self&&'Worker'in window&&'OfflineAudioContext'in window}catch{return false}})();
let T=null,Job=null,flowOn=store.get('flow')!=='0',flowK=Math.min(1.8,Math.max(.7,+store.get('flowk')||1)),fi=-1,hold=0,tInfo=null;
const pctOf=r=>r?.dur?Math.min(100,Math.floor(r.t/r.dur*100)):0,cueAt=(C,t)=>{let a=0,b=C.length-1,k=-1;while(a<=b){const m=a+b>>1;if(C[m].s<=t+.05){k=m;a=m+1}else b=m-1}return k};
async function loadText(){const d=D;T=null;setSent(-1);const r=await idb('asr:'+d.key).catch(()=>null);if(D!==d)return;T=Job&&Job.key===d.key?Job.rec:r?.cues.length&&r.cues.every(c=>/^[\s!！]*$/.test(c.t))?null:r||null;textBtn();if(T?.cues.length){if(d.snd)showFlow(flowOn,true);else videoText()}else showFlow(false,true);if($('tdlg').open)textDlg()}
// 받아쓴 글로 만든 자막을 뺀다. 보고 있던 자막의 번호를 돌려준다(빠졌으면 -1)
function dropAsr(d){const i=d.subs?.findIndex(x=>x.asr)??-1;d.textT=null;if(i<0)return d.sub??-1;const tr=d.subs[i].tr;for(const c of[...tr.cues||[]])tr.removeCue(c);tr.mode='hidden';d.subs.splice(i,1);return d.sub===i?-1:d.sub>i?d.sub-1:d.sub}
function videoText(){const d=D,l=T?.cues;if(!l?.length)return;const n=[l.length,l.at(-1).e,l.at(-1).t].join('|');if(d.textT===T&&d.textN===n)return;dropAsr(d);d.textT=T;d.textN=n;
  const k=putSubs([{label:"Transcript",lang:T.lang||'',cues:T.cues}]);d.subs[k].asr=true;pickSub(k)}
async function addText(f,quiet){
  const d=D;let l=[];try{l=Sub.parse(new Uint8Array(await f.arrayBuffer()),f.name)}catch(e){console.error(e)}if(D!==d)return;
  const C=l[0]?.cues.filter(c=>c.t.trim()).map(c=>({s:c.s,e:c.e,t:c.t.replace(/\s*\n\s*/g,' ').trim()}));if(!C?.length)return say(`Subtitles could not be read: ${f.name}. Only SMI, SRT, VTT and ASS subtitles can be opened.`);
  if(Job?.key===d.key)return say("This file is being transcribed. Stop first, then attach a subtitle file.");
  setSent(-1);T={name:d.file.name,dur:d.media.duration||C.at(-1).e,t:0,cues:C,lang:l[0].lang||'',model:'file',done:true,at:Date.now()};T.t=T.dur;await idb('asr:'+d.key,T).catch(()=>{});
  textBtn();if($('tdlg').open)$('tdlg').close();showFlow(true,quiet);if(!quiet)say(`Subtitles attached. Lines: ${C.length.toLocaleString()}`,'brief')}
function textBtn(){dispatchEvent(new Event('moaside'));$('tbtn').textContent=Job?`Text ${pctOf(Job.rec)}%`:"Text";$('tbtn').setAttribute('aria-pressed',!$('flow').hidden)}
function showFlow(on,quiet){
  const v=on&&isV()&&D.snd&&T?.cues.length>0;if(!quiet){flowOn=on;store.set('flow',on?'1':'0')}
  $('flow').hidden=$('tbar').hidden=!v;document.body.classList.toggle('flowing',!!v);textBtn();if(!v){fi=-1;setSent(-1);return}
  drawFlow(true);
}
function drawFlow(all){
  if($('flow').hidden||!T)return;const F=$('flow');if(all){F.replaceChildren();F.style.fontSize=Math.round(20*flowK)+'px';F.lang=T.lang||'';fi=-1}
  for(let i=F.children.length;i<T.cues.length;i++){const c=T.cues[i],p=el('p'),s=el('small');p.dataset.i=i;s.textContent=clock(c.s);p.append(s,c.t);F.append(p)}
  follow(true);
}
function follow(force){
  if($('flow').hidden||!isV())return;const k=nowCue();if(k===fi&&!force)return;const F=$('flow').children;F[fi]?.classList.remove('on');fi=k;const p=F[k];if(!p)return;p.classList.add('on');
  if(Date.now()<hold&&!force)return;const m=main.getBoundingClientRect(),r=p.getBoundingClientRect(),top=$('pages').offsetHeight,y=main.scrollTop+r.top-m.top-top-Math.max(20,(m.height-top)*.3);main.scrollTo({top:Math.max(0,y),behavior:force||matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
}
for(const k of['touchmove','wheel'])main.addEventListener(k,()=>{if(!$('flow').hidden)hold=Date.now()+6000},{passive:true});
main.addEventListener('timeupdate',e=>{if(isV()&&e.target===D.media)follow()},true);main.addEventListener('seeked',e=>{if(isV()&&e.target===D.media){if(sent>=0)return follow();hold=0;follow(true)}},true);
$('flow').addEventListener('click',e=>{const p=e.target.closest('p');if(!p||String(getSelection()))return;goCue(+p.dataset.i)});
for(const[id,x]of[['tless',-.1],['tmore',.1]])$(id).addEventListener('click',()=>{flowK=Math.min(1.8,Math.max(.7,+(flowK+x).toFixed(1)));store.set('flowk',flowK);$('flow').style.fontSize=Math.round(20*flowK)+'px';follow(true)});
$('tnow').addEventListener('click',()=>{hold=0;follow(true)});$('toff').addEventListener('click',()=>showFlow(false));
let Get=null;
let turboP;const turboOpt=()=>turboP??=(async()=>{
  if(Asr.PC&&!store.get('asrp'))$('tpace').value='fast';if(!await Asr.roomy())return;
  const o=el('option');o.value='turbo';o.textContent="turbo, most accurate (for PC)";$('tmodel').prepend(o);if(store.get('asrm')==='turbo')$('tmodel').value='turbo';
})();
async function prep(g,run){
  const m=$('tmodel').value,M=Asr.MODELS[m],have=await Asr.kept(m);$('tprep').hidden=run||have;if(!have)$('tgo').hidden=true;if(run||have)return;
  const n=g?M.gpu:M.cpu;$('tneed').textContent=`The speech model (${m}, about ${n} MB) must be downloaded to this device.`;$('tget').textContent=`Download the model (about ${n} MB)`;$('tmore2').hidden=!!M.big;$('tcell').hidden=navigator.connection?.type!=='cellular';
  $('tget').hidden=!!Get;$('tgx').hidden=!Get;$('tgp').parentNode.hidden=!Get;$('tmodel').disabled=!!Get;
}
$('tget').addEventListener('click',async()=>{
  if(Get||Job)return;const j=Get={},m=$('tmodel').value;$('tgp').style.width='0';$('tgs').textContent='';$('tmsg').textContent='';let l=null;navigator.wakeLock?.request('screen').then(x=>Get===j?l=x:x.release()).catch(()=>{});await textDlg();
  // 내려받은 뒤의 준비와 시험은 진행률을 알 수 없으므로 걸린 시간을 보여 준다
  let say0='',t0=0;const tick=setInterval(()=>{if(Get!==j)return clearInterval(tick);if(t0)$('tgs').textContent=say0+` ${clock((Date.now()-t0)/1000)}`+(Date.now()-t0>3e4?' · The first time can take a few minutes. It stops by itself after 4 minutes.':'')},1000);
  try{await Asr.ready(m,s=>{if(Get!==j)return;setTimeout(()=>{if(Get!==j)return;const on=s.k==='test'||s.k==='down'&&s.p>=1;if(!on)t0=0;else if($('tgs').textContent.indexOf(say0)||!t0){say0=$('tgs').textContent;t0=Date.now()}});const p=s.k==='down'?Math.floor(s.p*100):0;$('tgp').style.width=p+'%';$('tgs').textContent=s.k==='down'?p<100?s.cpu&&j.was?`The graphics processor did not work properly. Downloading another version of the model… ${p}%`:`Downloading… ${p}%`:"Downloaded. Starting it…":s.k==='test'?(j.was=true,"Testing with a short recording…"):"Connecting…"});if(Get===j)$('tmsg').textContent="Ready. Press \"Start\"."}
  catch(e){if(Get===j&&e.message!=='cancel'){console.error(e);$('tmsg').textContent=e?.constructor?.name==='AsrError'?e.message:"The speech model could not be downloaded. Check your Wi-Fi and start again."}}
  l?.release?.().catch(()=>{});if(Get!==j)return;Get=null;$('tmodel').disabled=false;$('tgs').textContent='';if(!Job)Asr.stop();textDlg();
});
$('tgx').addEventListener('click',()=>{Get=null;Asr.stop();$('tmodel').disabled=false;$('tgs').textContent='';$('tmsg').textContent="Download cancelled.";textDlg()});
$('tmodel').addEventListener('change',()=>textDlg());
const spanKo=s=>{s=Math.max(1,Math.round(s/60));return s<60?`${s} min`:`${Math.floor(s/60)} h ${s%60} min`};
async function textDlg(){
  const run=!!Job,mine=Job&&isV()&&Job.key===D.key,r=mine?Job.rec:T?.t>0?T:null,gen=r&&r.model!=='file',n=r?.cues.length||0;
  $('tst').textContent=mine?(tInfo||"Getting ready…"):run?`Transcribing another file: ${Job.f.name} (${pctOf(Job.rec)}%)`:!r?"Not transcribed yet.":r.model==='file'?`A subtitle file is attached. Lines: ${n.toLocaleString()}`:r.done?`Transcribed. Lines: ${n.toLocaleString()}`:`Transcribed up to ${clock(r.t)} (${pctOf(r)}%). You can continue.`;
  const show=mine||!run?r:Job.rec;$('tp').style.width=pctOf(show)+'%';$('tp').parentNode.hidden=!show||show.model==='file';
  $('tset').hidden=run||!canAsr;$('tno').hidden=canAsr;$('tall').parentNode.hidden=!Q||Q.list.length<2;
  $('tgo').hidden=run||!canAsr;$('tgo').textContent=gen&&!r.done&&r.t>0?"Continue":r?"Start over":"Start";$('tgo').classList.toggle('pick',!r?.done);$('tstop').hidden=$('tdark').hidden=!run;
  $('tsee').disabled=$('tqc').disabled=!n;$('tsee').classList.toggle('pick',!!r?.done);$('tsrt').disabled=$('tcopy').disabled=$('tdel').disabled=!n||mine;
  if(canAsr)try{await asrMod();const g=await Asr.gpu();await turboOpt();$('tgpu').hidden=!!g;$('tforget').hidden=run||!!Get||!(await Asr.kept('small')||await Asr.kept('base'));await prep(g,run)}catch(e){console.error(e)}
}
$('tbtn').addEventListener('click',()=>{if(!isV())return;$('tmsg').textContent='';$('tname').textContent=D.file.name;textDlg();$('tdlg').showModal()});
$('tx').addEventListener('click',()=>$('tdlg').close());
for(const[id,k,v]of[['tlang','asrl','zh'],['tmodel','asrm','small'],['tpace','asrp','slow']]){if([...$(id).options].some(o=>o.value===store.get(k)))$(id).value=store.get(k);else $(id).value=v;$(id).addEventListener('change',()=>store.set(k,$(id).value))}
$('tsee').addEventListener('click',()=>{$('tdlg').close();if(D.snd)showFlow(true);else{videoText();pickSub(D.subs.findIndex(x=>x.asr));showSubBar(true)}D.media.play().catch(()=>{})});
$('tfile').addEventListener('click',()=>$('sfile').click());
$('tcopy').addEventListener('click',async()=>{const s=T.cues.map(c=>c.t).join('\n');$('tmsg').textContent=await copy(s)?"Text copied.":"Could not copy."});
$('tsrt').addEventListener('click',async()=>{await asrMod();$('tdlg').close();offer({blob:new Blob(['\ufeff'+Asr.srt(T.cues)],{type:'application/x-subrip'}),ext:'srt',only:true},stem(D.file.name),"Saves a subtitle file (SRT). Correct it in a text or subtitle editor, then attach it again with \"Attach subtitle file\".")});
let delT=0;$('tdel').addEventListener('click',async()=>{if(Date.now()-delT>4000){delT=Date.now();$('tmsg').textContent="This deletes the text of this file. Press again to delete.";return}delT=0;const d=D;await idb('asr:'+d.key,null).catch(()=>{});if(D!==d)return;T=null;showFlow(false,true);if(!d.snd&&d.subs?.some(x=>x.asr)){pickSub(dropAsr(d));if(!d.subs.length)showSubBar(false)}$('tmsg').textContent="Deleted.";textDlg()});
$('tforget').addEventListener('click',async()=>{await Asr.forget();$('tmsg').textContent="The speech model was deleted. Your transcripts are kept.";textDlg()});
$('tstop').addEventListener('click',()=>stopJob());$('tdark').addEventListener('click',()=>{$('tdlg').close();dark(true)});
let jobLock=null;const wakeJob=()=>{if(Job&&!document.hidden)navigator.wakeLock?.request('screen').then(l=>{if(Job)jobLock=l;else l.release()}).catch(()=>{})};document.addEventListener('visibilitychange',wakeJob);
function stopJob(){const j=Job;if(!j)return;j.off=true;Job=null;Asr.stop();endJob();$('tmsg').textContent="Stopped. What was transcribed is kept, and you can continue later.";if(isV()&&D.key===j.key)T=j.rec;textBtn();textDlg()}
function endJob(){jobLock?.release?.().catch(()=>{});jobLock=null;tInfo=null}
$('tgo').addEventListener('click',async()=>{
  if(Job||Get||!isV())return;const lang=$('tlang').value,model=$('tmodel').value,pace=$('tpace').value,fresh=[D.file,D.ftype,D.key],again=!!T&&(T.done||T.model==='file');
  const list=!$('tall').parentNode.hidden&&$('tall').checked?[...Q.list.slice(Q.i),...Q.list.slice(0,Q.i)].map(x=>[x[0],x[2],null]):[fresh];list[0]=fresh;$('tmsg').textContent='';
  const bad=[];let made=0;const j0=Job={off:false,rec:{t:0,cues:[]},key:'',f:D.file};tInfo="Getting ready…";textDlg();textBtn();wakeJob();
  try{
    await asrMod();
    for(const[i,[f,type,k]]of list.entries()){
      if(j0.off)return;const key=k||await idOf([[f]]),old=await idb('asr:'+key).then(r=>r?.cues.length&&r.cues.every(c=>/^[\s!！]*$/.test(c.t))?null:r).catch(()=>null);if(j0.off)return;if(old?.done&&(i||!again))continue;
      const rec=old&&!old.done&&old.lang===lang&&old.model===model?old:{name:f.name,dur:0,t:0,cues:[],lang,model,done:false,at:Date.now()};Object.assign(j0,{key,f,rec});if(isV()&&D.key===key){T=rec;drawFlow(true)}
      const head=list.length>1?`${i+1}/${list.length} · `:'';let ratio=0;
      const on=s=>{if(j0.off)return;const left=ratio&&rec.dur?(rec.dur-rec.t)*ratio*(pace==='slow'?2:1.2):0;
        tInfo=head+(s.k==='read'?"Checking the file…":s.k==='boot'?"Preparing the speech model…":s.k==='down'?`Downloading the speech model… ${Math.floor(s.p*100)}% (about ${s.mb} MB, first time only)`:s.k==='test'?"Testing with a short recording…":s.k==='cool'?`The phone seems hot. Resting… ${s.left} s`:`${clock(rec.t)} / ${clock(rec.dur)} (${pctOf(rec)}%)${s.k==='rest'?" · cooling down":" · transcribing"}${left>60?` · about ${spanKo(left)} left`:''}`);
        if(s.k==='got'){ratio=ratio?ratio*.7+s.q*.3:s.q;if(isV()&&D.key===key){T=rec;if(D.snd){if($('flow').hidden){if(flowOn&&!$('tdlg').open)showFlow(true,true)}else drawFlow()}else videoText()}}
        textBtn();if($('tdlg').open){$('tst').textContent=isV()&&D.key===key?tInfo:`Transcribing another file: ${f.name} (${pctOf(rec)}%)`;$('tp').style.width=pctOf(rec)+'%';$('tsee').disabled=!(isV()&&D.key===key&&rec.cues.length)}};
      try{await Asr.run({f,type,rec,lang,model,pace,on,alive:()=>!j0.off,save:()=>idb('asr:'+key,rec)});if(!j0.off)made++}
      catch(e){if(j0.off||e.message==='cancel')return;console.error(e);if(list.length===1||e?.constructor?.name==='AsrError'&&!e.skip)throw e;bad.push(f.name)}
    }
    if(j0.off)return;Job=null;endJob();Asr.stop();const m=(made?`Transcription finished. Press "Listen with text".`:"There are no new files to transcribe.")+(bad.length?` Files not transcribed: ${bad.join(', ')}`:'');if($('tdlg').open)$('tmsg').textContent=m;else say($('flow').hidden?m:m.replace(" Press \"Listen with text\".",''),bad.length?true:'brief');
  }catch(e){if(j0.off)return;console.error(e);Job=null;endJob();if(typeof Asr!=='undefined')Asr.stop();const m=e instanceof Fail||['AsrError','CutError'].includes(e?.constructor?.name)?e.message:`Transcription failed (${String(e.message||e).slice(0,100)}). What was done so far is kept.`;if($('tdlg').open)$('tmsg').textContent=m;else say(m)}
  if(isV())await loadText();textBtn();if($('tdlg').open)textDlg();
});

$('dark').addEventListener('click',e=>{if(e.timeStamp-tapT<450){tapT=0;dark(false)}else{tapT=e.timeStamp;hint("Double-tap to return")}});
let was=null;
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){byUser=false;was=isV()&&D.snd&&!D.media.paused?D:null;return}
  if(!$('dark').hidden)navigator.wakeLock?.request('screen').then(l=>lock=l).catch(()=>{});
  if(was&&was===D&&D.media.paused&&!D.media.ended&&!byUser)say("Playback stopped while the screen was off or you were in another app. If you opened this link inside a messenger or the Claude app, that app was paused: open the link in Chrome instead, or use the \"Black screen\" button.");was=null;
});
$('help').addEventListener('click',async()=>{
  try{const t=(await(await fetch(at('lib/manual-en.json'))).json()).md;await open([new File([t],"Help.md")]);$('home').hidden=false}catch(e){console.error(e);say("The help page could not be loaded. Check your internet connection and press again.")}});
$('home').addEventListener('click',()=>{
  showFlow(false,true);job++;savePos();posKey='';lastPos=null;clearTimeout(pt);io.disconnect();V.forEach(drop);V=[];close(D);D=null;noPrt();P=[];Q=null;full=null;hits=[];marks=[];if(marking)setMarking(false);if(!$('fbar').hidden)$('find').click();
  pages.replaceChildren();text.replaceChildren();$('css').replaceChildren();pages.hidden=text.hidden=true;$('plist').hidden=$('rbar').hidden=true;$('bar').hidden=true;$('empty').hidden=false;document.body.dataset.kind='';say('');main.scrollTop=0;
});
$('dir').addEventListener('change',e=>{const l=[...e.target.files];e.target.value='';if(!l.length)return say("No files came from the folder. Tap \"Open file\", then press and hold the first file to choose several.");openDir(l)});
const pathOf=f=>f.webkitRelativePath||f.name,rootOf=f=>f.webkitRelativePath?.split('/')[0]||'',dirs=()=>{try{return JSON.parse(store.get('dirs'))||[]}catch{return[]}};
function keepDir(){const f=Q.list[Q.i][0],d=rootOf(f);store.set('dirs',JSON.stringify([{d,f:pathOf(f),i:Q.i+1,n:Q.list.length},...dirs().filter(x=>d?x.d!==d:x.d||!Q.list.some(y=>pathOf(y[0])===x.f))].slice(0,30)));showDir()}
const canKeep=(()=>{try{return'showDirectoryPicker'in window&&top===self}catch{return false}})();
const idb=(k,v)=>new Promise((ok,no)=>{const o=indexedDB.open('viewer',1);o.onupgradeneeded=()=>o.result.createObjectStore('kv');o.onerror=()=>no(o.error);o.onsuccess=()=>{try{const t=o.result.transaction('kv',v===undefined?'readonly':'readwrite'),c=t.objectStore('kv'),x=v===undefined?c.get(k):c.put(v,k);t.oncomplete=()=>{o.result.close();ok(x.result)};t.onerror=t.onabort=()=>{o.result.close();no(t.error||Error('abort'))}}catch(e){o.result.close();no(e)}}});
// 목록을 고칠 때는 이 창이 기억하는 것이 아니라 저장된 것을 한 거래 안에서 읽어 고친다. 다른 창에서 더한 것을 덮어쓰지 않는다
let chan=null;try{chan=new BroadcastChannel('moakit')}catch{}
const up=(k,f)=>new Promise((ok,no)=>{const o=indexedDB.open('viewer',1);o.onupgradeneeded=()=>o.result.createObjectStore('kv');o.onerror=()=>no(o.error);o.onsuccess=()=>{let v,bad;try{const t=o.result.transaction('kv','readwrite'),c=t.objectStore('kv'),x=c.get(k);x.onsuccess=()=>{try{v=f(Array.isArray(x.result)?x.result:[]);c.put(v,k)}catch(e){bad=e;t.abort()}};t.oncomplete=()=>{o.result.close();try{chan?.postMessage(k)}catch{}ok(v)};t.onerror=t.onabort=()=>{o.result.close();no(bad||t.error||Error('abort'))}}catch(e){o.result.close();no(e)}}});
// 오디오·동영상 보관은 한 창에서만 한다. 다른 창이 하고 있으면 null. 잠금을 쓸 수 없는 브라우저에서는 그냥 한다
const alone=async f=>{const L=navigator.locks;try{await L.query()}catch{return{v:await f()}}return L.request('moakit-keep',{ifAvailable:true},async l=>l?{v:await f()}:null)};
const copied=async(pre,n)=>{for(let i=0;i<n;i++)if(!await idb(pre+i))throw Error('copy lost')};
let lastDir=null,tunes=[],keeping=false;
function showDir(){
  const o=dirs()[0],n=lastDir?.name??o?.d,x=dirs().find(y=>y.d===n);
  $('redir').hidden=!lastDir;if(lastDir)$('redir').textContent=`Reopen last folder: ${n}`;showTunes();
  $('lastd').hidden=!x||tunes.some(k=>k.list.some(f=>f.p===x.f));if(x)$('lastd').textContent=`${lastDir?'':`Last folder: ${n?n+' · ':''}`}${x.f.split('/').pop()} (${x.i}/${x.n})${lastDir?'':" — choose the same folder to continue from here."}`;
}
const within=(p,s)=>{let t;return Promise.race([p,new Promise((_,no)=>t=setTimeout(()=>no(new DOMException('','TimeoutError')),s*1000))]).finally(()=>clearTimeout(t))};
async function walk(h,path,out,bad,deep=0){
  const fs=[],ds=[],it=h.values();for(;;){const{value:e,done}=await within(it.next(),20);if(done)break;if(!e.name.startsWith('.'))(e.kind==='directory'?ds:fs).push(e)}
  const one=async()=>{for(let e;e=fs.shift();)try{const f=await within(e.getFile(),15);Object.defineProperty(f,'webkitRelativePath',{value:path+'/'+e.name});out.push(f)}catch(x){bad.push(x)}};
  await Promise.all([one(),one(),one(),one()]);if(deep<8)for(const d of ds)try{await walk(d,path+'/'+d.name,out,bad,deep+1)}catch(x){bad.push(x)}return out;
}
async function useDir(h){say("Looking through the folder…",true);const bad=[],l=await walk(h,h.name,[],bad);if(!l.length&&bad.length)throw bad[0];lastDir=h;idb('dir',h).catch(e=>console.error(e));showDir();if(!l.length)return say("There are no files in this folder.");await openDir(l);if(bad.length&&isV())say(`Files skipped because they could not be read: ${bad.length}`)}
let oldWay=+store.get('dirfail')>1;
if(canKeep){
  document.querySelectorAll('label[for=dir]').forEach(b=>b.addEventListener('click',async e=>{if(oldWay)return;e.preventDefault();
    try{await useDir(await showDirectoryPicker({id:'media',mode:'read'}));store.set('dirfail',0)}
    catch(x){console.error(x);oldWay=true;store.set('dirfail',(+store.get('dirfail')||0)+1);say(`The folder was not received (${x.name}). Tap "Open audio folder" again to try another way. If that fails too, tap "Open file", then press and hold the first file to choose several.`)}}));
  $('dir').addEventListener('cancel',()=>say("The folder was not received. Tap \"Open file\", then press and hold the first file to choose several and play them in a row."));
  idb('dir').then(h=>{if(h){lastDir=h;showDir()}}).catch(()=>{});
}
$('redir').addEventListener('click',async()=>{const h=lastDir;if(!h)return;
  try{if(await h.queryPermission({mode:'read'})!=='granted'&&await h.requestPermission({mode:'read'})!=='granted')return say("Allow access to the folder to open it again.");await useDir(h)}
  catch(e){console.error(e);say("The last folder could not be opened. It may have been moved or deleted. Choose it again with \"Open audio folder\".")}});
const media=()=>!isV()||canKeep&&Q?.dir?[]:Q?[...Q.list.map(x=>x[0]),...(Q.subs||[])]:source||[],sign=l=>l.map(f=>pathOf(f)+'|'+f.size+'|'+f.lastModified).join('\n'),tuneNow=()=>{const l=media();if(!l.length)return null;const c=Q||D;return tunes.find(k=>k.id===c.kept)||tunes.find(k=>k.sign===sign(l))};
const setTunes=async f=>{tunes=await up('tunes',f)},wipe=async(pre,n)=>{for(let i=0;i<n;i++)await idb(pre+i,null).catch(()=>{})};
function keepBtn(){const n=media().reduce((a,f)=>a+f.size,0),y=!!tuneNow();$('keep').hidden=!n;$('keep').disabled=keeping||y;if(!keeping)$('keep').textContent=y?"Kept":`Keep (${mb(n)})`}
function showTunes(){
  keepBtn();$('mbox').hidden=!tunes.length;
  $('tlist').replaceChildren(...[...tunes].sort((a,b)=>b.t-a.t).map(k=>{
    const li=el('li'),o=el('button','dgo'),x=el('button','dx'),n=el('span'),z=el('small'),i=k.list.filter(f=>!Sub.isName(f.n)),c=i.findIndex(f=>f.p===k.f);li.dataset.id=k.id;n.textContent=k.name;z.textContent=`${i.length>1?(c>=0?`${i[c].n.replace(/\.\w{2,4}$/,'')} (${c+1}/${i.length})`:i.length+' files')+' · ':''}${mb(k.size)}`;o.append(n,z);x.textContent="Delete";x.setAttribute('aria-label',k.name+": delete the kept copy");
    o.onclick=()=>openTune(k);x.onclick=async()=>{try{await setTunes(l=>l.filter(y=>y.id!==k.id));showDir();await wipe(k.pre,k.list.length)}catch(e){console.error(e);return say("Could not delete the kept copy. Try again.")}say("The kept copy was deleted. Your original file is unchanged.",'brief')};li.append(o,x);return li}));
}
function trackTune(){const k=Q?.kept&&tunes.find(y=>y.id===Q.kept);if(!k)return;const f=k.f=pathOf(Q.list[Q.i][0]),t=k.t=Date.now();setTunes(l=>l.map(y=>y.id===k.id?{...y,f,t}:y)).catch(e=>console.error(e));showTunes()}
$('keep').addEventListener('click',async()=>{
  const c=Q||D,L=media(),n=L.reduce((a,f)=>a+f.size,0);if(!n||keeping)return;const id=Date.now(),pre='m'+id+':';keeping=true;$('keep').disabled=true;
  if(!await alone(async()=>{try{
    const e=await navigator.storage?.estimate?.().catch(()=>null);if(e?.quota&&e.quota-e.usage<n*1.05)throw new DOMException('','QuotaExceededError');
    navigator.storage?.persist?.().catch(()=>{});await idb('mpart',{pre,n:L.length});
    for(let i=0;i<L.length;i++){$('keep').textContent=`Keeping… ${i+1}/${L.length}`;await idb(pre+i,new Blob([await L[i].arrayBuffer()],{type:L[i].type}))}
    const k={id,pre,sign:sign(L),name:rootOf(L[0])||`${L[0].name.replace(/\.\w{2,4}$/,'')}${Q===c&&c.list.length>1?` + ${c.list.length-1} more`:''}`,size:n,t:id,f:Q===c?pathOf(c.list[c.i][0]):'',list:L.map(f=>({p:pathOf(f),n:f.name,t:f.type,m:f.lastModified}))};
    await copied(pre,L.length);await setTunes(l=>[...l,k]);await idb('mpart',null);c.kept=id;say("Kept in the app. Next time, open it straight from the home screen of this app.",'brief');
  }catch(e){console.error(e);await wipe(pre,L.length);say(e?.name==='QuotaExceededError'?`Not enough storage to keep it. ${mb(n)} is needed.`:"It could not be kept. The browser may be blocking storage.")}}))say("Another window is keeping files. Try again when it finishes.");
  keeping=false;showDir();
});
async function openTune(k){
  say("Opening the kept files…",true);
  let B;try{B=await Promise.all(k.list.map((x,i)=>idb(k.pre+i)))}catch(e){console.error(e);return say("Could not open the kept files. The copies were not deleted. Try again, or reopen the app if it keeps failing.")} // 읽지 못한 것과 없는 것은 다르다. 없을 때만 목록에서 뺀다
  if(!B.some((b,i)=>b&&!Sub.isName(k.list[i].n))){try{await setTunes(l=>l.filter(y=>y.id!==k.id))}catch(e){console.error(e)}showDir();return say("The kept files are gone. Choose the files again.")}
  try{const no=B.filter(b=>!b).length,l=k.list.flatMap((x,i)=>{if(!B[i])return[];const f=new File([B[i]],x.n,{type:x.t,lastModified:x.m});if(x.p!==x.n)Object.defineProperty(f,'webkitRelativePath',{value:x.p});return[f]});
    if(l.filter(f=>!Sub.isName(f.name)).length>1){await openDir(l,k.f);if(Q)Q.kept=k.id;trackTune()}else{await open(l);if(D)D.kept=k.id;const t=k.t=Date.now();setTunes(a=>a.map(y=>y.id===k.id?{...y,t}:y)).catch(e=>console.error(e))}showTunes();if(no)say(`${no} of ${k.list.length} kept files have no copy and were left out. Choose the originals and keep them again.`)}
  catch(e){console.error(e);say("Could not open the kept files. The copies were not deleted. Try again, or reopen the app if it keeps failing.")}
}
(async()=>{
  tunes=await idb('tunes')||[];showDir();await alone(async()=>{ // 다른 창이 보관하는 중이면 치우지 않는다. 목록에 오른 것도 찌꺼기가 아니다
  const p=await idb('mpart');if(p){if(!(await idb('tunes')||[]).some(y=>y.pre===p.pre))await wipe(p.pre,p.n);await idb('mpart',null)}
  const k=await idb('kept');if(k){if(k.part)await wipe('f',k.list.length);else{const o={id:k.id,pre:'f',sign:'',name:k.name,size:k.size,t:k.id,f:dirs().find(x=>k.list.some(f=>f.p===x.f))?.f||'',list:k.list};await setTunes(l=>l.some(y=>y.id===o.id)?l:[...l,o])}await idb('kept',null)}});
  showDir();
})().catch(()=>{});
let docs=[],docBusy=false;
const docId=()=>D&&!isV()&&mkey&&source&&source[0]?.name!=="Help.md"?mkey.slice(5):'';
function docBtn(){const i=docId(),b=$('dkeep');b.hidden=!i;const y=docs.some(d=>d.id===i);b.disabled=docBusy||y;b.textContent=docBusy?"Keeping…":y?"Kept":"Keep in app"}
const setDocs=async f=>{docs=await up('docs',f)};
function showDocs(){
  docBtn();$('dbox').hidden=!docs.length;
  $('dlist').replaceChildren(...[...docs].sort((a,b)=>b.t-a.t).map(d=>{
    const li=el('li'),o=el('button','dgo'),x=el('button','dx'),n=el('span'),z=el('small');li.dataset.id=d.id;n.textContent=d.name;z.textContent=mb(d.size);o.append(n,z);x.textContent="Delete";x.setAttribute('aria-label',d.name+": delete the kept copy");
    o.onclick=()=>openDoc(d);x.onclick=async()=>{try{await setDocs(l=>l.filter(k=>k.id!==d.id));showDocs();await idb('d'+d.id,null);await idb('txt:'+d.id,null)}catch(e){console.error(e);return say("Could not delete the kept copy. Try again.")}say("The kept copy was deleted. Your original file is unchanged.",'brief')};li.append(o,x);return li}));
}
async function openDoc(d){
  say("Opening the kept document…",true);
  let v;try{v=await idb('d'+d.id)}catch(e){console.error(e);return say("Could not open the kept document. The copy was not deleted. Try again, or reopen the app if it keeps failing.")}
  if(!v){try{await setDocs(l=>l.filter(k=>k.id!==d.id))}catch(e){console.error(e)}showDocs();return say("The kept document is gone. Choose the file again.")}
  try{const F=v.map(x=>new File([x.b],x.n,{type:x.t,lastModified:x.m}));if(F.length>1&&/\.(zip|cbz)$/i.test(d.name))F[0].from=d.name;await open(F);const t=d.t=Date.now();setDocs(l=>l.map(x=>x.id===d.id?{...x,t}:x)).catch(e=>console.error(e));showDocs()}
  catch(e){console.error(e);say("Could not open the kept document. The copy was not deleted. Try again, or reopen the app if it keeps failing.")}
}
$('dkeep').addEventListener('click',async()=>{
  const id=docId(),L=source;if(!id||docBusy)return;const size=L.reduce((a,f)=>a+f.size,0);docBusy=true;docBtn();
  try{
    const e=await navigator.storage?.estimate?.().catch(()=>null);if(e?.quota&&e.quota-e.usage<size*1.05)throw new DOMException('','QuotaExceededError');
    navigator.storage?.persist?.().catch(()=>{});const v=[];for(const f of L)v.push({n:f.name,t:f.type,m:f.lastModified,b:new Blob([await f.arrayBuffer()],{type:f.type})});
    await idb('d'+id,v);const o={id,name:L[0].from||L[0].name+(L.length>1?` + ${L.length-1} more`:''),size,t:Date.now()};await setDocs(l=>[...l.filter(d=>d.id!==id),o]);say("Kept in the app. Next time, open it from the home screen of this app, right where you left off.",'brief');
  }catch(e){console.error(e);say(e?.name==='QuotaExceededError'?`Not enough storage to keep it. ${mb(size)} is needed.`:"It could not be kept. The browser may be blocking storage.")}
  docBusy=false;showDocs();
});
const loadDocs=()=>idb('docs').then(l=>{docs=l||[];showDocs()}).catch(()=>{});loadDocs();
// 다른 창에서 목록이 바뀌면 다시 읽는다
if(chan)chan.onmessage=e=>{const k=e.data;if(k==='docs')loadDocs();else if(k==='tunes')idb('tunes').then(l=>{tunes=l||[];showDir()}).catch(()=>{});else if(k==='notes')loadNotes()};
let E=null,notes=[],etm,lastNote=null; // E: {kind:'doc', d, id, list} | {kind:'note', n}
const editKind=()=>{const f=source?.[0];if(!D||inWide||!f||f.name==="Help.md")return'';if(D.kind==='docx')return'doc';if(D.kind==='hwp'&&/\.hwpx$/i.test(f.name))return'doc';return D.web==='MD'?'note':''};
const stem=n=>n.replace(/\.\w{2,8}$/,''),engine=async()=>{await script(at('lib/jszip.min.js'));await script(at('en/edit.js'))};
let saver;const phone=()=>saver??=(async()=>{try{if(window.claude?.use){const d=await Promise.race([window.claude.use('downloads'),new Promise(k=>setTimeout(k,8000))]);if(d)return'claude'}}catch{}try{return top===self?'link':''}catch{return''}})();
// 저장하지 않은 수정: 문서마다 'draft:문서'에 두고, 마지막 것은 'draft'에도 둔다(앞의 버전이 읽는 자리)
let dq=Promise.resolve();
const putDraft=(id,w)=>dq=dq.catch(()=>{}).then(async()=>{const a=await idb('draft');if(a?.n&&a.id!==id)await idb('draft:'+a.id,a);if(w){await idb('draft:'+id,w);await idb('draft',w)}else{await idb('draft:'+id,null);if(a?.id===id)await idb('draft',null)}});
const getDraft=async id=>{await dq.catch(()=>{});const a=await idb('draft');return a?.id===id&&a.n?a:await idb('draft:'+id)||null};
const allDrafts=async()=>{await dq.catch(()=>{});const o=await rowsOf('draft:',v=>v?.n),a=await idb('draft').catch(()=>null);if(a?.n)o[a.id]=a;return Object.values(o)};
const draftOf=e=>({id:e.id,name:e.name,n:e.d.count,m:Edit.draft(e.d)});
$('edit').addEventListener('click',async()=>{
  const k=editKind(),f=source?.[0];if(!k)return;
  if(k==='note'){const t=Sub.decode(new Uint8Array(await f.arrayBuffer())).replace(/^\ufeff/,''),n=lastNote?.text===t?notes.find(x=>x.id===lastNote.id):null;return openNote(n||{id:'n'+Date.now(),title:stem(f.name),text:t,t:0})}
  say("Getting ready to edit…",true);
  try{
    await engine();const d=await Edit.open(await f.arrayBuffer(),f.name),id=mkey.slice(5),w=await getDraft(id).catch(()=>null);
    const top0=node(list().find(v=>v.n===here())||list()[0]),y=main.getBoundingClientRect().top+20,L=LEAF(top0),near=(L.find(e=>{const q=e.getBoundingClientRect();return q.height&&q.bottom>y&&e.textContent.trim().length>3})||{}).textContent||'';
    say('');E={kind:'doc',d,id,name:f.name};showEd(f.name);if(w?.id===id&&w.n){$('edr').hidden=false;$('edrt').textContent=`Unsaved edits: ${w.n}`;E.draft=w}
    fillEd(near);
  }catch(e){console.error(e);say(e instanceof Fail||typeof Edit!=='undefined'&&e instanceof Edit.EditError?e.message:"This document cannot be edited.")}
});
function showEd(name){$('ed').hidden=false;document.body.classList.add('editing');$('edn').textContent=name;$('edr').hidden=true;const n=E.kind==='note';$('elist').hidden=n;$('enote').hidden=n===false;$('etools').hidden=!n;$('efind').hidden=n;$('eundo').hidden=n;edState()}
function hideEd(){clearTimeout(etm);E=null;$('ed').hidden=true;document.body.classList.remove('editing');$('elist').replaceChildren();$('enote').value='';$('eq').value=''}
function edState(){if(!E)return;$('est').className='';$('est').textContent=E.kind==='note'?(E.saved?"Saved automatically":"Write here. Your text is saved in the app automatically."):E.d.count?`Edits: ${E.d.count} · press Save to keep them in a file`:"Tap the paragraph you want to edit";if(E.kind==='doc'){$('eundo').disabled=!E.d.undo.length;$('esave').disabled=!E.d.count}else $('esave').disabled=!$('enote').value.trim()}
const squash=t=>t.replace(/[\s▣⏎]+/g,'');
function row(it){
  const e=el('p'),t=Edit.text(E.d,it),k=Edit.look(E.d,it);e.className=(k.h?'h h'+Math.min(3,k.h):'')+(it.cell?' cell':'')+(k.li?' li':'');e.textContent=t||'\u00a0';e.tabIndex=0;if(!t)e.classList.add('blank');e.it=it;return e;
}
function fillEd(near){
  const L=Edit.paras(E.d);$('elist').replaceChildren(...L.map(row));
  const k=squash(near||'').slice(0,40);if(k.length>3){const e=[...$('elist').children].find(x=>{const t=squash(x.textContent);return t.length>3&&(t.includes(k)||k.includes(t.slice(0,40)))});e?.scrollIntoView({block:'start'})}else $('elist').scrollTop=0;edState();
}
function edSay(t){$('est').textContent=t;$('est').className='err';clearTimeout(edSay.t);edSay.t=setTimeout(edState,6000)}
let cur0=null; // 지금 고치는 문단: {row, box, ta}
function startEdit(e){
  if(cur0){if(cur0.row===e||!endEdit(true))return}
  const t=Edit.text(E.d,e.it),box=el('div','ebox'),ta=el('textarea'),bar=el('div','row'),ok=el('button','pick'),no=el('button'),rm=el('button');ta.value=t;ta.lang='ko';ta.setAttribute('aria-label',"Edit paragraph");ok.textContent="Done";no.textContent="Cancel";rm.textContent="Delete paragraph";bar.append(ok,no,rm);box.append(ta,bar);
  const fit=()=>{ta.style.height='auto';ta.style.height=ta.scrollHeight+4+'px'};ta.addEventListener('input',fit);ok.onclick=()=>endEdit(true);no.onclick=()=>endEdit(false);
  rm.onclick=()=>{try{Edit.remove(E.d,e.it);const n=box.nextElementSibling;box.remove();cur0=null;changed();n?.scrollIntoView({block:'nearest'})}catch(x){edSay(x.message)}};
  cur0={row:e,box,ta,t};e.replaceWith(box);fit();ta.focus();box.scrollIntoView({block:'nearest'});
}
function endEdit(keep){
  const c=cur0;if(!c)return true;
  try{const made=keep&&c.ta.value!==c.t?Edit.commit(E.d,c.row.it,c.ta.value):null;c.box.replaceWith(...(made?made.map(p=>row({...c.row.it,p})):[c.row]));cur0=null;if(made)changed();return true}
  catch(x){console.error(x);edSay(x instanceof Edit.EditError?x.message:"This paragraph could not be edited.");return false}
}
function changed(){edState();clearTimeout(etm);const e=E;etm=setTimeout(()=>{if(E!==e)return;putDraft(e.id,draftOf(e)).catch(x=>{console.error(x);if(E===e)edSay("This browser is blocking storage, so your edits are not kept in the app. Press \"Save\" to make a file.")})},1200)}
$('elist').addEventListener('click',e=>{const p=e.target.closest('#elist>p');if(p&&!getSelection()?.toString())startEdit(p)});
$('elist').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('#elist>p')){e.preventDefault();startEdit(e.target)}});
$('eundo').addEventListener('click',()=>{if(cur0&&!endEdit(false))return;const p=Edit.undo(E.d);if(!p)return;const y=$('elist').scrollTop;$('elist').replaceChildren(...Edit.paras(E.d).map(row));$('elist').scrollTop=y;const e=[...$('elist').children].find(x=>x.it.p===p);if(e){e.classList.add('flash');e.scrollIntoView({block:'nearest'})}if(E.d.count)changed();else{edState();clearTimeout(etm);putDraft(E.id,null).catch(()=>{})}});
$('edry').addEventListener('click',()=>{Edit.restore(E.d,E.draft.m,E.draft.n);$('edr').hidden=true;fillEd('')});
$('edrn').addEventListener('click',()=>{$('edr').hidden=true;E.draft=null;putDraft(E.id,null).catch(()=>{})});
const seekEd=()=>{const k=squash($('eq').value);if(!k)return;const L=[...$('elist').children],i=L.findIndex(e=>e.classList.contains('flash'));for(let j=1;j<=L.length;j++){const e=L[(i+j+L.length)%L.length];if(e.it&&squash(e.textContent).includes(k)){L[i]?.classList.remove('flash');e.classList.add('flash');e.scrollIntoView({block:'center'});return}}edSay("Not found.")};
$('efgo').addEventListener('click',seekEd);one('eq',seekEd);one('fname',()=>$('fname').blur());
$('eclose').addEventListener('click',async()=>{
  if(!E)return;if(E.kind==='note'){const e=E;await keepNote();if(e.bad&&!e.warn){e.warn=true;return edSay("This could not be kept in the app. Press \"Save\" to make a file, or press Close again to close anyway.")}hideEd();return showNotes()}
  if(!endEdit(true))return;const n=E.d.count;if(n){clearTimeout(etm);const e=E;try{await putDraft(e.id,draftOf(e))}catch(x){console.error(x);if(E===e&&!e.warn){e.warn=true;return edSay("This could not be kept in the app. Press \"Save\" to make a file, or press Close again to close anyway.")}}}hideEd();if(n)say("Your edits are kept in the app. Press \"Edit\" again to continue.",'brief')});
function openNote(n){E={kind:'note',n:{...n},saved:!!n.t,mine:new Set([n.t])};showEd(n.t||n.text?n.title||"Untitled":"New note");$('enote').value=n.text;edState();engine().catch(()=>{});$('enote').scrollTop=0;if(!n.text)$('enote').focus()}
const titleOf=t=>(t.split('\n').map(l=>l.replace(/^[#>\-*\d.\s]+/,'').replace(/\*\*/g,'').trim()).find(Boolean)||"Untitled").slice(0,40);
async function keepNote(){
  clearTimeout(etm);if(E?.kind!=='note')return;const t=$('enote').value,n=E.n;if(!t.trim()&&!notes.some(x=>x.id===n.id))return;const e=E;if(t===n.text&&n.t&&!e.bad)return;
  n.text=t;n.title=titleOf(t);n.t=Date.now();e.mine.add(n.t);try{notes=await up('notes',l=>{const y=l.find(x=>x.id===n.id);if(y&&!e.mine.has(y.t)&&y.text!==t)n.id='n'+Date.now();return[{...n},...l.filter(x=>x.id!==n.id)]});e.bad=false;if(E?.n===n){E.saved=true;$('edn').textContent=n.title;edState()}}catch(x){console.error(x);e.bad=true;if(E===e)etm=setTimeout(keepNote,5000);edSay("This browser is blocking storage, so your text is not saved automatically. Use \"Save\" to make a file.")}
}
$('enote').addEventListener('input',()=>{if(E){E.saved=false;edState()}clearTimeout(etm);etm=setTimeout(keepNote,800)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&E?.kind==='note')keepNote()});
$('etools').addEventListener('click',e=>{
  const k=e.target.dataset?.k;if(!k)return;const a=$('enote'),v=a.value;let s=a.selectionStart,z=a.selectionEnd;const put=(from,to,t,cs,ce)=>{a.focus();a.setSelectionRange(from,to);if(!document.execCommand('insertText',false,t))a.setRangeText(t);a.setSelectionRange(cs,ce);a.dispatchEvent(new Event('input'))};
  if(k==='b'){if(v.slice(s-2,s)==='**'&&v.slice(z,z+2)==='**')put(s-2,z+2,v.slice(s,z),s-2,z-2);else put(s,z,'**'+v.slice(s,z)+'**',s+2,z+2);return}
  const from=v.lastIndexOf('\n',s-1)+1,to=(i=>i<0?v.length:i)(v.indexOf('\n',z)),M={h:'## ',l:'- ',n:'1. ',q:'> '}[k],R=/^(#{1,6} |- |\d+\. |> )/,L=v.slice(from,to).split('\n'),off=L.every(l=>!l.trim()||(k==='n'?/^\d+\. /.test(l):k==='h'?/^#/.test(l):l.startsWith(M)));let i=0;const t=L.map(l=>l.trim()||L.length===1?(off&&R.test(l)?l.replace(R,''):(k==='n'?++i+'. ':M)+l.replace(R,'')):l).join('\n');put(from,to,t,from+t.length,from+t.length)});
$('epre').addEventListener('click',async()=>{const t=$('enote').value;if(!t.trim())return;await keepNote();const n=E.n;hideEd();lastNote={id:n.id,text:t};await open([new File([t],n.title.replace(/[\\/:*?"<>|]/g,' ').trim()+'.md',{type:'text/markdown'})]);showNotes()});
function showNotes(){$('nbox').hidden=!notes.length;$('nlist').replaceChildren(...notes.map(n=>{const li=el('li'),o=el('button','dgo'),x=el('button','dx'),a=el('span'),z=el('small');a.textContent=n.title;z.textContent=`${n.text.length.toLocaleString()} characters · ${new Date(n.t).toLocaleDateString('en',{month:'long',day:'numeric'})}`;o.append(a,z);x.textContent="Delete";x.setAttribute('aria-label',n.title+": delete");o.onclick=()=>openNote(n);
  x.onclick=()=>{if(x.dataset.sure){up('notes',l=>l.filter(y=>y.id!==n.id)).then(l=>{notes=l;showNotes()}).catch(e=>console.error(e))}else{x.dataset.sure=1;x.textContent="Really delete?";setTimeout(()=>{delete x.dataset.sure;x.textContent="Delete"},4000)}};li.append(o,x);return li}))}
$('newnote').addEventListener('click',()=>openNote({id:'n'+Date.now(),title:'',text:'',t:0}));
const loadNotes=()=>idb('notes').then(l=>{notes=l||[];showNotes()}).catch(()=>{});loadNotes();
let made=null,sv=null; // sv: 미리 만들어 둔 결과 {blob,ext,play}
$('esave').addEventListener('click',async()=>{
  sv=null;$('fkeep').hidden=false;$('fkeep').textContent="Keep in app and open";
  if(!E||!endEdit(true))return;const n=E.kind==='note';if(n)await keepNote();made=null;
  $('fname').value=n?E.n.title.replace(/[\\/:*?"<>|]/g,' ').trim():stem(E.name)+"_edited";$('ftype').hidden=!n;$('fext').textContent=n?'':E.d.x?'.docx':'.hwpx';$('fmsg').textContent=n?'':"A copy is made. Your original is unchanged.";$('fkeep').disabled=$('fdown').disabled=$('fshare').disabled=false;
  await showSave(!n&&!E?.d.x)
});
async function showSave(hx){
  $('fkeep').hidden=!!sv?.only;$('fshare').hidden=true;$('fdown').hidden=true;$('fdlg').showModal();const p=await phone();$('fdown').hidden=!p;if(!p)$('fmsg').textContent+=sv?.play?" This view cannot save files to your phone, only play them. To save, open this in the Claude app or the installed version.":" This view cannot save files to your phone. Use \"Keep in app\".";else if(p==='claude'&&sv?.blob.size>2e8)$('fmsg').textContent+=" The Claude app can save up to 200 MB only. Cut a shorter part.";else if(p==='claude'&&hx)$('fmsg').textContent+=" In the Claude app the name is saved with .zip at the end. Remove .zip from the name and it opens in Hangul.";
  try{$('fshare').hidden=p!=='link'||!navigator.canShare?.({files:[new File(['x'],'a.'+(sv?.ext||'docx'),{type:sv?.blob.type||'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})]})}catch{}
}
async function makeFile(){
  if(sv)return new File([sv.blob],($('fname').value.replace(/[\\/:*?"<>|\x00-\x1f]/g,' ').trim()||"File")+'.'+sv.ext,{type:sv.blob.type});
  await engine();const n=E.kind==='note',x=n?$('ftype').value:E.d.x?'docx':'hwpx',name=($('fname').value.replace(/[\\/:*?"<>|\x00-\x1f]/g,' ').trim()||"Document")+'.'+x;
  if(n&&x==='md')return new File([E.n.text],name,{type:'text/markdown'});const b=n?await Edit.fromMd(E.n.text):await Edit.save(E.d);return new File([b],name,{type:b.type});
}
const lockSave=on=>{for(const i of['fkeep','fdown','fshare'])$(i).disabled=on};
async function act(f){lockSave(true);try{await f(await makeFile())}catch(e){console.error(e);if(e?.name!=='AbortError'&&e?.code!=='declined')$('fmsg').textContent=e?.code==='too_large'?"The file is over 200 MB and cannot be saved in this app. Cut a shorter part or use the installed version.":e?.code==='host_unavailable'||e?.code==='unavailable'?"This view cannot save to your phone. Use \"Keep in app\", or open MoaReads in Chrome.":sv?.only?"Could not save. Try again.":"It could not be saved. Try again or use \"Keep in app\"."}lockSave(false)}
const doneEd=()=>{if(!sv&&E?.kind==='doc')putDraft(E.id,null).catch(()=>{})};
$('fdown').addEventListener('click',()=>act(async f=>{
  if(await phone()==='claude'){const d=await window.claude.use('downloads');await d.save({filename:/\.hwpx$/.test(f.name)?f.name+'.zip':f.name,data:f})}
  else{const a=el('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
  doneEd();dispatchEvent(new CustomEvent('moasaved',{detail:f.name}));$('fmsg').textContent="Saved to your phone, usually in the \"Downloads\" folder."}));
$('fshare').addEventListener('click',()=>act(async f=>{await navigator.share({files:[f],title:f.name});doneEd();dispatchEvent(new CustomEvent('moasaved',{detail:f.name}));$('fmsg').textContent="Sent."}));
$('fkeep').addEventListener('click',()=>act(async f=>{
  const e=!sv&&E?.kind==='doc'?E:null;if(e)await putDraft(e.id,draftOf(e)).catch(x=>console.error(x));
  $('fdlg').close();const pl=sv?.play;if(!sv)hideEd();await open([f]);const mine=!pl&&D&&docId()&&source?.[0]===f;
  if(mine&&!$('dkeep').disabled){$('dkeep').click();while(docBusy)await new Promise(r=>setTimeout(r,60))}
  // 수정본이 보관된 것을 확인한 뒤에만 고치던 내용을 지운다
  if(e){const id=mine?docId():'',L=await idb('docs').catch(()=>null);if(id&&L?.some(d=>d.id===id))await putDraft(e.id,null).catch(()=>{});else say("The edited document could not be kept. Storage may be full. Your edits were not deleted: open the original document and press \"Edit\" to continue.")}
  showNotes()}));
$('fx').addEventListener('click',()=>$('fdlg').close());
function offer(o,name,msg){sv=o;$('fname').value=name.replace(/[\\/:*?"<>|]/g,' ').trim();$('ftype').hidden=true;$('fext').textContent='.'+o.ext;$('fkeep').textContent=o.play?"Open it now":"Keep in app and open";$('fmsg').textContent=msg;$('fkeep').disabled=$('fdown').disabled=$('fshare').disabled=false;return showSave()}

$('conv').addEventListener('click',async()=>{
  const f=source?.[0];if(isPdf())return fromPdf();if(D?.kind!=='hwp'||!f)return;$('conv').disabled=true;say("Converting to a Word document…",true);
  try{
    await script(at('lib/jszip.min.js'));await script(at('lib/pako.min.js'));await script(at('en/conv.js'));const r=await Conv.docx(await Hwp.parse(await f.arrayBuffer()),stem(f.name)),x=[];if(r.lost.eq)x.push(`Equations written as plain text: ${r.lost.eq}.`);if(r.lost.wide)x.push(`Tables wider than 63 columns, split to fit Word's limit: ${r.lost.wide}.`);if(r.lost.pic)x.push(`Pictures that could not be carried over, shown as [Picture]: ${r.lost.pic}.`);
    say('');await offer({blob:r.blob,ext:'docx'},stem(f.name),`Converted to a Word document. Your original is unchanged. ${x.join(' ')} Lines and pages may break in different places.`);
  }catch(e){console.error(e);say(e instanceof Fail||e instanceof Hwp.HwpError?e.message:"This document could not be converted to Word.")}
  $('conv').disabled=false;
});

let pAsk=null;
$('px2').addEventListener('click',()=>$('pdlg').close());$('pdlg').addEventListener('close',()=>{const f=pAsk;pAsk=null;f?.(null)});
$('pgo').addEventListener('click',()=>{const f=pAsk;pAsk=null;$('pdlg').close();f?.(document.querySelector('[name=pw2]:checked').value)});
const refix=async({S,M,r})=>{for(const p of S){const t=await p.tc;p.fix={...t,items:t.items.map(i=>i.raw?{...i,str:M.apply(i.raw,r)}:i)}}};
async function unmix(S,alive){
  if(!S.length)return;try{const M=await import(at('unmix.js')),r=await M.solve(S.map(p=>({page:p.page,items:p.its,p})),{OPS:(await lib()).OPS,alive,ocr:async(c,l)=>(await recognize(c,l,(m,x)=>alive()&&x===undefined&&say(m,true),alive)).tsv,prog:v=>alive()&&say(`Restoring the letters… ${Math.round(v*100)}%`,true)});
    if(!alive()||!r.ok)return;const weak=r.weak.map(a=>r.map.get(a)).filter(Boolean),lost=r.weak.filter(a=>!r.map.has(a)&&/[가-힣]/.test(a)).length;
    D.fx={S,M,r};await refix(D.fx);for(const p of S)p.fixed={n:r.kinds,weak,lost};
  }catch(e){if(!alive()||e instanceof Fail)throw e;console.error(e)}
}
async function fromPdf(again){
  const d=D,f=source[0],alive=()=>D===d,stay=moaStay.begin();$('conv').disabled=true;
  try{
    say("Checking the pages…",true);let bare=0,odd=0;for(const p of P){await content(p);if(!alive())return;if(p.odd)odd++;if(p.its.reduce((s,i)=>s+i.str.trim().length,0)<8)bare++}
    let how=again||'pic';if(bare&&!again){say('');$('plang').replaceChildren(...[...$('olang').options].map(o=>o.cloneNode(true)));$('plang').value=$('olang').value;$('pmsg2').textContent=`${bare} of ${P.length} pages have ${odd?'missing or wrong text data, so copying it would give garbled letters':'no text'}. The app can read the text from the pictures so you can edit it, but some letters will be wrong.${odd?' For tables and amounts, keeping the page as a picture is more accurate.':''} It may slow down or stop while you use another app. Keep both on screen with split screen or pop-up view.`;$('pdlg').showModal();how=await new Promise(k=>pAsk=k);if(!how||!alive())return}
    await script(at('lib/jszip.min.js'));await script(at('en/conv.js'));await script(at('en/p2d.js'));const L=await lib(),t0=Date.now();
    const ocr=how==='ocr'?async(p,n)=>{const v=p.page.getViewport({scale:1}),s=Math.min(300/72,Math.sqrt(12e6/(v.width*v.height))),w=p.page.getViewport({scale:s}),[cv]=blank(w.width,w.height);await p.page.render({canvas:cv,viewport:w}).promise;let t='';for(const c of columns(cv)){const o=await recognize(c.cv,LANG[$('plang').value][1],(m,x)=>alive()&&say(`Reading text on page ${n}…${x===undefined?'':' '+Math.round(x*100)+'%'}`,true),alive);t+=o.text.trim()+'\n\n'}return t}:null;
    if(ocr&&odd)await unmix(P.filter(p=>p.odd&&!p.fix),alive);const back=ocr?p=>p.fix?Promise.resolve(p.fix):content(p):content;
    const{model,info}=await P2d.model(P,{content:back,tail:true,joiner,head:HEAD,ocr,OPS:L.OPS,alive,prog:t=>{if(Date.now()-t0>500)say(t,true)}});if(ocr)endOcr();const r=await Conv.docx(model,d.meta?.title||stem(f.name));if(!alive())return;
    const x=[];if(info.tables)x.push(`Tables rebuilt from their lines: ${info.tables}.`);if(info.pics)x.push(`Pictures added: ${info.pics}.`);if(info.notes)x.push(`Footnotes linked: ${info.notes}.`);if(info.dropped)x.push("Repeated headers and page numbers were left out of the text.");{const q=ocr&&P.find(p=>p.fixed)?.fixed;if(q)x.push(`Wrong letters were restored by comparing them with the picture. Numbers come from the PDF. Rare letters may still be wrong, so check against the original.${q.weak.length?` Least certain: ${q.weak.slice(0,12).join(' ')}.`:''}${q.lost?` ${q.lost} letters could not be identified and are shown as □.`:''}`)}if(info.ocr)x.push(`Pages read from pictures: ${info.ocr}. Check them against the original.`);
    if(info.lost?.length)x.push(`Page ${info.lost.slice(0,6).join(', ')}${info.lost.length>6?` and others (${info.lost.length} pages)`:''} has text drawn as shapes that could not be turned into text. A picture of it was added at the end.`);
    if(info.ai)x.push(`${info.ai} pages are a first draft written by Claude from the picture. Yellow numbers could not be found in the PDF.`);
    say('');await offer({blob:r.blob,ext:'docx'},stem(f.name),`Converted to a Word document. ${x.join(' ')} The layout is guessed from where the letters are, so paragraphs and tables may differ from the original.`);
    dispatchEvent(new CustomEvent('moafix',{detail:!!ocr&&!!(D.fx||odd)}));
  }catch(e){if(alive()){console.error(e);say(e instanceof Fail?e.message:"This PDF could not be converted to Word.")}}finally{stay();$('conv').disabled=false}
}

const noPrt=()=>{document.body.classList.remove('prt');$('prt')?.remove()}; // 다른 문서로 바뀌면 인쇄용 사본을 치운다. 폰은 인쇄 창이 뜬 채로 돌아오므로 인쇄 직후에는 치우지 않는다
$('topdf').addEventListener('click',async()=>{
  if(!D||!['hwp','docx'].includes(D.kind))return;say("Preparing the pages for printing…",true);await new Promise(r=>setTimeout(r,30));
  try{
    $('prt')?.remove();const box=el('div',pages.className+' ms'),css=el('style'),R=[];box.id='prt';for(const c of D.css||[])box.append(c.cloneNode(true));box.append(css);document.body.append(box);const name=new Map(),px=v=>(v/PX).toFixed(2)+'pt';
    const L=P.map(p=>{const n=p.node.cloneNode(true),b=el('div','pp');n.hidden=false;n.style.zoom='';b.style.width=p.w+'px';if(p.counters)b.style.counterSet=p.counters;b.append(n);box.append(b);return{p,n,b}});
    await Promise.all([...box.querySelectorAll('img')].map(i=>i.decode?.().catch(()=>{})));
    L.forEach(({p,n,b},i)=>{
      const h=n.getBoundingClientRect().height,c=getComputedStyle(n),pad=['Top','Right','Bottom','Left'].map(k=>parseFloat(c['padding'+k])||0),over=h/p.h;let m='0';n.style.margin='0';n.style.boxShadow='none';
      if(over>1.002&&over<1.12)n.style.zoom=(1/over*.998).toFixed(4),n.style.width=p.w*over+'px';
      else if(over>1.002){m=pad.map(px).join(' ');n.style.padding='0';n.style.width='100%';n.style.minHeight='0';n.style.height='auto';b.style.width='auto'}
      if(!(over>=1.12)){n.style.minHeight='0';n.style.height=p.h/(+n.style.zoom||1)-1+'px';b.style.height=p.h-1+'px';b.style.overflow='hidden'}
      const key=[px(p.w),px(p.h),m].join('|');let k=name.get(key);if(!k){name.set(key,k='p'+name.size);R.push(`@page ${k}{size:${px(p.w)} ${px(p.h)};margin:${m}}`);if(name.size===1)R.push(`@page{size:${px(p.w)} ${px(p.h)};margin:${m}}`)}b.style.page=k;if(i)b.style.breakBefore='page'});
    css.textContent=R.join('')+'@media print{#prt{padding:0!important;background:none!important;gap:0!important}#prt .pp{break-inside:auto}#prt p{orphans:2;widows:2}#prt tr,#prt img{break-inside:avoid}#prt section.docx{overflow:visible!important;display:block!important}#prt .tw{overflow:visible}}';box.classList.remove('ms');document.body.classList.add('prt');
    const t=document.title;document.title=stem(source[0].name);say("In the print window, choose \"Save as PDF\" as the printer, then save.",'brief');await new Promise(r=>setTimeout(r,120));const back=()=>{document.title=t};addEventListener('afterprint',back,{once:true});setTimeout(back,20000);window.print();
  }catch(e){console.error(e);say("The pages could not be prepared for printing.")}
});

const bindable=()=>isPdf()?'PDF':isE()&&!D.web?'EPUB':'';
function pageList(t,max){ // "1-10, 15" → [[0,9],[14,14]]
  const o=[];for(const x of t.replace(/쪽|p\.?/gi,'').replace(/[~∼〜–—]/g,'-').split(/[,，、\s]+(?![-])/).filter(Boolean)){const m=/^(\d+)(?:-(\d+)?)?$/.exec(x.replace(/\s/g,''));if(!m)return null;const a=+m[1],b=x.includes('-')?+(m[2]||max):a;if(!a||b<a||a>max)return null;o.push([a-1,Math.min(b,max)-1])}
  o.sort((x,y)=>x[0]-y[0]);const r=[];for(const x of o){const p=r.at(-1);if(p&&x[0]<=p[1]+1)p[1]=Math.max(p[1],x[1]);else r.push([...x])}return r.length?r:null}
const allowed=async pdf=>{const p=await pdf.getPermissions().catch(()=>null);return!p||p.includes(1024)||p.includes(8)},NOEDIT="The author has blocked page editing in this PDF, so it cannot be split or joined.";
$('qx').addEventListener('click',()=>$('qdlg').close());$('qdlg').addEventListener('cancel',e=>{if(cutBusy)e.preventDefault()});
$('dcut').addEventListener('click',()=>{
  const k=bindable();if(!k||cutBusy)return;const pdf=k==='PDF',n=here();$('qpdf').hidden=!pdf;$('qepub').hidden=pdf;$('qmsg').textContent='';document.querySelector('[name=qw][value=in]').checked=true;
  $('qin').textContent=pdf?"Keep only these pages":"Keep only this part";$('qout').textContent=pdf?"Remove these pages, keep the rest":"Remove this part, keep the rest";
  if(pdf){$('qpg').value=n>1?`1-${n}`:'1';$('qtip').textContent=`You are on page ${n} of ${P.length}. Type pages like 1-10, 15.`}
  else for(const i of['qa','qb']){$(i).replaceChildren(...P.map((p,j)=>{const o=el('option');o.value=j+1;o.textContent=`${j+1}. ${(p.name||"Untitled").slice(0,40)}`;return o}));$(i).value=n}
  $('qdlg').showModal();
});
$('qa').addEventListener('change',()=>{if(+$('qb').value<+$('qa').value)$('qb').value=$('qa').value});
$('qgo').addEventListener('click',()=>{
  const d=D,k=bindable(),out=document.querySelector('[name=qw]:checked').value==='out',max=P.length;let R;
  if(k==='PDF'){R=pageList($('qpg').value,max);if(!R){$('qmsg').textContent=`Type pages like 1-10, 15. The last page is ${max}.`;return}}else{const a=+$('qa').value,b=+$('qb').value;if(b<a){$('qmsg').textContent="The end must come after the start.";return}R=[[a-1,b-1]]}
  if(out){const r=[];let at=0;for(const[a,b]of R){if(a>at)r.push([at,a-1]);at=b+1}if(at<max)r.push([at,max-1]);R=r}if(!R.length){$('qmsg').textContent="Nothing would be left.";return}
  const n=R.reduce((s,[a,b])=>s+b-a+1,0),f=source[0];return cutRun('qmsg','qgo',['qgo','qx'],async()=>{let blob;
    if(k==='PDF'){if(!await allowed(d.pdf))throw new Fail(NOEDIT);const u=await d.pdf.extractPages([{document:null,includePages:R}]);if(!u?.length)throw Error('extract');blob=new Blob([u],{type:'application/pdf'})}
    else{await bookMod();blob=await Book.bind([{file:f,ranges:R}])}
    return()=>{$('qdlg').close();return offer({blob,ext:k==='PDF'?'pdf':'epub'},stem(f.name)+(k==='PDF'?`_p${R.map(([a,b])=>a===b?a+1:`${a+1}-${b+1}`).join(',').slice(0,40)}`:out?"_edited":"_part"),`${n}${k==='PDF'?' pages':' chapters'}, ${mb(blob.size)}. Your original is unchanged.`)}});
});
const bookMod=async()=>{await script(at('lib/jszip.min.js'));await script(at('en/book.js'))};
$('djoin').addEventListener('click',()=>{const k=bindable();if(!k||cutBusy)return;JK=k;$('jfile').accept=k==='PDF'?'.pdf,application/pdf':'.epub,application/epub+zip';J=[{f:source[0],t:k}];$('jmsg').textContent="Press \"Add files\" to choose the files to join.";showJ();$('jdlg').showModal()});
async function joinPdf(L){
  const lb=await lib(),I=[];let n=0;for(const[i,x]of L.entries()){$('jmsg').textContent=`Checking files… ${i+1}/${L.length}`;if(x.f===source[0]&&isPdf()){if(!await allowed(D.pdf))throw new Fail(`"${x.f.name}": ${NOEDIT}`);n+=P.length;I.push({document:null});continue}
    const b=new Uint8Array(await x.f.arrayBuffer()),t=lb.getDocument({data:b.slice()});try{const p=await t.promise;n+=p.numPages;if(!await allowed(p))throw new Fail(`"${x.f.name}": ${NOEDIT}`)}catch(e){if(e instanceof Fail)throw e;throw new Fail(/password/i.test(e?.name+e?.message)?`"${x.f.name}" is password-protected and cannot be joined. Remove it from the list.`:`"${x.f.name}" cannot be opened. Remove it from the list.`)}finally{t.destroy().catch(()=>{})}I.push({document:b})}
  $('jmsg').textContent="Joining…";const u=await D.pdf.extractPages(I);if(!u?.length)throw Error('extract');const blob=new Blob([u],{type:'application/pdf'});
  return()=>{$('jdlg').close();return offer({blob,ext:'pdf'},stem(L[0].f.name)+"_joined",`Files joined: ${L.length}. Pages: ${n}, ${mb(blob.size)}. Your originals are unchanged.`)}}
async function joinEpub(L){await bookMod();const blob=await Book.bind(L.map(x=>({file:x.f})),t=>$('jmsg').textContent=t);return()=>{$('jdlg').close();return offer({blob,ext:'epub'},stem(L[0].f.name)+"_joined",`Books joined: ${L.length}. ${mb(blob.size)}. The contents list is grouped by book. Your originals are unchanged.`)}}

function cutType(){if(!isV()||!D.file)return'';const t=Q?Q.list[Q.i]?.[2]:D.ftype;return['MP3','MP4','M4A','MOV','M4V'].includes(t)?t:''}
const cutter=()=>script(at('en/cut.js')),clk2=t=>{const x=Math.round(t*10)/10;return clock(x)+(x%1?'.'+Math.round(x*10)%10:'')},span=t=>{t=Math.round(t);const h=Math.floor(t/3600),m=Math.floor(t/60)%60;return(h?h+" h ":'')+(m?m+" min ":'')+(t%60||!h&&!m?t%60+" s":'').trim()};
function secs(s){s=s.trim().replace(/[：]/g,':').replace(/,/g,'.');if(!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(s))return NaN;return s.split(':').reduce((a,x)=>a*60+ +x,0)}
let cutBusy=false;
$('acut').addEventListener('click',()=>{
  if(!cutType()||cutBusy)return;const v=D.media,t=v.currentTime,L=v.duration;v.pause();const a=ab.a??0,b=ab.b??(t>a+.5?t:L);
  $('cfrom').value=clk2(a);$('cto').value=isFinite(b)&&b<L-.3?clk2(b):isFinite(L)?clk2(L):'';$('chere').textContent=`You stopped at ${clk2(t)}. The full length is ${isFinite(L)?clk2(L):"Unknown"}. Type times like 1:23 or 1:02:03.`;$('cmsg').textContent='';document.querySelector('[name=cw][value=in]').checked=true;$('cdlg').showModal();
});
$('cf0').addEventListener('click',()=>$('cfrom').value='0:00');$('ct0').addEventListener('click',()=>{const L=D?.media?.duration;if(isFinite(L))$('cto').value=clk2(L)});
$('cx').addEventListener('click',()=>$('cdlg').close());$('jx').addEventListener('click',()=>$('jdlg').close());
for(const i of['cdlg','jdlg'])$(i).addEventListener('cancel',e=>{if(cutBusy)e.preventDefault()});
async function cutRun(msg,go,off,f){ // 만드는 동안 단추를 막고, 실패하면 까닭을 창에 적는다
  if(cutBusy)return;cutBusy=true;off.forEach(i=>$(i).disabled=true);$(msg).textContent="Getting ready…";let ok=null;
  try{await cutter();ok=await f(p=>$(msg).textContent=`Checking the file… ${Math.floor(p*100)}%`)}catch(e){console.error(e);$(msg).textContent=typeof Cut!=='undefined'&&e instanceof Cut.CutError||e instanceof Fail||e instanceof Epub.EpubError?e.message:"It could not be made. The file may be damaged, or there may not be enough memory."}
  cutBusy=false;off.forEach(i=>$(i).disabled=false);if(ok)await ok();
}
$('cgo').addEventListener('click',()=>{
  const a=secs($('cfrom').value),b=secs($('cto').value),out=document.querySelector('[name=cw]:checked').value==='out',L=D.media.duration;
  if(isNaN(a)||isNaN(b)){$('cmsg').textContent="Type the time like 1:23.";return}if(b<a+.5){$('cmsg').textContent="The end must come after the start.";return}if(isFinite(L)&&a>=L-.3){$('cmsg').textContent="The start is past the end of the file.";return}
  const f=D.file,t=cutType();return cutRun('cmsg','cgo',['cgo','cx'],async prog=>{
    const m=await Cut.load(f,t,prog),z=isFinite(L)&&b>=L-.3?m.dur+1:b,P=out?[[0,a],[z,m.dur+1]].filter(([x,y])=>y-x>.3&&x<m.dur-.3):[[a,z]];if(!P.length)throw new Cut.CutError("Nothing would be left.");
    const r=await Cut.make(P.map(([a,b])=>({m,a,b}))),k=P.length-1,d=P[k][0]-r.starts[k],x=m.v&&P[k][0]>0&&d>.15?` Video can only be cut at certain frames, so it starts at ${clk2(r.starts[k])} instead of ${clk2(P[k][0])}.`:'';
    return()=>{$('cdlg').close();return offer({blob:r.blob,ext:r.ext,play:true},stem(f.name)+(out?"_edited":"_clip"),`${span(r.dur)}, ${mb(r.blob.size)}.${x} Your original is unchanged.`)}});
});
let J=[],JK='media';const JACC=$('jfile').accept;
const jt=async f=>{if(JK!=='media'){const b=new Uint8Array(await f.slice(0,1024).arrayBuffer()),t=String.fromCharCode(...b);return JK==='PDF'?pdfHead(b)?'PDF':'':t.startsWith('PK')&&(/\.epub$/i.test(f.name)||t.includes('epub+zip'))?'EPUB':''}const k=sniff(new Uint8Array(await f.slice(0,64).arrayBuffer()),f.name);return k&&['MP3','MP4','M4A','MOV'].includes(k[1])?k[1]:''};
function showJ(){$('jlist').replaceChildren(...J.map((x,i)=>{const li=el('li'),s=el('span'),z=el('small'),u=el('button'),d=el('button');s.textContent=`${i+1}. ${x.f.name}`;z.textContent=mb(x.f.size);s.append(z);u.textContent="Up";u.setAttribute('aria-label',x.f.name+": move up");u.disabled=!i;u.onclick=()=>{J.splice(i-1,2,J[i],J[i-1]);showJ()};d.textContent="Remove";d.setAttribute('aria-label',x.f.name+": remove");d.onclick=()=>{J.splice(i,1);showJ()};li.append(s,u,d);return li}));$('jgo').disabled=J.length<2}
$('ajoin').addEventListener('click',()=>{
  if(!cutType()||cutBusy)return;JK='media';$('jfile').accept=JACC;D.media.pause();const all=Q&&!Q.dir&&Q.list.length<=30?Q.list.map(([f,,t])=>({f,t})):[{f:D.file,t:cutType()}];J=all.filter(x=>['MP3','MP4','M4A','MOV'].includes(x.t));$('jmsg').textContent=J.length<2?"Press \"Add files\" to choose the files to join.":'';showJ();$('jdlg').showModal();
});
$('jfile').addEventListener('change',async e=>{const l=[...e.target.files];e.target.value='';const O=new Intl.Collator('ko',{numeric:true});l.sort((a,b)=>O.compare(a.name,b.name));let no=0;for(const f of l){const t=await jt(f);if(t)J.push({f,t});else no++}$('jmsg').textContent=no?`Skipped files that are not ${JK==='media'?"MP3, MP4, M4A or MOV":JK==='PDF'?"PDF":"EPUB"}: ${no}.`:'';showJ()});
$('jgo').addEventListener('click',()=>{if(J.length<2)return;const L=[...J];return cutRun('jmsg','jgo',['jgo','jx','jfile'],async prog=>{
  if(JK!=='media')return JK==='PDF'?joinPdf(L):joinEpub(L);
  const C=[];for(const[i,x]of L.entries()){const m=await Cut.load(x.f,x.t,p=>prog((i+p)/L.length));C.push({m,a:0,b:m.dur+1})}
  const r=await Cut.make(C);return()=>{$('jdlg').close();return offer({blob:r.blob,ext:r.ext,play:true},stem(L[0].f.name)+"_joined",`Files joined: ${L.length}. ${span(r.dur)}, ${mb(r.blob.size)}. Your originals are unchanged.`)}})});

let swap=[];let mvBusy=false;const SETS=['subk','loop','olang','flow','flowk','asrl'],lsMarks=()=>{const o={};try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('mark:')){const v=JSON.parse(store.get(k)||'[]');if(Array.isArray(v)&&v.length)o[k.slice(5)]=v}}}catch(e){console.error(e)}return o};
const mvSay=t=>{$('vmsg').textContent=t;$('vmsg').hidden=!t},mvLock=on=>{mvBusy=on;for(const i of['vout','vfile','vdoc','vmed','vx'])$(i).disabled=on;$('vin').style.opacity=on?.5:'';if(!on)mvShow()};
async function mvShow(){
  const M=Object.values(lsMarks()),n=M.reduce((a,x)=>a+x.length,0),w=(await allDrafts().catch(()=>[])).reduce((a,x)=>a+x.n,0),s=a=>a.reduce((x,y)=>x+y.size,0),p=Object.keys(posAll()).length,x=Object.keys(await asrAll()).length,L=[];
  if(n)L.push(`highlights (${n})`);if(x)L.push(`transcripts (${x})`);if(notes.length)L.push(`notes (${notes.length})`);if(w)L.push(`unsaved edits (${w})`);if(p)L.push(`reading positions (${p})`);{const c=await window.moaPair?.count().catch(()=>0);if(c)L.push(`${c} translation comparison${c>1?'s':''}`)}
  $('vsum').textContent=L.length?`Also included: ${L.join(', ')}`:'';$('vdt').textContent=docs.length?`Kept documents: ${docs.length} (${mb(s(docs))})`:"No kept documents";$('vmt').textContent=tunes.length?`Kept audio and video: ${tunes.length} (${mb(s(tunes))})`:"No kept audio or video";
  if(!mvBusy){$('vdoc').disabled=!docs.length;$('vmed').disabled=!tunes.length;$('vout').disabled=!(L.length||docs.length||tunes.length)}
}
$('move').addEventListener('click',()=>{mvSay('');swap=[];$('vswap').hidden=$('vswt').hidden=true;mvShow();$('vdlg').showModal()});$('vx').addEventListener('click',()=>$('vdlg').close());$('vdlg').addEventListener('cancel',e=>{if(mvBusy)e.preventDefault()});
$('vswap').addEventListener('click',async()=>{const S=swap;swap=[];$('vswap').hidden=$('vswt').hidden=true;let n=0;for(const[k,r]of S)if(Job?.key!==k)try{await idb('asr:'+k,r);n++}catch(e){console.error(e)}mvSay(`Texts replaced: ${n}`);if(isV())loadText()});
$('vout').addEventListener('click',async()=>{
  if(mvBusy)return;mvLock(true);mvSay("Getting ready to export…");
  try{
    const p=await phone();if(!p)throw new Fail("Files cannot be saved from this screen. Open MoaReads in Chrome (Safari on iPhone) and export there.");
    await script(at('en/move.js'));const D1=$('vdoc').checked?await idb('docs')||[]:[],T1=$('vmed').checked?await idb('tunes')||[]:[];
    if(p==='claude'&&[...D1,...T1].reduce((a,x)=>a+x.size,0)>19e7)throw new Fail("The Claude app saves up to 200 MB. Leave out audio and video, or remove large kept documents, then export.");
    const files=[],o={app:'moakit',v:1,made:new Date().toISOString(),marks:lsMarks(),pos:posAll(),dirs:dirs(),set:{},notes:await idb('notes')||[],draft:await idb('draft')||null,drafts:await allDrafts(),docs:[],tunes:[],texts:await asrAll()};let lost=0;for(const k of SETS){const v=store.get(k);if(v!==null)o.set[k]=v}
    for(const[i,d]of D1.entries()){const v=await idb('d'+d.id);if(!v){lost++;continue}o.docs.push({...d,files:v.map((x,j)=>{const z=`docs/${i+1}/${v.length>1?j+1+' ':''}${Move.safe(x.n)}`;files.push([z,x.b]);return{n:x.n,t:x.t,m:x.m,z}})})}
    for(const[i,k]of T1.entries()){const l=[];let ok=true;for(const[j,x]of k.list.entries()){const b=await idb(k.pre+j);if(!b){ok=false;break}l.push([`media/${i+1}/${j+1} ${Move.safe(x.n)}`,b])}if(!ok){lost++;continue}files.push(...l);const{pre,...r}=k;o.tunes.push({...r,list:k.list.map((x,j)=>({...x,z:l[j][0]}))})}
    {const w=await window.moaPair?.dump().catch(e=>(console.error(e),null));if(w?.list.length){o.pairs=w.list;files.push(...w.files)}}
    const z=await Move.pack([['moakit.json',new Blob([JSON.stringify(o)],{type:'application/json'})],...files],x=>mvSay(`Making the export file… ${Math.round(x*100)}%`)),t=new Date(),n2=x=>String(x).padStart(2,'0');
    mvSay('');mvLock(false);$('vdlg').close();
    await offer({blob:z,ext:'zip',only:true},`MoaReads_data_${t.getFullYear()}-${n2(t.getMonth()+1)}-${n2(t.getDate())}`,`The file is ${mb(z.size)}. Save it, then in MoaReads on the new phone or address press "Move my data" → "Import" and choose it.${lost?` Left out ${lost} kept items whose copy is gone.`:''}`);return;
  }catch(e){console.error(e);mvSay(e instanceof Fail||typeof Move!=='undefined'&&e instanceof Move.MoveError?e.message:"Could not export. Try again.")}
  mvLock(false);
});
$('vfile').addEventListener('change',async ev=>{
  const f=ev.target.files[0];ev.target.value='';if(!f||mvBusy)return;mvLock(true);mvSay("Checking the file…");swap=[];$('vswap').hidden=true;
  const got={doc:0,mark:0,note:0,tune:0,draft:0,pos:0},left=[];let same=0,full=false;const arr=x=>Array.isArray(x)?x:[],obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{},str=(x,n=400)=>typeof x==='string'?x.slice(0,n):'',num=x=>Number.isFinite(x)?x:0,put=(k,v)=>{try{localStorage.setItem(k,v);return true}catch{full=true;return false}};
  try{
    await script(at('en/move.js'));const z=await Move.read(f),o=z.data;
    // 주목 표시: 같은 문서의 표시를 더한다
    const sig=m=>JSON.stringify([m.n,m.q,m.pre,m.post,m.time,m.rect]);
    for(const[k,v]of Object.entries(obj(o.marks))){if(!k||k.length>300)continue;let a=[];try{a=arr(JSON.parse(store.get('mark:'+k)||'[]'))}catch{}const S=new Set(a.map(sig)),add=arr(v).filter(m=>m&&typeof m==='object'&&typeof m.n==='number'&&!S.has(sig(m)));let mm=0;for(const m of arr(v))if(typeof m?.memo==='string'&&m.memo){const y=a.find(o=>sig(o)===sig(m));if(y&&!(y.memo||'').includes(m.memo)){y.memo=y.memo?y.memo+'\n'+m.memo:m.memo;mm++}}if((add.length||mm)&&put('mark:'+k,JSON.stringify([...a,...add])))got.mark+=add.length+mm}
    // 읽던 위치: 나중에 읽은 쪽을 남긴다
    {const a=posAll();for(const[k,v]of Object.entries(obj(o.pos)))if(k.length<=300&&v&&typeof v==='object'&&num(v.t)>(a[k]?.t||0)){a[k]=v;got.pos++}const K=Object.keys(a);if(K.length>200)K.sort((x,y)=>a[x].t-a[y].t).slice(0,K.length-200).forEach(k=>delete a[k]);if(got.pos)put('pos',JSON.stringify(a))}
    {const a=dirs(),b=arr(o.dirs).filter(x=>x&&typeof x.f==='string'&&typeof x.d==='string'&&num(x.i)&&num(x.n)&&!a.some(y=>x.d?y.d===x.d:y.f===x.f));if(b.length)put('dirs',JSON.stringify([...a,...b].slice(0,30)))}
    for(const k of SETS)if(store.get(k)===null&&typeof obj(o.set)[k]==='string')put(k,o.set[k].slice(0,20));
    // 쓰던 글: 지금 글은 건드리지 않고, 같은 글을 나중에 고친 것이 있으면 따로 더한다
    {const a=await idb('notes')||[],b=[];for(const x of arr(o.notes)){if(!x||typeof x.text!=='string'||!x.text.trim())continue;const y=a.find(n=>n.id===x.id);if([...a,...b].some(n=>n.text===x.text)||y&&y.t>=num(x.t)){same++;continue}b.push({id:y||!/^n\d{1,20}$/.test(x.id)?'n'+(Date.now()+b.length):x.id,title:str(x.title),text:x.text,t:num(x.t)||Date.now()})}if(b.length){notes=await up('notes',l=>[...l,...b].sort((x,y)=>y.t-x.t));got.note=b.length}}
    {let dl=0;const W=new Map([o.draft,...arr(o.drafts)].filter(w=>w&&typeof w.id==='string'&&w.id.length<=300&&w.n>0&&w.m&&typeof w.m==='object').map(w=>[w.id,w]));for(const w of W.values()){const a=await getDraft(w.id);if(!a?.n){await putDraft(w.id,w);got.draft+=w.n}else if(JSON.stringify(a.m)===JSON.stringify(w.m))same++;else dl++}if(dl)left.push(`${dl} unsaved edits were not imported because this app has different edits for the same document.`)}
    for(const[k,r]of Object.entries(obj(o.texts))){const C=arr(r?.cues).filter(c=>c&&Number.isFinite(c.s)&&Number.isFinite(c.e)&&typeof c.t==='string').map(c=>({s:c.s,e:c.e,t:c.t.slice(0,5000)}));if(!C.length||k.length>300)continue;const a=await idb('asr:'+k);const n={name:str(r.name),dur:num(r.dur),t:num(r.t),cues:C,lang:str(r.lang,8),model:str(r.model,8),done:!!r.done,at:num(r.at)||Date.now()};if(a&&(a.done||a.t>=n.t)){if(JSON.stringify(a.cues)===JSON.stringify(C))same++;else swap.push([k,n]);continue}await idb('asr:'+k,n);got.text=(got.text||0)+1}
    // 보관한 문서와 음악: 사본을 먼저 넣고 목록에 올린다. 하나가 실패해도 나머지는 계속한다
    const DL=arr(o.docs),TL=arr(o.tunes),all=[...DL.flatMap(d=>arr(d?.files)),...TL.flatMap(k=>arr(k?.list))].reduce((a,x)=>a+z.size(x?.z),0),on=(()=>{let d=0;return n=>mvSay(`Importing… ${Math.min(99,Math.round((d+=n)/(all||1)*100))}% (keep the app open)`)})();if(all)navigator.storage?.persist?.().catch(()=>{});
    const fetchAll=async L=>{const v=[];for(const x of L)v.push(new Blob([await(await z.get(x.z,'',on)).arrayBuffer()],{type:str(x.t,100)}));return v},fail=(e,n)=>{console.error(e);if(e?.name==='QuotaExceededError')full=true;left.push(`"${n}" could not be imported.`)};
    for(const d of DL){const L=arr(d?.files);if(!L.length||!/^[0-9a-f][0-9a-f-]{7,63}$/.test(d.id))continue;if((await idb('docs')||[]).some(x=>x.id===d.id)){same++;continue}
      try{const B=await fetchAll(L);await idb('d'+d.id,L.map((x,i)=>({n:str(x.n)||"Document",t:B[i].type,m:num(x.m),b:B[i]})));const o1={id:d.id,name:str(d.name)||"Document",size:B.reduce((a,b)=>a+b.size,0),t:num(d.t)};await setDocs(l=>[...l.filter(x=>x.id!==d.id),o1]);got.doc++}catch(e){await idb('d'+d.id,null).catch(()=>{});fail(e,str(d.name))}}
    let id=Date.now();for(const k of TL){const L=arr(k?.list);if(!L.length)continue;const a=await idb('tunes')||[];if(a.some(x=>k.sign?x.sign===k.sign:x.name===k.name&&x.size===k.size)){same++;continue}
      const nid=id++,pre='m'+nid+':';let i=0;
      if(!await alone(async()=>{try{await idb('mpart',{pre,n:L.length});let size=0;for(;i<L.length;i++){const[b]=await fetchAll([L[i]]);size+=b.size;await idb(pre+i,b)}const o1={id:nid,pre,sign:typeof k.sign==='string'?k.sign:'',name:str(k.name)||"File",size,t:num(k.t),f:str(k.f,2000),list:L.map(x=>({p:str(x.p,2000)||str(x.n),n:str(x.n)||"File",t:str(x.t,100),m:num(x.m)}))};await copied(pre,L.length);await setTunes(l=>[...l,o1]);await idb('mpart',null);got.tune++}
      catch(e){await wipe(pre,i+1);await idb('mpart',null).catch(()=>{});fail(e,str(k.name))}}))fail(Error('busy'),str(k.name))}
    if(o.pairs&&window.moaPair){const w=await window.moaPair.load(o.pairs,z).catch(e=>{console.error(e);return null});if(w){got.pair=w.n;same+=w.same}}
    docs=await idb('docs')||[];tunes=await idb('tunes')||[];subK=Math.min(2.5,Math.max(.6,+store.get('subk')||1));loop=+store.get('loop')||0;if(LANG[store.get('olang')])$('olang').value=store.get('olang');
    showDocs();showNotes();showDir();
    const G=[];if(got.doc)G.push(`documents (${got.doc})`);if(got.tune)G.push(`audio and video lists (${got.tune})`);if(got.mark)G.push(`highlights (${got.mark})`);if(got.note)G.push(`notes (${got.note})`);if(got.pair)G.push(`${got.pair} comparison${got.pair>1?'s':''}`);if(got.text)G.push(`transcripts (${got.text})`);if(got.draft)G.push(`unsaved edits (${got.draft})`);if(got.pos)G.push(`reading positions (${got.pos})`);
    mvSay([G.length?`Imported: ${G.join(', ')}.`:left.length||swap.length?'':"Nothing new to import. Everything is already here.",G.length&&same?`Skipped ${same} already here.`:'',full?"Some items were not imported because storage is full.":'',...left.slice(0,4)].filter(Boolean).join(' '));
    if(swap.length){$('vswap').hidden=false;$('vswap').textContent=`Replace with the imported text (${swap.length})`;$('vswt').textContent=`Kept the text already on this device (${swap.length}): ${swap.slice(0,3).map(([,r])=>`${r.name}${r.model&&r.model!=='file'?` (${r.model})`:''}`).join(', ')}${swap.length>3?' …':''}`}$('vswt').hidden=!swap.length;
  }catch(e){console.error(e);mvSay(typeof Move!=='undefined'&&e instanceof Move.MoveError||e instanceof Fail?e.message:"Could not import. The browser may be blocking storage.")}
  mvLock(false);
});

const canStore=(()=>{try{localStorage.setItem('t','1');const x=localStorage.getItem('t')==='1';localStorage.removeItem('t');return x}catch{return false}})();
$('nostore').hidden=canStore;
showDir();
async function openDir(l,was){
  if(!l.length)return;const O=new Intl.Collator('ko',{numeric:true});l=l.filter(f=>!f.name.startsWith('.')).sort((a,b)=>O.compare(a.webkitRelativePath||a.name,b.webkitRelativePath||b.name));say("Looking through the folder…",true);
  const K=await Promise.all(l.map(async f=>{try{return sniff(new Uint8Array(await f.slice(0,64).arrayBuffer()),f.name)?.[0]}catch{return null}})),av=l.filter((f,i)=>K[i]==='audio'||K[i]==='video'),im=l.filter((f,i)=>K[i]==='image');
  if(av.length){const o=dirs().find(x=>x.d===rootOf(av[0])&&av.some(f=>pathOf(f)===x.f)),at=was?av.findIndex(f=>pathOf(f)===was):o?av.findIndex(f=>pathOf(f)===o.f):-1;loop=1;store.set('loop',1);return open([...av,...l.filter(f=>Sub.isName(f.name))],{dir:true,at})}
  if(im.length)return open(im);say("There is no audio, video or picture to open in this folder.");
}

// 그림 여러 장은 이름순(1, 2, 10)으로 놓는다. 고른 차례대로 보며 표시나 자리를 남긴 묶음은 쪽 번호가 어긋나지 않게 그 차례를 지킨다
async function inOrder(K){
  const O=new Intl.Collator('en',{numeric:true}),L=[...K].sort((a,b)=>O.compare(pathOf(a[0]),pathOf(b[0])));if(L.every((x,i)=>x===K[i]))return K;
  const key=await idOf(K.map(([x])=>[x]));return docs.some(d=>d.id===key)||posAll()[key]||store.get('mark:'+key)?K:L;
}
async function open(files,q){
  files=[...(files||[])];const given=files;const subs=files.filter(x=>Sub.isName(x.name));files=files.filter(x=>!subs.includes(x));
  if(subs.length&&!files.length)return isV()&&!D.snd?addSubs(subs):isV()?addText(subs[0]):say("This is a subtitle file. Choose it together with the audio or video, or open that first.");
  if(q?.dir)q={dir:true,at:q.at};const step=q&&!q.dir;let f=files[0],friends=[],order=given;if(!f)return;let media=null,more='',nq=null;
  try{
    const kinds=await Promise.all(files.map(async x=>[x,sniff(new Uint8Array(await x.slice(0,64).arrayBuffer()),x.name)]));
    const w=files.filter(x=>Web.typeOf(x.name));if(w.length===1&&files.length>1&&kinds.every(([x,k])=>x===w[0]||k?.[0]==='image'||/\.css$/i.test(x.name))){f=w[0];friends=files.filter(x=>x!==f);files=[f];kinds.splice(0,kinds.length,[f,null])}
    if(kinds[0][1]){let pics=kinds.filter(k=>k[1]?.[0]==='image');if(kinds[0][1][0]==='image'&&pics.length>1){pics=await inOrder(pics);f=pics[0][0];order=[...pics.map(k=>k[0]),...given.filter(x=>!pics.some(k=>k[0]===x))]}media=kinds[0][1][0]==='image'?{pics:pics.map(([x,k])=>[x,k[1]])}:{v:[f,...kinds[0][1]]};more=media.pics?.length>1?` + ${media.pics.length-1} more`:'';
      const au=kinds.filter(k=>['audio','video'].includes(k[1]?.[0]));if(kinds[0][1][0]!=='image'&&(au.length>1||q?.dir)){const O=new Intl.Collator('ko',{numeric:true});nq={list:au.map(([x,k])=>[x,...k]).sort((a,b)=>O.compare(a[0].webkitRelativePath||a[0].name,b[0].webkitRelativePath||b[0].name)),i:0,want:0,dir:!!q?.dir,subs};if(q?.at>0){const t=files[q.at],k=nq.list.findIndex(x=>x[0]===t);if(k>0)nq.i=nq.want=k}media.v=nq.list[nq.i];f=media.v[0]}
      const took=media.pics?.length||nq?.list.length||1;if(files.length>took)media.left=files.length-took}
    else if(files.length>1)media={doc:true,left:files.length-1};
  }catch{}
  const id=++job,alive=()=>id===job;say("Opening the document…",true);let d;
  try{
    let key,buf,b;
    if(media&&!media.doc){key=step&&q.pre?.key||await idOf(media.pics||[media.v]);if(!alive())return;
      if(media.pics)d=await openImages(media.pics);else{const re=step&&isV()&&D.media.tagName==='AUDIO'?D.media:null;if(re){savePos();posKey='';clearTimeout(pt);pt=null;re.pause();D.at=re.currentTime}d=await openVideo(...media.v,alive,re,step?q.pre?.blob:null)}}
    else{buf=await f.arrayBuffer();b=new Uint8Array(buf);key=await digest(b);await new Promise(r=>setTimeout(r,30))}
    if(d);else if(pdfHead(b))d=await openPdf(b,alive);
    else if(b[0]===0xD0&&b[1]===0xCF)d=await openOle(buf);
    else if(b[0]===0x50&&b[1]===0x4B||isLzh(b)&&window.moaZip){d=isLzh(b)?await openLzh(buf):await openZip(buf);if(d.box){if(alive()){if(!window.moaZip.show(d.box,f))throw new Fail("This ZIP has no document or picture that can be opened.");if(!$('msg').textContent.includes('Extracting'))say('')}return}}
    else if(/^(Rar!|7z\xbc\xaf|ALZ\x01|EGGA)/.test(String.fromCharCode(...b.subarray(0,4))))throw new Fail("Only ZIP and LZH archives can be opened. Extract this one with a file app first.");
    else if(new TextDecoder('latin1').decode(b.subarray(0,19)).startsWith('HWP Document File V'))throw new Fail("Hangul 97 and earlier (3.x) documents cannot be opened. Save it again as HWPX in Hangul, then open it.");
    else if(/\.(csv|tsv)$/i.test(f.name))d=openCsv(b,f.name);
    else if(Web.typeOf(f.name,b))d=await openWeb(b,f.name,Web.typeOf(f.name,b),friends);
    else throw new Fail("This format cannot be opened. Choose a PDF, HWP, HWPX, DOCX, XLSX, PPTX, EPUB, CSV, MD, HTML, MHT, TXT, ZIP, LZH, picture, video or audio file. File: "+f.name);
    if(!alive()){if(d.media&&d.media===D?.media)d.urls.forEach(u=>URL.revokeObjectURL(u));else close(d);return}
    savePos();posKey='';clearTimeout(pt);
    io.disconnect();V.forEach(drop);V=[];if(D?.media&&D.media===d.media)D.media=null;close(D);D=d;noPrt();ab={};if(step){Q.i=q.i;Q.pre=null;more=''}else{Q=nq;rate=1}if(Q)more=` (${Q.i+1}/${Q.list.length})`;P=d.pages.map((p,i)=>({...p,n:i+1}));
    full=null;text.replaceChildren();hits=[];cur=0;target=null;$('q').value='';$('hits').textContent='';
    $('css').replaceChildren(...(d.css||[]));pages.className=text.className=d.kind+(d.kind==='docx'?' docx-wrapper':'');
    if(d.kind==='docx')counters();
    $('empty').hidden=true;$('bar').hidden=false;$('home').hidden=inWide;$('read').parentNode.scrollLeft=0;$('name').textContent=f.from||f.name+more;$('of').textContent='/ '+P.length;$('pg').max=P.length;$('nav').hidden=tabs();$('tab').hidden=!tabs();$('half').hidden=isE()&&!d.book.fixed;if(isE())$('tab').replaceChildren(...d.book.toc.map((x,i)=>{const o=el('option');o.value=i;o.textContent='\u2003'.repeat(Math.min(3,x.lv))+x.t;return o}));if(isX())$('tab').replaceChildren(...P.map(p=>{const o=el('option');o.value=p.n;o.textContent=p.name;return o}));
    d.key=key;loadMarks(key);dispatchEvent(new Event('moadoc'));$('chg').hidden=d.kind!=='docx';$('chg').setAttribute('aria-pressed',changes);
    if(mode==='read'||d.kind==='video'||$('half').hidden)mode='page';document.body.dataset.kind=d.kind;$('rot').hidden=!inWide&&d.kind==='video'&&d.snd;source=order;if(marking)setMarking(true);setPicking(false);if(['image','video'].includes(d.kind)&&!$('fbar').hidden)$('find').click();fit=true;layout();show();main.scrollTop=0;place();say('');$('sub').hidden=!(d.kind==='video'&&!d.snd);showSubBar(false);tools();docBtn();$('edit').hidden=!editKind();$('conv').hidden=inWide||!['hwp','pdf'].includes(d.kind);$('topdf').hidden=inWide||!['hwp','docx'].includes(d.kind)||top!==self;$('dcut').hidden=inWide||!bindable()||P.length<2;$('djoin').hidden=inWide||!bindable();await resume(key,alive,Q&&(step||!Q.dir)&&d.media.duration<600);if(Q?.dir)keepDir();if(Q?.kept)trackTune();if(!alive())return;const base=x=>x.replace(/\.\w+$/,'').toLowerCase(),sb=Q?(Q.subs||[]).filter(x=>x.name.toLowerCase().startsWith(base(f.name)+'.')):subs;if(sb.length&&d.kind==='video'&&!d.snd){await addSubs(sb);showSubBar(!Q);if(!alive())return}if(sb.length&&d.snd)await addText(sb[0],true);if(d.kind==='video'){if(!d.snd)innerSubs(d);loadText()}if(q?.play)d.media.play().catch(()=>{});if(media?.left)say(`Different kinds of files cannot be opened together. Files not opened: ${media.left}.`,'brief');else if(d.failed)say(`Pictures that could not be opened: ${d.failed}.`,'brief');
  }catch(e){
    if(!alive())return;if(e?.message==='cancel')return say('');console.error(e);
    if(step&&Q){(Q.bad??=new Set()).add(q.i);const i=near(1);tools();if(q.play&&Q.list[i]&&!Q.bad.has(i))return playAt(i)}
    if(isV()&&D.urls?.[0]&&D.media.getAttribute('src')!==D.urls[0]){const v=D.media,at=D.at||0;v.addEventListener('loadedmetadata',()=>{if(at)v.currentTime=at;setRate(rate)},{once:true});v.src=D.urls[0];posKey=D.key} // 다음 곡을 열지 못했으면 듣던 곡을 되돌린다
    say(e instanceof Fail||e instanceof Hwp.HwpError||e instanceof Epub.EpubError?e.message:e?.name==='InvalidPDFException'?"The PDF is damaged and cannot be opened.":"The document could not be opened. It may be damaged or in an unsupported format.");
  }
}
function close(d){if(!d)return;if(d.media){d.media.pause();d.media.removeAttribute('src');d.media.load()}d.urls?.forEach(u=>URL.revokeObjectURL(u));d.task?.destroy();if(d.model)Hwp.release(d.model);if(d.deck)Ppt.release(d.deck);if(d.kind==='epub')Epub.release(d.book)}
async function openPdf(b,alive,quiet){
  L=await lib();
  const task=L.getDocument({data:b,isEvalSupported:false,enableXfa:false,cMapUrl:at('lib/'),cMapPacked:true,standardFontDataUrl:at('lib/'),wasmUrl:at('lib/'),BinaryDataFactory:Data,useWorkerFetch:false});
  task.onPassword=(cb,why)=>{if(quiet){task.cancelled=true;task.destroy()}else askPw(cb,why===2,task)};
  try{
    const pdf=await task.promise,ps=[];
    for(let n=1;n<=pdf.numPages;n+=50)ps.push(...await Promise.all(Array.from({length:Math.min(50,pdf.numPages-n+1)},(_,i)=>pdf.getPage(n+i))));
    const m=(await pdf.getMetadata().catch(()=>null))?.info||{},d=/^D:(\d{4})(\d\d)?(\d\d)?/.exec(m.CreationDate||'');
    return{kind:'pdf',task,pdf,meta:{title:m.Title,author:m.Author,date:d?[d[1],d[2],d[3]].filter(Boolean).join('-'):''},pages:ps.map(page=>{const vp=page.getViewport({scale:1});return{page,vp,w:vp.width*PX,h:vp.height*PX}})};
  }catch(e){task.destroy();throw task.cancelled?Error('cancel'):e}
}
async function openHwp(buf){
  const model=await Hwp.parse(buf),ps=await Hwp.render(model,false);
  return{kind:'hwp',model,meta:{},pages:ps.map(p=>({node:p.node,w:p.w*PX,h:p.h*PX}))};
}
const bookOf=book=>({kind:'xlsx',book,meta:{},pages:book.sheets.map(s=>({...Xls.table(s),h:0}))});
function openCsv(b,name){let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{t=new TextDecoder(b[0]===0xFF&&b[1]===0xFE?'utf-16le':'euc-kr').decode(b)}return bookOf(Xls.csv(t.replace(/^\ufeff/,''),name.replace(/\.\w+$/,'')))}
async function openOle(buf){
  const f=Object.keys(Hwp.ole(buf));
  if(f.includes('EncryptedPackage'))throw new Fail("This Word, Excel or PowerPoint document is password-protected. Remove the password, then open it.");
  if(f.includes('PowerPoint Document'))throw new Fail("Old .ppt files cannot be opened. Save it as .pptx in PowerPoint, then open it.");
  if(f.some(n=>/^(Workbook|Book)$/i.test(n)))throw new Fail("Old .xls files cannot be opened. Save it as .xlsx in Excel, then open it.");
  if(f.includes('WordDocument'))throw new Fail("Old .doc files cannot be opened. Save it as .docx in Word, then open it.");
  await script(at('lib/pako.min.js'));return openHwp(buf);
}
function openBook(k){const w=Math.max(320,Math.min(720,main.clientWidth-16)),st=el('style');st.textContent=k.css.join('\n');
    return{kind:'epub',book:k,css:[st],meta:k.meta,pages:k.chapters.map(c=>{const n=el('div',k.fixed&&c.w?'epf':'epr');n.append(c.root);const W=k.fixed&&c.w?c.w:w;n.style.width=W+'px';if(k.fixed&&c.h)n.style.height=c.h+'px';return{node:n,w:W,h:k.fixed&&c.w?c.h:0,name:c.name}})}}
async function openWeb(b,name,type,friends){
  const z=await Web.pack(b,name,type,friends),k=await Epub.parse(z);if(z.levels.length===k.toc.length)k.toc.forEach((x,i)=>x.lv=z.levels[i]);
  const d=openBook(k);d.web=type;d.pages[0].node.classList.add('web');return d;
}
const pdfHead=b=>!(b[0]===0x50&&b[1]===0x4B||isLzh(b))&&new TextDecoder('latin1').decode(b.subarray(0,1024)).includes('%PDF-'); // 압축하지 않은 묶음은 안에 든 PDF의 표시가 앞쪽에 보인다
const isLzh=b=>/^-l[hz].-$/.test(String.fromCharCode(...b.subarray(2,7)))&&b[20]<4;
async function openLzh(buf){await script(at('lzh.js'));try{return{box:Lzh.parse(buf)}}catch(e){console.error(e);throw new Fail('This LZH file could not be read. It may be damaged.')}}
async function openZip(buf,plain){
  await script(at('lib/jszip.min.js'));
  const zip=await JSZip.loadAsync(buf,{decodeFileName:window.moaZip?.name}).catch(e=>{throw/encrypt/i.test(e?.message)?new Fail("This ZIP is password-protected. Extract it with a file app first."):e}),has=r=>Object.keys(zip.files).some(n=>r.test(n));
  if(has(/^moakit\.json$/))throw new Fail("This is a data file exported from MoaReads. On the home screen, press \"Move my data\", then \"Import\".");
  if(has(/^Contents\/section\d+\.xml$/i))return openHwp(buf);
  if(has(/^META-INF\/container\.xml$/i)||has(/\.opf$/i))return openBook(await Epub.parse(zip));
  if(has(/^ppt\/presentation\.xml$/)){const deck=await Ppt.parse(zip),m=await props(zip);m.pages=0;return{kind:'pptx',deck,meta:m,pages:await Ppt.pages(deck)}}
  if(has(/^xl\/workbook\.bin$/))throw new Fail(".xlsb files cannot be opened. Save it as .xlsx in Excel, then open it.");
  if(has(/^xl\/workbook\.xml$/)){const d=bookOf(await Xls.parse(zip));d.meta=await props(zip);return d}
  if(!plain&&window.moaZip&&!has(/^word\/document\d*\.xml$/))return{box:zip};
  if(!has(/^word\/document\d*\.xml$/))throw new Fail("Only PDF, HWP, HWPX, DOCX, XLSX, PPTX, EPUB and CSV files can be opened.");
  await script('https://cdn.jsdelivr.net/npm/docx-preview@0.3.5/dist/docx-preview.min.js');
  const d={kind:'docx',plain,buf:await spaced(zip,buf),meta:await props(zip)};
  await docxPrint(d);return d;
}
async function props(zip){
  const x=async n=>{const t=await zip.file(n)?.async('string');return t?new DOMParser().parseFromString(t,'application/xml'):null},g=(d,n)=>d?.getElementsByTagNameNS('*',n)[0]?.textContent||'';
  const core=await x('docProps/core.xml'),app=await x('docProps/app.xml');
  return{title:g(core,'title'),author:g(core,'creator'),date:g(core,'created').slice(0,10),pages:+g(app,'Pages')||0};
}
async function docxPages(d,read){
  const body=el('div'),css=el('div');
  await docx.renderAsync(d.buf.slice(0),body,css,{ignoreWidth:read,ignoreHeight:read,breakPages:true,ignoreLastRenderedPageBreak:false,renderHeaders:!read,renderFooters:!read,renderChanges:changes&&!d.plain,renderAltChunks:false,useBase64URL:true});
  body.querySelectorAll('script,iframe,object,embed').forEach(e=>e.remove());
  body.querySelectorAll('a[href]').forEach(a=>{const h=a.getAttribute('href');if(/^(https?|mailto):/i.test(h)){a.target='_blank';a.rel='noopener'}else if(h[0]!=='#')a.removeAttribute('href')});
  leading(body,css);
  if(!read)d.css=[...css.childNodes];
  const s=[...body.querySelectorAll('section.docx')];if(!s.length)throw Error('no pages');return s;
}
async function spaced(zip,buf){
  let n=0;for(const f of Object.keys(zip.files).filter(f=>/^word\/(document\d*|styles|numbering|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(f))){
    const x=await zip.file(f).async('string'),y=x.replace(/<w:spacing\b[^>]*>/g,t=>/\sw:line=/.test(t)&&!/\sw:lineRule=/.test(t)?t.replace('<w:spacing','<w:spacing w:lineRule="auto"'):t);if(x!==y){zip.file(f,y);n++}}
  return n?zip.generateAsync({type:'arraybuffer',compression:'STORE'}):buf;
}
function leading(body,css){
  const K=/[\uAC00-\uD7A3\u3040-\u30FF\u4E00-\u9FFF]/.test(body.textContent)?1.3:1.17,fix=v=>{v=v.trim();if(/^\d*\.?\d+$/.test(v))return +(v*K).toFixed(3)+'';const m=/^calc\(\s*100%\s*\+\s*([\d.]+)(pt|px)\s*\)$/.exec(v);return m?`max(${K}em, ${m[1]}${m[2]})`:v};
  for(const t of css.querySelectorAll('style'))t.textContent=t.textContent.replace(/(line-height\s*:)([^;}]+)/g,(_,a,v)=>a+' '+fix(v));
  for(const e of body.querySelectorAll('[style*="line-height"]')){const v=e.style.lineHeight;if(v)e.style.lineHeight=fix(v)}
  // 그림만 든 문단과 사이를 띄우는 1pt 문단: docx-preview는 문단에 글자 크기를 주지 않아 빈 줄 하나만큼 벌어진다
  for(const p of body.querySelectorAll('p.docx_tiny,p.docx_break,p[style*="line-height: 1pt"]')){p.style.fontSize='1pt';p.style.minHeight='0';if(!p.textContent.trim())p.style.lineHeight='1pt'}
  // 줄 간격이 고정 값이라 큰 글자가 들어가지 못하는 문단은 글자에 맞춰 넓힌다
  const box=el('div'),wide=[];box.style.cssText='position:absolute;visibility:hidden;left:-99999px;top:0;contain:strict;width:800px;height:10px';box.append(css,body);document.body.append(box);
  try{for(const p of body.querySelectorAll('p')){const h=parseFloat(getComputedStyle(p).lineHeight);if(!h)continue;let f=0;for(const x of p.querySelectorAll('span'))if(x.firstChild?.nodeType===3&&x.textContent.trim())f=Math.max(f,parseFloat(getComputedStyle(x).fontSize));if(f&&h<f*1.08)wide.push(p);else if(f&&/^[\d.]+pt$/.test(p.style.lineHeight))p.style.fontSize=f+'px'} // 고정 줄 높이에서 문단과 글자의 크기가 다르면 줄이 그만큼 벌어진다
    for(const p of wide)p.style.lineHeight=K}finally{box.remove();css.remove();body.remove()}
}
async function docxPrint(d){
  const u=(v,k)=>{const n=parseFloat(v);return n?n*(/px$/.test(v)?1:PX):k};
  d.pages=(await docxPages(d,false)).map(node=>({node,w:u(node.style.width,794),h:u(node.style.minHeight||node.style.height,1123)}));
}
function counters(){
  const init={},re=/^(docx-num-\d+-)(\d+)$/;pages.hidden=false;
  for(const m of getComputedStyle(pages).counterReset.matchAll(/([\w-]+) (-?\d+)/g))init[m[1]]=+m[2];
  const now={...init};
  for(const p of P){
    p.counters=Object.entries(now).map(x=>x.join(' ')).join(' ');
    for(const e of p.node.querySelectorAll('p[class*="docx-num-"]'))for(const c of e.classList){const m=re.exec(c);if(m&&c in now){now[c]++;const s=m[1]+(+m[2]+1);if(s in now)now[s]=init[s]}}
  }
}
$('chg').addEventListener('click',async()=>{
  if(D?.kind!=='docx')return;const id=job,d=D,n=here(),r=mode==='read';changes=!changes;$('chg').setAttribute('aria-pressed',changes);
  try{await docxPrint(d);if(id!==job)return;P=d.pages.map((p,i)=>({...p,n:i+1}));$('of').textContent='/ '+P.length;$('css').replaceChildren(...d.css);counters();full=null;text.replaceChildren();
    if(r)await ensure();else layout();show();toPage(n);if($('q').value)search(false)}catch(e){console.error(e);say("The changes could not be shown.",'brief')}
});
let pwCb=null,pwTask=null;
function askPw(cb,wrong,t){pwCb=cb;pwTask=t;$('pwmsg').textContent=wrong?"Wrong password. Try again.":"This document is password-protected. The password is used only on this device.";$('pw').value='';$('pwd').showModal()}
$('pwf').addEventListener('submit',e=>{e.preventDefault();const c=pwCb;pwCb=null;$('pwd').close();c?.($('pw').value);$('pw').value=''});
$('pwx').addEventListener('click',()=>$('pwd').close());
$('pwd').addEventListener('close',()=>{if(pwCb){pwCb=null;pwTask.cancelled=true;pwTask.destroy()}});

/* ---------- 보기와 쪽 이동 ---------- */
function show(){const r=mode==='read';$('read').setAttribute('aria-pressed',r);$('page').setAttribute('aria-pressed',mode==='page');$('half').setAttribute('aria-pressed',mode==='half');$('rtl').hidden=mode!=='half'||isX();$('rtl').setAttribute('aria-pressed',right());pages.hidden=r;text.hidden=!r;corp=null;setZoom(zoom);paintMarks()}
const list=()=>mode==='read'?P:V,node=p=>mode==='read'?p.sec:p.box;
function here(){const A=list(),y=main.getBoundingClientRect().top+main.clientHeight*.35;let a=0,b=A.length-1;while(a<b){const m=a+b+1>>1;if(node(A[m]).getBoundingClientRect().top<=y)a=m;else b=m-1}return A[a].n}
function toPage(n){n=Math.min(P.length,Math.max(1,n|0||1));main.scrollTop+=node((list().find(v=>v.n===n)||list()[0])).getBoundingClientRect().top-main.getBoundingClientRect().top-8;if(isX())main.scrollLeft=0;place()}
$('tab').addEventListener('change',e=>{if(isE()){const x=D.book.toc[e.target.value];jump(x.n,x.id)}else toPage(+e.target.value)});
function jump(n,id){const b=node(list().find(v=>v.n===n)),t=id&&[...b.querySelectorAll('[data-id]')].find(e=>e.dataset.id===id);if(t){main.scrollTop+=t.getBoundingClientRect().top-main.getBoundingClientRect().top-12;place()}else toPage(n)}
main.addEventListener('click',e=>{const a=e.target.closest('a[data-go]');if(!a||marking)return;e.preventDefault();const [n,...i]=a.dataset.go.split('|');jump(+n,i.join('|'))});
function place(){if(isX())$('tab').value=here();if(isE()){const n=here(),T=D.book.toc;let k=T.findLastIndex(x=>x.n<=n);if(k>=0&&T[k].n===n){const y=main.getBoundingClientRect().top+main.clientHeight*.35,b=node(list().find(v=>v.n===n));while(k>0&&T[k-1].n===n&&T[k].id){const t=b.querySelector(`[data-id="${CSS.escape(T[k].id)}"]`);if(t&&t.getBoundingClientRect().top<=y)break;k--}}$('tab').value=Math.max(0,k)}if(loaded()&&document.activeElement!==$('pg'))$('pg').value=here()}
let sf;main.addEventListener('scroll',()=>{sf??=requestAnimationFrame(()=>{sf=null;place();if(mode==='read'&&D?.rich&&!D.rich.run)richer()})},{passive:true});
async function setMode(m,to){
  if(m===mode||!loaded())return;
  const n=here(),id=job;
  if(m==='read'){try{await ensure()}catch{return}if(id!==job)return;if(isPdf()&&!hasText())return say("This document has no text (it may be a scan). Only Original and Half page views are available.",'brief');fillText();
    if(isPdf()){const w=setTimeout(()=>{if(id===job)say("Looking for tables and headings…",true)},400);await Promise.race([enrich(to||n),new Promise(r=>setTimeout(r,5000))]);clearTimeout(w);if(id!==job)return;if($('msg').textContent==="Looking for tables and headings…")say('')}}
  mode=m;fit=true;if(m!=='read')layout();show();toPage(n);if($('q').value)search(false);pump();if(m==='read')richer();
}

/* ---------- 검색: 띄어쓰기와 대소문자를 무시한다 ---------- */
const low=c=>{const l=c.toLowerCase();return l.length===c.length?l:c};
function squeeze(strs){let s='';const m=[];strs.forEach((t,k)=>{for(let i=0;i<t.length;i++)if(!/\s/.test(t[i])){s+=low(t[i]);m.push(k,i)}});return{s,m}}
const viewOf=h=>V.find(v=>v.n===h.n&&(v.k===null||v.k===h.k));
function rangeOf(h){
  if(h.r)return h.r;
  const g=k=>viewOf(h)?.tl?.textDivs[k]?.firstChild,a=g(h.a[0]),b=g(h.b[0]);if(!a||!b)return null;
  try{const r=new Range();r.setStart(a,h.a[1]);r.setEnd(b,h.b[1]+1);return r}catch{return null}
}
function paint(){
  if(!window.Highlight||!CSS.highlights)return;const all=[];let c=null;
  hits.forEach((h,i)=>{const r=rangeOf(h);if(!r)return;if(i===cur)c=r;else all.push(r)});
  for(const [k,l,w] of [['hit',all,1],['cur',c?[c]:[],3]]){const x=new Highlight(...l);x.priority=w;CSS.highlights.set(k,x)}
}
function reveal(){
  const r=target&&rangeOf(target);if(!r)return;target=null;
  const q=r.getBoundingClientRect(),m=main.getBoundingClientRect();main.scrollTop+=q.top-m.top-main.clientHeight/2;
  if(q.left<m.left||q.right>m.right)main.scrollLeft+=q.left-m.left-40;
}
function go(n){
  if(!hits.length)return;cur=(n+hits.length)%hits.length;$('hits').textContent=`${cur+1}/${hits.length}`;target=hits[cur];paint();
  if(rangeOf(target))reveal();else{const v=viewOf(target);if(v){main.scrollTop+=v.box.getBoundingClientRect().top-main.getBoundingClientRect().top-8;place()}else toPage(target.n)}
}
let sj=0;
async function search(jump=true){
  const me=++sj,id=job,q=squeeze([$('q').value]).s;hits=[];cur=0;target=null;
  if(q){
    try{await ensure()}catch{return}if(me!==sj||id!==job)return;
    const find=(o,mk)=>{for(let i=o.s.indexOf(q);i>=0;i=o.s.indexOf(q,i+q.length)){const e=i+q.length-1;hits.push(mk([o.m[i*2],o.m[i*2+1]],[o.m[e*2],o.m[e*2+1]]))}};
    if(mode==='read'||!isPdf()){
      const scan=(root,n,box)=>{for(const p of LEAF(root)){
        const ns=textNodes(p);
        find(squeeze(ns.map(x=>x.data)),(a,b)=>{const r=new Range();r.setStart(ns[a[0]],a[1]);r.setEnd(ns[b[0]],b[1]+1);return{n,r,box}});
      }};
      if(mode==='read')for(const s of text.children)scan(s,+s.dataset.n);
      else{for(const v of V)scan(v.box,v.n,v.k===null?null:v.box);
        // 반쪽보기: 같은 쪽이 두 번 실려 있으므로 실제로 보이는 쪽의 결과만 남긴다
        hits=hits.filter(h=>{if(!h.box)return true;const q=h.r.getBoundingClientRect(),b=h.box.getBoundingClientRect(),x=q.left+q.width/2;return x>=b.left&&x<b.right})}
    }
    else for(const p of P){await content(p);const its=p.its;p.ix??=squeeze(its.map(i=>i.str));if(me!==sj||id!==job)return;find(p.ix,(a,b)=>{const t=its[a[0]].transform;return{n:p.n,a,b,k:p.vp.convertToViewportPoint(t[4],t[5])[0]<p.vp.width/2?0:1}})}
  }
  $('hits').textContent=q?(hits.length?`1/${hits.length}`:"missing"):'';
  if(hits.length&&jump){const n=here(),k=hits.findIndex(h=>h.n>=n);go(Math.max(0,k))}else paint();
}

/* ---------- 문서정보 ---------- */
const f0=n=>n.toLocaleString('en');
const facts=rows=>$('stats').replaceChildren(...rows.flatMap(([a,b])=>{const t=el('dt'),e=el('dd');t.textContent=a;e.textContent=b;return[t,e]}));
$('info').addEventListener('click',async()=>{
  const M=isI()||isV();$('dlg').classList.toggle('media',M);
  if(M){$('dname').textContent=$('name').textContent;$('dnote').textContent=isI()?"Pictures have no text, so there is no character count.":'';facts(D.info);$('dlg').showModal();return}
  try{await ensure()}catch(e){if(e.message!=='stale')say("The document info could not be worked out.",'brief');return}
  const o={all:0,solid:0,notes:0,words:0,paras:0,lines:0},pdf=isPdf(),m=D.meta,mm=x=>Math.round(x/96*25.4);
  for(const [t,note] of strings()){
    const n=[...t.replace(/\n/g,'')].length;o.all+=n;o.solid+=[...t.replace(/\s/g,'')].length;o.words+=t.trim().split(/\s+/).length;o.paras++;if(note)o.notes+=n;
    t.split('\n').forEach((l,i)=>{let w=i?0:1;for(const x of l)w+=/[a-z0-9]/.test(x)?.5:1;o.lines+=Math.max(1,Math.ceil(w/20))});
  }
  const ok=o.all>0,MS="\"With line breaks\" is an estimate: each paragraph is indented by one square, the rest of the last line is left empty, and digits and small English letters go two to a square.";
  const S=D.kind==='pptx'&&D.deck,B=isX()&&D.book,sum=k=>B.sheets.reduce((a,s)=>a+(s[k].size??s[k]),0);
  $('dname').textContent=$('name').textContent;$('sheets').textContent=ok?f0(Math.ceil(o.all/200)):'–';
  $('dnote').textContent=!ok?"This document has no text (it may be a scan), so characters cannot be counted.":B?"Counts the cells of all visible sheets, including hidden rows and columns. The screen shows results saved in the file and does not recalculate. "+(B.blank?`Formulas without a saved result, left blank: ${f0(B.blank)}. They may have a value; check in Excel. `:'')+(B.raw?`Formulas with no saved result, shown as formulas: ${f0(B.raw)}. `:''):S?"Includes titles, text, tables, chart values and speaker notes. Leaves out bullets, dates, footers, slide numbers and text in the background. "+MS:isE()?"Counts all of the text. E-books have no fixed pages because they change with the screen size. "+MS:pdf?"Includes page numbers, headers, footers, tables and footnotes. PDFs have no paragraph information, so spaces, words and paragraphs are estimates. "+MS:"Includes tables, text boxes and footnotes. Leaves out automatic numbers, headers and footers. The page count follows the page breaks saved in the file. "+MS;
  const rows=[...(B?[["Sheets",f0(P.length)+""+(B.hidden?` (plus ${B.hidden} hidden)`:'')],["Cells with content",f0(sum('filled'))+""],["Formulas",f0(B.formulas)+""],...(sum('hr')+sum('hc')?[["Hidden rows / columns",f0(sum('hr'))+' / '+f0(sum('hc'))]]:[])]:S?[["Slides",f0(P.length)+""+(S.hidden?` (${S.hidden} hidden in the show)`:'')]]:isE()?[...(D.web?[["Format",{MD:'Markdown',TXT:'TXT'}[D.web]||'HTML']]:[]),["Contents entries",f0(D.book.toc.length)+""]]:[["Pages",f0(P.length)+""]]),...(m.pages&&m.pages!==P.length?[["Pages (saved by Word)",f0(m.pages)+""]]:[]),...(ok?[["Characters (with spaces)",f0(o.all)+""],["Characters (without spaces)",f0(o.solid)+""],...(o.notes?[[S?"Of these, speaker notes":"Of these, notes",f0(o.notes)+""]]:[]),...(B?[]:[["Korean manuscript sheets (with line breaks)",f0(Math.ceil(o.lines/10))+""]]),["Words",f0(o.words)+""],...(B?[]:[["Paragraphs",f0(o.paras)+""]])]:[]),...(pdf||B?[]:[["Tables / pictures",f0(text.querySelectorAll('table').length)+' / '+f0(text.querySelectorAll('img').length)+""]]),...(B||isE()?[]:[[S?"Slide size":"Paper (page 1)",`${mm(P[0].w)} × ${mm(P[0].h)} mm`]]),...(m.title?[["Title",String(m.title)]]:[]),...(m.author?[["Author",String(m.author)]]:[]),...(m.publisher?[["Publisher",m.publisher]]:[]),...(m.date?[[isE()?"Published":"Created",m.date]]:[])];
  $('stats').replaceChildren(...rows.flatMap(([a,b])=>{const t=el('dt'),e=el('dd');t.textContent=a;e.textContent=b;return[t,e]}));
  $('dlg').showModal();
});
$('dclose').addEventListener('click',()=>$('dlg').close());
$('dlg').addEventListener('click',e=>{if(e.target===$('dlg'))$('dlg').close()});

/* ---------- 메뉴 ---------- */
$('file').addEventListener('change',e=>{const l=[...e.target.files];e.target.value='';open(l)});
$('read').addEventListener('click',()=>setMode('read'));$('page').addEventListener('click',()=>setMode('page'));$('half').addEventListener('click',()=>setMode('half'));
$('rtl').addEventListener('click',async()=>{const k=D?.key;if(!k||mode!=='half')return;const n=here(),on=!right();store.set('rtl',JSON.stringify([...rights().filter(x=>x!==k),...(on?[k]:[])].slice(-200)));layout();show();toPage(n);pump();if($('q').value)search(false)});
const mid=()=>{const r=main.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]};
const step=k=>{const [x,y]=mid();zoomAt(zoom*k,anchor(x,y),x,y)};
$('in').addEventListener('click',()=>step(1.15));$('out').addEventListener('click',()=>step(1/1.15));
$('pct').addEventListener('click',()=>{const n=here();fit=true;setZoom(1);toPage(n)});
$('pg').addEventListener('change',e=>{toPage(+e.target.value);e.target.blur();place()});
$('pg').addEventListener('keydown',e=>{if(e.key==='Enter'){toPage(+e.target.value);e.target.blur()}});
$('find').addEventListener('click',()=>{const o=$('fbar').hidden;$('fbar').hidden=!o;$('find').setAttribute('aria-pressed',o);if(o)$('q').focus();else{$('q').value='';search(false)}});
let st;const seek=e=>{clearTimeout(st);st=setTimeout(search,e.isComposing?450:200)};$('q').addEventListener('input',seek);$('q').addEventListener('compositionend',seek);
$('next').addEventListener('click',()=>go(cur+1));one('q',()=>go(cur+1));
$('prev').addEventListener('click',()=>go(cur-1));
$('copy').addEventListener('click',async()=>{
  try{await ensure()}catch{return}if(!hasText())return say("This document has no text to copy (it may be a scan).",'brief');
  try{await navigator.clipboard.writeText(isPdf()?P.map(p=>p.paras.join('\n')).join('\n\n'):isX()?Xls.tsv(D.book):LEAF(text).map(p=>p.textContent).join('\n'));say("The text was copied.",'brief')}catch{say("Copying was blocked. Press once more, or select the text and copy it.",'brief')}
});

/* ---------- 전체화면: 두 번 터치하면 메뉴 복귀 ---------- */
const root=host.document.documentElement,isFull=()=>document.body.classList.contains('full');
let tap=null,down=null,since=0;
const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function setFull(on){
  if(on===isFull())return;
  const keep=loaded()&&!isV()?posNow():null;document.body.classList.toggle('full',on);tap=null;since=performance.now();fill='';if(!on)$('fillb').hidden=true;
  if(loaded()&&fit){refit();if(keep&&!fillable())goPos(keep)}if(on)fillBar();
  if(on){say("Double-tap to bring the menu back.",'brief');if(!installed)try{root.requestFullscreen?.({navigationUI:'hide'})?.catch(()=>{})}catch{}}
  else{say('');if(host.document.fullscreenElement)host.document.exitFullscreen().catch(()=>{})}
}
function refit(){setZoom(1);if(fillable()){main.scrollLeft=(main.scrollWidth-main.clientWidth)/2;main.scrollTop=(main.scrollHeight-main.clientHeight)/2}}
let ft;function fillBar(){clearTimeout(ft);if(!fillable())return void($('fillb').hidden=true);$('fillb').textContent=covered?"Show whole picture":"Fill screen";$('fillb').hidden=false;ft=setTimeout(()=>$('fillb').hidden=true,3500)}
$('fillb').addEventListener('click',()=>{fill=covered?'contain':'cover';fit=true;refit();fillBar()});
$('full').addEventListener('click',()=>setFull(true));
main.addEventListener('pointerdown',e=>{if(!e.isPrimary)tap=null;down=e.isPrimary?{x:e.clientX,y:e.clientY,t:e.timeStamp}:null});
main.addEventListener('pointercancel',()=>{down=tap=null});
main.addEventListener('pointerup',e=>{
  if(!isFull()||!down)return;
  const near=(a,d)=>Math.hypot(e.clientX-a.x,e.clientY-a.y)<d;
  if(!near(down,12)||e.timeStamp-down.t>300){tap=null;return}
  if(tap&&e.timeStamp-tap.t<400&&near(tap,48)){e.preventDefault();getSelection()?.removeAllRanges();setFull(false)}
  else{tap={x:e.clientX,y:e.clientY,t:e.timeStamp};fillBar()}
});
host.document.addEventListener('fullscreenchange',()=>{if(!host.document.fullscreenElement&&performance.now()-since>1000)setFull(false)});

/* ---------- 두 손가락 확대·축소 ---------- */
let pinch=null,bubT;
function anchor(x,y){
  let p=document.elementFromPoint(x,y)?.closest('.fl p,.pg,#text p');
  if(!p){let best=1e9;for(const q of mode==='read'?text.querySelectorAll('p'):pages.children){const r=q.getBoundingClientRect(),d=Math.max(r.top-y,y-r.bottom,0);if(d<best){best=d;p=q}else if(r.top>y+best)break}}
  if(!p)return null;const r=p.getBoundingClientRect();return{p,fx:(x-r.left)/(r.width||1),fy:(y-r.top)/(r.height||1)};
}
function zoomAt(z,a,x,y){fit=false;setZoom(z);if(a){const r=a.p.getBoundingClientRect();main.scrollTop+=r.top+a.fy*r.height-y;main.scrollLeft+=r.left+a.fx*r.width-x}}
function bubble(z){$('bub').textContent=Math.round(clamp(z)*100)+'%';$('bub').hidden=false;clearTimeout(bubT);bubT=setTimeout(()=>$('bub').hidden=true,700)}
const two=e=>{const [a,b]=e.touches;return{d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1,x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2}};
main.addEventListener('touchstart',e=>{if(!loaded()||e.touches.length!==2)return;e.preventDefault();const t=two(e);pinch={...t,z0:zoom,z:zoom,a:anchor(t.x,t.y),cost:0,raf:0}},{passive:false});
main.addEventListener('touchmove',e=>{
  if(!pinch||e.touches.length<2)return;e.preventDefault();
  const t=two(e),g=pinch;g.z=g.z0*t.d/g.d;g.x=t.x;g.y=t.y;bubble(g.z);
  // 긴 문서는 다시 배치하는 데 오래 걸리므로 손을 뗄 때 한 번만 적용한다
  if(!g.raf&&g.cost<50)g.raf=requestAnimationFrame(()=>{g.raf=0;const s=performance.now();zoomAt(g.z,g.a,g.x,g.y);g.cost=performance.now()-s});
},{passive:false});
const endPinch=e=>{if(!pinch||e.touches.length>1)return;const g=pinch;pinch=null;cancelAnimationFrame(g.raf);if(Math.abs(g.z/g.z0-1)>.02)zoomAt(g.z,g.a,g.x,g.y)};
main.addEventListener('touchend',endPinch);main.addEventListener('touchcancel',endPinch);
main.addEventListener('gesturestart',e=>e.preventDefault());
main.addEventListener('wheel',e=>{if(!e.ctrlKey||!loaded())return;e.preventDefault();const z=zoom*Math.exp(-Math.max(-50,Math.min(50,e.deltaY))/200);zoomAt(z,anchor(e.clientX,e.clientY),e.clientX,e.clientY);bubble(z)},{passive:false});

main.addEventListener('click',e=>{const a=e.target.closest('.docx a[href^="#"]');if(!a)return;e.preventDefault();const i=decodeURIComponent(a.getAttribute('href').slice(1));if(i)(mode==='read'?text:pages).querySelector('#'+CSS.escape(i))?.scrollIntoView()});

/* ---------- 주목: 형광펜 ----------
   표시는 {쪽, 공백을 뺀 글자, 앞뒤 문맥}으로 저장한다. 보기를 바꾸거나 문서를 다시 열면 그 글자를 찾아 칠하므로
   읽기·원본·반쪽보기에서 같은 곳이 칠해진다. 글자가 없는 스캔 쪽은 쪽 안의 네모 영역으로 저장한다. */
let marks=[],mkey='',hist=[],corp=null,marking=false,drag=null,picked=null,going=null,saveOk=true,mraw='[]';
async function digest(b){
  try{return[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].slice(0,16).map(x=>x.toString(16).padStart(2,'0')).join('')}
  catch{let x=2166136261;for(let i=0;i<b.length;i++)x=Math.imul(x^b[i],16777619);return(x>>>0).toString(16)+'-'+b.length}
}
function loadMarks(k){mkey='mark:'+k;hist=[];corp=null;picked=null;going=null;$('mpop').hidden=true;mraw=store.get(mkey)||'[]';try{const v=JSON.parse(mraw);marks=Array.isArray(v)?v:[]}catch{marks=[]}count();if(marks.length)setTimeout(()=>say(`Highlights loaded: ${marks.length}.`,'brief'),50)}
function save(){
  try{if(marks.length)localStorage.setItem(mkey,JSON.stringify(marks));else localStorage.removeItem(mkey);saveOk=true;mraw=marks.length?JSON.stringify(marks):'[]'}
  catch{if(saveOk)say("This browser cannot save highlights. They are lost when you close the document, so copy the list.");saveOk=false}
  count();paintMarks();dispatchEvent(new Event('moasave'));
}
// 다른 창에서 이 문서의 표시를 바꾸었으면 그것을 먼저 받는다. 되돌리기로 그 창의 표시를 지우지 않도록 이 창의 되돌리기 기록은 비운다
function pullMarks(){if(!D||!mkey||!saveOk)return false;const r=store.get(mkey)||'[]';if(r===mraw)return false;let v;try{v=JSON.parse(r)}catch{return false}if(!Array.isArray(v))return false;mraw=r;marks=v;hist=[];if(picked&&!marks.some(m=>m.id===picked))$('mpop').hidden=true;return true}
addEventListener('storage',e=>{if((e.key===mkey||e.key===null)&&pullMarks()){count();paintMarks();if($('mdlg').open)listMarks();dispatchEvent(new Event('moasave'))}});
function change(f){pullMarks();hist.push(JSON.stringify(marks));if(hist.length>50)hist.shift();f();save()}
function count(){$('mnow').hidden=!isV();$('mn').textContent=marks.length?`Highlights: ${marks.length}`:isV()?"Scenes to see again":"Swipe to mark";for(const i of['mprev','mnext','mlist'])$(i).disabled=!marks.length;$('mundo').disabled=!hist.length}

function build(list){
  const c={s:'',units:[],by:new Map()};
  for(const [p,n] of list){
    const nodes=textNodes(p);
    const strs=nodes.map(x=>x.data),z=squeeze(strs);if(!z.s)continue;const u={at:c.s.length,n,strs,nodes,m:z.m};c.units.push(u);c.by.set(p,u);c.s+=z.s;
  }
  return c;
}
const flat=()=>mode!=='read'&&(isPdf()||isI());
function corpora(){ // 반쪽보기에서는 같은 쪽이 두 벌이므로 묶음도 두 벌
  if(corp)return corp;const body=(root,n)=>LEAF(root).filter(p=>!p.closest('header,footer')).map(p=>[p,n]);
  if(mode==='read')return corp=[build([...text.children].flatMap(x=>body(x,+x.dataset.n)))];
  return corp=(mode==='half'?[1,0]:[1]).map(no=>build(V.filter(v=>v.k!==no).flatMap(v=>body(v.box,v.n))));
}
function pageCorpus(n){const p=P[n-1];if(!p?.its)return null;const strs=p.its.map(i=>i.str);p.ix??=squeeze(strs);return p.mc??={s:p.ix.s,units:[{at:0,n,strs,m:p.ix.m}]}}
function spot(c,i){let a=0,b=c.units.length-1;while(a<b){const m=a+b+1>>1;if(c.units[m].at<=i)a=m;else b=m-1}const u=c.units[a],k=(i-u.at)*2;return{u,k:u.m[k],o:u.m[k+1]}}
function find1(c,s,m){
  let best=-1,top=-1e9,k=0;
  for(let i=c.s.indexOf(s);i>=0&&k++<3000;i=c.s.indexOf(s,i+1)){
    let v=-6*Math.abs(spot(c,i).u.n-m.n),a=0,b=0;while(a<m.pre.length&&c.s[i-1-a]===m.pre[m.pre.length-1-a])a++;while(b<m.post.length&&c.s[i+s.length+b]===m.post[b])b++;
    v+=a+b;if(v>top){top=v;best=i}
  }
  return best;
}
function locate(c,m){
  if(!m.q)return null;const i=find1(c,m.q,m);if(i>=0)return[i,i+m.q.length];
  {const B=/[\ue000-\uf8ff「」『』]/,w=m.q.replace(/[\ue000-\uf8ff「」『』]/g,'');if(w.length>1&&(w!==m.q||B.test(c.s))){if(!c.z){let s='';const x=[];for(let j=0;j<c.s.length;j++)if(!B.test(c.s[j])){s+=c.s[j];x.push(j)}c.z={s,x}}let b=-1,d=1e9;for(let j=c.z.s.indexOf(w),k=0;j>=0&&k++<3000;j=c.z.s.indexOf(w,j+1)){const e=Math.abs(spot(c,c.z.x[j]).u.n-m.n);if(e<d){d=e;b=j}}if(b>=0)return[c.z.x[b],c.z.x[b+w.length-1]+1]}}
  if(m.q.length<16)return null; // 쪽 사이에 각주가 끼는 등 글자가 이어지지 않으면 양 끝을 따로 찾는다
  const w=Math.min(24,m.q.length>>1),a=find1(c,m.q.slice(0,w),{...m,post:''}),b=find1(c,m.q.slice(-w),{...m,pre:''});
  return a>=0&&b>a&&b+w-a<m.q.length*1.5+600?[a,b+w]:null;
}
function toRange(c,i,j,v){
  const a=spot(c,i),b=spot(c,j-1),x=v?v.tl?.textDivs[a.k]?.firstChild:a.u.nodes[a.k],y=v?v.tl?.textDivs[b.k]?.firstChild:b.u.nodes[b.k];if(!x||!y)return null;
  try{const r=new Range();r.setStart(x,a.o);r.setEnd(y,b.o+1);return r}catch{return null}
}
function ranges(m){
  if(!m.q)return[];
  if(flat()){const c=V.some(v=>v.n===m.n&&v.tl)&&pageCorpus(m.n),l=c&&locate(c,m);return l?V.filter(v=>v.n===m.n&&v.tl).map(v=>toRange(c,...l,v)).filter(Boolean):[]}
  return corpora().map(c=>{const l=locate(c,m);return l&&toRange(c,...l)}).filter(Boolean);
}
function put(name,list,w){if(!window.Highlight||!CSS.highlights)return;const x=new Highlight(...list);x.priority=w;CSS.highlights.set(name,x)}
function paintMarks(){
  if(!D)return;put('mark',marks.flatMap(ranges),0);put('memo',marks.filter(m=>m.memo).flatMap(ranges),1);
  document.querySelectorAll('.rm').forEach(e=>e.remove());
  if(flat())for(const m of marks)if(m.rect)for(const v of V)if(v.n===m.n&&v.inner){const e=area(seen(m));e.classList.toggle('memo',!!m.memo);v.inner.append(e)}
}
function area([x,y,w,h]){const e=el('div','rm');e.style.cssText=`left:${x*100}%;top:${y*100}%;width:${w*100}%;height:${h*100}%`;return e}

function pick(x,y){
  let n,o;if(document.caretPositionFromPoint){const c=document.caretPositionFromPoint(x,y);n=c?.offsetNode;o=c?.offset}else{const c=document.caretRangeFromPoint?.(x,y);n=c?.startContainer;o=c?.startOffset}
  return n?.nodeType===3?index(n,o):null;
}
function index(n,o){
  const e=n.parentElement;let c,u,k;
  if(flat()){const b=e.closest('.pg'),v=b&&V[b.dataset.i];k=v?.tl?.textDivs.indexOf(e)??-1;if(k<0)return null;c=pageCorpus(v.n);u=c?.units[0]}
  else{const p=e.closest(LP);c=corpora().find(c=>c.by.has(p));u=c?.by.get(p);k=u?u.nodes.indexOf(n):-1}
  if(!u||k<0)return null;
  let a=0,b=u.m.length/2;while(a<b){const m=a+b>>1;if(u.m[m*2]<k||u.m[m*2]===k&&u.m[m*2+1]<o)a=m+1;else b=m}
  return{c,i:u.at+a};
}
const joined=(c,i)=>{const a=spot(c,i-1),b=spot(c,i);return a.u===b.u&&(a.k===b.k?b.o===a.o+1:!flat()&&b.k===a.k+1&&b.o===0&&a.o===a.u.strs[a.k].length-1)};
function words(c,i,j){while(i>0&&joined(c,i))i--;while(j<c.s.length&&joined(c,j))j++;return[i,j]} // 손가락은 부정확하므로 어절 단위로 맞춘다
function raw(c,i,j){let t='';for(let k=i;k<j;k++){const a=spot(c,k);if(k>i&&!joined(c,k))t+=' ';t+=a.u.strs[a.k][a.o]}return t}
function add(c,i,j){
  if(j<=i)return;
  const memo=[];change(()=>{
    // 겹치거나 맞닿은 표시는 하나로 합친다
    marks=marks.filter(m=>{if(!m.q||flat()&&m.n!==c.units[0].n)return true;const l=locate(c,m);if(!l||l[1]<i||l[0]>j)return true;i=Math.min(i,l[0]);j=Math.max(j,l[1]);if(m.memo)memo.push(m.memo);return false});
    marks.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),n:spot(c,i).u.n,q:c.s.slice(i,j),pre:c.s.slice(Math.max(0,i-24),i),post:c.s.slice(j,j+24),t:raw(c,i,j),...(memo.length?{memo:memo.join('\n')}:{})});
  });
}
function setMarking(on){if(on)setPicking(false);marking=on;document.body.classList.toggle('marking',on);$('mark').setAttribute('aria-pressed',on);$('mbar').hidden=!on;$('mpop').hidden=true;drag=null;put('draw',[],2);count();if(on&&!saveOk)save()}
let sel=null;
$('mnow').addEventListener('click',()=>{const v=D.media,t=Math.floor(v.currentTime*10)/10;if(marks.some(m=>Math.abs(m.time-t)<.5))return say("This scene is already marked.",'brief');change(()=>marks.push({id:Date.now().toString(36),n:1,time:t,t:clock(t)}))});
$('mark').addEventListener('pointerdown',()=>{const x=getSelection();sel=x&&!x.isCollapsed&&main.contains(x.anchorNode)?x.getRangeAt(0).cloneRange():null});
$('mark').addEventListener('click',()=>{
  if(sel){ // 글자를 길게 눌러 선택해 둔 상태면 바로 칠한다
    const e=(n,o)=>n.nodeType===3?index(n,o):null,a=e(sel.startContainer,sel.startOffset),b=e(sel.endContainer,sel.endOffset);sel=null;
    if(a&&b&&a.c===b.c&&b.i>a.i){getSelection().removeAllRanges();add(a.c,a.i,b.i);say("Highlighted.",'brief');return}
  }
  setMarking(!marking);
});
main.addEventListener('pointerdown',e=>{
  drag=null;if(!marking||isV()||!e.isPrimary||e.button)return;$('mpop').hidden=true;
  drag={x:e.clientX,y:e.clientY,on:false};
  const b=flat()&&e.target.closest?.('.pg'),v=b&&V[b.dataset.i];
  if(v?.inner&&!P[v.n-1].its?.some(i=>i.str.trim())){drag.v=v;return}
  drag.a=pick(e.clientX,e.clientY);
});
main.addEventListener('pointermove',e=>{
  const g=drag;if(!g||!e.isPrimary||pinch)return;if(!g.on&&Math.abs(e.clientX-g.x)<8)return;g.on=true;
  if(g.v){const b=g.v.inner.getBoundingClientRect(),lim=(v,a,z)=>Math.min(z,Math.max(a,v)),p=g.v.box.getBoundingClientRect(),X=[g.x,lim(e.clientX,p.left,p.right)].sort((a,b)=>a-b),Y=[g.y,lim(e.clientY,p.top,p.bottom)].sort((a,b)=>a-b),m=b.height*.011;
    g.rect=[(X[0]-b.left)/b.width,(Y[0]-m-b.top)/b.height,(X[1]-X[0])/b.width,(Y[1]-Y[0]+2*m)/b.height];g.el?.remove();g.v.inner.append(g.el=area(g.rect));return}
  const p=pick(e.clientX,e.clientY);if(!p)return;g.a??=p;if(p.c!==g.a.c)return;
  const [i,j]=[g.a.i,p.i].sort((a,b)=>a-b);if(i===j){return}g.r=words(g.a.c,i,j);
  put('draw',flat()?V.filter(v=>v.n===g.a.c.units[0].n&&v.tl).map(v=>toRange(g.a.c,...g.r,v)).filter(Boolean):[toRange(g.a.c,...g.r)].filter(Boolean),2);
});
const quit=()=>{drag?.el?.remove();drag=null;put('draw',[],2)};
main.addEventListener('pointercancel',quit);
main.addEventListener('touchmove',e=>{if(marking&&drag&&e.touches.length===1&&e.cancelable&&(drag.on||Math.abs(e.touches[0].clientX-drag.x)>Math.abs(e.touches[0].clientY-drag.y)))e.preventDefault()},{passive:false});
main.addEventListener('pointerup',e=>{
  const g=drag;if(!g||!e.isPrimary)return;quit();
  if(g.on){if(g.rect)change(()=>marks.push({id:Date.now().toString(36),n:g.v.n,rect:spin(g.rect,(360-rotOf(g.v.n))%360).map(x=>+x.toFixed(4))}));else if(g.r)add(g.a.c,...g.r);return}
  if(isFull()||Math.hypot(e.clientX-g.x,e.clientY-g.y)>12)return;
  let m;if(g.v){const b=g.v.inner.getBoundingClientRect(),x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height;m=marks.findLast(m=>{if(!m.rect||m.n!==g.v.n)return false;const q=seen(m);return x>=q[0]&&x<=q[0]+q[2]&&y>=q[1]&&y<=q[1]+q[3]})}
  else m=marks.find(m=>ranges(m).some(r=>[...r.getClientRects()].some(q=>e.clientX>=q.left-2&&e.clientX<=q.right+2&&e.clientY>=q.top-2&&e.clientY<=q.bottom+2)));
  if(m){picked=m.id;$('mtxt').textContent=m.t||"Picture area";$('mpop').hidden=false;dispatchEvent(new Event('moapick'))}
});
main.addEventListener('click',e=>{if(marking&&e.target.closest('a')){e.preventDefault();e.stopPropagation()}},true);
main.addEventListener('contextmenu',e=>{if(marking)e.preventDefault()});
main.addEventListener('touchstart',e=>{if(e.touches.length>1)quit()},{passive:true});
$('mdel').addEventListener('click',()=>{$('mpop').hidden=true;change(()=>marks=marks.filter(m=>m.id!==picked))});
$('mclose').addEventListener('click',()=>$('mpop').hidden=true);
$('mundo').addEventListener('click',()=>{if(pullMarks()){count();paintMarks()}if(!hist.length)return;marks=JSON.parse(hist.pop());$('mpop').hidden=true;save();if($('mdlg').open)listMarks()});

const shownIn=r=>{const b=r.startContainer.parentElement.closest('.pg');if(!b||mode!=='half')return true;const q=r.getBoundingClientRect(),p=b.getBoundingClientRect(),x=q.left+Math.min(q.width,20)/2;return x>=p.left&&x<p.right};
async function order(){ // 문서 순서: 쪽, 그 안의 위치
  const key=new Map();for(const m of marks){let k=0;if(m.time!==undefined)k=m.time;else if(m.rect)k=seen(m)[1];else if(flat()){await content(P[m.n-1]);k=locate(pageCorpus(m.n),m)?.[0]??0}else k=locate(corpora()[0],m)?.[0]??0;key.set(m,k)}
  return[...marks].sort((a,b)=>a.n-b.n||key.get(a)-key.get(b));
}
function arrive(n){
  const m=going;if(!m||n!==undefined&&m.n!==n)return false;let q;
  if(m.rect){const e=V.filter(v=>v.n===m.n&&v.inner).flatMap(v=>[...v.inner.querySelectorAll('.rm')].map(e=>[e.getBoundingClientRect(),v.box.getBoundingClientRect(),e])).find(([a,b,e])=>Math.abs(parseFloat(e.style.top)-seen(m)[1]*100)<.02&&a.left+a.width/2>=b.left&&a.left+a.width/2<b.right);q=e?.[0]}
  else{const r=ranges(m).find(shownIn);if(r){q=r.getClientRects()[0];put('draw',[r],2);setTimeout(()=>{if(!drag)put('draw',[],2)},900)}}
  if(!q)return false;going=null;const b=main.getBoundingClientRect();main.scrollTop+=q.top-b.top-main.clientHeight*.35;if(q.left<b.left||q.left>b.right-40)main.scrollLeft+=q.left-b.left-40;place();return true;
}
async function visit(m){
  if(m.time!==undefined){last=m.id;D.media.currentTime=m.time;D.media.scrollIntoView({block:'nearest'});return}
  if(m.rect&&mode==='read')await setMode('page');
  going=m;last=m.id;if(arrive())return;
  if(!flat()){going=null;return say("The highlight was not found in this view. Check it in the Original view.",'brief')}
  let k=0;await content(P[m.n-1]);if(m.rect){const q=seen(m);k=q[0]+q[2]/2<.5?0:1}else{const c=pageCorpus(m.n),l=locate(c,m);if(l){const t=P[m.n-1].its[spot(c,l[0]).k].transform,vp=P[m.n-1].vp;k=vp.convertToViewportPoint(t[4],t[5])[0]<vp.width/2?0:1}}
  const v=V.find(v=>v.n===m.n&&(v.k===null||v.k===k));if(v)main.scrollTop+=v.box.getBoundingClientRect().top-main.getBoundingClientRect().top-8;arrive();
}
let last=null;
async function hop(d){const l=await order();if(!l.length)return;let i=l.findIndex(m=>m.id===last);i=i<0?(d>0?Math.max(0,l.findIndex(m=>m.n>=here())):l.length-1):(i+d+l.length)%l.length;await visit(l[i]);$('mn').textContent=`${i+1}/${l.length}`}
$('mprev').addEventListener('click',()=>hop(-1));$('mnext').addEventListener('click',()=>hop(1));

async function listMarks(){
  const l=await order();$('mh').textContent=`Highlights: ${l.length}`;$('mclear').textContent="Delete all";$('mclear').dataset.sure='';
  $('ml').replaceChildren(...l.map(m=>{const li=el('li'),go=el('button','mgo'),x=el('button','mx'),n=el('b');n.textContent=pn(m.n);go.append(n,document.createTextNode(m.t||"Picture area"));x.textContent="Delete";x.ariaLabel=pn(m.n)+": delete highlight";
    go.addEventListener('click',()=>{$('mdlg').close();visit(m)});x.addEventListener('click',()=>{change(()=>marks=marks.filter(y=>y.id!==m.id));listMarks()});li.dataset.id=m.id;li.append(go,x);return li}));dispatchEvent(new Event('moalist'));
}
$('mlist').addEventListener('click',async()=>{await listMarks();$('mdlg').showModal()});
$('mdx').addEventListener('click',()=>$('mdlg').close());$('mdlg').addEventListener('click',e=>{if(e.target===$('mdlg'))$('mdlg').close()});
$('mclear').addEventListener('click',()=>{const b=$('mclear');if(!b.dataset.sure){b.dataset.sure=1;b.textContent="Press again to delete all";return}change(()=>marks=[]);$('mdlg').close();say("All deleted. Press \"Undo\" to bring them back.",'brief')});
$('mcopy').addEventListener('click',async()=>{const l=await order();try{await navigator.clipboard.writeText($('name').textContent+'\n'+l.map(m=>(isV()?m.t:`[${pn(m.n)}] ${m.t||"Picture area"}`)+(m.memo?'\n  → '+m.memo.replace(/\n/g,'\n    '):'')).join('\n'));$('mcopy').textContent="Copied"}catch{$('mcopy').textContent="Copying was blocked"}setTimeout(()=>$('mcopy').textContent="Copy list",1500)});

/* ---------- 글자 추출(OCR) ----------
   누를 때만, 고른 영역만 이 기기 안에서 인식한다. 엔진과 언어 데이터도 이때 처음 받는다. */
const CORE='https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.0/';
const OCRW=`let M,api,cur='';const post=(k,v)=>postMessage([k,v]);
onmessage=async e=>{const {core,sum,strict,langs,data,img}=e.data;try{
  if(!M){post('step','Getting the engine ready…');const simd=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]));
    const n='tesseract-core-'+(simd?'simd-':'')+'lstm.wasm.js';await partIn(core+n,sum[n],strict);M=await TesseractCore({TesseractProgress(p){post('pct',Math.max(0,(p-30)/70))}})}
  for(const [l,b] of data)M.FS.writeFile('./'+l+'.traineddata',b);
  if(cur!==langs){if(api)api.End();api=new M.TessBaseAPI();if(api.Init(null,langs,1)===-1){api=null;cur='';throw Error('init')}cur=langs}
  api.SetVariable('tessedit_pageseg_mode','6');api.SetVariable('user_defined_dpi','200');
  M.FS.writeFile('/input',new Uint8Array(img));if(api.SetImageFile(1,0)===1)throw Error('image');api.Recognize(null);const text=api.GetUTF8Text();let tsv='';try{tsv=api.GetTSVText()}catch{}post('done',{text,tsv,conf:api.MeanTextConf()});
}catch(x){post('fail',String(x&&x.message||x))}}`;
let ow=null,owHas=new Set(),owT,oJob=0,oSrc=null,picking=false,box0=null;
const LANG={ke:["Korean + English",['kor','eng']],kh:["Korean + Hanja",['kor','chi_tra']],en:["English",['eng']]};
$('olang').replaceChildren(...Object.entries(LANG).map(([k,v])=>{const o=el('option');o.value=k;o.textContent=v[0];return o}));$('olang').value=LANG[store.get('olang')]?store.get('olang'):'ke';
function endOcr(){clearTimeout(owT);ow?.terminate();ow=null;owHas=new Set()}
const gunzip=async b=>{if(window.DecompressionStream)return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());await script(at('lib/pako.min.js'));return pako.ungzip(b)};
const tdata={};
async function recognize(cv,langs,tell,alive){
  clearTimeout(owT);const data=[];
  for(const l of langs)if(!owHas.has(l)){tell("Downloading reading data… (first time only)");try{tdata[l]??=gunzip(bytes((await pack('ocr-'+l)).gz));data.push([l,await tdata[l]])}catch{delete tdata[l];throw new Fail("The reading data could not be downloaded. Check your internet connection.")}}
  const img=await(await new Promise(k=>cv.toBlob(k,'image/png'))).arrayBuffer();
  if(!alive())throw new Fail("Cancelled.");
  if(!ow){for(const l of langs)if(!data.some(d=>d[0]===l))data.push([l,await tdata[l]]);if(!alive())throw new Fail("Cancelled.");const u=URL.createObjectURL(new Blob([PARTW,OCRW],{type:'text/javascript'}));ow=new Worker(u);setTimeout(()=>URL.revokeObjectURL(u),5000)}
  const w=ow,stay=moaStay.begin();return new Promise((ok,no)=>{
    w.onmessage=({data:[k,v]})=>{if(k==='step')tell(v);else if(k==='pct')tell("Reading text…",v);else if(k==='done'){langs.forEach(l=>owHas.add(l));ok(v)}else{console.error('ocr',v);endOcr();no(new Fail(/part changed/.test(v)?"A downloaded part did not match the checked copy, so it was not used. Check for a new version and try again.":/import|network|load/i.test(v)?"The reading engine could not be downloaded. Check your internet connection.":"Text recognition could not run in this browser."))}};
    w.onerror=e=>{console.error(e.message);endOcr();no(new Fail("Text recognition could not run in this browser."))};
    w.postMessage({core:CORE,sum:Object.fromEntries(['lstm.wasm.js','simd-lstm.wasm.js'].map(x=>'tesseract-core-'+x).map(x=>[x,partHash(CORE+x)])),strict:!!document.querySelector('[data-pwa],[data-rec]'),langs:langs.join('+'),data,img});
  }).finally(stay);
}
function columns(cv){
  const W=240,H=Math.max(40,Math.round(cv.height/cv.width*W)),c=el('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(cv,0,0,W,H);const d=x.getImageData(0,0,W,H).data,L=new Uint8Array(W*H);let sum=0;
  for(let i=0;i<W*H;i++){L[i]=(d[i*4]*3+d[i*4+1]*6+d[i*4+2])/10;sum+=L[i]}const cut=sum/(W*H)-28,ink=Array.from({length:W},(_,a)=>{let n=0;for(let y=0;y<H;y++)if(L[y*W+a]<cut)n++;return n/H});
  const side=(a,b)=>ink.slice(a,b).reduce((p,q)=>p+q,0)/(b-a);const tol=Math.max(.006,Math.min(.03,side(0,W)*.2));let best=[0,0],s=-1;
  for(let a=Math.floor(W*.3);a<=W*.7;a++){if(ink[a]<=tol){if(s<0)s=a;if(a-s>best[1]-best[0])best=[s,a]}else s=-1}
  if(best[1]-best[0]<W*.022||side(0,best[0])<.03||side(best[1],W)<.03)return[{cv,x:0}];
  const m=Math.round((best[0]+best[1]+1)/2/W*cv.width),cut2=(a,b)=>{const k=el('canvas');k.width=b-a;k.height=cv.height;k.getContext('2d').drawImage(cv,-a,0);return{cv:k,x:a}};return[cut2(0,m),cut2(m,cv.width)];
}
const blank=(w,h)=>{const c=el('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);return[c,x]};
const meet=(a,b)=>{const l=Math.max(a.left,b.left),t=Math.max(a.top,b.top),r=Math.min(a.right,b.right),e=Math.min(a.bottom,b.bottom);return r>l&&e>t?{left:l,top:t,right:r,bottom:e,area:(r-l)*(e-t)}:null};
function fromMedia(m,area){ // 그림·동영상에서 화면 영역에 해당하는 부분을 원래 해상도로 잘라 낸다
  let nw=m.naturalWidth||m.videoWidth,nh=m.naturalHeight||m.videoHeight,q=m.getBoundingClientRect();const a=+m.dataset.rot||0,vid=m.videoWidth;
  if(a&&nw){const k=Math.min(1,Math.sqrt(12e6/(nw*nh))),w=nw*k,h=nh*k,[c,x]=blank(a%180?h:w,a%180?w:h);x.translate(c.width/2,c.height/2);x.rotate(a*Math.PI/180);x.drawImage(m,-w/2,-h/2,w,h);m=c;nw=c.width;nh=c.height}
  if(vid){const k=Math.min(q.width/nw,q.height/nh),w=nw*k,t=nh*k;q=new DOMRect(q.left+(q.width-w)/2,q.top+(q.height-t)/2,w,t)}
  const c=meet(q,area||q);if(!c||!nw)return null;const kx=nw/q.width,ky=nh/q.height,sx=(c.left-q.left)*kx,sy=(c.top-q.top)*ky,sw=(c.right-c.left)*kx,sh=(c.bottom-c.top)*ky,k=Math.min(sw<900?Math.min(2.5,1400/sw):1,Math.sqrt(12e6/(sw*sh)));
  const [cv,x]=blank(sw*k,sh*k);x.imageSmoothingQuality='high';x.drawImage(m,sx,sy,sw,sh,0,0,cv.width,cv.height);return cv;
}
async function grab(box,area){ // box: 쪽, area: 화면 좌표 영역(없으면 쪽 전체)
  const v=V[box.dataset.i];
  if(isPdf()&&mode!=='read'){
    const b=box.getBoundingClientRect(),c=meet(b,area||b);if(!c)return[];const k=v.vp.width/(v.W*v.f*zoom),x=((c.left-b.left)*k+v.x/PX),y=(c.top-b.top)*k,w=(c.right-c.left)*k,h=(c.bottom-c.top)*k,s=Math.min(300/72,Math.sqrt(12e6/(w*h))),[cv]=blank(w*s,h*s);
    await v.page.render({canvas:cv,viewport:v.page.getViewport({scale:s}),transform:[1,0,0,1,-x*s,-y*s]}).promise;return[cv];
  }
  if(isV())return[fromMedia(D.media,area)].filter(Boolean);
  const br=box.getBoundingClientRect();let L=[...box.querySelectorAll('img')].filter(i=>i.naturalWidth).map(i=>{const p=i.closest('.pc'),a=meet(i.getBoundingClientRect(),br),c=a&&meet(a,area||br);return{i,c:c&&p?meet(c,p.getBoundingClientRect()):c}}).filter(x=>x.c);
  if(area)L=L.sort((a,b)=>b.c.area-a.c.area).slice(0,1);else if(!isI())L=L.filter(x=>x.i.naturalWidth>=100&&x.i.naturalHeight>=30).slice(0,8);
  return L.map(x=>fromMedia(x.i,x.c)).filter(Boolean);
}
function oddNumbers(t){
  const out=[],add=(m,why)=>{const a=m.index,b=a+m[0].length;if(!out.some(o=>a<o.b&&b>o.a))out.push({a,b,s:m[0],why})};
  for(const m of t.matchAll(/(?<![\w.,])[OolI|],\d{3}[\d,.]*|(?<![\d.,])[OolI|]?\d*[OolI|]\d[\d,.]*|(?<![\d.,])\d[\d,.]*[OolI|](?=[\d,])[\dOolI|,.]*/g))if(/,\d{3}/.test(m[0])||/^\s?(원|만|억|%|명|주|년)/.test(t.slice(m.index+m[0].length)))add(m,"Letter between digits");
  for(const m of t.matchAll(/(?<![\d.,A-Za-z])\d+(?:[.,]\d+)+(?![\d])/g)){
    const x=m[0],next=t.slice(m.index+x.length).match(/^\s?(원|만|억|천|명|주|달러|건|표)/),g=x.split(',');
    if(x.includes(',')){
      const last=g.at(-1).split('.'),ok=g[0].length<=3&&!g[0].includes('.')&&g.slice(1,-1).every(k=>/^\d{3}$/.test(k))&&last[0].length===3&&last.length<3,three=g.slice(1).some(k=>/^\d{3}(\.|$)/.test(k));
      if(!ok&&(three||next))add(m,"Comma in the wrong place");else if(ok&&last[1]?.length===3&&next)add(m,"Comma may be a period");
    }else if(/^\d{1,3}(\.\d{3}){2,}$/.test(x))add(m,"Comma may be a period");
    else if(/^\d+\.\d{2}0$/.test(x)||/^\d+\.\d{2}0\d$/.test(x)&&/^\s?(%|이|로|으로|를|은|는)/.test(t.slice(m.index+x.length)))add(m,"% may have been read as 0");
  }
  return out.sort((x,y)=>x.a-y.a);
}
let oW=[],oCur=-1,oTxt='';const LOW=80;
function alignWords(text,tsv,part,src,base){
  const W=[...text.matchAll(/\S+/g)].map(m=>({a:m.index,b:m.index+m[0].length,c:100,p:[]}));let p=0,k=0;const cv=oSrc[src];
  for(const row of tsv.split('\n')){const x=row.split('\t');if(x[0]!=='5'||!x[11]?.trim())continue;const t=x[11].trim(),q=text.indexOf(t,p);if(q<0||text.slice(p,q).replace(/\s/g,'').length>3)continue;
    p=q+t.length;while(k<W.length-1&&W[k].b<=q)k++;const w=W[k],L=+x[6]+part.x,T=+x[7],R=L+ +x[8],B=T+ +x[9];w.c=Math.min(w.c,+x[10]);w.box=w.box?[Math.min(w.box[0],L),Math.min(w.box[1],T),Math.max(w.box[2],R),Math.max(w.box[3],B)]:[L,T,R,B]}
  return W.map(w=>({a:w.a+base,b:w.b+base,s:src,c:w.c,box:w.box&&[w.box[0]/cv.width,w.box[1]/cv.height,(w.box[2]-w.box[0])/cv.width,(w.box[3]-w.box[1])/cv.height],why:w.c<LOW&&/[\p{L}\p{N}]/u.test(text.slice(w.a,w.b))?`Confidence ${Math.round(w.c)}%`:''}));
}
function numberWords(){for(const w of oW)w.num='';for(const n of oddNumbers($('otext').value)){const w=oW.find(w=>w.a<n.b&&w.b>n.a);if(w&&!w.ok)w.num=n.why}}
const odd=w=>!w.ok&&(w.why||w.num),flags=()=>oW.filter(odd);
function paintText(){
  const t=$('otext').value,f=document.createDocumentFragment();let p=0;
  for(const w of oW){const c=oW[oCur]===w;if(!odd(w)&&!c||w.a<p)continue;f.append(t.slice(p,w.a));const m=el('mark',c?'now':w.c<60||w.num?'hi':'');m.textContent=t.slice(w.a,w.b);f.append(m);p=w.b}
  f.append(t.slice(p)+'\n');$('ohl').replaceChildren(f);$('ohl').scrollTop=$('otext').scrollTop;
}
function paintBoxes(){
  document.querySelectorAll('.obx').forEach(e=>e.remove());
  oW.forEach((w,i)=>{const c=i===oCur;if(!w.box||!odd(w)&&!c)return;const e=el('i','obx'+(c?' now':w.c<60||w.num?' hi':'')),[x,y,W,H]=w.box;e.style.cssText=`left:${x*100}%;top:${y*100}%;width:${W*100}%;height:${H*100}%`;$('oprev').children[w.s]?.append(e)});
}
function navText(){const F=flags(),k=F.indexOf(oW[oCur]),w=oW[oCur];$('onav').hidden=!oW.length;$('oup').disabled=$('odn').disabled=!F.length;
  $('onum').textContent=!F.length?"Nothing doubtful":k<0?`Doubtful: ${F.length}`:`${k+1}/${F.length}. ${[w.why,w.num].filter(Boolean).join(', ')}`}
function spotWord(i,moveText=true){
  oCur=i;paintText();paintBoxes();navText();const w=oW[i];if(!w)return;
  if(moveText){const m=$('ohl').querySelector('.now'),t=$('otext');if(m){t.scrollTop=m.offsetTop-t.clientHeight*.4;$('ohl').scrollTop=t.scrollTop}}
  const v=$('oprev'),d=v.children[w.s];if(!w.box||!d)return;
  // 원본에서 그 글자가 읽힐 만큼 키우고 가운데로 옮긴다
  const c=d.firstChild,hh=w.box[3]*c.height/c.width*v.clientWidth,z=Math.min(4,Math.max(1,24/hh));for(const e of v.children)e.style.width=z*100+'%';
  v.scrollLeft=d.offsetLeft+(w.box[0]+w.box[2]/2)*d.offsetWidth-v.clientWidth/2;v.scrollTop=d.offsetTop+(w.box[1]+w.box[3]/2)*d.offsetHeight-v.clientHeight/2;
}
const hopWord=d=>{const F=flags();if(!F.length)return;let k=F.indexOf(oW[oCur]);if(k<0){const at=oW[oCur]?.a??-1;k=d>0?F.findIndex(w=>w.a>at):F.findLastIndex(w=>w.a<at);if(k<0)k=d>0?0:F.length-1}else k=(k+d+F.length)%F.length;spotWord(oW.indexOf(F[k]))};
$('oup').addEventListener('click',()=>hopWord(-1));$('odn').addEventListener('click',()=>hopWord(1));
$('oprev').addEventListener('click',e=>{const d=e.target.closest('.ops');if(!d)return;const s=[...$('oprev').children].indexOf(d),q=d.getBoundingClientRect(),x=(e.clientX-q.left)/q.width,y=(e.clientY-q.top)/q.height,near=oW.map((w,i)=>[w,i]).filter(([w])=>w.box&&w.s===s&&x>=w.box[0]-.006&&x<=w.box[0]+w.box[2]+.006&&y>=w.box[1]-.006&&y<=w.box[1]+w.box[3]+.006)[0];if(near)spotWord(near[1])});
const caretWord=()=>{const p=$('otext').selectionStart,i=oW.findIndex(w=>p>=w.a&&p<=w.b);if(i>=0&&i!==oCur)spotWord(i,false)};
$('otext').addEventListener('click',caretWord);$('otext').addEventListener('scroll',()=>{$('ohl').scrollTop=$('otext').scrollTop},{passive:true});
$('otext').addEventListener('input',()=>{ // 고친 만큼 뒤의 자리를 옮기고, 고친 어절은 확인한 것으로 본다
  const n=$('otext').value,o=oTxt;let a=0;while(a<o.length&&a<n.length&&o[a]===n[a])a++;let z=0;while(z<o.length-a&&z<n.length-a&&o[o.length-1-z]===n[n.length-1-z])z++;
  const e=o.length-z,d=n.length-o.length,cur=oW[oCur];oW=oW.filter(w=>{if(w.b<a)return true;if(w.a>e||w.a===e&&w.a>a){w.a+=d;w.b+=d;return true}w.a=Math.min(w.a,a);w.b=Math.max(w.b,e)+d;w.ok=true;return w.b>w.a});oCur=oW.indexOf(cur);oTxt=n;numberWords();paintText();paintBoxes();navText();
});
function preview(){$('oprev').replaceChildren(...oSrc.map(c=>{const d=el('div','ops'),k=Math.min(1,1600/c.width),[p,x]=blank(c.width*k,c.height*k);x.imageSmoothingQuality='high';x.drawImage(c,0,0,p.width,p.height);d.append(p);return d}))}
async function extract(get,again){
  const id=++oJob,alive=()=>id===oJob,tell=(t,p)=>{if(!alive())return;$('ost').textContent=t+(p!==undefined?' '+Math.round(p*100)+'%':'');$('obar2').style.width=(p||0)*100+'%'};
  const busy=on=>{$('orun').hidden=!on;$('otext').hidden=$('ocopy').hidden=on;$('ote').hidden=on;if(on){$('onav').hidden=true;oW=[];oCur=-1;document.querySelectorAll('.obx').forEach(e=>e.remove())}$('oagain').disabled=on;$('ox').textContent=on?"Cancel":"Close"};
  busy(true);tell("Preparing the area…");if(!$('odlg').open)$('odlg').showModal();
  try{
    if(!again){oSrc=null;const l=await get();if(!alive())return;if(!l.length)throw new Fail("There is no picture to read in that area. Choose a picture or a scanned part.");oSrc=l}
    preview();
    const parts=oSrc.flatMap((c,k)=>columns(c).map(p=>({...p,k}))),W=[];let all='',conf=0,n=0;
    for(let i=0;i<parts.length;i++){const o=await recognize(parts[i].cv,LANG[$('olang').value][1],(t,p)=>tell(t,p===undefined?p:(i+p)/parts.length),alive);if(!alive())return;const t=o.text.split('\n').map(x=>x.replace(/[ \t]+/g,' ').trim()).join('\n').replace(/\n{3,}/g,'\n\n').trim();if(t){if(all)all+='\n\n';W.push(...alignWords(t,o.tsv||'',parts[i],parts[i].k,all.length));all+=t;conf+=o.conf*t.length;n+=t.length}}
    $('otext').value=oTxt=all;oW=W;oCur=-1;busy(false);numberWords();paintText();paintBoxes();navText();$('otext').scrollTop=0;$('ost2').textContent=n?`Overall confidence ${Math.round(conf/n)}%. Coloured parts may be wrong. Tap the picture or the text to see where they match. Parts without colour can be wrong too, so check numbers and Hanja against the original.`:"No readable text was found. Choose a smaller area so the letters look bigger.";
  }catch(e){if(!alive())return;if(!(e instanceof Fail))console.error(e);busy(false);$('otext').value='';$('ost2').textContent=e instanceof Fail?e.message:"The text could not be read."}
}
$('odlg').addEventListener('close',()=>{oJob++;if(!$('orun').hidden)endOcr();else owT=setTimeout(endOcr,60000)});
$('ox').addEventListener('click',()=>$('odlg').close());
$('oagain').addEventListener('click',()=>{if(oSrc)extract(null,true)});
$('olang').addEventListener('change',()=>{store.set('olang',$('olang').value);if(oSrc&&$('orun').hidden)extract(null,true)});
$('ocopy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('otext').value);$('ocopy').textContent="Copied"}catch{$('otext').select();$('ocopy').textContent="Press and hold the text to copy it"}setTimeout(()=>$('ocopy').textContent="Copy",1500)});
function setPicking(on){if(on&&marking)setMarking(false);picking=on;document.body.classList.toggle('picking',on);$('ocr').setAttribute('aria-pressed',on);$('obar').hidden=!on;$('sel').hidden=true;box0=null}
$('ocr').addEventListener('click',async()=>{if(!picking&&mode==='read'&&isPdf())await setMode('page');if(!picking&&isV())D.media.pause();setPicking(!picking)});
const hereBox=()=>{const m=main.getBoundingClientRect(),y=m.top+m.height*.4,L=mode==='read'?[...text.children]:V.map(v=>v.box);return L.find(b=>{const r=b.getBoundingClientRect();return r.top<=y&&r.bottom>y})||L[0]};
const whole=async b=>{const v=V[b.dataset.i];if(isPdf()&&mode!=='read'){await content(P[v.n-1]);if(P[v.n-1].its.some(i=>i.str.trim()))return say("This page already has text you can copy. To read text inside a picture, draw a box around it.",'brief')}setPicking(false);extract(()=>grab(b))};
$('oall').addEventListener('click',()=>whole(hereBox()));
main.addEventListener('pointerdown',e=>{if(!picking||!e.isPrimary||e.button){box0=null;$('sel').hidden=true;return}const b=e.target.closest?.('.pg,.rs');box0=b?{x:e.clientX,y:e.clientY,b}:null});
const selBox=e=>({left:Math.min(box0.x,e.clientX),top:Math.min(box0.y,e.clientY),right:Math.max(box0.x,e.clientX),bottom:Math.max(box0.y,e.clientY)});
main.addEventListener('pointermove',e=>{if(!picking||!box0||!e.isPrimary||pinch)return;const r=selBox(e),s=$('sel').style;$('sel').hidden=false;s.left=r.left+'px';s.top=r.top+'px';s.width=r.right-r.left+'px';s.height=r.bottom-r.top+'px'});
main.addEventListener('pointerup',e=>{if(!picking||!box0||!e.isPrimary)return;const r=selBox(e),b=box0.b;box0=null;$('sel').hidden=true;if(r.right-r.left<24||r.bottom-r.top<12)return;
  // 메뉴가 줄면 화면이 움직이므로 쪽 기준 위치로 기억한다
  const q=b.getBoundingClientRect(),o=[r.left-q.left,r.top-q.top,r.right-q.left,r.bottom-q.top];setPicking(false);
  extract(()=>{const p=b.getBoundingClientRect();return grab(b,{left:p.left+o[0],top:p.top+o[1],right:p.left+o[2],bottom:p.top+o[3]})})});
for(const t of['pointercancel'])main.addEventListener(t,()=>{box0=null;$('sel').hidden=true});
main.addEventListener('touchstart',e=>{if(e.touches.length>1){box0=null;$('sel').hidden=true}},{passive:true});
main.addEventListener('touchmove',e=>{if(picking&&e.touches.length===1&&e.cancelable)e.preventDefault()},{passive:false});
main.addEventListener('dragstart',e=>{if(picking)e.preventDefault()});
let press=null;const pressable=e=>{if(marking||picking||!loaded()||isV())return null;const i=e.target.closest?.('img');if(i)return i;const b=isPdf()&&mode!=='read'&&e.target.closest?.('.pg'),p=b&&P[V[b.dataset.i].n-1];return p?.its&&!p.its.some(i=>i.str.trim())?b:null};
const unpress=()=>{clearTimeout(press?.t);press=null};
main.addEventListener('pointerdown',e=>{unpress();if(!e.isPrimary||e.button||e.pointerType==='mouse')return;const o=pressable(e);if(!o)return;press={x:e.clientX,y:e.clientY,t:setTimeout(()=>{press=null;tap=down=null;navigator.vibrate?.(15);if(o.localName==='img')extract(async()=>{const c=o.closest('.pg')&&meet(o.getBoundingClientRect(),o.closest('.pg').getBoundingClientRect()),p=o.closest('.pc'),a=p?meet(c||o.getBoundingClientRect(),p.getBoundingClientRect()):c;return[fromMedia(o,a)].filter(Boolean)});else extract(()=>grab(o))},600)}});
main.addEventListener('pointermove',e=>{if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>10)unpress()});
for(const t of['pointerup','pointercancel','scroll'])main.addEventListener(t,unpress,{passive:true});main.addEventListener('touchstart',e=>{if(e.touches.length>1)unpress()},{passive:true});
main.addEventListener('contextmenu',e=>{if(picking||(e.pointerType!=='mouse'&&pressable(e)))e.preventDefault()});

if(location.hash==='#check')(async()=>{
  const log=t=>{$('msg').hidden=false;$('msg').className='info';$('msg').style.whiteSpace='pre-wrap';out.push(t);$('msg').textContent=out.join('\n')},out=["Checking…",`Storage: ${canStore?"works":"blocked"} · folder records: ${dirs().length} · ${canKeep?"folders can be reopened":"link mode"}`],W=(f,ms=60000)=>new Promise(async ok=>{const t=Date.now();while(Date.now()-t<ms){if(f())return ok(true);await new Promise(r=>setTimeout(r,200))}ok(false)});
  const [cv,x]=blank(1300,520);x.fillStyle='#111';x.font='44px serif';['조합은 관리처분계획을 수립하여 총회의','의결을 거쳐야 하며 분담금을 통지한다.','Samsung Electronics DRAM 2026','총액 1,234,567원'].forEach((t,i)=>x.fillText(t,80,110+i*100));
  const png=await new Promise(k=>cv.toBlob(k)),lines=[];
  try{await script(at('lib/pako.min.js'));await script('https://cdn.jsdelivr.net/npm/utif@3.1.0/UTIF.js');const im=x.getImageData(0,0,1300,520),t=UTIF.encodeImage(im.data.buffer,1300,520);const g=await decode(new File([t],'t.tif'),'TIFF');lines.push('TIFF: '+g[0].i.naturalWidth+'x'+g[0].i.naturalHeight)}catch(e){lines.push("TIFF failed: "+e.message)}
  try{await script('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js');lines.push("HEIC module: "+typeof heic2any)}catch(e){lines.push("HEIC failed: "+e.message)}
  try{await script(at('lib/jszip.min.js'));const z=new JSZip(),ns='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P0='http://schemas.openxmlformats.org/package/2006/';
    z.file('[Content_Types].xml',`<Types xmlns="${P0}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`);
    z.file('_rels/.rels',`<Relationships xmlns="${P0}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`);z.file('word/_rels/document.xml.rels',`<Relationships xmlns="${P0}relationships"><Relationship Id="rId1" Type="${R}/numbering" Target="numbering.xml"/></Relationships>`);
    z.file('word/numbering.xml',`<w:numbering ${ns}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`);
    const p=(t,n)=>`<w:p>${n?'<w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>':''}<w:r><w:t>${t}</w:t></w:r></w:p>`,cell=t=>`<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/><w:tcBorders><w:top w:val="single" w:sz="8" w:color="000000"/><w:bottom w:val="single" w:sz="8" w:color="000000"/></w:tcBorders></w:tcPr>${p(t)}</w:tc>`;
    z.file('word/document.xml',`<w:document ${ns}><w:body>${p("Word test document")}${p("First item",1)}${p("Second item",1)}<w:tbl><w:tr>${cell("Table A")}${cell("Table B")}</w:tr></w:tbl><w:p><w:r><w:br w:type="page"/></w:r></w:p>${p("Page two, third item",1)}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="700" w:footer="700" w:gutter="0"/></w:sectPr></w:body></w:document>`);
    await open([new File([await z.generateAsync({type:'blob'})],"check.docx")]);const wv=()=>getComputedStyle([...pages.querySelectorAll('p')].find(e=>/첫 항목/.test(e.textContent)),'::before').content;lines.push(`Word: ${D?.kind} pages ${P.length}, text "${pages.textContent.trim().replace(/\s+/g,' ').slice(0,60)}", numbers ${wv()}, counter "${P.at(-1)?.counters||''}", page size ${P[0].w|0}x${P[0].h|0}`);await ensure();lines.push("Word read: "+strings().length+"Paragraphs");if(!$('msg').hidden)lines.push("Notice: "+$('msg').textContent)}catch(e){lines.push("Word failed: "+e.message)}
  try{await open([new File([png],"check.png",{type:'image/png'})]);const t0=performance.now();for(const k of['ke','kh']){$('olang').value=k;extract(()=>grab(V[0].box));await new Promise(r=>setTimeout(r,300));const ok=await W(()=>$('orun').hidden,120000);lines.push(`OCR ${LANG[k][0]} ${ok?Math.round((performance.now()-t0)/100)/10+" s":"Timed out"}: ${$('otext').value.replace(/\n+/g,' / ')||$('ost2').textContent} [${$('ost2').textContent.slice(0,12)}]`)}$('odlg').close();$('olang').value=store.get('olang')||'ke'}catch(e){lines.push("OCR failed: "+e.message)}
  for(const t of['WMA','AMR'])try{const m=await import(Aud.MOD[t]),d=await m.decoder();let r='';if(t==='AMR'){const b=new Uint8Array(6+32*50);b.set([35,33,65,77,82,10]);for(let i=0;i<50;i++)b[6+i*32]=0x3C;const x=d.decode(b);r=` ${x.channelData[0]?.length}/${x.sampleRate}`}d.free();lines.push(t+" module: OK"+r)}catch(e){lines.push(t+" failed: "+e.message)}
  try{const w=new Worker(at('lib/pdf.worker.min.js'),{type:'module'});await new Promise((a,b)=>{w.onmessage=a;w.onerror=()=>b(Error('worker'));setTimeout(a,3000)});w.terminate();lines.push("PDF worker: OK")}catch(e){lines.push("PDF worker failed")}
  out[0]="Check results";lines.forEach(log);
})();

/* ---------- 읽던 위치 ----------
   화면 맨 위에 있던 문단(없으면 쪽 안의 높이 비율)을 기억한다. 화면 폭이나 글자 크기가 달라져도 같은 문단으로 돌아온다. */
let posKey='',pt,lastPos=null;
const posAll=()=>{try{return JSON.parse(store.get('pos')||'{}')||{}}catch{return{}}},TOPY=8;
function posNow(){
  if(isV()){const t=D.media.currentTime,L=D.media.duration;return t>5&&!(isFinite(L)&&t>L-10)?{v:Math.floor(t)}:null}
  const y=main.getBoundingClientRect().top+TOPY,A=list();if(main.scrollTop<40)return mode==='page'?null:{m:mode,n:1,h:0,p:0,k:-1};
  let i=0;while(i<A.length-1&&node(A[i]).getBoundingClientRect().bottom<=y)i++;
  const b=node(A[i]),R=b.getBoundingClientRect(),o={m:mode,n:A[i].n,h:A[i].k||0,p:+((y-R.top)/(R.height||1)).toFixed(4),k:-1};if(mode==='read'&&P[o.n-1]?.rich)o.r=1;
  if(!(isPdf()&&mode!=='read')){const L=LEAF(b),k=L.findIndex(e=>{const q=e.getBoundingClientRect();return q.height&&q.bottom>y});if(k>=0){const q=L[k].getBoundingClientRect();o.k=k;o.f=+Math.max(-3,(y-q.top)/q.height).toFixed(3)}}
  if(!fit){o.z=+zoom.toFixed(3);o.w=innerWidth;o.x=Math.round(main.scrollLeft)}else if(isX())o.x=Math.round(main.scrollLeft);
  return o;
}
function savePos(){
  if(!posKey||!D)return;let o;try{o=posNow()}catch{return}lastPos=o;const a=posAll();delete a[posKey];if(o)a[posKey]={...o,t:Date.now()};
  const K=Object.keys(a);if(K.length>200)K.sort((x,y)=>a[x].t-a[y].t).slice(0,K.length-200).forEach(k=>delete a[k]);store.set('pos',JSON.stringify(a));
}
const savePosSoon=()=>{clearTimeout(pt);pt=setTimeout(savePos,500)};
main.addEventListener('scroll',savePosSoon,{passive:true});main.addEventListener('timeupdate',()=>{pt??=setTimeout(()=>{pt=null;savePos()},4000)},true);main.addEventListener('pause',savePos,true);
addEventListener('pagehide',savePos);document.addEventListener('visibilitychange',()=>{if(document.hidden)savePos()});
let rt2;function resumeBar(t){$('rtxt').textContent=t;$('rbar').hidden=false;clearTimeout(rt2);rt2=setTimeout(()=>$('rbar').hidden=true,6000)}
$('rtop').addEventListener('click',()=>{$('rbar').hidden=true;lastPos=null;if(isV())D.media.currentTime=0;else{main.scrollTop=0;main.scrollLeft=0;place()}});
function goPos(o){
  const v=mode==='read'?P[o.n-1]:V.find(v=>v.n===o.n&&(v.k===null||v.k===o.h))||V.find(v=>v.n===o.n),b=node(v),y=main.getBoundingClientRect().top+TOPY;
  for(let i=0;i<2;i++){const e=o.k>=0&&LEAF(b)[o.k],R=(e||b).getBoundingClientRect();main.scrollTop+=R.top+(e?o.f:o.p)*R.height-y}place();
}
async function resume(key,alive,skip){
  $('rbar').hidden=true;lastPos=null;const o=skip?null:posAll()[key];
  try{
    if(o?.v!==undefined&&isV()){D.media.currentTime=o.v;resumeBar(`Back where you left off (${clock(o.v)}).`)}
    else if(o&&o.n<=P.length&&!isV()){
      if(o.m!==mode&&!(o.m==='half'&&$('half').hidden)&&!(o.m==='read'&&isI()))await setMode(o.m,o.n);if(!alive())return;
      if(o.z&&o.w===innerWidth&&mode===o.m){fit=false;setZoom(o.z)}
      if(o.n>1||o.p>0||o.k>=0){if(mode==='read'&&isPdf()&&!P[o.n-1].rich!==!o.r)o.k=-1;goPos(o);if(o.x)main.scrollLeft=o.x;resumeBar(`Back where you left off ${pn(o.n)?`(${pn(o.n).slice(0,24)})`:''}`)}
    }
  }catch(e){console.error(e)}
  if(alive()){clearTimeout(pt);pt=null;posKey=key;if(!isV())lastPos=o&&o.n<=P.length&&o.m===mode?o:null}
}

/* ---------- 끌어다 놓기, 단축키, 화면 회전 ---------- */
addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('drag')});
addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drag')});
addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('drag');open(e.dataTransfer.files)});
addEventListener('keydown',e=>{
  if(e.key==='Escape')setFull(false);
  if(E)return;
  if((e.ctrlKey||e.metaKey)&&e.key==='f'&&loaded()&&!isI()&&!isV()){e.preventDefault();setFull(false);if($('fbar').hidden)$('find').click();$('q').focus()}
});
new ResizeObserver(()=>{if(fit&&(isV()||isI()&&isFull()))refit()}).observe(main);
let wasW=innerWidth;addEventListener('resize',()=>{if(innerWidth===wasW)return;wasW=innerWidth;if(!loaded())return;clearTimeout(pt);pt=null;const o=lastPos;if(fit)setZoom(1);if(o&&!isV()&&o.m===mode)goPos(o);else if(fit&&!isV())main.scrollTop=0});

const askText=ps=>{let o='',tr=null,td=null;for(const p of ps){const c=p.cloneNode(true);c.querySelectorAll('.miss,rt,rp').forEach(e=>e.remove());const t=c.textContent.replace(/[ \t\u00a0]+/g,' ').trim();if(!t)continue;const r=p.closest('tr'),d=p.closest('td,th');o+=(o?r&&r===tr?d===td?' ':' | ':'\n':'')+t;tr=r;td=d}return o};
const askSheet=s=>Xls.tsv({sheets:[s]}).split('\n').map(x=>x.replace(/\t+$/,'')).filter(x=>x).join('\n');
const askToc=n=>isE()&&D.book.toc[n-P.length-1]; // 전자책·MD·HTML의 제목은 쪽 번호 다음 번호로 부른다
const bareOf=s=>s.replace(/[\s\ue000-\uf8ff「」『』•\-–—|]/g,'');
async function askRefine(ns,on,alive){
  const d=D,out=new Map();if(!isPdf())return out;const C=[...new Set(ns.map(n=>Math.floor((n-1)/10)))],T=d.askT??={};let done=0;
  for(const k of C){
    if(D!==d||!alive())return null;const key=k+(full?'f':'');
    const work=async()=>{try{
      if(D!==d||!alive()||T[key])return;const L=await lib();await script(at('en/p2d.js'));const S=P.slice(k*10,k*10+10),none=()=>({promise:Promise.resolve()});
      const W=S.map(p=>({n:p.n,p,page:new Proxy(p.page,{get:(t,x)=>{if(x==='render')return none;const v=t[x];return typeof v==='function'?v.bind(t):v}})}));
      const{model}=await P2d.model(W,{content:q=>content(q.p),joiner,glue:d.glue,hist:d.hist&&{...d.hist},head:HEAD,OPS:L.OPS,scale:.2,alive:()=>D===d,prog(){}}),H=await P2d.html(model,()=>''),R=new Map(),seen={},LL=[],once=new Set();
      for(const p of S){const l=toLines(await content(p),p).map(x=>x.t.replace(/\s+/g,' ').trim()).filter(Boolean);LL.push(l);for(const x of new Set(l.flatMap(x=>[x,x.replace(/\d+/g,'#')])))seen[x]=(seen[x]||0)+1}
      const all=bareOf([...H.values()].flat().map(e=>e.textContent).join(''));
      S.forEach((p,i)=>{const b=el('div');b.append(...H.get(p.n)||[]);const t=askText(LEAF(b)),miss=LL[i].filter(x=>{const s=bareOf(x);if(s.length<2||/^[\divxlc]+$/i.test(s)||all.includes(s)||once.has(x)||s.length<25&&seen[x]<3&&seen[x.replace(/\d+/g,'#')]>=3)return false;if(seen[x]>=3)once.add(x);return true});R.set(p.n,t+(miss.length?`${t?'\n':''}(text in pictures) ${miss.join(' / ')}`:''))});T[key]=R}catch(e){if(D===d)console.error(e)}};
    const r=d.rich;await(r?r.q=r.q.then(work,work):d.askQ=(d.askQ||Promise.resolve()).then(work,work));
    if(D!==d)return null;T[key]?.forEach((t,n)=>{if(t.trim())out.set(n,t)});on?.(++done,C.length);await new Promise(x=>setTimeout(x,20));
  }
  return out;
}
window.moa={fix:()=>D?.fx,refix,redo:()=>fromPdf('ocr'),odd:()=>P.filter(p=>p.odd),refine:askRefine,pn:n=>P[n-1]?pn(n):askToc(n)?.t||'',go:n=>{const x=askToc(n);x?jump(x.n,x.id):toPage(n)},unfull:()=>setFull(false),
  state:()=>({kind:D?.kind||'',key:D?mkey.slice(5):'',name:$('name').textContent,pages:P.length+(isE()?D.book.toc.length:0),here:D&&!isV()&&V.length?isE()?P.length+1+ +$('tab').value:here():1,full:isFull(),text:!!D&&!isI()&&!isV()}),
  keepPlace(f){const o=loaded()&&!isV()?posNow():null;f();if(loaded()&&!isV()){if(fit)setZoom(1);if(o)goPos(o)}},
  async page(){
    const n=here(),name=pn(n);if(isX())return{n,name,t:askSheet(D.book.sheets[n-1])};
    if(isPdf()){if(!full){const p=P[n-1],id=job,l=toLines(await content(p),p);if(id!==job)throw Error('stale');return{n,name,t:toParas(l,joiner([l])).join('\n')}}await ensure();return{n,name,t:P[n-1].paras.join('\n')}}
    const b=mode==='read'?P[n-1].sec:P[n-1].node,L=LEAF(b);if(!isE())return{n,name,t:askText(L)};
    // 전자책·MD·HTML: 한 장이 길면 지금 보는 제목 아래만 고른다
    place();const T=D.book.toc,k=+$('tab').value,x=T[k],box=node(list().find(v=>v.n===n)),at=i=>[...box.querySelectorAll('[data-id]')].find(e=>e.dataset.id===i),LL=LEAF(box);if(!x||x.n!==n)return{n,name,t:askText(LL)};
    const a=x.id&&at(x.id),y=T.slice(k+1).find(z=>z.n===n&&z.id&&(z.lv||0)<=(x.lv||0)),z=y&&at(y.id),before=(p,q)=>!!(p.compareDocumentPosition(q)&4);
    const S=LL.filter(p=>(!a||p===a||p.contains(a)||a.contains(p)||before(a,p))&&(!z||p!==z&&!z.contains(p)&&!p.contains(z)&&before(p,z)));return{n:P.length+1+k,name:x.t||name,t:askText(S.length?S:LL)};
  },
  async all(){
    if(isX())return D.book.sheets.map((s,i)=>({n:i+1,name:pn(i+1),t:askSheet(s)}));
    await ensure();if(isPdf())return P.map(p=>({n:p.n,name:pn(p.n),t:p.paras.join('\n')}));
    if(isE())return[...text.children].flatMap(s=>{const n=+s.dataset.n||1,T=D.book.toc.map((x,k)=>({x,k})).filter(o=>o.x.n===n),out=[];let i=-1,cur={n,L:[]};out.push(cur);
      const next=()=>{i++;cur={n:P.length+1+T[i].k,L:[]};out.push(cur)};while(T[i+1]&&!T[i+1].x.id)next();const ids=new Map([...s.querySelectorAll('[data-id]')].map(e=>[e.dataset.id,e]));
      for(const p of LEAF(s)){for(;;){const o=T[i+1];if(!o)break;const e=ids.get(o.x.id);if(e&&!(e===p||e.contains(p)||p.contains(e)||e.compareDocumentPosition(p)&4))break;next()}cur.L.push(p)}
      return out.map(o=>({n:o.n,s:n,t:askText(o.L)}))});
    return[...text.children].map(s=>({n:+s.dataset.n||1,name:pn(+s.dataset.n||1),t:askText(LEAF(s))}));
  }};
window.moa.cues=w=>{if(!isV()||!T?.cues.length)return'';const t=D.media.currentTime;return T.cues.filter(c=>!w||c.e>=t-w&&c.s<=t+w).map(c=>`[${clock(c.s)}] ${c.t}`).join('\n')};
// 소리로 읽기(aloud.js)가 쓰는 화면의 자리: 맨 위에 보이는 글부터 몇 토막을 차례로 준다. s는 쪽(장) 번호, off는 그 안에서 앞에 있는 글자 수
const bareT=s=>s.replace(/[\s|\u200b\u00ad]/g,''),leafs=b=>LEAF(b).filter(p=>!p.closest('header,footer')),leafT=p=>textNodes(p).map(x=>x.data).join('');
function charRect(p,i){for(const x of textNodes(p)){if(i<x.length){const r=new Range();r.setStart(x,i);r.setEnd(x,i+1);return r.getBoundingClientRect()}i-=x.length}return null}
window.moa.visible=()=>{
  if(!loaded()||isI()||isV())return null;const pos=posNow();if(main.scrollTop<40)return{pos,top:true};
  const m=main.getBoundingClientRect(),y=m.top+TOPY,A=list();let i=0;while(i<A.length-1&&node(A[i]).getBoundingClientRect().bottom<=y)i++;const seen=r=>r.height&&(r.top+r.bottom)/2>y,out=[];let s=A[i].n,off=0;
  if(node(A[i]).getBoundingClientRect().top>=y-12)return{pos,s,off:0,t:[]}; // 쪽의 첫머리가 보이면 그 쪽 처음부터
  if(flat()){
    for(;i<A.length&&!out.length;i++){const v=A[i],b=node(v).getBoundingClientRect();if(b.top>m.bottom)break;const S=P[v.n-1].its?.map(x=>x.str),X=v.tl?.textDivs;if(!S||!X)continue;let a=0;s=v.n;off=0;
      while(a<X.length){const r=X[a].getBoundingClientRect();if(S[a]?.trim()&&seen(r)&&(r.left+r.right)/2>b.left&&(r.left+r.right)/2<b.right)break;off+=bareT(S[a]||'').length;a++}
      for(let j=a;j<X.length&&out.length<40;j++){if(!S[j]?.trim())continue;const t=bareT(S.slice(j,j+30).join('')).slice(0,30);if(t.length>3)out.push(t)}}
    return{pos,s:out.length?s:A.find(v=>node(v).getBoundingClientRect().bottom>y)?.n||s,off,t:out}}
  const L=leafs(node(A[i]));let k=L.findIndex(p=>{const r=p.getBoundingClientRect();return r.height&&r.bottom>y+4&&p.textContent.trim()});if(k<0)return{pos,s:A[i+1]?.n||s,off:0,t:[]};
  for(let j=0;j<k;j++)off+=bareT(leafT(L[j])).length;
  // 긴 문단은 화면에 보이는 첫 글자를 찾는다
  const w=leafT(L[k]);let a=0,b=w.length-1;while(a<b){const c=a+b>>1,r=charRect(L[k],c);if(r&&(r.top+r.bottom)/2>y)b=c;else a=c+1}off+=bareT(w.slice(0,a)).length;
  let t=w.slice(a);for(let j=k;j<L.length&&out.length<40;j++){if(j>k)t=leafT(L[j]);let z=bareT(t);for(let q=j+1;q<L.length&&q<j+12&&z.length<30;q++)z+=bareT(leafT(L[q]));if(z.length)out.push(z.slice(0,30))}
  return{pos,s,off,t:out}};
// 낭독을 닫을 때 읽던 문장으로 화면을 옮긴다. 이미 보이면 그대로 둔다
window.moa.reveal=({s,off,t,n})=>{
  if(!loaded()||isI()||isV())return;const v=list().find(x=>x.n===s);if(!v)return;const m=main.getBoundingClientRect(),y=m.top+TOPY;
  if(flat()){const X=v.tl?.textDivs,S=P[s-1].its;if(X&&S){let z='';const at=[];S.forEach((x,j)=>{at.push(z.length);z+=bareT(x.str)});const i=nearT(z,t,off);if(i>=0){let j=at.findLastIndex(q=>q<=i);const r=X[j]?.getBoundingClientRect();if(r?.height){if(r.top<y||r.bottom>m.bottom-40){main.scrollTop+=r.top-y-8;place()}return}}}if(here()!==s)toPage(s);return}
  const L=leafs(node(v)),at=[];let z='';for(const p of L){at.push(z.length);z+=bareT(leafT(p))}const i=nearT(z,t,off);if(i<0){if(here()!==s)toPage(s);return}
  const j=at.findLastIndex(q=>q<=i),w=leafT(L[j]);let c=0,k=i-at[j];while(c<w.length&&(k>0||!bareT(w[c]))){if(bareT(w[c]))k--;c++}const r=charRect(L[j],c)||L[j].getBoundingClientRect();
  if(r.top<y-2||r.bottom>m.bottom-40){main.scrollTop+=r.top-y-8;place()}};
// 같은 글이 여러 곳에 있으면 off에 가장 가까운 곳. 줄여 가며 찾는다
const nearT=window.moa.near=(z,t,off)=>{for(const n of[30,14,8]){if(n<30&&t.length<=n)continue;const q=t.slice(0,n);let best=-1;for(let i=z.indexOf(q),k=0;q&&i>=0&&k++<5000;i=z.indexOf(q,i+1))if(best<0||Math.abs(i-off)<Math.abs(best-off))best=i;if(best>=0)return best}return-1};
$('home').addEventListener('click',()=>dispatchEvent(new Event('moadoc')));

// claude.ai 링크처럼 틀 안에 있을 때도 같다. 틀이 쌓은 기록도 브라우저의 뒤로 단추가 차례로 거친다
if(!inWide){
  const shown=i=>!$(i).hidden,natFull=()=>!!document.fullscreenElement,oldDlg=!('CloseWatcher'in window);let depth=0,skip=false,again=false,warnT=0,t;
  // 위에 있는 것부터: [열려 있나(여러 단계면 그 수), 닫기]
  const L=[[()=>$('trdlg')?.open?window.moaPair.deep()+1:0,()=>window.moaPair.back()],[()=>shown('dark')&&!natFull(),()=>dark(false)],[()=>!!wide,()=>closeWide()],[()=>shown('ed'),()=>$('eclose').click()],[()=>isFull()&&!natFull(),()=>setFull(false)],[()=>document.body.classList.contains('asking'),()=>$('askb').click()],[()=>shown('mpop'),()=>$('mpop').hidden=true],
    [()=>picking,()=>setPicking(false)],[()=>marking,()=>setMarking(false)],[()=>shown('sbar'),()=>showSubBar(false)],[()=>shown('fbar'),()=>$('find').click()],[()=>shown('flow'),()=>showFlow(false,true)],[()=>!!D&&!shown('ed')||shown('bar'),()=>$('home').click()],
    [()=>!!(Job||Get)&&Date.now()>warnT,()=>{warnT=Date.now()+4000;say("Transcription is running and stops if you close the app. Press Back again to close it.",'brief');setTimeout(sync,4100)}]];
  const dlg=()=>[...document.querySelectorAll('dialog[open]')].at(-1),need=()=>L.reduce((a,x)=>{const v=x[0]();return a+(typeof v==='number'?v:v?1:0)},0)+(oldDlg&&dlg()&&dlg().id!=='trdlg'?1:0);
  // 겹친 수만큼 기록을 미리 쌓는다. 뒤로 간 다음에 쌓으면 이용자가 누르지 않은 기록이라 크롬이 건너뛰어 앱이 닫힌다
  function sync(){
    clearTimeout(t);t=setTimeout(()=>{if(skip){again=true;return}const n=need();
      if(depth<n)while(depth<n)history.pushState({d:++depth},'');else if(depth>n){skip=true;history.go(n-depth);setTimeout(()=>{if(skip){skip=false;depth=history.state?.d||0;sync()}},1500)}},60);
  }
  addEventListener('popstate',e=>{
    const d=e.state?.d||0,back=d<depth;depth=d;if(skip){skip=false;if(again){again=false;sync()}return}
    if(back){const g=dlg();if(g){if(g.dispatchEvent(new Event('cancel',{cancelable:true})))g.close()}else L.find(x=>x[0]())?.[1]()}sync();
  });
  if(history.state?.d){depth=history.state.d;skip=true;history.go(-depth);setTimeout(()=>skip=false,1500)}
  const mo=new MutationObserver(sync);for(const i of['dark','ed','mpop','sbar','fbar','flow','bar','tprep'])mo.observe($(i),{attributes:true,attributeFilter:['hidden']});mo.observe(document.body,{attributes:true,attributeFilter:['class']});mo.observe(document.body,{childList:true});
  if(oldDlg)for(const g of document.querySelectorAll('dialog'))mo.observe(g,{attributes:true,attributeFilter:['open']});
  document.addEventListener('fullscreenchange',sync);addEventListener('click',sync);
}

window.openFiles=open;
// 넓은 화면의 자료 목록(side.js)이 쓴다
window.moaSide={open,playAt,clock,pct:pctOf,isSub:n=>Sub.isName(n),get D(){return D},get Q(){return Q},get T(){return D?T:null},get Job(){return Job},get key(){return D&&mkey?mkey.slice(5):''},get now(){return !D?null:Q?Q.list[Q.i][0]:isV()?D.file:source?.[0]||null}};
async function markText(){
  const id=job;if(!isPdf())return[corpora()[0]];const o=[];
  for(const p of P){await content(p);if(id!==job)return null;const c=pageCorpus(p.n);if(c?.s)o.push(c);if(p.n%10===0)await new Promise(r=>setTimeout(r))}return o;
}
function markFind(C,m){
  if(!m?.q||typeof m.q!=='string')return null;const pre=m.pre||'',post=m.post||'',N=m.q.length;let best=null,k=0;
  for(const c of C)for(let i=c.s.indexOf(m.q);i>=0&&k++<3000;i=c.s.indexOf(m.q,i+1)){
    let a=0,b=0;while(a<pre.length&&c.s[i-1-a]===pre[pre.length-1-a])a++;while(b<post.length&&c.s[i+N+b]===post[b])b++;
    const v=a+b,d=Math.abs(spot(c,i).u.n-m.n);if(!best||v>best.v||v===best.v&&d<best.d)best={c,i,j:i+N,v,d};
  }
  if(!best&&N>=30)L:for(const w of[Math.min(24,N>>1),12])for(const c of C)for(let i=c.s.indexOf(m.q.slice(0,w));i>=0;i=c.s.indexOf(m.q.slice(0,w),i+1)){const j=c.s.indexOf(m.q.slice(-w),i+w)+w;if(j>=i+2*w&&j-i>N*.6&&j-i<N*1.5+20){best={c,i,j,v:0,d:0,part:true};break L}}
  return best&&N+best.v>=Math.min(20,N+pre.length+post.length)&&N+best.v>=6?{...best,sure:N+best.v}:null;
}
const markAt=(m,f)=>({...m,id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),n:spot(f.c,f.i).u.n,q:f.c.s.slice(f.i,f.j),pre:f.c.s.slice(Math.max(0,f.i-24),f.i),post:f.c.s.slice(f.j,f.j+24),t:f.part?raw(f.c,f.i,f.j):m.t});
window.moaMark={get kind(){return D?.kind||''},get file(){return source?.[0]},load:f=>script(at(f)),offer,stem,parse:b=>Hwp.parse(b),text:markText,find:markFind,at:markAt,all:lsMarks,pn,get list(){return marks},get picked(){return picked},get key(){return D&&mkey?mkey.slice(5):''},get docs(){return docs},get ok(){return!!D&&!isI()&&!isV()},get pages(){return isPdf()?P.length:0},
  memo(id,t){if(!marks.some(m=>m.id===id&&(m.memo||'')!==t))return;change(()=>marks=marks.map(m=>{if(m.id!==id)return m;const{memo,...r}=m;return t?{...r,memo:t}:r}));if($('mdlg').open)listMarks()},
  add(L){L=L.filter(x=>!marks.some(m=>m.n===x.n&&m.q===x.q&&m.pre===x.pre));if(L.length)change(()=>marks.push(...L));return L.length}};
async function shelfRead(id){
  const v=await idb('d'+id);if(!v)throw Error('none');const F=v.map(x=>new File([x.b],x.n,{type:x.t,lastModified:x.m})),w=F.filter(x=>Web.typeOf(x.name)),f=w.length===1?w[0]:F[0];
  if(sniff(new Uint8Array(await f.slice(0,64).arrayBuffer()),f.name))return{pages:[]};
  return fileText(f,F)}
// 문서 파일 하나의 글자. 화면에 연 문서는 건드리지 않는다
async function fileText(f,F=[f]){
  const buf=await f.arrayBuffer(),b=new Uint8Array(buf);let d;
  if(pdfHead(b))d=await openPdf(b,null,true);
  else if(b[0]===0xD0&&b[1]===0xCF)d=await openOle(buf);
  else if(b[0]===0x50&&b[1]===0x4B)d=await openZip(buf,true);
  else if(/\.(csv|tsv)$/i.test(f.name))d=openCsv(b,f.name);
  else d=await openWeb(b,f.name,Web.typeOf(f.name,b),F.filter(x=>x!==f));
  try{
    const out=[];
    for(const[i,p]of d.pages.entries()){
      let L;if(d.kind==='pdf'){await content(p);L=[[p.its.map(x=>x.str+(x.hasEOL?' ':'')).join(''),0]];p.page.cleanup()}
      else L=LEAF(p.node).map(e=>[textNodes(e).map(x=>x.data).join(''),e.closest('header,footer')?1:0]);
      out.push([i+1,p.name||'',L.filter(x=>x[0].trim())]);if(i%20===19)await new Promise(r=>setTimeout(r));
    }
    return{pages:out};
  }finally{close(d)}
}
async function shelfOpen(id,q,n,k){
  const d=docs.find(x=>x.id===id);if(!d)return false;await openDoc(d);if(!D||mkey!=='mark:'+id)return false;const j=job;
  if(mode!=='page')await setMode('page');if(j!==job)return false;$('rbar').hidden=true;
  $('fbar').hidden=false;$('find').setAttribute('aria-pressed',true);$('q').value=q;await search(false);if(j!==job||!hits.length)return false;
  const i=hits.findIndex(h=>h.n===n);go(i<0?0:hits[i+k]?.n===n?i+k:i);return true;
}
// 텍스트 찍기(shot.js)와 번역 대조(pairbox.js)가 쓰는 창구: 보고 있는 그림과 동영상 장면, 파일을 열고 보관하기
const shots=async()=>{if(isV()){D.media.pause();const c=fromMedia(D.media);return c?[new File([await new Promise(k=>c.toBlob(k,'image/jpeg',.92))],'scene.jpg',{type:'image/jpeg'})]:[]}return isI()?Promise.all(D.urls.map(async(u,i)=>{const b=await(await fetch(u)).blob();return new File([b],i+'.img',{type:/^image/.test(b.type)?b.type:'image/jpeg'})})):[]};
const keepFile=async f=>{const[l]=own([f]);await open([l]);const id=docId();if(!id)return false;if(!docs.some(d=>d.id===id)){$('dkeep').click();for(let i=0;i<100&&(docBusy||!docs.some(d=>d.id===id));i++)await new Promise(r=>setTimeout(r,60))}return docs.some(d=>d.id===id)};
// 그림 파일을 연다. HEIC와 TIFF는 해독 모듈로 바꾼다
const images=async f=>{const[l]=own([f]),t=sniff(new Uint8Array(await l.slice(0,64).arrayBuffer()),l.name);if(t?.[0]!=='image')throw Error('not image');try{return(await decode(l,t[1])).map(x=>x.i)}finally{say('')}};
// 폴더에 저장(savedir.js)이 쓴다. files: 지금 보고 있는 것의 원본 파일
window.moaSave={say,act,done(n){doneEd();dispatchEvent(new CustomEvent('moasaved',{detail:n}))},get files(){if(!D||source?.[0]?.name==='Help.md'&&!isV())return[];return isV()?[Q?Q.list[Q.i][0]:D.file].filter(Boolean):source||[]}};
window.moaShelf={images,joiner,shots,keep:keepFile,text:f=>fileText(own([f])[0]),get kind(){return isV()&&D.snd?'sound':D?.kind||''},read:shelfRead,open:shelfOpen,squeeze,idb,get docs(){return docs}};
for(const i of['dlist','tlist'])new MutationObserver(()=>dispatchEvent(new Event('moaside'))).observe($(i),{childList:true});
