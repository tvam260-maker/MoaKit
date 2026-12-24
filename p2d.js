// PDF를 고칠 수 있는 문서 모형으로 되살린다. 글자의 자리로 문단을, 선으로 표를 추측한다. 결과는 conv.js가 DOCX로 만든다
// P2d.model(P,{content,joiner,head,ocr,prog,alive}) → {model, info}
const P2d=(()=>{
  const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]],pt=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
  const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1]||0},inside=(b,x,y,e=1)=>x>=b.x0-e&&x<=b.x1+e&&y>=b.y0-e&&y<=b.y1+e,join=(a,b)=>({x0:Math.min(a.x0,b.x0),y0:Math.min(a.y0,b.y0),x1:Math.max(a.x1,b.x1),y1:Math.max(a.y1,b.y1)}),near=(a,b,e)=>a.x0<=b.x1+e&&b.x0<=a.x1+e&&a.y0<=b.y1+e&&b.y0<=a.y1+e;
  const FONT=[[/hcr.?batang|hamchorom.?batang|함초롬바탕/i,'함초롬바탕'],[/hcr.?dotum|함초롬돋움/i,'함초롬돋움'],[/malgun|맑은/i,'맑은 고딕'],[/nanum.?myeongjo|나눔명조/i,'나눔명조'],[/nanum.?(barun)?gothic|나눔고딕/i,'나눔고딕'],[/gulim|굴림/i,'굴림'],[/dotum|돋움/i,'돋움'],[/gungsuh?|궁서/i,'궁서'],[/batang|myungjo|myeongjo|mincho|song|ming|명조|바탕|serif(?!.*sans)/i,'바탕']],LATIN=[[/times/i,'Times New Roman'],[/arial|helvet|liberation.?sans/i,'Arial'],[/calibri|carlito/i,'Calibri'],[/cambria/i,'Cambria'],[/georgia/i,'Georgia'],[/courier/i,'Courier New']];
  function face(o,st){const n=(o?.name||'').replace(/^[A-Z]{6}\+/,''),k=/sans/i.test(n)?'맑은 고딕':FONT.find(x=>x[0].test(n))?.[1],l=LATIN.find(x=>x[0].test(n))?.[1],s=k||(l?/times|cambria|georgia/i.test(n)?'바탕':'맑은 고딕':/serif/.test(st?.fontFamily||'')&&!/sans/.test(st.fontFamily)?'바탕':'맑은 고딕');return{font:s,latin:l||s,b:/bold|heavy|black|headline|헤드라인|extrab|demi/i.test(n)||!!o?.bold||!!o?.black,i:/italic|oblique/i.test(n)||!!o?.italic}}

  /* ---------- 쪽 읽기: 글자, 선, 그림 ---------- */
  async function scan(p,O){
    const tc=await O.content(p),ol=await p.page.getOperatorList(),X=O.OPS,ang=[0,0,0,0];for(const i of tc.items)if(i.str?.trim())ang[(Math.round(Math.atan2(i.transform[1],i.transform[0])/(Math.PI/2))+4)%4]+=i.str.length;
    let vp=p.page.getViewport({scale:1});const base=((360-p.page.rotate)%360)/90,best=ang.indexOf(Math.max(...ang));let rot=p.page.rotate;if(ang[best]>30&&ang[best]>ang[(4-base)%4]*4&&best!==(4-base)%4){rot=(best*90)%360;vp=p.page.getViewport({scale:1,rotation:rot})}
    const T=vp.transform,pg={W:vp.width,H:vp.height,rot,items:[],rules:[],vec:[],imgs:[],fills:[]},fonts={};
    for(const i of tc.items){if(!i.str)continue;const t=mul(T,i.transform),h=Math.hypot(t[2],t[3]);if(!h||Math.abs(Math.atan2(t[1],t[0]))>.12)continue;const w=i.width;
      const f=fonts[i.fontName]??=(()=>{let o=null;try{o=p.page.commonObjs.get(i.fontName)}catch{}return face(o,tc.styles[i.fontName])})();if(t[4]>pg.W+20||t[4]+w<-20||t[5]<-20||t[5]>pg.H+20)continue;pg.items.push({s:i.str.replace(/[\u0000-\u0008\u000b-\u001f]/g,'').normalize('NFC'),x:t[4],y:t[5],w,h,f,eol:i.hasEOL})}
    let m=T,fc='#000000';const st=[],bb=(m,a,b,c,d)=>{const q=[pt(m,a,b),pt(m,c,b),pt(m,a,d),pt(m,c,d)],x=q.map(v=>v[0]),y=q.map(v=>v[1]);return{x0:Math.min(...x),y0:Math.min(...y),x1:Math.max(...x),y1:Math.max(...y)}},rule=(x0,y0,x1,y1)=>{if(Math.abs(y1-y0)<=Math.abs(x1-x0)){if(Math.abs(x1-x0)>=4)pg.rules.push({h:1,p:(y0+y1)/2,a:Math.min(x0,x1),b:Math.max(x0,x1)})}else if(Math.abs(y1-y0)>=4)pg.rules.push({h:0,p:(x0+x1)/2,a:Math.min(y0,y1),b:Math.max(y0,y1)})};
    const pic=b=>{const w=Math.min(b.x1,pg.W)-Math.max(b.x0,0),h=Math.min(b.y1,pg.H)-Math.max(b.y0,0);if(w<=0||h<=0)return;if(w<3||h<3)return rule(b.x0,(b.y0+b.y1)/2,b.x1,(b.y0+b.y1)/2),void 0;if(w>=10&&h>=10)pg.imgs.push({x0:Math.max(0,b.x0),y0:Math.max(0,b.y0),x1:Math.min(pg.W,b.x1),y1:Math.min(pg.H,b.y1),ras:1})};
    for(let k=0;k<ol.fnArray.length;k++){const f=ol.fnArray[k],a=ol.argsArray[k];
      if(f===X.save)st.push([m,fc]);else if(f===X.restore){if(st.length)[m,fc]=st.pop()}else if(f===X.transform)m=mul(m,a);
      else if(f===X.paintFormXObjectBegin){st.push([m,fc]);if(a[0])m=mul(m,a[0])}else if(f===X.paintFormXObjectEnd){if(st.length)[m,fc]=st.pop()}
      else if(f===X.setFillRGBColor)fc=typeof a[0]==='string'?a[0]:'#'+[...a].slice(0,3).map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');else if(f===X.setFillGray||f===X.setFillColorN||f===X.setFillCMYKColor)fc=typeof a[0]==='string'?a[0]:'#808080';
      else if([X.paintImageXObject,X.paintInlineImageXObject,X.paintImageMaskXObject].includes(f))pic(bb(m,0,0,1,1));
      else if(f===X.paintSolidColorImageMask){const b=bb(m,0,0,1,1);if(b.y1-b.y0<3||b.x1-b.x0<3)rule(b.x0,b.x1-b.x0<3?b.y0:(b.y0+b.y1)/2,b.x1-b.x0<3?b.x0:b.x1,b.x1-b.x0<3?b.y1:(b.y0+b.y1)/2)}
      else if(f===X.constructPath){
        const[op,data,mm]=a,stroke=[X.stroke,X.closeStroke,X.fillStroke,X.eoFillStroke,X.closeFillStroke,X.closeEOFillStroke].includes(op),fill=[X.fill,X.eoFill,X.fillStroke,X.eoFillStroke,X.closeFillStroke,X.closeEOFillStroke].includes(op);if(!stroke&&!fill||!mm||!isFinite(mm[0]))continue;
        const b=bb(m,mm[0],mm[1],mm[2],mm[3]),w=b.x1-b.x0,h=b.y1-b.y0;if(b.x1<0||b.y1<0||b.x0>pg.W||b.y0>pg.H)continue;const white=/^#(f[a-f0-9]){3}$/i.test(fc);
        if(fill&&!stroke&&(w<3||h<3)){if(!white)w<3?rule(b.x0+w/2,b.y0,b.x0+w/2,b.y1):rule(b.x0,b.y0+h/2,b.x1,b.y0+h/2);continue}
        const d=data?.[0];let S=[],odd=false;if(d&&d.length!==undefined){let i=0,q=null,s0=null;while(i<d.length){const c=d[i++];if(c===0){q=s0=pt(m,d[i],d[i+1]);i+=2}else if(c===1){const r=pt(m,d[i],d[i+1]);i+=2;if(q)S.push([q,r]);q=r}else if(c===2){q=pt(m,d[i+4],d[i+5]);i+=6;odd=true}else if(c===3){q=pt(m,d[i+2],d[i+3]);i+=4;odd=true}else if(c===4){if(q&&s0)S.push([q,s0]);q=s0}else break}}else odd=true;
        const slant=S.some(([p,q])=>Math.abs(p[0]-q[0])>1.5&&Math.abs(p[1]-q[1])>1.5);
        if(odd||slant){if(!(white&&!stroke))pg.vec.push({...b,n:1+Math.floor((d?.length||0)/90)});continue}
        if(stroke)for(const[p,q]of S)rule(p[0],p[1],q[0],q[1]);if(fill&&!white)pg.fills.push({...b,c:/^#[0-9a-f]{6}$/i.test(fc)?fc:''});
      }}
    return pg;
  }

  /* ---------- 표 ---------- */
  function tables(pg){
    const R=pg.rules,par=R.map((_,i)=>i),find=i=>{while(par[i]!==i)i=par[i]=par[par[i]];return i},E=3;if(R.length>6000)return[];
    for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i],b=R[j];if(a.h!==b.h?a.p>=b.a-E&&a.p<=b.b+E&&b.p>=a.a-E&&b.p<=a.b+E:Math.abs(a.p-b.p)<E&&a.a<=b.b+E&&b.a<=a.b+E)par[find(i)]=find(j)}
    const G={};R.forEach((r,i)=>(G[find(i)]??=[]).push(r));const out=[];
    const snap=v=>{const s=[...v].sort((a,b)=>a-b),o=[];for(const x of s){const g=o.at(-1);if(g&&x-g[g.length-1]<E)g.push(x);else o.push([x])}return o.map(g=>g.reduce((a,b)=>a+b)/g.length)};
    for(const g of Object.values(G)){
      const h=g.filter(r=>r.h),v=g.filter(r=>!r.h);if(h.length<2)continue;let ys=snap(h.map(r=>r.p)),xs=snap(v.map(r=>r.p));const l=Math.min(...h.map(r=>r.a)),r=Math.max(...h.map(r=>r.b));
      const open=[];if(!v.length)continue;if(xs[0]-l>8){xs.unshift(l);open.push(l)}if(r-xs.at(-1)>8){xs.push(r);open.push(r)}if(xs.length<2||ys.length<2||xs.length*ys.length>6000)continue;
      const n=ys.length-1,m=xs.length-1,b={x0:xs[0],y0:ys[0],x1:xs[m],y1:ys[n]},cover=(L,p,a,z)=>{let c=0;for(const q of L)if(Math.abs(q.p-p)<E)c+=Math.max(0,Math.min(q.b,z)-Math.max(q.a,a));return c>=(z-a)*.6};
      const W=(r,c)=>c===0||c===m?1:cover(v,xs[c],ys[r],ys[r+1]),Hh=(r,c)=>r===0||r===n?1:cover(h,ys[r],xs[c],xs[c+1]),id=Array.from({length:n*m},(_,i)=>i),fd=i=>{while(id[i]!==i)i=id[i]=id[id[i]];return i};
      for(let r=0;r<n;r++)for(let c=0;c<m;c++){if(c+1<m&&!W(r,c+1))id[fd(r*m+c+1)]=fd(r*m+c);if(r+1<n&&!Hh(r+1,c))id[fd((r+1)*m+c)]=fd(r*m+c)}
      const C={};for(let i=0;i<n*m;i++)(C[fd(i)]??=[]).push(i);const cells=[];
      for(const q of Object.values(C)){const rr=q.map(i=>Math.floor(i/m)),cc=q.map(i=>i%m),r0=Math.min(...rr),r1=Math.max(...rr),c0=Math.min(...cc),c1=Math.max(...cc);const L=(r1-r0+1)*(c1-c0+1)===q.length?[[r0,r1,c0,c1]]:q.map(i=>[Math.floor(i/m),Math.floor(i/m),i%m,i%m]);
        for(const[r0,r1,c0,c1]of L){const x={r:r0,c:c0,rs:r1-r0+1,cs:c1-c0+1,x0:xs[c0],x1:xs[c1+1],y0:ys[r0],y1:ys[r1+1]};x.e={l:c0>0||!open.includes(xs[0]),r:c1+1<m||!open.includes(xs[m]),t:1,b:1};cells.push(x)}}
      const big=(b.x1-b.x0)*(b.y1-b.y0)/(pg.W*pg.H);if(cells.length===1&&(big>.45||b.y1-b.y0<8))continue;out.push({...b,n,m,cells,tbl:1,rules:g});
    }
    // 가로선만 있는 표(학술지 방식): 좌우 끝이 같은 가로선이 셋 넘고, 그 사이의 글이 세로 틈으로 갈린다
    const free=R.filter(r=>r.h&&r.b-r.a>60&&!out.some(t=>t.rules.includes(r))).sort((a,b)=>a.p-b.p),used=new Set();
    for(const r of free){if(used.has(r))continue;const S=free.filter(x=>!used.has(x)&&Math.abs(x.a-r.a)<4&&Math.abs(x.b-r.b)<4&&x.p>=r.p),ys=snap(S.map(x=>x.p));if(ys.length<3||ys.at(-1)-ys[0]>pg.H*.6)continue;
      const b={x0:r.a,x1:r.b,y0:ys[0],y1:ys.at(-1)},its=pg.items.filter(i=>i.s.trim()&&inside(b,i.x+i.w/2,i.y-i.h*.3,0)),Ls=lines(its);if(Ls.length<2||Ls.length>60)continue;
      const iv=its.map(i=>[i.x,i.x+i.w]).sort((p,q)=>p[0]-q[0]),cols=[];for(const[x,y]of iv){const c=cols.at(-1);if(c&&x<c[1]+4.5)c[1]=Math.max(c[1],y);else cols.push([x,y])}const m=cols.length,n=Ls.length;if(m<2||m>20||its.reduce((s,i)=>s+i.s.length,0)/(n*m)>45)continue;
      const xs=[b.x0,...cols.slice(1).map((c,i)=>(cols[i][1]+c[0])/2),b.x1],yy=[b.y0,...Ls.slice(1).map((l,i)=>{const lo=Ls[i].y+Ls[i].h*.25,hi=l.y-l.h*.85,z=ys.find(v=>v>lo-2&&v<hi+3);return z??(lo+hi)/2}),b.y1],on=y=>ys.some(v=>Math.abs(v-y)<1.5)?1:0,cells=[];
      for(let i=0;i<n;i++)for(let c=0;c<m;c++)cells.push({r:i,c,rs:1,cs:1,x0:xs[c],x1:xs[c+1],y0:yy[i],y1:yy[i+1],e:{l:0,r:0,t:on(yy[i]),b:on(yy[i+1])}});S.forEach(x=>used.add(x));out.push({...b,n,m,cells,tbl:1,rules:S})}
    return out;
  }

  /* ---------- 줄과 문단 ---------- */
  function lines(its){
    const L=[];for(const i of its.filter(i=>i.s.trim()).sort((a,b)=>b.h-a.h)){let l=null,bd=1e9;for(const q of L){const d=Math.abs(q.y-i.y),h=q.h;if(d<h*(i.h<h*.8?.62:.45)&&d<bd){l=q;bd=d}}if(!l)L.push(l={y:i.y,h:i.h,its:[]});l.its.push(i)}
    for(const l of L){l.its.sort((a,b)=>a.x-b.x);const hc={};for(const i of l.its)hc[Math.round(i.h*2)/2]=(hc[Math.round(i.h*2)/2]||0)+i.s.trim().length;l.h=+Object.entries(hc).sort((a,b)=>b[1]-a[1]||b[0]-a[0])[0][0]||l.h;l.x0=Math.min(...l.its.map(i=>i.x));l.x1=Math.max(...l.its.map(i=>i.x+i.w));l.y0=l.y-l.h*.88;l.y1=l.y+l.h*.24}
    for(const s of its)if(s.s&&!s.s.trim()){const l=L.find(l=>Math.abs(l.y-s.y)<l.h*.3&&s.x>=l.x0-1&&s.x<=l.x1+l.h);if(l)(l.sp??=[]).push(s)}
    for(const l of L){ // 같은 모양끼리 이어 붙인 조각: {t,f,h,sup}
      const R=[];let p=null;for(const i of l.its){let t=i.s;const sup=i.h<l.h*.8&&i.y<l.y-l.h*.12,g=p?i.x-p.x-p.w:0;let sep='';if(p&&!/\s$/.test(R.at(-1).t)&&!/^\s/.test(t)){if(g>l.h*2.5)sep='\t';else if(g>l.h*.17||l.sp?.some(s=>s.x>=p.x+p.w-1.5&&s.x<=i.x+1&&g>l.h*.06))sep=' '}
        const q=R.at(-1);if(q&&q.f===i.f&&q.sup===sup&&Math.abs(q.h-i.h)<.3)q.t+=sep+t;else{if(q)q.t+=sep;R.push({t,f:i.f,h:i.h,sup})}p=i}
      l.R=R;l.t=R.map(r=>r.t).join('')+(l.sp?.some(s=>s.x>=l.x1-1)?' ':'')}
    return L.sort((a,b)=>a.y-b.y||a.x0-b.x0);
  }
  // 두 단인가: 가운데를 지나는 줄이 드물고 왼쪽 단의 줄이 단 끝까지 차 있으면 두 단이다
  function gutter(L){
    if(L.length<8)return 0;const all=L.flatMap(l=>l.its),a=Math.min(...all.map(i=>i.x)),b=Math.max(...all.map(i=>i.x+i.w)),n=i=>i.s.trim().length,tot=all.reduce((s,i)=>s+n(i),0);let best=0,bs=1e9;
    for(let x=a+(b-a)*.36;x<=a+(b-a)*.64;x+=1.5){let cr=0,e=-1e9,s0=1e9,nl=0,nr=0;const le=[],re=[];
      for(const l of L){if(l.its.some(i=>i.x<x-1&&i.x+i.w>x+1)){cr++;continue}const lt=l.its.filter(i=>i.x+i.w<=x+1),rt=l.its.filter(i=>i.x>=x-1);if(lt.length){const z=Math.max(...lt.map(i=>i.x+i.w));e=Math.max(e,z);le.push([z,l.h]);nl+=lt.reduce((s,i)=>s+n(i),0)}if(rt.length){s0=Math.min(s0,...rt.map(i=>i.x));re.push(1);nr+=rt.reduce((s,i)=>s+n(i),0)}}
      if(cr>L.length*.3||s0-e<5||nl<tot*.2||nr<tot*.14||le.length<5||re.length<4)continue;if(le.filter(([z,h])=>z>e-h*2.5).length<le.length*.45||nl/le.length<9)continue;
      const sc=cr*50+Math.abs(x-(e+s0)/2);if(sc<bs){bs=sc;best=(e+s0)/2}}
    return best;
  }
  // 쪽의 일부만 두 단인 곳: 같은 자리에 틈이 있는 줄이 세 줄 넘게 이어지고, 왼쪽 글이 틈까지 차 있다
  function bands(L){
    const gap=l=>{let o=[];for(let i=1;i<l.its.length;i++){const a=l.its[i-1].x+l.its[i-1].w,b=l.its[i].x;if(b-a>l.h*1.1)o.push([a,b,i])}return o},cnt=a=>a.reduce((s,i)=>s+i.s.trim().length,0),out=[];
    for(let i=0;i<L.length;){let run=null;for(const[a0,b0]of gap(L[i])){let a=a0,b=b0,j=i,full=0,n=0;for(;j<L.length;j++){if(j>i&&L[j].y-L[j-1].y>L[j].h*2.6)break;const k=gap(L[j]).find(([x,y])=>Math.min(y,b)-Math.max(x,a)>4);if(!k)break;const lt=cnt(L[j].its.slice(0,k[2])),rt=cnt(L[j].its.slice(k[2]));if(lt<8||rt<4)break;a=Math.max(a,k[0]);b=Math.min(b,k[1]);n++}
        if(n>=3){for(let z=i;z<i+n;z++)if(gap(L[z]).some(([x])=>a-x<L[z].h*2.2))full++;if(full>=n*.6&&(!run||n>run.n))run={n,g:(a+b)/2}}}
      if(run){out.push({i,n:run.n,g:run.g});i+=run.n}else i++}
    return out}
  function regions(L,B,W){
    const g0=gutter(L);if(g0)return split(L,B,g0);const b=bands(L);if(!b.length)return[{L,B}];const out=[];let at=0,rest=[...B];const take=y=>{const t=rest.filter(o=>(o.y0+o.y1)/2<y);rest=rest.filter(o=>!t.includes(o));return t};
    for(const x of b){const pre=L.slice(at,x.i),t=take(L[x.i].y0);if(pre.length||t.length)out.push({L:pre,B:t});out.push(...split(L.slice(x.i,x.i+x.n),take(L[x.i+x.n-1].y1),x.g));at=x.i+x.n}
    if(at<L.length||rest.length)out.push({L:L.slice(at),B:rest});return out}
  function split(L,B,g){
    const cut=[],lt=[],rt=[];for(const l of L){if(l.its.some(i=>i.x<g-3&&i.x+i.w>g+3)){cut.push(l);continue}for(const i of[...l.its,...(l.sp||[])])(i.x+i.w/2<g?lt:rt).push(i)}cut.push(...lines(lt),...lines(rt));
    const full=o=>o.x0<g-4&&o.x1>g+4,ev=[...cut,...B].sort((a,b)=>(a.y0+a.y1)-(b.y0+b.y1)),out=[];let q={l:[],r:[]};const flush=()=>{for(const k of['l','r'])if(q[k].length)out.push({L:q[k].filter(o=>o.its),B:q[k].filter(o=>!o.its),col:1});q={l:[],r:[]}};
    for(const o of ev)if(full(o)){flush();const p=out.at(-1);if(p&&!p.col){(o.its?p.L:p.B).push(o)}else out.push({L:o.its?[o]:[],B:o.its?[]:[o]})}else q[(o.x0+o.x1)/2<g?'l':'r'].push(o);flush();return out;
  }

  async function model(P,O){
    const M={chars:[],paras:[],fills:[],heads:{num:[],bul:[]},sections:[]},key={},cid=c=>{const k='c'+JSON.stringify(c);return key[k]??=M.chars.push(c)-1},pid=c=>{const k='p'+JSON.stringify(c);return key[k]??=M.paras.push(c)-1},fid=c=>{const k='f'+JSON.stringify(c);return key[k]??=M.fills.push(c)-1},pics=[];M.image=async i=>pics[i];
    const info={pages:P.length,scan:0,ocr:0,tables:0,pics:0,notes:0,dropped:0},PG=[];
    for(const p of P){if(!O.alive())throw Error('stale');O.prog(`쪽을 살펴보는 중… ${p.n}/${P.length}`);const g=await scan(p,O);g.n=p.n;g.p=p;PG.push(g);
      // 그림: 붙어 있는 조각을 하나로 모은다
      const area=g.W*g.H,merge=(L,e)=>{let ch=true;L=[...L];while(ch&&L.length<4000){ch=false;for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++)if(near(L[i],L[j],e)){L[i]={...join(L[i],L[j]),n:(L[i].n||1)+(L[j].n||1),v:(L[i].v||0)+(L[j].v||0),ras:L[i].ras||L[j].ras};L.splice(j--,1);ch=true}}return L};
      const T=tables(g);g.txt=g.items.reduce((s,i)=>s+i.s.trim().length,0);const len=b=>g.items.reduce((s,i)=>s+(inside(b,i.x+i.w/2,i.y-i.h*.3)?i.s.trim().length:0),0);
      for(const t of T)t.len=len(t);const real=T.filter(t=>t.len&&!(t.cells.length>1&&t.cells.filter(c=>len(c)).length<t.cells.length*.12)),dead=T.filter(t=>!real.includes(t)&&t.cells.length>1);
      const loose=g.vec.length&&g.rules.length<1500?g.rules.filter(r=>!real.some(t=>t.rules.includes(r))).map(r=>r.h?{x0:r.a,x1:r.b,y0:r.p,y1:r.p,n:1,v:0}:{x0:r.p,x1:r.p,y0:r.a,y1:r.b,n:1,v:0}):[],vec=g.vec.length>3000?[]:merge([...g.vec.map(v=>({...v,v:v.n})),...dead.map(t=>({x0:t.x0,y0:t.y0,x1:t.x1,y1:t.y1,n:6,v:2})),...loose],11).filter(v=>v.n>=5&&v.v>=2&&v.x1-v.x0>50&&v.y1-v.y0>35);
      g.imgs=g.imgs.length>1500?[]:merge(g.imgs,2);const scanned=g.txt<8&&g.imgs.some(b=>(b.x1-b.x0)*(b.y1-b.y0)>area*.4);if(scanned){g.scan=true;info.scan++}
      g.figs=merge([...g.imgs.filter(b=>b.x1-b.x0>=16&&b.y1-b.y0>=12),...vec],3).filter(b=>{const n=len(b),a=(b.x1-b.x0)*(b.y1-b.y0)/area;return!scanned&&!(a>.8&&g.txt>40)&&!(b.ras?n>80:n>400&&a>.4)&&!real.some(t=>t.x0>=b.x0-2&&t.x1<=b.x1+2&&t.y0>=b.y0-2&&t.y1<=b.y1+2&&t.len>40)});
      for(const b of g.figs)if(!b.ras){const near2=g.items.filter(i=>i.s.trim()&&i.s.trim().length<=6&&!inside(b,i.x+i.w/2,i.y-i.h*.3,0)&&inside(b,i.x+i.w/2,i.y-i.h*.3,13)&&!g.items.some(o=>o!==i&&o.s.trim()&&Math.abs(o.y-i.y)<2&&Math.min(Math.abs(o.x-i.x-i.w),Math.abs(i.x-o.x-o.w))<i.h*.8));for(const i of near2)Object.assign(b,join(b,{x0:i.x-1,x1:i.x+i.w+1,y0:i.y-i.h*.85,y1:i.y+i.h*.25}))}
      g.items=g.items.filter(i=>!g.figs.some(b=>inside(b,i.x+i.w/2,i.y-i.h*.3,0)));g.T=real.filter(t=>!g.figs.some(b=>t.x0>=b.x0-3&&t.x1<=b.x1+3&&t.y0>=b.y0-3&&t.y1<=b.y1+3)).sort((a,b)=>(a.x1-a.x0)*(a.y1-a.y0)-(b.x1-b.x0)*(b.y1-b.y0));
      // 글자와 그림을 가장 안쪽 칸에 넣는다
      for(const t of g.T)for(const c of t.cells){c.items=[];c.B=[]}const cellAt=(x,y,not)=>{for(const t of g.T)if(t!==not&&inside(t,x,y,0)&&(!not||(t.x1-t.x0)*(t.y1-t.y0)>(not.x1-not.x0)*(not.y1-not.y0)))return t.cells.find(c=>inside(c,x,y,.5));return null};
      g.free=[];for(const i of g.items){const c=cellAt(i.x+Math.min(i.w/2,i.h),i.y-i.h*.3);(c?c.items:g.free).push(i)}g.B=[];for(const b of[...g.figs,...g.T]){const c=cellAt((b.x0+b.x1)/2,(b.y0+b.y1)/2,b.tbl?b:null);(c?c.B:g.B).push(b)}
      g.L=lines(g.free);p.page.cleanup?.();
    }
    // 되풀이되는 머리말·꼬리말과 쪽 번호
    const norm=t=>t.replace(/\d+/g,'#').replace(/\s+/g,''),NUM=/^[-–—\s·|<\[(]*(\d{1,4}|[ivxlc]{1,6})(\s*\/\s*\d{1,4})?[-–—\s·|>\])]*$/i,seen={};const edge=g=>{const y=Math.max(...g.L.map(l=>l.y));return g.L.filter(l=>l.y<g.H*.115||l.y>g.H*.9||l.y>g.H*.84&&l.y>y-2&&NUM.test(l.t.trim()))};
    for(const g of PG)for(const k of new Set(edge(g).map(l=>(l.y<g.H/2?'t':'b')+norm(l.t))))seen[k]=(seen[k]||0)+1;let nums=0;
    for(const g of PG){const E=new Set(edge(g).filter(l=>{const k=(l.y<g.H/2?'t':'b')+norm(l.t),num=NUM.test(l.t.trim());if(num&&(PG.length>1||l.y>g.H*.9)){nums++;return true}return PG.length>=3&&seen[k]>=Math.max(3,PG.length*.25)&&l.t.length<120}));if(E.size){g.L=g.L.filter(l=>!E.has(l));info.dropped+=E.size}}
    const hist={},pit=[];for(const g of PG)for(const l of g.L){const k=Math.round(l.h*2)/2;hist[k]=(hist[k]||0)+l.t.length}const body=+Object.entries(hist).sort((a,b)=>b[1]-a[1])[0]?.[0]||10;for(const g of PG)for(let i=1;i<g.L.length;i++){const a=g.L[i-1],b=g.L[i],d=b.y-a.y;if(Math.abs(a.h-b.h)<.6&&d>a.h&&d<a.h*2.6)pit.push(d/a.h)}const LH=Math.min(2.2,Math.max(1.15,med(pit)||1.6));
    const sizes=[...new Set(Object.keys(hist).map(Number).filter(s=>s>=body*1.12))].sort((a,b)=>b-a),glue=(()=>{for(const g of PG)g.RG=regions(g.L,g.B,g.W);return O.joiner(PG.flatMap(g=>g.RG.map(r=>r.L)))})();
    // 여백: 글이 놓인 자리로 짐작한다
    const q=(a,k)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(s.length*k))]};
    {const c={};for(const g of PG)for(const i of g.items)if(Math.abs(i.h-body)<.6){const k=i.f.font+'|'+i.f.latin;c[k]=(c[k]||0)+i.s.length}const[f,l]=(Object.entries(c).sort((a,b)=>b[1]-a[1])[0]?.[0]||'맑은 고딕|맑은 고딕').split('|');cid({font:f,latin:l,size:body})}
    const mk=(line,ps)=>line.R.map(r=>({t:r.t,cs:cid({font:r.f.font,latin:r.f.latin,size:Math.round((r.sup?line.h:r.h)*2)/2,...(r.f.b?{b:1}:{}),...(r.f.i?{i:1}:{}),...(r.sup?{sup:1}:{}),...(ps?.white?{color:'#FFFFFF'}:{})})}));
    // 줄 묶음 → 문단. box: 글이 놓일 수 있는 좌우 끝
    function paras(L,box,cell,opt={}){
      const out=[];let a=null,cur=null;const G=[];for(let i=1;i<L.length;i++){const d=L[i].y-L[i-1].y;if(d>0)G.push(d)}const mid=med(G);
      L.forEach((b,k)=>{let j=false;if(a){const g=b.y-a.y,h=Math.max(a.h,b.h);let right=cell?box.x1-2:a.x1;if(!cell)for(let z=Math.max(0,k-9);z<Math.min(L.length,k+8);z++)if(Math.abs(L[z].x0-a.x0)<h*4)right=Math.max(right,L[z].x1);
          const cen=!cell&&Math.abs((a.x0+a.x1)-(box.x0+box.x1))<h&&a.x0-box.x0>h*3&&!(Math.abs(b.x0-a.x0)<h*.6||cur.ls.length>1);const ww=(b.x1-b.x0)*Math.min(1,(b.t.trim().split(/\s/)[0].length+.6)/Math.max(1,b.t.trim().length)),fit=right-a.x1>h*(cell?1.6:2)&&(right-a.x1>ww+h*.2||/[.?!。]\s*$/.test(a.t)||right-a.x1>h*7),hang=cur.ls.length===1&&O.head.test(a.t)&&b.x0<a.x0+h*3.2;j=!fit&&!cen&&!O.head.test(b.t)&&!/\t/.test(a.t+b.t)&&Math.abs(a.h-b.h)<h*.15&&(b.x0<a.x0+h*.8||hang)&&g<Math.max(mid*1.35,h*1.2)&&g<h*3}
        if(j)cur.ls.push(b);else out.push(cur={ls:[b],gap:a?b.y-a.y:0});a=b});
      return out.map((p,i)=>{const l=p.ls,f=l[0],h=f.h,rest=l.slice(1),lm=f.x0-box.x0,rm=box.x1-f.x1,o={y0:f.y0,y1:l.at(-1).y1,full:l.at(-1).x1>box.x1-h*2,x0:f.x0,h,ls:l,head:O.head.test(f.t)};
        const pitch=l.length>1?med(l.slice(1).map((x,i)=>x.y-l[i].y)):0,s={align:'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:0,lh:cell?1.3:pitch?Math.round(Math.min(2.4,Math.max(1.1,pitch/h))*20)/20:Math.round(LH*20)/20};
        const cen=l.every(x=>Math.abs((x.x0-box.x0)-(box.x1-x.x1))<Math.max(cell?3:h*.8,2))&&lm>(cell?3:h*1.5)&&!(l.length>1&&!cell&&l.slice(1).every((x,i)=>!i||Math.abs(x.x0-l[1].x0)<h*.5)&&(l.length>2||Math.abs(l[1].x0-f.x0)<h*.5));
        if(cen)s.align='center';else if(lm>h*3&&rm<(cell?6:h*.6)&&l.length===1)s.align='right';
        else{if(l.length>1&&!cell)s.align='justify';const r=rest.length?Math.min(...rest.map(x=>x.x0)):f.x0,d=f.x0-r;if(rest.length){s.left=Math.max(0,r-box.x0);if(d>h*.4){s.indent=d}else if(d<-h*.4)s.indent=d;if(d<-h*.4)s.left=Math.max(0,f.x0-box.x0)}else if(lm>h*.4&&!cell)if(lm<h*2.6)s.indent=lm;else s.left=lm;for(const k of['left','indent'])s[k]=Math.abs(s[k])<2?0:Math.round(s[k]*2)/2}
        if(!cell&&!cen&&s.align!=='right'&&l.length>1){const r=box.x1-Math.max(...l.map(x=>x.x1));if(r>h*1.8)s.right=Math.round(r)}
        if(!cell){const x=p.gap-Math.max(mid&&mid<h*2.6?mid:h*LH,h*s.lh);if(p.gap&&x>h*.35)s.before=Math.round(Math.min(30,x));const n=l.reduce((a,x)=>a+x.t.length,0),k=sizes.findIndex(z=>Math.abs(z-Math.round(h*2)/2)<.3);if(k>=0&&n<=90&&l.length<=3&&!opt.nohead){s.head='OUTLINE';s.level=Math.min(2,k)}}
        const items=[];l.forEach((x,i)=>{const it=mk(x,opt);if(i&&items.length){const z=items.at(-1);if(/[a-z]-\s*$/.test(z.t)&&/^[a-z]/.test(x.t))z.t=z.t.replace(/-\s*$/,'');else if(!/\s$/.test(z.t)&&!/^\s/.test(x.t)&&!glue(l[i-1].t,x.t))z.t+=' '}items.push(...it)});
        const m=[];for(const x of items){const z=m.at(-1);if(z&&z.cs===x.cs)z.t+=x.t;else m.push(x)}if(m.length){m[0].t=m[0].t.trimStart();m.at(-1).t=m.at(-1).t.trimEnd()}for(const x of m)x.t=x.t.replace(/ {2,}/g,' ');
        o.s=s;o.items=m.filter(x=>x.t);return o});
    }
    let cv=null,cvp=null;const crop=async(g,b)=>{if(cvp!==g){if(cv)cv.width=cv.height=0;const s=Math.min(2.6,2600/Math.max(g.W,g.H)),vp=g.p.page.getViewport({scale:s,rotation:g.rot});cv=document.createElement('canvas');cv.width=Math.ceil(vp.width);cv.height=Math.ceil(vp.height);await g.p.page.render({canvas:cv,viewport:vp}).promise;cvp=g;cv.k=s}
      const k=cv.k,x=Math.max(0,Math.floor(b.x0*k)),y=Math.max(0,Math.floor(b.y0*k)),w=Math.min(cv.width-x,Math.ceil((b.x1-b.x0)*k)+1),h=Math.min(cv.height-y,Math.ceil((b.y1-b.y0)*k)+1),c=document.createElement('canvas');c.width=Math.max(1,w);c.height=Math.max(1,h);const X=c.getContext('2d');X.fillStyle='#fff';X.fillRect(0,0,w,h);X.drawImage(cv,x,y,w,h,0,0,w,h);const u=await new Promise(r=>c.toBlob(r,b.ras?'image/jpeg':'image/png',.9));c.width=c.height=0;info.pics++;return pics.push(new Uint8Array(await u.arrayBuffer()))-1};
    const picP=async(g,b,al)=>({ps:pid({align:al,head:'',level:0,left:0,right:0,indent:0,before:4,after:4,lh:0,num:0}),items:[{img:await crop(g,b),w:b.x1-b.x0,h:b.y1-b.y0,inl:true}]}),out=p=>({ps:pid({...p.s,num:0}),items:p.items});
    async function tableP(g,t,bx){info.tables++;const cells=[],av=g.W-sec.page.l-sec.page.r,K=bx?Math.max(1,Math.min(1.15,av/(t.x1-t.x0))):1;
      for(const c of t.cells){const x=(c.x0+c.x1)/2,y=(c.y0+c.y1)/2,f=g.fills.filter(f=>f.c&&inside(f,x,y,0)&&f.x1-f.x0>=(c.x1-c.x0)*.8&&f.y1-f.y0>=(c.y1-c.y0)*.6).at(-1)?.c||'',lum=f?[1,3,5].reduce((s,i,k)=>s+parseInt(f.substr(i,2),16)*[.3,.59,.11][k],0):255,white=lum<110;
        const L=lines(c.items),ps=[],box={x0:c.x0+1,x1:c.x1-1},P=paras(L,box,true,{white}),E=[...P.map(p=>({y:p.y0,p})),...c.B.map(b=>({y:b.y0,b}))].sort((a,b)=>a.y-b.y);for(const e of E)ps.push(e.p?out(e.p):e.b.tbl?await tableP(g,e.b):await picP(g,e.b,'center'));if(!ps.length)ps.push({ps:pid({align:'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:0,lh:1.3,num:0}),items:[]});
        const top=L.length?L[0].y0-c.y0:0,bot=L.length?c.y1-L.at(-1).y1:0,k='0.7px solid #000000';cells.push({c:c.c,r:c.r,cs:c.cs,rs:c.rs,w:(c.x1-c.x0)*K,h:c.y1-c.y0,fill:fid({l:c.e.l?k:'',r:c.e.r?k:'',t:c.e.t?k:'',b:c.e.b?k:'',bg:f}),va:top>bot*1.6&&top>8?'bottom':bot>top*1.8&&bot>8?'top':'middle',ps})}
      const mid=(t.x0+t.x1)/2;return{ps:pid({align:Math.abs(mid-(bx?(bx.x0+bx.x1)/2:g.W/2))<14?'center':'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:0,lh:0,num:0}),items:[{table:{rows:t.n,cols:t.m,w:(t.x1-t.x0)*K,cells}}]}}
    // 쪽을 차례로 이어 붙인다. 쪽 끝에서 끊긴 문단은 다음 쪽 첫 문단과 합친다
    let sec=null,last=null,wait=[],short=false;const flush=()=>{for(const w of wait)sec.paras.push(w);wait=[]};
    for(const g of PG){if(!O.alive())throw Error('stale');O.prog(`문서를 만드는 중… ${g.n}/${P.length}`);
      if(!sec||Math.abs(sec.W-g.W)>4||Math.abs(sec.H-g.H)>4){if(sec)flush();const S=PG.filter(x=>Math.abs(x.W-g.W)<4&&Math.abs(x.H-g.H)<4),xs=S.flatMap(x=>[...x.L.map(l=>l.x0),...x.T.map(t=>t.x0)]),xe=S.flatMap(x=>[...x.L.map(l=>l.x1),...x.T.map(t=>t.x1)]),yt=S.map(x=>Math.min(...x.L.map(l=>l.y0),...x.B.map(t=>t.y0))).filter(isFinite),yb=S.map(x=>Math.max(...x.L.map(l=>l.y1),...x.B.map(t=>t.y1))).filter(isFinite),cl=(v,d)=>Math.min(140,Math.max(28,v??d));
        const l=cl(xs.length?q(xs,.03):undefined,72),r=cl(xe.length?g.W-q(xe,.97):undefined,72),t=cl(yt.length?q(yt,.1):undefined,72),b=cl(yb.length?g.H-q(yb,.9)-4:undefined,72);sec={W:g.W,H:g.H,outline:0,paras:[],page:{w:g.W,h:g.H,l,r,t,b,hd:Math.min(28,t),ft:Math.min(28,b)}};if(nums>=Math.max(1,PG.length*.4))sec.pn={top:false,at:'center',l:'',r:''};M.sections.push(sec);last=null;short=false}
      const FN=/^\s*(\d{1,3}|\*{1,3})\s*[).]?\s*/,foot=[],box0={x0:sec.page.l,x1:g.W-sec.page.r},N=[];
      if(g.scan){const b={x0:0,y0:0,x1:g.W,y1:g.H,ras:1};let done=false;if(O.ocr){const t=await O.ocr(g.p,g.n);if(!O.alive())throw Error('stale');if(t?.trim()){info.ocr++;done=true;for(const blk of t.split(/\n{2,}/)){const l=blk.split('\n').filter(x=>x.trim());let s='';const P2=[];l.forEach((x,i)=>{x=x.trim();if(i&&O.head.test(x)){P2.push(s);s=x}else s+=(i&&s?glue(l[i-1],x)?'':' ':'')+x});P2.push(s);for(const x of P2)if(x)N.push({o:{ps:pid({align:'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:4,lh:1.6,num:0}),items:[{t:x,cs:cid({font:'맑은 고딕',latin:'맑은 고딕',size:10})}]}})}if(N.length)N[0].o.brk=1}}
        if(!done)N.push({o:{...await picP(g,g.imgs.reduce((a,x)=>join(a,x),g.imgs[0]),'center'),brk:1}})}
      else for(const r of g.RG){let kk=r.L.length;const bar=g.rules.filter(x=>x.h&&x.b-x.a>30&&x.b-x.a<g.W*.42&&x.p>g.H*.4&&!g.T.some(t=>t.y0<x.p+3&&t.y1>x.p-3)).map(x=>x.p).sort((a,b)=>b-a)[0];while(kk>0&&(r.L[kk-1].h<body*.95||bar&&r.L[kk-1].y0>bar-2))kk--;while(kk<r.L.length&&!FN.test(r.L[kk].t))kk++;const ft=r.L.slice(kk);if(ft.length&&(ft[0].y>g.H*.5)&&!r.B.some(b=>b.y0>ft[0].y)){r.L=r.L.slice(0,kk);const bf={x0:Math.min(...ft.map(l=>l.x0)),x1:Math.max(...ft.map(l=>l.x1))};for(const p of paras(ft,bf,false,{nohead:1}))foot.push({p})}if(!r.L.length&&!r.B.length)continue;
        const bx=r.col&&r.L.length?{x0:Math.min(...r.L.map(l=>l.x0)),x1:Math.max(...r.L.map(l=>l.x1))}:r.L.length?{x0:Math.min(box0.x0,...r.L.map(l=>l.x0)),x1:Math.max(q(r.L.map(l=>l.x1),1),box0.x1)}:box0,seg=[];let cur=[];for(const o of[...r.L,...r.B].sort((a,b)=>(a.its?a.y:a.y0)-(b.its?b.y:b.y0)))if(o.its)cur.push(o);else{if(cur.length)seg.push(cur);seg.push(o);cur=[]}if(cur.length)seg.push(cur);
        for(const s of seg)if(Array.isArray(s))for(const p of paras(s,bx,false))N.push({p,edge:bx});else N.push({o:s.tbl?await tableP(g,s,bx):await picP(g,s,'center')})}
      // 각주: 쪽 아래의 작은 글자이고 번호로 시작하며, 본문에 같은 위 첨자가 있으면 진짜 각주로 바꾼다
      const left=[];let nt=null;
      for(const f of foot){const m=FN.exec(f.p.items.map(i=>i.t).join(''));if(m&&f.p.items.length)left.push(nt={n:m[1],cut:m[0].length,ps:[f.p]});else if(nt)nt.ps.push(f.p)}
      for(const f of left){let hit=null;for(const x of N){if(!x.p)continue;hit=x.p.items.find(i=>i.t&&M.chars[i.cs].sup&&i.t.replace(/[)\s]/g,'')===f.n);if(hit){const at=x.p.items.indexOf(hit),ps=f.ps.map((p,i)=>{if(!i){let c=f.cut;for(const t of p.items){const d=Math.min(c,t.t.length);t.t=t.t.slice(d);c-=d}p.items=p.items.filter(t=>t.t).map(t=>M.chars[t.cs].sup?{...t,cs:cid({...M.chars[t.cs],sup:undefined})}:t)}return out({...p,s:{...p.s,before:0,left:0,indent:0}})});if(/\s$/.test(hit.t)&&x.p.items[at+1]?.t&&!/^\s/.test(x.p.items[at+1].t))x.p.items[at+1].t=' '+x.p.items[at+1].t;x.p.items.splice(at,1,{note:ps});info.notes++;break}}if(!hit)f.keep=true}
      // 앞쪽과 잇기
      const first=N[0]?.p;if(last&&first&&!first.head&&!first.s.head&&first.s.align!=='center'&&last.full&&Math.abs(first.h-last.h)<last.h*.12&&!/[.?!。:]["'”’)\]]*\s*$/.test(last.ls.at(-1).t)&&first.x0<N[0].edge.x0+first.h*.8){const z=last.o.items.at(-1);if(z?.t&&!/\s$/.test(z.t)&&!glue(last.ls.at(-1).t,first.ls[0].t))z.t+=' ';last.o.items.push(...first.items);const f=N.shift();last.ls=f.p.ls;last.full=f.p.full;if(f.p.s.lh&&last.ls.length>1&&last.o.items.length)last.o.ps=pid({...M.paras[last.o.ps],align:'justify'})}else if(N.length&&(short||g.W>g.H*1.2)&&sec.paras.length)N[0].brk=1;
      flush();for(const x of N){if(x.p&&last&&last.col&&0)continue;const o=x.o||out(x.p);if(x.brk)o.brk=1;
        // 같은 쪽 안에서 단이 바뀌며 끊긴 문단
        const pr=sec.paras.at(-1);if(x.p&&last&&last.o===pr&&x.edge!==last.edge&&!x.brk&&last.full&&!x.p.head&&!x.p.s.head&&Math.abs(x.p.h-last.h)<last.h*.12&&!/[.?!。:]["'”’)\]]*\s*$/.test(last.ls.at(-1).t)&&x.p.x0<x.edge.x0+x.p.h*.8&&x.p.s.align!=='center'){const z=pr.items.at(-1);if(z?.t&&!/\s$/.test(z.t)&&!glue(last.ls.at(-1).t,x.p.ls[0].t))z.t+=' ';pr.items.push(...o.items);last={...x.p,o:pr,edge:x.edge};continue}
        sec.paras.push(o);last=x.p?{...x.p,o,edge:x.edge}:null}
      for(const f of left)if(f.keep)for(const p of f.ps)wait.push(out(p));
      const bot=Math.max(0,...g.L.map(l=>l.y1),...g.B.map(b=>b.y1));short=bot<g.H*.62;await new Promise(r=>setTimeout(r));
    }
    if(sec)flush();if(cv)cv.width=cv.height=0;for(const s of M.sections)if(!s.paras.length)s.paras.push({ps:pid({align:'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:0,lh:0,num:0}),items:[]});if(!M.chars.length)cid({font:'맑은 고딕',latin:'맑은 고딕',size:10});
    return{model:M,info};
  }
  return{model};
})();
