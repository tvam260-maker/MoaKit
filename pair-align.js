// 글자의 종류로 언어를 어림한다. 로마자 언어는 흔한 낱말로 가린다. 모르면 ''
const COMMON={en:/\b(the|of|and|is|that|to)\b/gi,de:/\b(der|die|das|und|ist|nicht|ein|zu)\b/gi,fr:/\b(le|la|les|des|et|est|une|que|dans)\b/gi,es:/\b(el|los|las|del|y|que|una|por)\b/gi};
export function langOf(t){
  t=t.slice(0,60000);const n=r=>(t.match(r)||[]).length,H=n(/[가-힣]/g),J=n(/[ぁ-ヿ]/g),A=n(/\p{Script=Han}/gu),L=n(/\p{Script=Latin}/gu),C=n(/\p{Script=Cyrillic}/gu),G=n(/\p{Script=Greek}/gu),all=H+J+A+L+C+G;if(!all)return'';
  if(H/all>.12)return'ko';if(J/all>.08)return'ja';if((A*3)/(A*3+L+C+G)>.5)return'zh';if(C/all>.5)return'ru';if(G/all>.5)return'el';
  return Object.entries(COMMON).map(([k,r])=>[k,n(r)]).sort((a,b)=>b[1]-a[1]).filter(x=>x[1]>2)[0]?.[0]||'';
}
// 한자의 한글 독음: 한국어 정렬 순서에서 한자는 같은 소리의 한글 바로 뒤에 온다. 표를 싣지 않고 브라우저의 정렬 규칙에서 얻는다
let rd;const RD=new Map();
export function reading(h){
  if(rd===undefined){rd=null;try{const c=new Intl.Collator('ko'),f=x=>{let a=0xAC00,b=0xD7A4;while(a<b){const m=a+b>>1;if(c.compare(String.fromCharCode(m),x)<=0)a=m+1;else b=m}return a>0xAC00?String.fromCharCode(a-1):''};if(f('國')==='국'&&f('心')==='심')rd=f}catch{}}
  if(!rd)return'';if(!RD.has(h)){const r=rd(h);RD.set(h,r==='힣'?'':r)}return RD.get(h);
}
const START={녀:'여',뇨:'요',뉴:'유',니:'이',랴:'야',려:'여',례:'예',료:'요',류:'유',리:'이',라:'나',래:'내',로:'노',뢰:'뇌',루:'누',릉:'능',량:'양',력:'역',련:'연',렬:'열',렴:'염',령:'영',륜:'윤',률:'율',륙:'육',림:'임',립:'입'};
// 한자가 있는 글의 두 글자 낱말. 한글 쪽과 견주려고 독음으로 바꾼 것도 함께 준다
const pairsOf=(s,ko)=>{const o=new Set();for(const m of s.matchAll(/\p{Script=Han}{2,}/gu)){const w=[...m[0]];for(let i=1;i<w.length;i++){o.add(w[i-1]+w[i]);const a=reading(w[i-1]),b=reading(w[i]);if(a&&b){o.add(a+b);if(START[a])o.add(START[a]+b)}}}if(ko)for(const m of s.matchAll(/[가-힣]{2,}/g))for(let i=1;i<m[0].length;i++)o.add(m[0][i-1]+m[0][i]);return o};
// 문단 짝짓기: 길이의 비율, 숫자와 로마자 낱말, 한자어(독음 포함), 제목 번호를 견주어 전체 비용이 가장 작은 짝을 고른다(Gale-Church 방식)
const toks=s=>new Set(s.toLowerCase().match(/[a-z]{2,}|\d+[a-z]?/g)||[]);
const lead=s=>/^\W?(\d{1,3}[a-z]?)\s?[-–—·.+)]/.exec(s.toLowerCase())?.[1]||'';
// 글의 길이. 같은 내용이라도 한자는 짧고 로마자는 길므로, 로마자 글자 수로 어림해 맞춘다
const size=t=>{let n=t.length;for(const c of t)if(c>='가'&&c<='힣')n+=.9;else if(c>='\u3040'&&c<='\u30ff')n+=1;else if(c>='\u3400'&&c<='\u9fff')n+=2.4;return n};
// 중국어 고유명사는 병음으로 적힌다(宝玉 → Baoyu). py는 한자 → 병음 표이다
const names=(s,py)=>{const o=[];for(const m of s.matchAll(/\p{Script=Han}{2,}/gu)){const w=[...m[0]].map(c=>py.get(c)||'');for(let i=0;i<w.length;i++)for(const n of[2,3]){const x=w.slice(i,i+n);if(x.length===n&&x.every(Boolean)&&x.join('').length>4)o.push(x.join(''))}}return o};
const info=s=>({n:size(s.t),k:toks(s.t),h:null,l:lead(s.t),short:s.t.length<70});
const STEP=[[1,1,0],[2,1,1.2],[1,2,1.2],[3,1,3],[1,3,3],[2,2,3]];
export function ratio(E,K){const a=E.reduce((n,s)=>n+size(s.t),0),b=K.reduce((n,s)=>n+size(s.t),0);return a&&b?b/a:1}
// 돌려주는 것: [{e:[원문 문단], k:[번역 문단], c:비용}]. 짝이 없는 문단은 한쪽이 비어 있다
// 한쪽이 더 길 수 있으므로(책 전체와 번역 한 장) 앞뒤에 남는 문단은 싸게 넘기고, 길이의 비율도 몇 가지로 해 본 뒤 가장 잘 맞는 것을 쓴다
export function align(E,K,R,py){
  if(!E.length||!K.length)return[...E.map(x=>({e:[x],k:[],c:5})),...K.map(x=>({e:[],k:[x],c:5}))];
  const A=E.map(info),B=K.map(info);if(py)for(const[X,Y]of[[A,E],[B,K]])X.forEach((x,i)=>{{const N=names(Y[i].t,py);x.nm=new Set(N);for(const w of N)x.k.add(w)}});const han=x=>x.some(s=>/\p{Script=Han}{2}/u.test(s.t));if(han(E)&&han(K)||han(E)&&K.some(s=>/[가-힣]/.test(s.t))||han(K)&&E.some(s=>/[가-힣]/.test(s.t)))common(E,K,A,B);
  const R0=ratio(E,K),big=A.length*B.length;
  const try_=R?[R]:(big<6e4?[.5,.6,.7,.8,.9,1,1.1,1.25,1.4,1.7,2]:big<4e5?[.8,1,1.25]:[1]).map(x=>x*R0).concat(big<4e5?[.75,1,1.3]:[]);let best=null;
  for(const r of try_){const t=run(E,K,A,B,r);if(!best||t.total<best.total)best=t}if(!best.out.some(r=>!r.end)&&!R){ // 하나도 짝짓지 못했으면 남는 문단을 비싸게 쳐서라도 가장 그럴듯한 짝을 찾는다
    best=run(E,K,A,B,1,true);for(const r of best.out)if(!r.end)r.c=9}
  best.out.R=best.R;return best.out;
}
// 한자어가 양쪽에 함께 나오면 짝의 근거가 된다. 여러 문단에 두루 나오는 낱말은 거의 치지 않는다
function common(E,K,A,B){
  const X=E.map(s=>pairsOf(s.t,/[가-힣]/.test(s.t))),Y=K.map(s=>pairsOf(s.t,/[가-힣]/.test(s.t))),df=new Map(),de=new Map();for(const o of Y)for(const w of o)df.set(w,(df.get(w)||0)+1);for(const o of X)for(const w of o)de.set(w,(de.get(w)||0)+1);
  X.forEach((o,i)=>{const h=new Map();for(const w of o)if(df.has(w))h.set(w,1/(Math.max(df.get(w),de.get(w))**1.5));A[i].h=h});Y.forEach((o,i)=>B[i].h=o);
}
function run(E,K,A,B,R,force=false){
  const n=E.length,m=K.length,W=m+1,D=new Float64Array((n+1)*W).fill(Infinity),F=new Int8Array((n+1)*W);D[0]=0;const full=n*m<4e5,band=Math.max(80,Math.abs(n-m)+60);
  const cost=(i,a,j,b)=>{
    let nm=0,x=0,y=0,hit=0,ea=false,kb=false;for(let q=i-a;q<i;q++){x+=A[q].n;if(A[q].short&&A[q].l)ea=true}for(let q=j-b;q<j;q++){y+=B[q].n;if(B[q].short&&B[q].l)kb=true}x*=R;
    const seen=new Set();for(let q=i-a;q<i;q++)for(const w of A[q].k)if(!seen.has(w))for(let p=j-b;p<j;p++)if(B[p].k.has(w)){seen.add(w);if(A[q].nm?.has(w)||B[p].nm?.has(w))nm++;else hit+=w.length>2||/\d/.test(w)?1:.4;break}
    let han=nm*4;if(A[i-a].h){for(let q=i-a;q<i;q++)for(const[w,v]of A[q].h)for(let p=j-b;p<j;p++)if(B[p].h.has(w)){han+=v;break}}
    let c=Math.abs(Math.log((y+8)/(x+8)))*3*Math.min(1.5,Math.sqrt((x+y)/200))-Math.min(3,hit*.6)-Math.min(5,han*.9);
    if(ea!==kb)c+=3;else if(ea&&A[i-a].l&&A[i-a].l===B[j-b].l)c-=2;return c;
  };
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
    if(!i&&!j)continue;if(!full&&Math.abs(i*m-j*n)>band*Math.max(n,m))continue;let best=Infinity,f=-1;
    STEP.forEach(([a,b,s],q)=>{if(i>=a&&j>=b){const d=D[(i-a)*W+j-b];if(d<Infinity){const c=d+cost(i,a,j,b)+s;if(c<best){best=c;f=q}}}});
    if(i&&D[(i-1)*W+j]+5<best){best=D[(i-1)*W+j]+5;f=10}if(j&&D[i*W+j-1]+5<best){best=D[i*W+j-1]+5;f=11}
    if(!j||!i){const v=force?0:3+.25*(i+j);if(v<best){best=v;f=j?13:12}}
    D[i*W+j]=best;F[i*W+j]=f;
  }
  let i=n,j=m,total=D[n*W+m];if(force){total=Infinity;for(let a=1;a<=n;a++)for(let b=1;b<=m;b++)if(F[a*W+b]<10&&D[a*W+b]<total){total=D[a*W+b];i=a;j=b}}else{for(let q=0;q<n;q++){const v=D[q*W+m]+3+.25*(n-q);if(v<total){total=v;i=q;j=m}}for(let q=0;q<m;q++){const v=D[n*W+q]+3+.25*(m-q);if(v<total){total=v;i=n;j=q}}}
  const out=[];for(let q=n;q>i;q--)out.push({e:[E[q-1]],k:[],c:5,end:1});for(let q=m;q>j;q--)out.push({e:[],k:[K[q-1]],c:5,end:1});
  while(i||j){const f=F[i*W+j];if(f>11){while(i)out.push({e:[E[--i]],k:[],c:5,end:1});while(j)out.push({e:[],k:[K[--j]],c:5,end:1});break}
    const[a,b]=f===10?[1,0]:f===11?[0,1]:STEP[f];out.push({e:E.slice(i-a,i),k:K.slice(j-b,j),c:D[i*W+j]-D[(i-a)*W+j-b]});i-=a;j-=b}
  return{total,R,out:out.reverse()};
}

