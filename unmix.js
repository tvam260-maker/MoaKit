// 글자 정보가 잘못된 PDF의 글자를 되돌린다. 같은 글자는 늘 같은 엉뚱한 글자로 나오므로, 화면에 그려진 모양을 여러 곳에서 읽어 짝을 맞추면 어느 글자인지 알 수 있다
// 숫자와 로마자, 자리는 PDF의 것을 그대로 쓴다. 두 언어가 함께 쓰는 파일이라 화면에 내보내는 글은 없다
// solve(쪽 목록, {ocr(그림) → tsv, alive, prog(0~1)}) → {ok, map, weak, kinds}    쪽: {page, items}  items는 PDF에서 꺼낸 그대로(i.raw 또는 i.str)
const HAN=/[가-힣]/,plain=c=>c>=' '&&c<='~',raw=i=>i.raw??i.str??'',PX=40,WIDE=1900,NEED=6;
const SAME={'ㆍ':'·','‧':'·','•':'·'};
// 로마자와 숫자는 PDF에 바르게 들어 있으므로, 잘못된 기호가 그것일 수는 없다. 비슷한 모양의 기호로 고친다
const KS=(()=>{let L;return()=>L??=(()=>{const b=[];for(let a=0xb0;a<0xc9;a++)for(let z=0xa1;z<0xff;z++)b.push(a,z);const s=[...new TextDecoder('euc-kr').decode(new Uint8Array(b))];return{s,at:new Map(s.map((c,i)=>[c,i]))}})()})();
// 두 한글이 얼마나 닮았나(첫소리, 가운뎃소리, 끝소리)
const VO=['ㅏㅑㅓㅕㅣ','ㅏㅐㅑㅒ','ㅓㅔㅕㅖ','ㅐㅔㅒㅖㅣ','ㅗㅛㅜㅠㅡ','ㅘㅙㅚㅝㅞㅟㅢ'],FI=['ㄱㄲㄳ','ㄴㄵㄶ','ㄹㄺㄻㄼㅀ','ㅁㅂㅄㅇ','ㅅㅆㄷㅈㅊㅌㅎ','ㄱㅋ','ㅂㅍ'],CH=['ㄱㅋㄲ','ㄴㄹㄷ','ㄷㅌㄸ','ㅁㅂㅍㅇ','ㅅㅈㅊㅆ','ㅇㅎ'],J=['ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ',[...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'],' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const jamo=c=>{const n=c.charCodeAt(0)-0xac00;return[J[0][Math.floor(n/588)],J[1][Math.floor(n%588/28)],J[2][n%28]]},like=(a,b)=>{const x=jamo(a),y=jamo(b),p=(i,G,z)=>x[i]===y[i]?1:G.some(g=>g.includes(x[i])&&g.includes(y[i]))?.65:z;return p(0,CH,.2)*p(1,VO,.2)*p(2,FI,x[2]===' '||y[2]===' '?.3:.2)};
const sign=c=>({':':'·','.':'·',',':'·','-':'·','*':'※','~':'~','[':'【',']':'】','(':'(',')':')'})[c]||(/[!-~ㄱ-ㆎ가-힣]/.test(c)?'':c);
const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
const sheet=(w,h)=>{const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);return[c,x]};
const width=c=>plain(c)?/[ilI1.,:;'|!()\[\] ]/.test(c)?.34:.58:1;
// 쪽을 그리는 명령에서 글자마다의 자리와 폭을 셈한다. 자리를 짐작하면 옆 글자를 잘라 읽는다. p.gl: 꺼낸 글자 → [{x(왼쪽), y, w}]
async function measure(p,X){
  if(!X||p.gl)return;p.gl=new Map();try{
    const ol=await p.page.getOperatorList(),I=[1,0,0,1,0,0],g0={m:p.page.getViewport({scale:1}).transform,fs:0,cs:0,ws:0,hs:1,ld:0,rise:0},st=[];let g={...g0},tm=I,lm=I;const six=a=>a[0]?.length===6?[...a[0]]:a.length===6?a:I,move=(x,y)=>{tm=lm=mul(lm,[1,0,0,1,x,y])};
    ol.fnArray.forEach((f,k)=>{const a=ol.argsArray[k]||[];
      if(f===X.save)st.push(g);else if(f===X.restore)g=st.pop()||g;else if(f===X.transform)g={...g,m:mul(g.m,a)};else if(f===X.paintFormXObjectBegin){st.push(g);if(a[0])g={...g,m:mul(g.m,a[0])}}else if(f===X.paintFormXObjectEnd)g=st.pop()||g;
      else if(f===X.beginText)tm=lm=I;else if(f===X.setTextMatrix)tm=lm=six(a);else if(f===X.moveText)move(a[0],a[1]);else if(f===X.setLeadingMoveText){g={...g,ld:a[1]};move(a[0],a[1])}else if(f===X.nextLine)move(0,g.ld);
      else if(f===X.setFont)g={...g,fs:a[1]};else if(f===X.setCharSpacing)g={...g,cs:a[0]};else if(f===X.setWordSpacing)g={...g,ws:a[0]};else if(f===X.setHScale)g={...g,hs:a[0]>5?a[0]/100:a[0]};else if(f===X.setLeading)g={...g,ld:-a[0]};else if(f===X.setTextRise)g={...g,rise:a[0]};
      else if(f===X.showText||f===X.showSpacedText)for(const c of a[0]||[]){let d;if(typeof c==='number')d=-c/1000*g.fs*g.hs;else if(!c)d=0;else{const w=c.width/1000*g.fs*g.hs,A=mul(g.m,tm),u=c.unicode;if(u&&[...u].length===1&&u.trim()&&Math.abs(A[1])<Math.abs(A[0])*.05){const L=p.gl.get(u)||[];L.push({x:A[0]*0+A[2]*g.rise+A[4],y:A[3]*g.rise+A[5],w:Math.abs(w*A[0])});p.gl.set(u,L)}d=w+(g.cs+(c.isSpace?g.ws:0))*g.hs}tm=mul(tm,[1,0,0,1,d,0])}})
  }catch(e){console.error(e)}
}
// 한 줄로 이어진 조각. S: 글자마다 {c, x(가운데)}
function pieces(p){
  const T=p.page.getViewport({scale:1}).transform,A=[];
  for(const i of p.items){const s=raw(i);if(!s.trim())continue;const t=mul(T,i.transform),h=Math.hypot(t[2],t[3]);if(!h||Math.abs(Math.atan2(t[1],t[0]))>.05)continue;const C=[...s],W=C.reduce((a,c)=>a+width(c),0);let x=t[4];const S=[];for(const c of C){const w=i.width*width(c)/W;if(c.trim()){let q=null,z=h*1.6;for(const g of p.gl?.get(c)||[]){const n=Math.abs(g.x+g.w/2-x-w/2);if(Math.abs(g.y-t[5])<h*.3&&n<z){z=n;q=g}}S.push(q?{c,x:q.x+q.w/2,w:q.w,hit:true}:{c,x:x+w/2,w})}x+=w}// 아주 긴 줄은 그림의 폭에 맞게 나눈다
    for(let k=0;k<S.length;){let e=k;while(e<S.length&&S[e].x+S[e].w/2-S[k].x+S[k].w/2<=WIDE/PX*h)e++;e=Math.max(e,k+1);const q=S.slice(k,e);A.push({x:q[0].x-q[0].w/2,r:q.at(-1).x+q.at(-1).w/2,y:t[5],h,S:q});k=e}}
  A.sort((a,b)=>a.y-b.y||a.x-b.x);const L=[];for(const a of A){const l=L.findLast(l=>Math.abs(l.y-a.y)<Math.min(l.h,a.h)*.3&&Math.abs(l.h-a.h)<l.h*.25);l?l.its.push(a):L.push({y:a.y,h:a.h,its:[a]})}
  const O=[];for(const l of L){l.its.sort((a,b)=>a.x-b.x);let o=null;for(const a of l.its){if(o&&a.x-o.r<l.h*1.2&&a.r-o.x<=WIDE/PX*l.h){o.r=Math.max(o.r,a.r);o.S.push(...a.S)}else O.push(o={p,x:a.x,r:a.r,y:l.y,h:l.h,S:[...a.S]})}}
  return O;
}
// 어두운 바탕의 흰 글자나 색 바탕을 흰 바탕의 검은 글자로 고른다
function level(x,X,Y,w,h){
  const d=x.getImageData(X,Y,w,h),p=d.data,H=new Uint32Array(256),g=i=>(p[i]*77+p[i+1]*151+p[i+2]*28)>>8;for(let i=0;i<p.length;i+=4)H[g(i)]++;
  let bg=0;for(let i=1;i<256;i++)if(H[i]>H[bg])bg=i;let lo=0,hi=255,n=0;const cut=p.length/4*.01;while(lo<255&&(n+=H[lo])<cut)lo++;n=0;while(hi>0&&(n+=H[hi])<cut)hi--;const fg=bg-lo>hi-bg?lo:hi,k=bg-fg;if(Math.abs(k)<25)return;
  for(let i=0;i<p.length;i+=4){const v=Math.max(0,Math.min(255,(g(i)-fg)/k*255));p[i]=p[i+1]=p[i+2]=v}x.putImageData(d,X,Y);
}
// 꺼낸 글자들과 읽은 글자들을 차례와 자리로 맞춘다
function align(S,O,P,unit){
  const n=S.length,m=O.length,G=-.8,D=new Float32Array((n+1)*(m+1)),B=new Uint8Array((n+1)*(m+1)),k=m+1;for(let i=1;i<=n;i++){D[i*k]=i*G;B[i*k]=1}for(let j=1;j<=m;j++){D[j]=j*G;B[j]=2}
  for(let i=1;i<=n;i++)for(let j=1;j<=m;j++){const a=S[i-1],b=O[j-1];let s;if(plain(a.c))s=a.c===b.c?2:-1;else s=(HAN.test(a.c)?HAN.test(b.c)?1:-.6:.2)+2*(P?.get(a.c)?.get(b.c)||0);s-=.5*Math.min(4,Math.abs(a.x-b.x)/unit);
    const d=D[(i-1)*k+j-1]+s,u=D[(i-1)*k+j]+G,l=D[i*k+j-1]+G;if(d>=u&&d>=l)D[i*k+j]=d;else if(u>=l){D[i*k+j]=u;B[i*k+j]=1}else{D[i*k+j]=l;B[i*k+j]=2}}
  const R=[];for(let i=n,j=m;i>0||j>0;){const b=B[i*k+j];if(i&&j&&b===0){R.push([S[i-1],O[j-1]]);i--;j--}else if(j===0||b===1&&i)i--;else j--}return R;
}
// 줄을 큰 글자로 고르게 다시 놓은 그림을 만들어 읽는다. 표의 선과 단의 배치가 방해하지 않는다. o.O에 읽은 글자가 쌓인다
async function look(jobs,{ocr,alive,prog,langs,px}){
  let cv=null,x=null,rows=0,at=0,now=[],left=jobs.length,page=null,big=null,sc=0;const row=Math.round(px*1.85),wd=WIDE*px/PX;
  const read=async()=>{const[c2,x2]=sheet(cv.width,(rows+1)*row);x2.drawImage(cv,0,0);cv.width=0;cv=null;const t=await ocr(c2,langs);c2.width=0;if(!alive())throw Error('stale');
    for(const o of now)o.O.push(o.now=[]);for(const r of t.split('\n')){const c=r.split('\t');if(c[0]!=='5'||!c[11]?.trim())continue;const Y=Math.floor((+c[7]+c[9]/2)/row),C=[...c[11].trim()],W=C.reduce((a,b)=>a+width(b),0);let q=+c[6];for(const b of C){const w=c[8]*width(b)/W,z=q+w/2;q+=w;const o=now.find(o=>o.row===Y&&z>o.X-12&&z<o.X+o.W+12);if(o)o.now.push({c:SAME[b]||b,x:o.x+(z-o.X)/o.k,p:Math.max(.05,c[10]/100)})}}
    for(const o of now)o.now.sort((a,b)=>a.x-b.x);left-=now.length;now=[];prog(1-left/jobs.length)};
  try{for(const o of jobs){
    if(page!==o.p){if(big)big.width=0;page=o.p;const v=page.page.getViewport({scale:1});sc=Math.min(6,Math.sqrt(12e6/(v.width*v.height)));const w=page.page.getViewport({scale:sc});[big]=sheet(w.width,w.height);await page.page.render({canvas:big,viewport:w}).promise;if(!alive())throw Error('stale')}
    const k=px/o.h,W=(o.r-o.x)*k;if(!cv||at+W>wd&&at>30){if(cv&&++rows>=30)await read();if(!cv){[cv,x]=sheet(wd+80,row*31);rows=0}at=30}
    o.row=rows;o.X=at;o.W=W;o.k=k;const X=Math.round(at)-4,Y=rows*row+Math.round(px*.2),H=Math.round(px*1.3),w=Math.ceil(W+8);x.imageSmoothingQuality='high';x.drawImage(big,(o.x-4/k)*sc,(o.y-o.h*.98)*sc,w/k*sc,o.h*1.3*sc,X,Y,w,H);level(x,X,Y,w,H);now.push(o);at+=W+px*1.75;
  }if(cv)await read()}finally{if(big)big.width=0}
}
// 글자 사이의 빈틈에 맞추어 한 글자의 자리를 다듬는다
function trim(bx,o,s,sc){
      const h=o.h*sc,known=!!s.hit,w=known?s.w*sc*1.04:Math.max(h*.8,Math.min(h*1.05,s.w*sc)),far=known?.08:.3,X=s.x*sc,Y=Math.round((o.y-o.h*.95)*sc),H=Math.round(h*1.25),x0=Math.max(0,Math.round(X-w*1.2)),W=Math.round(w*2.4),d=bx.getImageData(x0,Math.max(0,Y),W,H).data,ink=new Float32Array(W);let lo=255,hi=0;for(let i=0;i<d.length;i+=4){const v=d[i+1];lo=Math.min(lo,v);hi=Math.max(hi,v)}const bg=d[1]>(lo+hi)/2?hi:lo;for(let i=0;i<d.length;i+=4)ink[(i/4)%W]+=Math.abs(d[i+1]-bg);
      let best=0,bs=1e12;const at=v=>{const i=Math.round(v);return(ink[i-1]||0)+(ink[i]||0)*2+(ink[i+1]||0)};for(let k=-far;k<=far;k+=far/10){const a=w*1.2-w/2+k*w,c=at(a)+at(a+w)+Math.abs(k)*h*20;if(c<bs){bs=c;best=a}}
  return{X:x0+best,Y,w,H};
}
// 고른 글자들을 오린 그림. wide이면 앞뒤 두 글자까지 넣고 그 글자에 밑줄을 긋는다. L: [{o,s}] → [canvas]
export async function crops(L,{wide=false,alive=()=>true}={}){
  const out=[],by=new Map();L.forEach((j,i)=>(by.get(j.o.p)||by.set(j.o.p,[]).get(j.o.p)).push([j,i]));
  for(const[p,G]of by){const v=p.page.getViewport({scale:1}),sc=Math.min(6,Math.sqrt(12e6/(v.width*v.height))),w0=p.page.getViewport({scale:sc}),[big,bx]=sheet(w0.width,w0.height);await p.page.render({canvas:big,viewport:w0}).promise;if(!alive())throw Error('stale');
    for(const[{o,s},i]of G){const t=trim(bx,o,s,sc),k=64/(o.h*sc);let a=t.X,b=t.X+t.w;if(wide){const n=o.S.indexOf(s),l=o.S[Math.max(0,n-2)],r=o.S[Math.min(o.S.length-1,n+2)];if(l!==s&&s.x-l.x<o.h*4)a=(l.x-l.w/2)*sc-2;if(r!==s&&r.x-s.x<o.h*4)b=(r.x+r.w/2)*sc+2}
      const[c,x]=sheet((b-a)*k+8,t.H*k+(wide?14:4));x.imageSmoothingQuality='high';x.drawImage(big,a,t.Y,b-a,t.H,4,2,(b-a)*k,t.H*k);level(x,4,2,Math.max(1,Math.floor((b-a)*k)),Math.max(1,Math.floor(t.H*k)));if(wide){x.fillStyle='#d00';x.fillRect(4+(t.X-a)*k,t.H*k+5,t.w*k,5)}out[i]=c}
    big.width=0}
  return out;
}
// 한두 번만 나오는 글자: 그 글자만 오려 네 번 이어 놓고 읽는다. 옆의 숫자에 끌려 잘못 읽는 일이 없다. → [원래 글자, 읽은 글자, 무게]
async function solo(L,{ocr,alive}){
  const px=44,row=84,out=[];L.sort((a,b)=>a.o.p===b.o.p?0:a.o.p.page.pageNumber-b.o.p.page.pageNumber);let page=null,big=null,bx=null,sc=0;
  try{for(let q=0;q<L.length;q+=30){const S=L.slice(q,q+30),[cv,x]=sheet(px*6,row*(S.length+1));
    S.forEach((j,r)=>{j.r=r});for(const j of S){const{o,s}=j;if(page!==o.p){if(big)big.width=0;page=o.p;const v=page.page.getViewport({scale:1});sc=Math.min(6,Math.sqrt(12e6/(v.width*v.height)));const w=page.page.getViewport({scale:sc});[big,bx]=sheet(w.width,w.height);await page.page.render({canvas:big,viewport:w}).promise;if(!alive())throw Error('stale')}
      const{X:gx,Y,w,H}=trim(bx,o,s,sc),h=o.h*sc;
      for(let i=0;i<4;i++)x.drawImage(big,gx,Y,w,H,14+i*px*1.12,j.r*row+14,px*w/h,px*1.25);level(x,14,j.r*row+14,Math.round(px*4.4),Math.round(px*1.25))}
    const t=await ocr(cv,['kor']);cv.width=0;if(!alive())throw Error('stale');const G=S.map(()=>new Map());for(const r of t.split('\n')){const c=r.split('\t');if(c[0]!=='5'||!c[11]?.trim())continue;const m=G[Math.floor((+c[7]+c[9]/2)/row)];if(m)for(const b of c[11].trim())if(HAN.test(b))m.set(b,(m.get(b)||0)+Math.max(.05,c[10]/100))}
    G.forEach((m,i)=>{const T=[...m].sort((a,b)=>b[1]-a[1]);if(T[0]&&T[0][1]>=.8)out.push([S[i].s.c,T[0][0],Math.min(1.4,T[0][1]*.45)])});
  }}finally{if(big)big.width=0}
  return out;
}
export async function solve(pages,{OPS,ocr,alive=()=>true,prog=()=>{}}){
  const seen=new Map(),at=new Map(),jobs=[],count=new Map();for(const p of pages)await measure(p,OPS);
  for(const p of pages)for(const o of pieces(p)){let want=false;for(const s of o.S)if(!plain(s.c)){count.set(s.c,(count.get(s.c)||0)+1);if((seen.get(s.c)||0)<NEED)want=true}if(!want)continue;o.O=[];for(const s of o.S)if(!plain(s.c)){seen.set(s.c,(seen.get(s.c)||0)+1);(at.get(s.c)||at.set(s.c,new Set()).get(s.c)).add(o)}jobs.push(o)}
  if(!jobs.length)return{ok:false};
  // 짝 맞추기와 표 만들기를 되풀이하면 드문 글자의 짝도 자리를 잡는다
  let P=null,V,hit,all;const extra=[],vote=(a,c,v)=>{let m=V.get(a);if(!m)V.set(a,m=new Map());m.set(c,(m.get(c)||0)+v)};const tally=()=>{for(let r=0;r<3;r++){V=new Map();hit=all=0;for(const o of jobs)for(const O of o.O)for(const[a,b]of align(o.S,O,P,o.h*.6)){if(plain(a.c)){if(/[0-9A-Za-z]/.test(a.c)){all++;if(a.c===b.c)hit++}continue}const c=HAN.test(a.c)?HAN.test(b.c)&&b.c:sign(b.c);if(c)vote(a.c,c,b.p)}for(const[a,c,v]of extra)vote(a,c,v);
      P=new Map();for(const[a,m]of V){const t=[...m.values()].reduce((x,y)=>x+y,0)+.5;P.set(a,new Map([...m].map(([b,v])=>[b,v/t])))}}};
  // 서로 다른 글자가 같은 글자로 풀리면 근거가 약한 쪽을 물린다. 원래 글자의 차례가 지켜진 문서이면(대개 그렇다) 차례를 어기는 것도 물린다
  const pick=()=>{
    const E=[];for(const[a,m]of V)for(const[b,v]of m)E.push([v*v/([...m.values()].reduce((x,y)=>x+y,0)),a,b,v]);E.sort((x,y)=>y[0]-x[0]);const M=new Map(),used=new Set(),S=new Map();
    const good=E.filter(e=>e[0]>=1.5&&HAN.test(e[1])&&HAN.test(e[2])),top=new Map();for(const e of good)if(!top.has(e[1]))top.set(e[1],e[2]);const T=[...top].sort((x,y)=>x[0]<y[0]?-1:1);let up=0;for(let i=1;i<T.length;i++)if(T[i][1]>T[i-1][1])up++;const sorted=T.length>=20&&up>=(T.length-1)*.95;
    const fits=(a,b)=>{if(!sorted||!HAN.test(a))return true;let bad=0;for(const[c,d]of T)if(c!==a&&(c<a)!==(d<b))bad++;return bad<=T.length*.02};
    for(const[v,a,b]of E){if(M.has(a)||used.has(b)||!fits(a,b))continue;M.set(a,b);used.add(b);S.set(a,v)}return{M,S,sorted}};
  await look(jobs,{ocr,alive,langs:['kor'],px:40,prog:v=>prog(v*.6)});tally();
  // 근거가 적은 글자만 크기와 언어를 바꾸어 다시 읽는다
  let R=pick();const again=[[['kor','eng'],54],[['kor'],32]];for(const[i,[langs,px]]of again.entries()){const J=new Set();for(const a of seen.keys())if((R.S.get(a)||0)<1.5)for(const o of[...at.get(a)].slice(0,3))J.add(o);if(!J.size)break;await look([...J],{ocr,alive,langs,px,prog:v=>prog(.6+.2*i+v*.2)});tally();R=pick()}
  {const S=[];for(const a of seen.keys())if(HAN.test(a)&&((R.S.get(a)||0)<2.2||count.get(a)===1))for(const o of[...at.get(a)].slice(0,2))S.push({o,s:o.S.find(s=>s.c===a)});if(S.length){extra.push(...await solo(S,{ocr,alive}));tally();R=pick()}}
  // 차례가 지켜진 문서: 확실한 이웃 글자들 사이의 자리로 드문 글자의 후보를 좁히고, 읽은 글자와 닮은 것을 고른다
  if(R.sorted){const{s:K,at:ix}=KS(),T=[...R.M].filter(([a,b])=>HAN.test(a)&&ix.has(b)&&(R.S.get(a)||0)>=2).map(([a,b])=>[a.charCodeAt(0),ix.get(b)]).sort((x,y)=>x[0]-y[0]),spot=(c,skip)=>{let l=null,h=null;for(const t of T){if(t===skip)continue;if(t[0]<c)l=t;else if(t[0]>c){h=t;break}}return l&&h?{p:l[1]+(h[1]-l[1])*(c-l[0])/(h[0]-l[0]),l:l[1],h:h[1],t:(c-l[0])/(h[0]-l[0])}:null};
    // 이웃이 멀수록 자리를 넓게 잡는다. 얼마나 넓게 잡을지는 확실한 글자를 하나씩 가리고 맞혀 보아 정한다
    const span=(s,c)=>(s.h-s.l)*s.t*(1-s.t),err=T.map(t=>{const s=spot(t[0],t);return s&&s.h-s.l>1?(s.p-t[1])**2/Math.max(.25,span(s)):null}).filter(v=>v!==null).sort((x,y)=>x-y),rate=(err[err.length>>1]??9)*2.2;
    if(T.length>=30&&rate<9)for(const a of seen.keys()){if(!HAN.test(a)||(R.S.get(a)||0)>=2.2&&count.get(a)>1)continue;const s=spot(a.charCodeAt(0)),V1=V.get(a);if(!s||!V1)continue;const H=[...V1].filter(([c])=>HAN.test(c)),tot=H.reduce((x,y)=>x+y[1],0);if(!tot)continue;const sd=Math.sqrt(rate*span(s))+.6;let best=null,bv=0;
      // 읽은 글자가 확실한 두 이웃 사이에 있으면 그대로 믿는다. 이웃 사이의 간격은 고르지 않아, 그 안의 자리로 글자를 바꾸면 맞던 것이 틀린다(미→밋, 참→착)
      const top=H.reduce((x,y)=>y[1]>x[1]?y:x),ti=ix.get(top[0]);if(top[1]>=tot*.5&&(ti===undefined||ti>s.l&&ti<s.h)){if(!R.M.has(a)&&![...R.M.values()].includes(top[0])){R.M.set(a,top[0]);R.S.set(a,.9)}if(R.M.get(a)===top[0])continue}
      for(let i=s.l+1;i<s.h;i++){const b=K[i];let u=0;for(const[c,v]of H)u+=v/tot*like(b,c);const q=Math.exp(-.5*((i-s.p)/sd)**2)*u**1.7;if(q>bv){bv=q;best=b}}
      if(best&&bv>.06&&best!==R.M.get(a)){for(const[k,v]of R.M)if(v===best&&k!==a&&(R.S.get(k)||0)<2)R.M.delete(k);R.M.set(a,best);R.S.set(a,Math.min(.9,R.S.get(a)||.9))}}}
  // 짝이 없는 닫는 괄호 앞의 알 수 없는 기호는 여는 괄호이다
  for(const a of seen.keys()){if(HAN.test(a))continue;const m=R.M.get(a),full=[...at.get(a)].every(o=>{const S=o.S.map(s=>plain(s.c)?s.c:R.M.get(s.c)),i=o.S.findIndex(s=>s.c===a),z=S.findIndex((c,k)=>k>i&&c===')');return z>0&&!S.slice(i+1,z).includes('(')});if(!m&&full)R.M.set(a,'(');else if(m==='('&&!full)R.M.delete(a)}
  const weak=[...seen.keys()].filter(a=>(R.S.get(a)||0)<1);
  return{ok:all<20||hit/all>=.7,map:R.M,weak,count,kinds:seen.size,sorted:R.sorted,hit,all,V,at,score:R.S};
}
export const apply=(s,r)=>[...s].map(c=>plain(c)||/\s/.test(c)?c:r.map.get(c)||'□').join('');
