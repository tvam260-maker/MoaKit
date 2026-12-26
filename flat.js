// 책을 찍은 사진을 읽기 좋게 고친다: 그늘을 지우고, 펼친 두 면을 나누고, 휜 글줄을 편다. 이 기기 안에서만 처리한다
const el=n=>document.createElement(n),canvas=(w,h)=>{const c=el('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
const rest=()=>new Promise(r=>setTimeout(r));
// 그림(이미지·캔버스)을 돌리고 잘라 캔버스로. crop: [x, y, w, h] 0~1
export function load(img,rot=0,crop=null,max=9e6){
  let w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;const k=Math.min(1,Math.sqrt(max/(w*h)));w*=k;h*=k;let c=canvas(rot%180?h:w,rot%180?w:h),x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.translate(c.width/2,c.height/2);x.rotate(rot*Math.PI/180);x.drawImage(img,-w/2,-h/2,w,h);
  if(crop){const d=canvas(c.width*crop[2],c.height*crop[3]);d.getContext('2d',{willReadFrequently:true}).drawImage(c,-c.width*crop[0],-c.height*crop[1]);c.width=0;c=d}return c;
}
// 밝기만 남기고 종이의 밝기로 나누어 그늘을 없앤다
function even(cv){
  const w=cv.width,h=cv.height,d=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data,g=new Uint8Array(w*h);for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=(d[j]*77+d[j+1]*150+d[j+2]*29)>>8;
  const B=Math.max(8,Math.round(w/90)),bw=Math.ceil(w/B),bh=Math.ceil(h/B);let m=new Float32Array(bw*bh);
  for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){const H=new Uint16Array(32);let n=0;for(let v=y*B;v<Math.min(h,y*B+B);v+=2)for(let u=x*B;u<Math.min(w,x*B+B);u+=2){H[g[v*w+u]>>3]++;n++}let s=0,q=31;for(;q>0;q--){s+=H[q];if(s>n*.15)break}m[y*bw+x]=q*8+6}
  const pass=(a,f,r)=>{const o=new Float32Array(a.length);for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){let s=f?0:-1,n=0;for(let v=Math.max(0,y-r);v<=Math.min(bh-1,y+r);v++)for(let u=Math.max(0,x-r);u<=Math.min(bw-1,x+r);u++){const z=a[v*bw+u];if(f){s+=z;n++}else if(z>s)s=z}o[y*bw+x]=f?s/n:s}return o};
  m=pass(pass(pass(m,0,2),1,2),1,1);
  for(let y=0;y<h;y++){const fy=Math.min(bh-1,Math.max(0,y/B-.5)),y0=fy|0,y1=Math.min(bh-1,y0+1),ty=fy-y0;for(let x=0;x<w;x++){const fx=Math.min(bw-1,Math.max(0,x/B-.5)),x0=fx|0,x1=Math.min(bw-1,x0+1),tx=fx-x0,b=(m[y0*bw+x0]*(1-tx)+m[y0*bw+x1]*tx)*(1-ty)+(m[y1*bw+x0]*(1-tx)+m[y1*bw+x1]*tx)*ty;g[y*w+x]=Math.min(255,g[y*w+x]/Math.max(40,b)*245)}}
  return{g,w,h};
}
const part=(p,a,b)=>{const w=b-a,g=new Uint8Array(w*p.h);for(let y=0;y<p.h;y++)g.set(p.g.subarray(y*p.w+a,y*p.w+b),y*w);return{g,w,h:p.h}};
// 가로로 긴 사진에서 가운데 빈 띠를 찾아 두 면으로 나눈다
function sides(p){
  const{g,w,h}=p;if(w<h*1.12)return[p];const N=240,ink=new Float32Array(N),st=Math.max(1,h/500|0);for(let x=0;x<N;x++){const a=x*w/N|0,b=(x+1)*w/N|0;let n=0,k=0;for(let y=h*.08|0;y<h*.92;y+=st)for(let u=a;u<b;u+=2){n++;if(g[y*w+u]<150)k++}ink[x]=k/n}
  const all=ink.reduce((a,b)=>a+b)/N;let best=null;for(let c=N*.36|0;c<=N*.64;c++){let s=0;for(let i=-3;i<=3;i++)s+=ink[c+i];s/=7;const v=s+Math.abs(c/N-.5)*all*.3;if(!best||v<best.v)best={v,s,c}}
  const avg=(a,b)=>{let s=0;for(let i=a;i<b;i++)s+=ink[i];return s/(b-a)},wide=(a,b)=>{let n=0;for(let i=a;i<b;i++)if(ink[i]>0)n++;return n/(b-a)};
  // 빈 쪽이나 쪽 번호만 있는 쪽은 나누지 않는다: 양쪽 모두 글자가 고루 있어야 두 면이다
  if(wide(8,best.c-6)<.2||wide(best.c+6,N-8)<.2||best.s>all*.35||avg(8,best.c-6)<all*.35||avg(best.c+6,N-8)<all*.35)return[p];
  const m=Math.round((best.c+.5)*w/N);return[part(p,0,m),part(p,m,w)];
}
// 글줄이 가장 가지런해지는 휨을 찾는다. 세로 자리 = 가로 자리의 3차식 × 위아래 기울기(모두 6개 값)
const L3=t=>[t,1.5*t*t-.5,2.5*t*t*t-1.5*t];
function bend(p){
  const{g,w,h}=p,S=48,H=Math.min(900,Math.round(h/w*620)),k=h/H,raw=[];
  for(let s=0;s<S;s++){const a=s*w/S|0,b=(s+1)*w/S|0,r=new Float32Array(H);for(let y=0;y<H;y++){const y0=y*k|0,y1=Math.max(y0+1,(y+1)*k|0);let t=0,n=0;for(let v=y0;v<y1&&v<h;v++)for(let u=a;u<b;u+=2){t+=255-g[v*w+u];n++}r[y]=n?t/n:0}raw.push(r)}
  // 사진 가장자리의 책상이나 그림자는 글줄 찾기를 흐리므로 지나치게 검은 곳은 눌러 둔다
    const blur=(r,n)=>{for(let q=0;q<2;q++){const o=new Float32Array(H);let s=0;for(let y=-n;y<H;y++){if(y+n<H)s+=r[y+n];if(y-n-1>=0)s-=r[y-n-1];if(y>=0)o[y]=s/(2*n+1)}r=o}return r};
  const wide=raw.map(r=>blur(r,H/30|0));raw.forEach((r,s)=>{const e=Math.min(1,Math.min(s+.5,S-s-.5)/(S*.08));for(let y=0;y<H;y++){const d=wide[s][y]>95?0:Math.max(-25,Math.min(35,r[y]-wide[s][y])),v=Math.min(1,Math.min(y,H-y)/(H*.06));r[y]=d*e*v}});
  const T=Array.from({length:S},(_,s)=>L3((s+.5)/S*2-1)),row=new Float32Array(H);let Q;
  const score=c=>{row.fill(0);for(let s=0;s<S;s++){const t=T[s],a=(c[0]*t[0]+c[1]*t[1]+c[2]*t[2])*H,b=(c[3]*t[0]+c[4]*t[1]+c[5]*t[2])*H,r=Q[s];for(let y=0;y<H;y++){const f=y+a+b*(y/H*2-1);if(f<0||f>=H-1)continue;const i=f|0,e=f-i;row[y]+=r[i]*(1-e)+r[i+1]*e}}let v=0;for(let y=1;y<H;y++){const d=row[y]-row[y-1];v+=d*d}return v};
  // 시작점: 기울기와, 왼쪽이나 오른쪽 제본선으로 말려 들어간 정도
  const curl=(d,a)=>{const o=[0,0,0];let n=[0,0,0];for(let i=0;i<60;i++){const t=(i+.5)/30-1,u=(t+1)/2,f=a*Math.exp(-4*(d?1-u:u)),l=L3(t);l.forEach((x,j)=>{o[j]+=f*x;n[j]+=x*x})}return o.map((x,j)=>x/n[j])};
  Q=raw.map(r=>blur(r,Math.max(2,H/200|0)));let best={v:score([0,0,0,0,0,0]),c:[0,0,0,0,0,0]};const base=best.v;
  for(const d of[0,1])for(let a=-.12;a<=.121;a+=.02)for(let q=-.12;q<=.121;q+=.04)for(let r=-.05;r<=.0501;r+=.0125){const x=curl(d,a),y=curl(d,q),c=[x[0]*0+y[0]+r,y[1],y[2],x[0],x[1],x[2]],v=score(c);if(v>best.v*1.0001)best={v,c}}
  for(const n of[Math.max(2,H/200|0),1,0]){Q=n?raw.map(r=>blur(r,n)):raw;best.v=score(best.c);let st=n?.008:.003;while(st>.0002){let go=false;for(let j=0;j<6;j++)for(const d of[st,-st]){const c=[...best.c];c[j]+=d;const v=score(c);if(v>best.v){best={v,c};go=true}}if(!go)st/=2}}
  Q=raw.map(r=>blur(r,1));return score(best.c)>score([0,0,0,0,0,0])*1.02?best.c:[0,0,0,0,0,0];
}
function unbend(p,c){
  const{g,w,h}=p,o=new Uint8Array(w*h).fill(245),big=c.some(v=>Math.abs(v)>1e-5);if(!big)return p;
  for(let x=0;x<w;x++){const t=L3((x+.5)/w*2-1),a=(c[0]*t[0]+c[1]*t[1]+c[2]*t[2])*h,b=(c[3]*t[0]+c[4]*t[1]+c[5]*t[2])*h;for(let y=0;y<h;y++){const f=y+a+b*(y/h*2-1),i=Math.floor(f);if(i<1||i>=h-2)continue;const e=f-i,A=g[(i-1)*w+x],B=g[i*w+x],C=g[(i+1)*w+x],D=g[(i+2)*w+x],v=B+.5*e*(C-A+e*(2*A-5*B+4*C-D+e*(3*(B-C)+D-A)));o[y*w+x]=v<0?0:v>255?255:v}}
  return{g:o,w,h};
}
function paint(p){const c=canvas(p.w,p.h),x=c.getContext('2d',{willReadFrequently:true}),d=x.createImageData(p.w,p.h);for(let i=0,j=0;i<p.g.length;i++,j+=4){d.data[j]=d.data[j+1]=d.data[j+2]=p.g[i];d.data[j+3]=255}x.putImageData(d,0,0);return c}
// 사진 → 편 캔버스들(한 면이면 하나, 두 면이면 둘). 글자가 작으면 키운다
export async function flatten(cv){
  const p=even(cv);await rest();const out=[];for(const q of sides(p)){const c=bend(q);await rest();const f=paint(unbend(q,c));await rest();
    if(f.width<1200){const k=Math.min(2,1400/f.width),b=canvas(f.width*k,f.height*k),x=b.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(f,0,0,b.width,b.height);out.push(b)}else out.push(f)}return out;
}