// 원문의 문단이 번역문보다 훨씬 적으면(문단을 나누지 않은 한문 등) 문장으로 쪼개어 번역문 문단에 나누어 맡긴다. 돌려주는 것: 문단마다 자를 자리들
export const SENT=/(?<=[.!?。！？]["”’')\]」』]*)\s+(?=\S)|(?<=[。！？][”’」』]*)(?![”’」』\s]|$)|(?<=[?!])(?=\p{Script=Han})/gu;
export function cuts(E,K){
  const U=[];E.forEach((e,i)=>{const C=[0,...[...e.t.matchAll(SENT)].map(m=>m.index),e.t.length];for(let q=0;q<C.length-1;q++)U.push({i,a:C[q],t:e.t.slice(C[q],C[q+1]).trim()})});
  const n=U.length,m=K.length;if(m<E.length*1.6||n<m*1.2||m<3||n*m>3e5)return null;
  const A=U.map(info),B=K.map(info);common(U,K,A,B);const R=ratio(U,K),W=m+1,D=new Float64Array((n+1)*W).fill(Infinity),F=new Int32Array((n+1)*W);D[0]=0;const S=[0];for(const u of A)S.push(S.at(-1)+u.n);
  for(let j=1;j<=m;j++){const y=B[j-1].n;
    for(let i=j;i<=n;i++){let han=0,seen=new Set();
      for(let q=i-1;q>=Math.max(0,i-60);q--){for(const w of A[q].k)if(B[j-1].k.has(w)&&!seen.has(w)){seen.add(w);han+=.8}for(const[w,v]of A[q].h)if(B[j-1].h.has(w)&&!seen.has(w)){seen.add(w);han+=v}
        const d=D[q*W+j-1];if(d===Infinity)continue;const x=(S[i]-S[q])*R,c=d+Math.abs(Math.log((y+8)/(x+8)))*3*Math.min(1.5,Math.sqrt((x+y)/200))-Math.min(12,han*1.4);if(c<D[i*W+j]){D[i*W+j]=c;F[i*W+j]=q}}}}
  if(D[n*W+m]===Infinity)return null;const o=E.map(()=>[]);let i=n;for(let j=m;j>0;j--){i=F[i*W+j];const u=U[i];if(u.a>0)o[u.i].push(u.a)}return o.map(x=>x.sort((a,b)=>a-b));
}
/* ---------- 문단이 없는 긴 원문 ---------- */
// 원문을 문장으로 쪼개어 번역문의 문단에 차례대로 나누어 맡긴다. 번역문에만 있는 해설·주석과 원문에만 있는 글은 건너뛴다.
// 단서: 길이, 병음으로 적은 이름(許由 → Xu You), 자주 쓰는 낱말의 번역어, 한자어의 한글 독음, 숫자
const stem=w=>w.length>4?w.replace(/ies$/,'y').replace(/(ing|ed|es|s)$/,''):w.length>3?w.replace(/s$/,''):w;
const PLAIN=new Set('you he she me men man an do so to can long song sang pan ran fan ban bin bang ding ping pin ma mama la hand hen hen ten tan den wan won wo who how no not now one on in if it is as at be but by for from go had has her him his its let may my nor of off old or our out own put said say see some such than that the then there they this up us was we what when why will with yes yet sun chi li wu yi ji'.split(' '));
let lex=null;
export async function hints(e,k,py){ // 낱말 사전은 한문·중국어와 영어를 견줄 때만 쓴다
  if(py&&!lex&&(e==='zh'&&k==='en'||e==='en'&&k==='zh')){const{ZH_EN}=await import('./pair-lex.js');lex=new Map();for(const x of ZH_EN.split(',')){const m=/^\s*([\p{Script=Han}]+)(.+)$/u.exec(x);if(m)lex.set(m[1],[...(lex.get(m[1])||[]),...m[2].trim().split(' ').map(stem)])}}
}
// 글의 단서들. zh: 한문 쪽은 병음과 번역어로 바꾸어 적는다
function clues(t,zh,py,ko){
  const o=new Map(),add=(k,w)=>o.set(k,Math.max(w,o.get(k)||0));
  if(zh&&py){const H=[...t.matchAll(/\p{Script=Han}+/gu)].map(m=>[...m[0]]);
    for(const R of H)for(let i=0;i<R.length;i++){const a=py.get(R[i])||'';if(a.length>1&&!PLAIN.has(a))add('n:'+a,.6);if(a)for(const n of[2,3]){const x=R.slice(i,i+n).map(c=>py.get(c)||'');if(x.length===n&&x.every(Boolean)){const s=x.join('');if(s.length>3)add('n:'+s,n===2?2.2:3)}}if(lex)for(const n of[1,2])for(const w of lex.get(R.slice(i,i+n).join(''))||[])add('w:'+w,.8)}
  }else if(py){const W=[...t.matchAll(/[A-Za-z’']+/g)];W.forEach((m,i)=>{const w=m[0].replace(/[’'].*$/,''),l=w.toLowerCase();if(/^[A-Z]/.test(w)){if(l.length>1&&!PLAIN.has(l))add('n:'+l,l.length>4?2.2:.6);const b=W[i+1];if(b&&/^[A-Z]/.test(b[0])&&b.index-m.index-m[0].length<3){const s=l+b[0].replace(/[’'].*$/,'').toLowerCase();if(s.length>3)add('n:'+s,2.4)}}if(lex)add('w:'+stem(l),.8)})}
  if(ko)for(const w of pairsOf(t,/[가-힣]/.test(t)))add('h:'+w,1);
  if(!zh)for(const m of t.matchAll(/\b[A-Z][a-z]{3,}|\d{2,}/g))add('l:'+m[0].toLowerCase(),1);else for(const m of t.matchAll(/[A-Za-z]{4,}|\d{2,}/g))add('l:'+m[0].toLowerCase(),1);
  return o;
}
export function fit(E,K,le,lk,py){
  const U=[];E.forEach((e,i)=>{const C=[0,...[...e.t.matchAll(SENT)].map(m=>m.index),e.t.length];for(let q=0;q<C.length-1;q++)if(e.t.slice(C[q],C[q+1]).trim())U.push({i,a:C[q],b:C[q+1],t:e.t.slice(C[q],C[q+1]).trim()})});
  const n=U.length,m=K.length;if(m<E.length*1.6||n<m*.7||m<3)return null;
  const han=le==='ko'&&lk==='zh'||le==='zh'&&/^(ko|zh)$/.test(lk),pin=/^(en|de|fr|es)$/.test(le)&&lk==='zh'||/^(en|de|fr|es)$/.test(lk)&&le==='zh'?py:null;
  const A=U.map(u=>clues(u.t,le==='zh',pin,han)),B=K.map(k=>clues(k.t,lk==='zh',pin,han)),da=new Map(),db=new Map();for(const[X,D]of[[A,da],[B,db]])for(const o of X)for(const w of o.keys())D.set(w,(D.get(w)||0)+1);
  // 주석: 번호로 시작하는 문단이 이어지는 곳. 건너뛰기 쉽게 한다
  const num=K.map(k=>+(/^(\d{1,3})\.\s/.exec(k.t)?.[1]||0)),note=num.map((v,j)=>{if(!v)return false;let c=0;for(let q=Math.max(0,j-4);q<=Math.min(m-1,j+4);q++)if(num[q]&&num[q]-v===q-j)c++;return c>1});
  for(let j=1;j<m-1;j++)if(!note[j]&&note[j-1]&&(note[j+1]||num[j+1]))note[j]=true;
  // 단서가 만나는 점들. 드문 단서일수록 무겁다
  const at=new Map();B.forEach((o,j)=>{for(const w of o.keys())if(da.has(w)){let l=at.get(w);if(!l)at.set(w,l=[]);l.push(j)}});
  const wt=(w,a,b)=>Math.min(a,b)*Math.min(1,6/Math.sqrt(da.get(w)*db.get(w)))*(w[0]==='w'?.9:1.4);
  const hit=Array.from({length:m},()=>new Map());A.forEach((o,q)=>{for(const[w,v]of o)for(const j of at.get(w)||[]){const x=wt(w,v,B[j].get(w));if(x>.04)hit[j].set(q,(hit[j].get(q)||0)+x)}});
  // 큰 흐름: 차례를 지키면서 무거운 점을 가장 많이 지나는 길
  const Pt=[];hit.forEach((h,j)=>{if(!note[j])for(const[q,v]of h)if(v>=1.1)Pt.push([j,q,v])});Pt.sort((x,y)=>x[0]-y[0]||y[1]-x[1]);
  const T=new Float64Array(n+2),TI=new Int32Array(n+2).fill(-1),best=[],prev=[];Pt.forEach(([j,q,v],x)=>{let s=0,p=-1;for(let i=q+1;i>0;i-=i&-i)if(T[i]>s){s=T[i];p=TI[i]}best[x]=s+v;prev[x]=p;for(let i=q+1;i<=n;i+=i&-i)if(best[x]>T[i]){T[i]=best[x];TI[i]=x}});
  let z=best.length?best.reduce((b,v,x)=>v>best[b]?x:b,0):-1;const path=[];while(z>=0){path.push(Pt[z]);z=prev[z]}path.reverse();
  // 외딴 점은 우연일 수 있으므로, 앞뒤 점과 비슷한 기울기로 모여 있는 점만 믿는다
  const solid=path.filter((p,x)=>{let s=0;for(let y=Math.max(0,x-6);y<=Math.min(path.length-1,x+6);y++)if(Math.abs(path[y][0]-p[0])<=25&&Math.abs(path[y][1]-p[1])<=90)s+=path[y][2];return s>=6}),use=solid.length>=4?solid:[];
  const su=[0],sk=K.map(k=>size(k.t));for(const u of U)su.push(su.at(-1)+size(u.t));
  const br=[0,0];for(let q=1;q<n;q++)br.push(br.at(-1)+(U[q].i!==U[q-1].i?1:0));br.push(br.at(-1)); // 원문의 문단 경계를 넘어 한 짝이 되는 것을 꺼린다
  let R=(()=>{const r=[];for(let x=0;x+12<use.length;x+=4){const[a,b]=[use[x],use[x+12]],X=su[b[1]]-su[a[1]];let y=0;for(let j=a[0];j<b[0];j++)if(!note[j])y+=sk[j];if(X>200&&y>200)r.push(y/X)}r.sort((a,b)=>a-b);return r.length>2?r[r.length>>1]:sk.reduce((a,b,j)=>a+(note[j]?0:b),0)/su[n]})();
  const lo=new Int32Array(m+1),hi=new Int32Array(m+1).fill(n),W=use.length?110:Math.max(150,Math.round(n*.2));
  if(use.length){let x=0;for(let j=0;j<=m;j++){while(x<use.length&&use[x][0]<j)x++;lo[j]=Math.max(0,(x?use[x-1][1]:0)-W);hi[j]=Math.min(n,(x<use.length?use[x][1]:n)+W)}for(let j=1;j<=m;j++)if(lo[j]<lo[j-1])lo[j]=lo[j-1];for(let j=m-1;j>=0;j--)if(hi[j]>hi[j+1])hi[j]=hi[j+1]}
  else if(n*m>2e6)for(let j=0;j<=m;j++){const c=j/m*n;lo[j]=Math.max(0,Math.round(c-W));hi[j]=Math.min(n,Math.round(c+W))}
  lo[0]=0;hi[m]=n;
  let res=null;
  for(let round=0;round<2;round++){
    const SK=.55,D=[],F=[];let P=new Float64Array(hi[0]-lo[0]+1).fill(0);// 첫 단서보다 훨씬 앞과 마지막 단서보다 훨씬 뒤(머리말, 해설, 색인)는 거의 거저 건너뛴다
    let j0=0,j1=m;if(use.length){let y=0;for(j0=use[0][0];j0>0&&y<su[use[0][1]]*R*1.25+150;)y+=note[--j0]?0:sk[j0];y=0;for(j1=use.at(-1)[0]+1;j1<m&&y<(su[n]-su[use.at(-1)[1]])*R*1.25+150;j1++)y+=note[j1]?0:sk[j1]}
    // 원문의 앞부분은 거저 건너뛰지 못한다: 문장마다 조금씩 값을 치른다
    const us=i=>i*.45;for(let i=lo[0];i<=hi[0];i++)P[i-lo[0]]=us(i);D.push(P);F.push(null);
    for(let j=1;j<=m;j++){
      const a=lo[j],b=hi[j],pa=lo[j-1],pb=hi[j-1],N=new Float64Array(b-a+1).fill(Infinity),f=new Int16Array(b-a+1).fill(-2),y=sk[j-1],h=hit[j-1],ps=new Float64Array(b-a+2),cap=note[j-1]?1:2.2+Math.sqrt(y)/5,off=Math.min(a,pa),pre=new Float64Array(b-off+2);
      for(let q=off;q<=b;q++)pre[q-off+1]=pre[q-off]+(h.get(q)||0);
      const out=j-1<j0||j-1>=j1,skip=out?.05:note[j-1]?.12:y<30?.3:SK+Math.min(1,y/900),w=3*Math.min(1.6,Math.sqrt(y/160)),base=out?6:note[j-1]?3.5:0;
      for(let i=a;i<=b;i++){let v=i>=pa&&i<=pb?D[j-1][i-pa]+skip:Infinity,g=v<Infinity?0:-2;
        for(let s=1;s<=46&&i-s>=pa;s++){if(i-s>pb)continue;const x=(su[i]-su[i-s])*R;if(x>y*4+260&&s>1)break;const c=D[j-1][i-s-pa]+Math.abs(Math.log((y+14)/(x+14)))*w-Math.min(cap,(pre[i-off]-pre[i-s-off])*.8)+base+(s-1)*.015+(br[i]-br[i-s+1])*.9;if(c<v){v=c;g=s}}
        if(i>a&&N[i-1-a]+.45<v){v=N[i-1-a]+.45;g=-1}N[i-a]=v;f[i-a]=g}
      D.push(N);F.push(f)}
    // 뒤에서부터 되짚는다
    const at2=[];let i=n,j=m;while(j>0){const g=F[j][i-lo[j]];if(g===-1){i--;continue}if(g<0)return null;at2.push([i-g,i,j-1]);i-=g;j--}at2.reverse();res=at2;
    const r=at2.filter(([a,b,j])=>b>a&&sk[j]>120).map(([a,b,j])=>sk[j]/(su[b]-su[a])).sort((a,b)=>a-b);if(r.length>10)R=r[r.length>>1];
  }
  // 돌려주는 것: 쪼갠 원문 조각(p: 원래 문단)과 짝
  const cut=[],rows=[],piece=(a,b)=>{const o=[];for(let q=a;q<b;){const s=q;while(q<b&&U[q].i===U[s].i)q++;o.push(cut.length);cut.push({i:U[s].i,a:U[s].a,b:U[q-1].b})}return o};let at0=0;
  for(const[a,b,j]of res){if(a>at0)rows.push({e:piece(at0,a),k:[],chk:1});if(b>a){let g=0;for(let q=a;q<b;q++)g+=hit[j].get(q)||0;const L=Math.abs(Math.log((sk[j]+14)/((su[b]-su[a])*R+14)));rows.push({e:piece(a,b),k:[j],...(L>1.1&&g<1.2?{chk:1}:{})})}else rows.push({e:[],k:[j],end:1});at0=b}
  if(at0<n)rows.push({e:piece(at0,n),k:[],end:1});return{cut,rows,R,anchors:use.length};
}
/* ---------- 각주 ---------- */
const words=s=>new Set([...(s.toLowerCase().match(/[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}]{3,}/gu)||[]),...[...s.matchAll(/\p{Script=Han}(?=(\p{Script=Han}))/gu)].map(m=>m[0]+m[1])]),alike=(a,b)=>{const x=words(a),y=words(b);if(!x.size||!y.size)return 0;let n=0;for(const w of x)if(y.has(w))n++;return n/Math.min(x.size,y.size)*Math.min(1,Math.min(x.size,y.size)/Math.max(x.size,y.size)*2)};
// 번역문 각주에 원문이 함께 적혀 있으면 나눈다. 번역어 글자가 처음 나오는 곳 앞의 마지막 문장 끝이 경계이다. 두 언어의 글자가 같으면(영어와 독일어 등) 나누지 않는다
const LETTER={ko:/[가-힣]/,ja:/[ぁ-ヿ]/,zh:/\p{Script=Han}/u,ru:/\p{Script=Cyrillic}/u,el:/\p{Script=Greek}/u},ltr=l=>LETTER[l]||/\p{Script=Latin}/u;
export function halves(t,src='en',tr='ko'){
  const S=ltr(src),K=ltr(tr);if(String(S)===String(K))return['',t];const h=t.search(K);if(h<0)return S.test(t)?[t,'']:['',t];if(tr!=='ko'&&t.search(S)<0)return['',t];
  let b=0;for(const m of t.slice(0,h).matchAll(/[.!?)”"’\]]\s+|[。！？」』]\s*/g))b=m.index+m[0].length;const x=t.slice(0,b),n=src==='zh'?(x.match(/\p{Script=Han}/gu)||[]).length>=6:(x.match(new RegExp('('+S.source+'){2,}','gu'))||[]).length>=3;return n?[x.trim(),t.slice(b).trim()]:['',t];
}
// 원문 각주와 번역문 각주를 짝짓는다. 함께 적힌 원문의 낱말이 먼저이고, 없으면 번호이다. why: 확인할 까닭
export function pairNotes(E,K,src,tr){
  const L=K.map(k=>{const[s,t]=halves(k.t,src,tr);return{ko:{n:k.n,s,t},ref:k.ref}}),used=new Set(),C=[];
  L.forEach((l,i)=>{if(l.ko.s)E.forEach((e,j)=>{const v=alike(e.t,l.ko.s);if(v>=.35)C.push([v,i,j])})});C.sort((a,b)=>b[0]-a[0]);for(const[v,i,j]of C)if(!L[i].en&&!used.has(j)){L[i].en=E[j];L[i].sure=v;used.add(j)}
  const D=new Map();for(const l of L)if(l.en){const d=l.ko.n-l.en.n;D.set(d,(D.get(d)||0)+1)}const off=[...D].sort((a,b)=>b[1]-a[1])[0]?.[0]??0;
  for(const l of L)if(!l.en&&!l.ko.s){const j=E.findIndex((e,j)=>!used.has(j)&&l.ko.n-e.n===off);if(j>=0){l.en=E[j];used.add(j)}}
  for(const l of L){if(l.en&&l.ko.n-l.en.n!==off)l.why='n'+l.en.n;else if(!l.ko.t)l.why='none';else if(!l.en&&E.length)l.why='lost'}
  E.forEach((e,j)=>{if(!used.has(j))L.push({en:e,why:'gone'})});return L;
}
