// 원문·번역문 읽기. PDF는 글자 정보가 있으면 그대로, 없으면 이 기기에서 글자를 인식한다. 파일을 전송하지 않는다. 텍스트 찍기(shot.js)도 인식과 문단 되살리기를 여기서 쓴다.
const en=window.UILANG==='en',T=(k,e)=>en?e:k;
const at=p=>new URL(p,document.baseURI).href,packs={};
const pack=n=>packs[n]??=fetch(at(`lib/${n}.json`)).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).catch(e=>{delete packs[n];throw e});
const bytes=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
class Data{async fetch({kind,filename}){for(const n of kind==='cMapUrl'?['cmaps-ko','cmaps-etc']:kind==='wasmUrl'?['wasm']:['fonts']){const d=(await pack(n))[filename];if(d)return bytes(d)}throw Error('missing '+filename)}}
let libP;const lib=()=>libP??=import(at('lib/pdf.min.js')).then(m=>{m.GlobalWorkerOptions.workerSrc=at('lib/pdf.worker.min.js');return m});
export class Fail extends Error{}

/* ---------- 글자 인식 ---------- */
export const SCAN={en:[T('영문','Latin letters (English)'),['eng']],ke:[T('한글·영문','Korean and English'),['kor','eng']],zs:[T('중국어(간체)','Chinese (simplified)'),['chi_sim']],kh:[T('한글·한자(번체)','Korean and traditional Chinese'),['kor','chi_tra']]};
const CORE='https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.0/';
const OCRW=`let M,A={};const post=(k,v)=>postMessage([k,v]);
onmessage=async e=>{const {core,sum,strict,langs,data,img,psm}=e.data;try{
  if(!M){const simd=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]));
    const n='tesseract-core-'+(simd?'simd-':'')+'lstm.wasm.js';await partIn(core+n,sum[n],strict);M=await TesseractCore({})}
  for(const [l,b] of data)M.FS.writeFile('./'+l+'.traineddata',b);
  if(!A[langs]){const a=new M.TessBaseAPI();if(a.Init(null,langs,1)===-1)throw Error('init');A[langs]=a}const api=A[langs];
  api.SetVariable('tessedit_pageseg_mode',psm);api.SetVariable('user_defined_dpi','300');
  M.FS.writeFile('/input',new Uint8Array(img));if(api.SetImageFile(1,0)===1)throw Error('image');api.Recognize(null);const text=api.GetUTF8Text();post('done',{text,tsv:api.GetTSVText()});
}catch(x){post('fail',String(x&&x.message||x))}}`;
let ow=null,has=new Set();const tdata={};
export const endOcr=()=>{ow?.terminate();ow=null;has=new Set()};
const gunzip=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
// 그림 한 장 → {text, tsv}. psm 3: 단과 그림을 스스로 가린다. 4: 한 단으로 본다(한글은 3이 줄을 빠뜨리는 일이 있다)
export async function ocr(cv,scan='en',psm='3',langs=(SCAN[scan]||SCAN.en)[1]){
  const data=[];
  for(const l of langs)if(!has.has(l)){tdata[l]??=pack('ocr-'+l).then(p=>gunzip(bytes(p.gz)));try{data.push([l,await tdata[l]])}catch(e){console.error(e);delete tdata[l];throw new Fail(T('인식 데이터를 받지 못했습니다. 인터넷 연결을 확인하세요.','Could not get the recognition data. Check your internet connection.'))}}
  const img=await(await new Promise(k=>cv.toBlob(k,'image/png'))).arrayBuffer();
  if(!ow){const u=URL.createObjectURL(new Blob([PARTW,OCRW],{type:'text/javascript'}));ow=new Worker(u);setTimeout(()=>URL.revokeObjectURL(u),5000)}
  const w=ow;return new Promise((ok,no)=>{const bad=v=>{console.error('ocr',v);endOcr();no(new Fail(/part changed/.test(v)?T('받은 부품이 확인해 둔 것과 달라 쓰지 않았습니다. 새 판이 있는지 확인하고 다시 해 보세요.','A downloaded part did not match the checked copy, so it was not used. Check for a new version and try again.'):/import|network|load/i.test(v)?T('인식 엔진을 받지 못했습니다. 인터넷 연결을 확인하세요.','Could not get the recognition engine. Check your internet connection.'):T('이 브라우저에서 글자 인식을 실행하지 못했습니다. Chrome에서 해 보세요.','Text recognition could not run in this browser. Try Chrome.')))};
    w.onmessage=({data:[k,v]})=>{if(k==='done'){langs.forEach(l=>has.add(l));ok(v)}else bad(v)};w.onerror=e=>bad(e.message||'');w.postMessage({core:CORE,sum:Object.fromEntries(['lstm.wasm.js','simd-lstm.wasm.js'].map(x=>'tesseract-core-'+x).map(x=>[x,partHash(CORE+x)])),strict:!!(window.frameElement?.ownerDocument||document).querySelector('[data-pwa],[data-rec]'),langs:langs.join('+'),data,img,psm})});
}
const mid=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?s[s.length>>1]:0};
// 낱말 수. 한자와 가나는 띄어 쓰지 않으므로 세 글자를 한 낱말로 친다
const count=t=>Math.max(t.split(' ').length,Math.round((t.match(/[\p{Script=Han}ぁ-ヿ]/gu)||[]).length/3));
// 줄: {x, r, y(글자 아랫선), t, n(낱말 수), c(신뢰도), w: [{a, b, c, box}] 낱말마다 줄 안의 자리와 그림 속 자리}
// 엔진은 한글을 글자마다 따로 주므로, 띄어쓰기는 글 출력에서 가져온다
// 신뢰도가 낮은 줄은 얼룩이나 그림이다. 절 제목(12c — …)처럼 짧아 신뢰도가 낮게 나오는 줄은 남긴다
const sure=(l,min)=>l.c>=min||/^\w{2,4} [-–—·] \S/.test(l.t);
export function ocrLines({text,tsv},min=70){
  const G=new Map();for(const row of tsv.split('\n')){const c=row.split('\t');if(c[0]!=='5'||!c[11]?.trim())continue;const k=c[2]+'/'+c[3]+'/'+c[4];if(!G.has(k))G.set(k,[]);G.get(k).push({x:+c[6],t0:+c[7],y:+c[7]+ +c[9],r:+c[6]+ +c[8],c:+c[10],t:c[11].trim()})}
  const L=text.split('\n').map(t=>t.replace(/\s+/g,' ').trim()).filter(Boolean),bare=s=>s.replace(/\s/g,'');let p=0;
  return[...G.values()].map(w=>{
    const z=bare(w.map(a=>a.t).join(''));let q=p;while(q<L.length&&q<p+6&&bare(L[q])!==z)q++;let t;if(q<L.length&&bare(L[q])===z){t=L[q];p=q+1}else t=w.map(a=>a.t).join(' ');
    // 띄어 쓴 어절(한자는 한 글자)마다 자리와 신뢰도를 모은다
    const W=[...t.matchAll(/\p{Script=Han}|[^\s\p{Script=Han}]+/gu)].map(m=>({a:m.index,b:m.index+m[0].length,c:100}));let k=0,at=0;for(const a of w){const n=bare(a.t).length,d=(a.r-a.x)/n;for(let i=0;i<n&&at<t.length;i++){while(at<t.length&&/\s/.test(t[at]))at++;while(k<W.length-1&&W[k].b<=at)k++;const o=W[k],x=a.x+d*i,r=x+d;o.c=Math.min(o.c,a.c);o.box=o.box?[Math.min(o.box[0],x),Math.min(o.box[1],a.t0),Math.max(o.box[2],r),Math.max(o.box[3],a.y)]:[x,a.t0,r,a.y];at++}}
    return{x:Math.min(...w.map(a=>a.x)),r:Math.max(...w.map(a=>a.r)),y:mid(w.map(a=>a.y)),t,n:count(t),c:w.reduce((s,a)=>s+a.c,0)/w.length,w:W}}).filter(l=>/[\p{L}\p{N}]/u.test(l.t)&&l.w.some(w=>w.box)&&sure(l,min)).sort((a,b)=>a.y-b.y);
}
// 글이 놓인 단의 왼쪽·오른쪽 끝과 글자 높이. 줄의 3분의 1 이상이 지나는 자리만 단으로 본다
function column(L){
  const G=L.filter(l=>l.n>2);if(G.length<5)return null;const h=mid(G.map(l=>mid(l.w.filter(w=>w.box).map(w=>w.box[3]-w.box[1])))),W=Math.max(...G.map(l=>l.r)),N=200,C=new Float32Array(N+1);for(const l of G){const I=new Set();for(const w of l.w)if(w.box)for(let i=Math.floor(w.box[0]/W*N);i<=w.box[2]/W*N;i++)I.add(i);for(const i of I)C[i]++}
  const on=i=>C[i]>=G.length*.34;let a=0,b=N;while(a<N&&!on(a))a++;while(b>a&&!on(b))b--;return b>a?[a/N*W,(b+1)/N*W,h]:null;
}
// 옆면에 걸친 글, 그림이나 얼룩에서 나온 글을 뺀다
function tidy(L,W){
  const c=column(L),ko=L.filter(l=>/[가-힣]/.test(l.t)).length>L.length*.6;
  if(c)for(const l of L){const far=w=>{if(!w.box)return false;const x=(w.box[0]+w.box[2])/2,out=x<c[0]-c[2]*1.5||x>c[1]+c[2]*1.5;return out&&(w.c<75||w.box[2]>W*.97||w.box[0]<W*.03)},K=l.w.filter(w=>!far(w));if(K.length===l.w.length)continue;let s='',z=-1;const w2=[];for(const w of K){if(s&&w.a!==z)s+=' ';z=w.b;const t=l.t.slice(w.a,w.b);w2.push({...w,a:s.length,b:s.length+t.length});s+=t}l.t=s;l.w=w2;l.n=count(s);const B=w2.filter(w=>w.box);if(B.length){l.x=Math.min(...B.map(w=>w.box[0]));l.r=Math.max(...B.map(w=>w.box[2]))}}
  return L.filter(l=>{const t=l.t.replace(/[^\p{L}\p{N}]/gu,'');if(!t)return false;if(/^\d{1,4}$/.test(t))return l.c>=60;
    if(ko&&!/[가-힣]/.test(t)&&(t.length<4&&l.c<85||l.c<60))return false;return true});
}
// 한자 줄마다 병음 줄이 딸린 책이면 병음을 뺀다. 줄 끝에 떨어져 붙은 한두 글자의 얼룩도 지운다
function noPinyin(L){
  const h=l=>(l.t.match(/\p{Script=Han}/gu)||[]).length,z=l=>h(l)>=Math.max(1,.25*(l.t.match(/[\p{L}\p{N}]/gu)||[]).length),num=l=>/^\W*\d{1,4}\W*$/.test(l.t),S=[...L].sort((a,b)=>a.y-b.y);let q=0;for(let i=1;i<S.length;i++)if(z(S[i-1])&&!z(S[i])&&!num(S[i]))q++;
  const O=q>=3&&q>=S.filter(z).length*.4?S.filter(l=>z(l)||num(l)):S;
  for(const l of O){while(l.w.length>1){const a=l.w.at(-2),b=l.w.at(-1);if(!a.box||!b.box||b.box[0]-a.box[2]<(a.box[3]-a.box[1])*1.1||b.b-b.a>3)break;l.w.pop();l.t=l.t.slice(0,a.b);l.r=a.box[2]}l.n=count(l.t)}return O;
}
// 그림 한 장의 줄들. 한글이 있는 글은 한글만으로도 한 번 더 읽어, 겹치는 낱말마다 신뢰도가 높은 쪽을 고른다
// (여러 글자를 함께 읽으면 한글을 로마자로 잘못 읽는 일이 있고, 한글만 읽으면 로마자를 틀린다)
export async function readLines(cv,scan,psm,min,photo=false){
  const clean=L=>{const x=L.filter(l=>sure(l,min));return photo?tidy(x,cv.width):x};let A=ocrLines(await ocr(cv,scan,psm),0);if(scan==='en')return clean(A);
  if(scan==='zs'){ // 글이 있는 단만 잘라 다시 읽으면 옆면이나 그림자에 덜 흔들린다
    const L=noPinyin(clean(A)),c=column(L);if(!c||c[1]-c[0]>cv.width*.93)return L;const a=Math.max(0,Math.round(c[0]-c[2]*1.2)),b=Math.min(cv.width,Math.round(c[1]+c[2]*1.2)),k=document.createElement('canvas');k.width=b-a;k.height=cv.height;k.getContext('2d').drawImage(cv,-a,0);
    A=ocrLines(await ocr(k,scan,psm),0);k.width=0;for(const l of A){l.x+=a;l.r+=a;for(const w of l.w)if(w.box){w.box[0]+=a;w.box[2]+=a}}return noPinyin(clean(A));
  }
  const B=ocrLines(await ocr(cv,scan,psm,['kor']),0),top=l=>Math.min(...l.w.filter(w=>w.box).map(w=>w.box[1])),bot=l=>Math.max(...l.w.filter(w=>w.box).map(w=>w.box[3])),used=new Set(),out=[];
  for(const a of A){
    const t=top(a),b=bot(a),j=B.findIndex((x,i)=>!used.has(i)&&Math.min(b,bot(x))-Math.max(t,top(x))>Math.min(b-t,bot(x)-top(x))*.6&&Math.min(a.r,x.r)-Math.max(a.x,x.x)>0);if(j<0){out.push(a);continue}used.add(j);const L=B[j];
    // 가로로 겹치는 낱말끼리 묶는다
    const I=[...a.w.map(w=>({w,s:0,t:a.t.slice(w.a,w.b)})),...L.w.map(w=>({w,s:1,t:L.t.slice(w.a,w.b)}))].filter(x=>x.w.box).sort((x,y)=>x.w.box[0]-y.w.box[0]),G=[];
    for(const x of I){const g=G.at(-1),hit=g&&g.I.some(y=>y.s!==x.s&&Math.min(y.w.box[2],x.w.box[2])-Math.max(y.w.box[0],x.w.box[0])>.35*Math.min(y.w.box[2]-y.w.box[0],x.w.box[2]-x.w.box[0]));if(hit)g.I.push(x);else G.push({I:[x]})}
    let s='',z=null;const W=[];
    for(const g of G){const S=[0,1].map(k=>g.I.filter(x=>x.s===k)),sc=S.map((l,k)=>{if(!l.length)return-1;const n=l.reduce((q,x)=>q+x.t.length,0),t=l.map(x=>x.t).join('');let c=l.reduce((q,x)=>q+x.w.c*x.t.length,0)/n;if(k&&/[가-힣]/.test(t))c+=10;if(!k&&/\p{Script=Han}/u.test(t))c+=4;if(/[ㄱ-ㅣ]/.test(t))c-=15;if(/[|\\¢°@{}#]/.test(t))c-=12;if(/\d[A-Za-z]|[A-Za-z]\d/.test(t))c-=10;if(/\d{5,}/.test(t)&&/[A-Za-z(]/.test(t))c-=10;return c});
      for(const x of S[sc[1]>=sc[0]?1:0]){if(s&&!(z&&z.s===x.s&&z.w.b===x.w.a))s+=' ';z=x;W.push({...x.w,a:s.length,b:s.length+x.t.length});s+=x.t}}
    out.push({...a,t:s,w:W,n:count(s),c:W.reduce((q,w)=>q+w.c,0)/(W.length||1),x:Math.min(a.x,L.x),r:Math.max(a.r,L.r)});
  }
  B.forEach((l,i)=>{if(!used.has(i))out.push(l)});return clean(out).sort((a,b)=>a.y-b.y);
}
function itemLines(items,H){
  const I=items.filter(i=>i.str?.trim()).map(i=>({x:i.transform[4],y:H-i.transform[5],w:i.width,h:Math.hypot(i.transform[2],i.transform[3])||i.height,t:i.str})),L=[];
  for(const i of I){if(L.slice(-3).some(l=>l.I.some(o=>o.t===i.t&&Math.abs(o.x-i.x)<i.h*.3&&Math.abs(o.y-i.y)<i.h*.3)))continue; // 굵게 보이려고 겹쳐 찍은 글자
    const l=L.findLast(l=>Math.abs(l.y-i.y)<Math.max(l.h,i.h)*.45&&i.x-l.r<l.h*4&&l.x-i.x<l.h*4);if(l){l.I.push(i);l.r=Math.max(l.r,i.x+i.w);l.x=Math.min(l.x,i.x);if(i.h>l.h){l.h=i.h;l.y=i.y}}else L.push({I:[i],x:i.x,r:i.x+i.w,y:i.y,h:i.h})}
  return L.map(l=>{l.I.sort((a,b)=>a.x-b.x);let t='',e=null;for(const i of l.I){if(e!==null&&i.x-e>l.h*.12&&!/\s$/.test(t))t+=' ';t+=i.t;e=i.x+i.w}t=t.replace(/\s+/g,' ').trim();return{x:l.x,r:l.r,y:l.y,t,n:count(t),c:100}}).sort((a,b)=>a.y-b.y);
}

// 쪽마다의 줄에서 문단을 되살린다: 머리글·쪽 번호·각주·그림 글자를 빼고, 들여쓰기와 간격으로 나눈다. 길이는 모두 줄 간격(P)을 1로 본다
// 한글은 낱말 가운데에서도 줄이 바뀐다. 모아글방 본체(app.js의 joiner)가 가진 줄 잇기 규칙을 함께 쓴다
const glue=(()=>{try{return(window.moaShelf||parent.moaShelf)?.joiner||null}catch{return null}})();
// 한두 쪽뿐이면 그 규칙이 쓸 근거가 모자란다. 줄 끝에 한 글자짜리 조각이 유난히 많으면 낱말 가운데에서 줄을 바꾼 책이다
function joins(P){
  const base=glue?glue(P):()=>false,E=P.flatMap(p=>p.slice(0,-1).map((l,i)=>[l.t,p[i+1].t])).filter(([a,b])=>/[가-힣]$/.test(a)&&/^[가-힣]/.test(b)),last=t=>t.split(' ').at(-1),one=E.filter(([a])=>/^[가-힣]$/.test(last(a))).length,W=new Set(P.flat().flatMap(l=>l.t.split(' ').slice(1,-1)));
  if(one<3||one<E.length*.25)return base;return(a,b)=>base(a,b)||/[가-힣]$/.test(a)&&/^[가-힣]/.test(b)&&last(a).length===1&&!(W.has(last(a))&&W.has(b.split(' ')[0]));
}
// 여러 쪽의 맨 위나 맨 아래에 되풀이되는 줄(책 이름, 장 이름, 만든 이). 쪽 번호만 다른 것도 같은 줄로 본다
function running(pages){
  if(pages.length<4)return pages;const key=l=>l.t.replace(/\d+/g,'#').replace(/\s+/g,'').toLowerCase(),C=new Map(),edge=L=>new Set([...L.slice(0,3),...L.slice(-2)]);for(const L of pages)for(const k of new Set([...edge(L)].map(key)))C.set(k,(C.get(k)||0)+1);
  // 문장으로 끝나고 이웃 줄과 떨어져 있지도 않은 줄은 되풀이되어도 본문이다(후렴, 되풀이되는 물음)
  const G=pages.flatMap(L=>L.slice(1).map((l,i)=>l.y-L[i].y)).filter(g=>g>0).sort((a,b)=>a-b),g0=G[G.length>>1]||1,said=(L,l)=>{if(!/[\p{L}]{2}.*(?:\p{L}[?!？！]|(?:다|요|까|라|네|죠|[\p{Ll}\p{Script=Han}])[.。])["”’」』)]*$/u.test(l.t)||/https?:|www\.|\.(?:com|org|net)\b|©/i.test(l.t))return false;const i=L.indexOf(l),d=i<3?L[i+1]&&L[i+1].y-l.y:L[i-1]&&l.y-L[i-1].y;return!!d&&d<g0*1.45};
  return pages.map(L=>{const E=edge(L);return L.filter(l=>said(L,l)||!(E.has(l)&&l.t.length<70&&!/^\W?\d{1,4}\W?$/.test(l.t)&&C.get(key(l))>=(l.n>4?Math.max(4,pages.length*.3):4)))});
}
export function paragraphs(pages){
  pages=running(pages);
  const gaps=pages.flatMap(L=>L.slice(1).map((l,i)=>l.y-L[i].y)).filter(g=>g>0),P=(()=>{const b=new Map();const wid=pages.flat().filter(l=>l.n>4);const u=mid(gaps)||1;for(const g of gaps)if(g<u*2&&g>u*.4){const k=Math.round(g/u*25);b.set(k,(b.get(k)||0)+1+(b.get(k-1)||0)*.01)}const k=[...b].sort((a,b)=>b[1]-a[1])[0]?.[0]||25;return k*u/25})();
  // 머리글과 바닥글: 여러 쪽에서 같은 높이에 있고 본문과 떨어진 첫 줄·끝줄
  // 본문이 시작하고 끝나는 높이는 쪽마다 같다. 거기서 두 줄 넘게 떨어진 위아래 줄은 머리글과 쪽 번호이다
  const often=A=>{const V=A.filter(v=>v!==undefined);return V.reduce((b,v)=>{const n=V.filter(w=>Math.abs(w-v)<P*.6).length;return n>b[1]?[v,n]:b},[0,0])},[T,tn]=often(pages.map(L=>(L.find((l,i)=>i<4&&l.n>4)||L[0])?.y)),num=[];
  const body=pages.map((L,i)=>{let a=0,b=L.length;while(tn>1&&a<b&&L[a].y<T-P*2)a++;
    while(b>a&&/^\W?\d{1,4}\W?$/.test(L[b-1].t)&&(b-a<2||L[b-1].y-L[b-2].y>P*1.3))b--;
    for(const l of[...L.slice(0,a),...L.slice(b)]){const m=/^(\d{1,4})(?!\s*[-–—.])\b|\b(\d{1,4})$/.exec(l.t);if(m)num.push(+(m[1]||m[2])-i)}return L.slice(a,b)});
  const off=(()=>{const c=new Map();for(const n of num)c.set(n,(c.get(n)||0)+1);const t=[...c].sort((a,b)=>b[1]-a[1])[0];return t&&t[1]>=Math.min(2,pages.length)?t[0]:1})();
  const out=[],notes=[],all0=body.flat().map(l=>l.t).join(' '),glued=joins(body);let cur=null;
  const low=often(body.map(L=>L.at(-1)?.y))[0];let shortPage=false; // 앞쪽이 덜 찬 채 끝났으면 새 쪽은 새 문단이다
  body.forEach((L0,pi)=>{
    let L=L0,k=L.length;if(pages.length>5&&shortPage&&cur){cur=null}shortPage=!!L.length&&L.at(-1).y<low-P*3.5;
    // 각주: 번호로 시작하고 거기부터 줄 간격이 본문보다 좁다
    for(let a=Math.floor(L.length/3);a<L.length;a++)if(/^[0-9gl*†]{1,2}[.,]?\s?\S/.test(L[a].t)&&!/^\d+\s*$/.test(L[a].t)){const g=L.slice(a+1).map((l,i)=>l.y-L[a+i].y);const above=a?L[a].y-L[a-1].y:0;if(g.length>1&&mid(g)<P*.92||/^\d{1,3}[.,]/.test(L[a].t)&&above>P*1.7&&g.every(v=>v<P*1.2)&&g.length<12){k=a;break}}
    if(k<L.length)noteLines(L.slice(k).map(l=>l.t),pi+off);L=L.slice(0,k);
    const W=mid(L.filter(l=>l.n>4).map(l=>l.r-l.x)),R=mid(L.filter(l=>l.n>4).map(l=>l.r));let prev=null;
    for(const l of L){
      if(l.n<3&&l.r-l.x<P*4.3&&!/\w{4}|[가-힣]{2}|\p{Script=Han}{2}/u.test(l.t)&&!/\d[a-z]?\s*[-–—·.]/.test(l.t))continue;if(/^(Figure|Fig\.|Table|그림|표)\s*\d+\W{0,2}\d?$/i.test(l.t))continue;
      const near=L.filter(m=>Math.abs(m.y-l.y)<P*2.4).map(m=>m.x),base=near.reduce((b,v)=>{const s=near.reduce((t,w)=>t+Math.abs(v-w),0);return s<b[1]?[v,s]:b},[l.x,Infinity])[0];
      const head=l.n<12&&/^\w?\d{1,3}[a-z]?\s?[-–—·+]\s?\S/.test(l.t)&&l.r-l.x<W*.85,gap=prev&&l.y-prev.y>P*1.45,ind=l.x-base>P*.5&&l.x-base<P*1.4,item=/^(\d{1,2}\.|[•▪–])\s/.test(l.t);
      if(!cur||head||cur.head||item||ind&&!prev?.item&&!(cur.item&&!gap)||gap&&(prev.r<R-P||l.x<base-P*.1||/[가-힣\p{Script=Han}].*[.!?。！？…]["”’')\]」』]*$/u.test(prev.t))){cur={t:[l.t],p:pi+off,head,item};out.push(cur)}else cur.t.push(l.t);
      prev=l;prev.item=item;
    }
  });
  // 각주 묶음을 번호로 나눈다. 번호는 차례대로 커지므로 본문 속 숫자나 잘못 읽은 번호(9를 g로)를 가려낼 수 있다. 번호 없이 시작하면 앞쪽 각주가 이어진 것이다
  function noteLines(T,p){
    let cur=null;const last=()=>notes.at(-1)?.n||0;
    T.forEach((t,i)=>{const m=/^([\dglIO]{1,3})[.,]?["”]?\s?(?=\S)/.exec(t);let n=m&&/\d/.test(m[1])?+m[1].replace(/[lI]/g,'1').replace(/O/g,'0').replace(/g/g,'9'):m&&/^g[.,]/.test(t)?9:0;
      const ok=n&&(n===last()+1||i===0&&(n>last()||n===1)||n===1&&last()>1&&/^1[.,]/.test(t)||n>last()&&n<=last()+3&&/^\d+[.,]\s/.test(t));
      if(ok){const q=/^[\dglIO]{1,3}[.,]?(["”])\s/.exec(t);cur={n,p,L:[(q?'“':'')+t.slice(m[0].length)]};notes.push(cur)}else if(cur)cur.L.push(t);else if(notes.length)notes.at(-1).L.push(t)})}
  function join(a){let s='',z='';for(const t of a){const g=z&&glued(z,t);z=t;const m=/([\p{L}]+)-$/u.exec(s),w=/^[\p{Ll}]+/u.exec(t);if(m&&w&&/\p{Ll}$/u.test(m[1]))s=(all0.includes(m[1]+'-'+w[0])||/^\p{Ll}+-\p{L}/u.test(t)?s:s.slice(0,-1))+t;else s+=(!s||/[\p{Script=Han}ぁ-ヿ、。，；：？！」』”’）》]$/u.test(s)&&/^[\p{Script=Han}ぁ-ヿ「『“‘（《]/u.test(t)||g?'':' ')+t}return s}
  return{list:out.map(o=>({t:join(o.t).replace(/^[tlI|](?=\d[a-z]?\s?[-–—·]\s)/,'1').replace(/^[‘'](?=[A-Z])(?!.*[’'](\s|$))/,'').trim(),p:o.p,...(o.head?{h:1}:{})})).filter(o=>o.t),notes:notes.map(({n,p,L})=>({n,p,t:join(L)}))};
}

// 글자 정보가 없는 PDF를 한 쪽씩 읽는다(소리로 읽기). read(i, 글자 종류) → 그 쪽의 글
export async function pdfPages(buf){
  const L=await lib(),task=L.getDocument({data:new Uint8Array(buf),isEvalSupported:false,enableXfa:false,cMapUrl:at('lib/'),cMapPacked:true,standardFontDataUrl:at('lib/'),wasmUrl:at('lib/'),BinaryDataFactory:Data,useWorkerFetch:false});task.onPassword=()=>{task.destroy()};const doc=await task.promise;let shut=false;
  return{N:doc.numPages,close(){shut=true;endOcr();task.destroy().catch(()=>{})},async read(i,scan){
    if(shut)throw Error('closed');const p=await doc.getPage(i),b=p.getViewport({scale:1}),v=p.getViewport({scale:Math.min(300/72,Math.sqrt(12e6/(b.width*b.height)))}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await p.render({canvas:c,viewport:v}).promise;
    const l=await readLines(c,scan,scan==='en'?'3':'4',scan==='en'?70:45);c.width=c.height=0;p.cleanup();const r=paragraphs([l]);return[...r.list.map(o=>o.t),...r.notes.map(n=>n.n+'. '+n.t)].join('\n')}};
}

// 쪽에 큰 그림이 있는가(빈 쪽은 읽지 않는다)
async function pictured(L,doc,i){try{const p=await doc.getPage(i),o=await p.getOperatorList(),O=L.OPS,K=new Set([O.paintImageXObject,O.paintInlineImageXObject,O.paintImageMaskXObject,O.paintImageXObjectRepeat,O.paintImageMaskXObjectGroup,O.paintInlineImageXObjectGroup]);p.cleanup();return o.fnArray.some(f=>K.has(f))}catch(e){console.error(e);return true}}
export async function readPdf(buf,tell,alive,scan='en'){
  const L=await lib().catch(()=>{throw new Fail(T('PDF 모듈을 불러오지 못했습니다. 인터넷 연결을 확인하세요.','Could not load the PDF module. Check your internet connection.'))}),task=L.getDocument({data:new Uint8Array(buf),isEvalSupported:false,enableXfa:false,cMapUrl:at('lib/'),cMapPacked:true,standardFontDataUrl:at('lib/'),wasmUrl:at('lib/'),BinaryDataFactory:Data,useWorkerFetch:false});
  task.onPassword=()=>{task.destroy()};let doc;try{doc=await task.promise}catch(e){console.error(e);throw new Fail(T('PDF를 열 수 없습니다. 암호가 걸려 있거나 손상된 파일일 수 있습니다.','This PDF cannot be opened. It may be password-protected or damaged.'))}
  try{
    const N=doc.numPages,pages=[],n0=[],odd=new Set();
    for(let i=1;i<=N;i++){tell(T(`글자를 꺼내는 중… ${i}/${N}쪽`,`Reading text… page ${i} of ${N}`),i/N);const p=await doc.getPage(i),v=p.getViewport({scale:1}),t=await p.getTextContent();if(!alive())throw new Fail(T('취소했습니다.','Cancelled.'));if(badText(t.items)){odd.add(i);t.items=[]}n0.push(t.items.reduce((n,x)=>n+(x.str||'').trim().length,0));pages.push(itemLines(t.items,v.height));p.cleanup()}
    const seen=async(i,scan)=>{
      const p=await doc.getPage(i),b=p.getViewport({scale:1}),s=Math.min(300/72,Math.sqrt(12e6/(b.width*b.height))),v=p.getViewport({scale:s}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;
      const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await p.render({canvas:c,viewport:v}).promise;if(!alive())throw new Fail(T('취소했습니다.','Cancelled.'));const l=await readLines(c,scan,scan==='en'?'3':'4',scan==='en'?70:45);c.width=c.height=0;p.cleanup();if(!alive())throw new Fail(T('취소했습니다.','Cancelled.'));return{l,s}};
    if(n0.reduce((a,b)=>a+b,0)/N>=100){
      // 글자가 있는 PDF에 그림으로만 된 쪽이 섞여 있으면 그 쪽은 글자를 읽어 넣는다. 글이 적게 읽히면 삽화로 보고 그대로 둔다
      const bare=[],read=[],lack=[];for(let i=1;i<=N;i++)if(n0[i-1]<40&&(odd.has(i)||await pictured(L,doc,i)))bare.push(i);
      const all=pages.flat().map(l=>l.t).join(''),k=(all.match(/[가-힣]/g)||[]).length>all.length*.25&&scan==='en'?'ke':scan;
      for(const[q,i]of bare.entries()){tell(T(`그림으로 된 쪽의 글자를 읽는 중… ${q+1}/${bare.length}`,`Recognizing scanned pages… ${q+1} of ${bare.length}`),q/bare.length);
        try{const{l,s}=await seen(i,k);if(l.reduce((n,x)=>n+x.t.replace(/\s/g,'').length,0)>=80){pages[i-1]=l.map(o=>({...o,x:o.x/s,r:o.r/s,y:o.y/s}));read.push(i)}}catch(e){if(!alive()||e instanceof Fail&&bare.length===q)throw e;console.error(e);lack.push(...bare.slice(q));break}}
      return{...paragraphs(pages),ocr:read.length>0,pages:N,...(read.length?{part:read}:{}),...(lack.length?{lack}:{})}}
    pages.length=0;const t0=performance.now();
    for(let i=1;i<=N;i++){
      const left=i>2?Math.ceil((performance.now()-t0)/(i-1)*(N-i+1)/1000):0;tell(T(`글자 정보가 없는 PDF입니다. ${SCAN[scan][0]}${scan==='zs'||scan==='kh'?'를':'을'} 읽는 중… ${i}/${N}쪽${left?` (약 ${left<60?left+'초':Math.ceil(left/60)+'분'} 남음)`:''}`,`Scanned PDF. Recognizing text… page ${i} of ${N}${left?` (about ${left<60?left+' sec':Math.ceil(left/60)+' min'} left)`:''}`),(i-1)/N);
      pages.push((await seen(i,scan)).l);
    }
    return{...paragraphs(pages),ocr:true,pages:N};
  }finally{endOcr();task.destroy().catch(()=>{})}
}

// DOCX 본문의 문단과 각주. 각주 ref는 {i: 몇 번째 문단, at: 그 문단의 몇 번째 글자 뒤}
export async function readDocx(buf){
  const z=await JSZip.loadAsync(buf).catch(()=>{throw new Fail(T('DOCX 파일을 열 수 없습니다.','This DOCX cannot be opened.'))}),n=Object.keys(z.files).find(n=>/^word\/document\d*\.xml$/.test(n));if(!n)throw new Fail(T('DOCX 문서가 아닙니다.','This is not a DOCX document.'));
  const dom=async f=>{const t=await z.file(f)?.async('string');if(!t)return null;const x=new DOMParser().parseFromString(t.replace(/^\ufeff/,''),'application/xml');return x.querySelector('parsererror')?null:x},x=await dom(n);if(!x)throw new Fail(T('문서 구조를 읽지 못했습니다.','The document structure could not be read.'));
  const W=x.documentElement.namespaceURI,MARK='\uFFFF',N={};
  const textIn=p=>{const refs=[];let t='';const walk=q=>{for(const e of q.children)if(e.namespaceURI===W)switch(e.localName){case't':t+=e.textContent;break;case'tab':case'br':case'cr':t+=' ';break;case'noBreakHyphen':t+='‑';break;case'footnoteReference':case'endnoteReference':t+=MARK;refs.push(e.localName[0]+e.getAttributeNS(W,'id'));break;case'del':case'moveFrom':case'pPr':case'rPr':case'txbxContent':break;default:walk(e)}};walk(p);return{t,refs}};
  for(const k of['footnote','endnote']){const y=await dom(`word/${k}s.xml`);if(y)for(const f of y.getElementsByTagNameNS(W,k))if(!/separator/i.test(f.getAttributeNS(W,'type')||''))N[k[0]+f.getAttributeNS(W,'id')]=[...f.getElementsByTagNameNS(W,'p')].map(p=>textIn(p).t).join(' ').replace(/\s+/g,' ').trim()}
  const out=[],notes=[];
  for(const p of x.getElementsByTagNameNS(W,'p')){
    let skip=false;for(let e=p.parentNode;e?.nodeType===1;e=e.parentNode)if(/^(txbxContent|Fallback|del|moveFrom)$/.test(e.localName))skip=true;if(skip)continue;
    const{t:t0,refs}=textIn(p),t=t0.replace(/\s+/g,' ').replace(/^ +| +$/g,'');if(!t.replaceAll(MARK,'').trim()&&!refs.length)continue;
    let s='',q=0;const at=[];for(const c of t)if(c===MARK)at.push(s.length);else if(!(c===' '&&(!s||s.endsWith(' '))))s+=c;
    s=s.trimEnd();if(s)out.push({t:s});for(const r of refs){const a=at[q++];if(N[r])notes.push({n:notes.length+1,t:N[r],ref:{i:out.length-1,at:s?Math.min(a,s.length):out.at(-1)?.t.length||0}})}
  }
  return{list:out,notes:notes.filter(v=>v.ref.i>=0)};
}
// 빈 줄이 없으면 줄마다 문단으로 보되, 줄이 문장 가운데에서 자꾸 끊기면(복사한 글이나 찍은 글) 이어 붙인다
export function readText(s){
  s=s.replace(/\r\n?/g,'\n');const B=s.split(/\n\s*\n/).filter(t=>t.trim()),END=/[.!?。！？…:：]["”’'」』)\]]*$/;
  const flow=t=>{const L=t.split('\n').filter(x=>x.trim());if(L.length<3)return L;const R=L.map(x=>x.trim()),m=Math.max(...R.map(x=>x.length)),cut=R.slice(0,-1).filter(x=>!END.test(x)).length;if(m>160||cut<(R.length-1)*.4)return R;
    const o=[];let z=null;R.forEach((x,i)=>{if(z!==null&&!(END.test(z)&&z.length<m*.85)&&!/^[\s　]{2,}\S/.test(L[i])){const g=/[\p{Script=Han}ぁ-ヿ，。；：？！、」』”’]$/u.test(z)&&/^[\p{Script=Han}ぁ-ヿ「『“‘]/u.test(x);o[o.length-1]+=(g?'':' ')+x}else o.push(x);z=x});return o};
  const L=B.length>3?B.map(t=>flow(t).join('\n')).flatMap(t=>t.split('\n')):B.flatMap(flow);return{list:L.map(t=>({t:t.replace(/\s+/g,' ').trim()})).filter(x=>x.t),notes:[]};
}
