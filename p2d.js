// PDF를 고칠 수 있는 문서 모형으로 되살린다. 글자의 자리로 문단을, 선으로 표를 추측한다. 결과는 conv.js가 DOCX로 만든다
// P2d.model(P,{content,joiner,head,ocr,prog,alive}) → {model, info}
const P2d=(()=>{
  const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]],pt=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
  const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1]||0},inside=(b,x,y,e=1)=>x>=b.x0-e&&x<=b.x1+e&&y>=b.y0-e&&y<=b.y1+e,join=(a,b)=>({x0:Math.min(a.x0,b.x0),y0:Math.min(a.y0,b.y0),x1:Math.max(a.x1,b.x1),y1:Math.max(a.y1,b.y1)}),near=(a,b,e)=>a.x0<=b.x1+e&&b.x0<=a.x1+e&&a.y0<=b.y1+e&&b.y0<=a.y1+e;
  // 글꼴이 바뀌는 자리의 좁은 틈 뒤에 조사가 오면 띄어쓰기가 아니다(예: 다른 글꼴로 적은 .zip 뒤의 '이')
  const JOSA=/^(이|가|을|를|은|는|에|의|로|으로|와|과|도|만|에서|에는|에도|에게|부터|까지|라는|이라는|이란|처럼|보다|마다|이나|이며|이고|이다|입니다|인)(?=[\s,.)]|$)/;
  const FONT=[[/hcr.?batang|hamchorom.?batang|함초롬바탕/i,'함초롬바탕'],[/hcr.?dotum|함초롬돋움/i,'함초롬돋움'],[/malgun|맑은/i,'맑은 고딕'],[/nanum.?myeongjo|나눔명조/i,'나눔명조'],[/nanum.?(barun)?gothic|나눔고딕/i,'나눔고딕'],[/gulim|굴림/i,'굴림'],[/dotum|돋움/i,'돋움'],[/gungsuh?|궁서/i,'궁서'],[/batang|myungjo|myeongjo|mincho|song|ming|명조|바탕|serif(?!.*sans)/i,'바탕']],LATIN=[[/times/i,'Times New Roman'],[/arial|helvet|liberation.?sans/i,'Arial'],[/calibri|carlito/i,'Calibri'],[/cambria/i,'Cambria'],[/georgia/i,'Georgia'],[/courier/i,'Courier New']];
  function face(o,st){const n=(o?.name||'').replace(/^[A-Z]{6}\+/,''),k=/sans/i.test(n)?'맑은 고딕':FONT.find(x=>x[0].test(n))?.[1],l=LATIN.find(x=>x[0].test(n))?.[1],s=k||(l?/times|cambria|georgia/i.test(n)?'바탕':'맑은 고딕':/serif/.test(st?.fontFamily||'')&&!/sans/.test(st.fontFamily)?'바탕':'맑은 고딕');return{font:s,latin:l||s,b:/bold|heavy|black|headline|헤드라인|extrab|demi/i.test(n)||!!o?.bold||!!o?.black,i:/italic|oblique/i.test(n)||!!o?.italic}}

  /* ---------- 글자 정보가 없는 낫표 ----------
     옛 PDF 프로그램은 『』「」를 뜻 없는 기호나 작은 그림으로 넣기도 한다. 생김새를 보고 되돌린다 */
  const PUA=/[\ue000-\uf8ff]/,sheet=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,w,h);return[c,x]};
  function shape(x,W,H){
    const d=x.getImageData(0,0,W,H).data,on=(i,j)=>d[(j*W+i)*4]+d[(j*W+i)*4+1]+d[(j*W+i)*4+2]<384;let a=W,b=H,c=-1,e=-1;for(let j=0;j<H;j++)for(let i=0;i<W;i++)if(on(i,j)){a=Math.min(a,i);c=Math.max(c,i);b=Math.min(b,j);e=Math.max(e,j)}
    const w=c-a+1,h=e-b+1;if(c<0||w<5||h<9||w>h*1.3||h>w*6||h>H*.85)return null;
    const col=i=>{for(let j=b;j<=e;j++)if(on(i,j))return true;return false},area=(x0,x1,y0,y1)=>{let n=0,t=0;for(let j=Math.round(b+h*y0);j<b+h*y1;j++)for(let i=Math.round(a+w*x0);i<a+w*x1;i++){t++;if(on(i,j))n++}return n/(t||1)};
    let top=0,bot=0,lef=0,rig=0;for(let i=a;i<=c;i++){let t=0,u=0;for(let j=b;j<b+h*.22;j++)if(on(i,j))t=1;for(let j=e;j>e-h*.22;j--)if(on(i,j))u=1;top+=t;bot+=u}for(let j=b;j<=e;j++){let l=0,r=0;for(let i=a;i<a+w*.45;i++)if(on(i,j))l=1;for(let i=c;i>c-w*.45;i--)if(on(i,j))r=1;lef+=l;rig+=r}
    top/=w;bot/=w;lef/=h;rig/=h;const open=top>.85&&lef>.85&&area(.62,1,.4,1)<.03,close=bot>.85&&rig>.85&&area(0,.38,0,.6)<.03;if(open===close)return null;
    const runs=[];for(let k=0;k<9;k++){const j=Math.round(b+h*(open?.45+k*.05:.15+k*.05));let r=0,p=false;for(let i=a;i<=c;i++){const o=on(i,j);if(o&&!p)r++;p=o}runs.push(r)}const two=med(runs)>=2;
    return{c:open?two?'『':'「':two?'』':'」',x0:a/W,x1:(c+1)/W,y0:b/H,y1:(e+1)/H};
  }
  // 이 쪽에 나온 뜻 없는 기호의 생김새: Map(글꼴 코드 → 낫표)
  function glyphs(page,ol,X){
    const M=new Map(),S=[];let fn='';ol.fnArray.forEach((f,i)=>{const a=ol.argsArray[i];if(f===X.setFont)fn=a[0];else if(f===X.showText||f===X.showSpacedText)for(const g of a[0]||[])if(g&&g.unicode&&PUA.test(g.unicode)){const k=fn+'|'+g.originalCharCode;if(!M.has(k)){let r=null;try{const F=page.commonObjs.get(fn),[c,x]=sheet(120,120);x.fillStyle='#000';x.font=`72px "${F.loadedName}"`;x.fillText(g.fontChar,24,88);r=shape(x,120,120);c.width=0}catch{}M.set(k,r?.c||'')}S.push({u:g.unicode,c:M.get(k)})}});
    return S;
  }
  async function learn(page,X){const ol=await page.getOperatorList();return glyphs(page,ol,X)}
  // 글자 목록에서 뜻 없는 기호를 낫표로 바꾼다. S: 그 쪽의 정확한 순서, pair: 문서에서 알아낸 여닫는 짝
  function mend(items,S,pair){
    const at=[];for(const i of items)if(i.str&&PUA.test(i.str))for(const c of i.str)if(PUA.test(c))at.push(c);if(!at.length)return;
    let k=0;if(S&&S.length===at.length){for(const i of items)if(i.str&&PUA.test(i.str))i.str=[...i.str].map(c=>PUA.test(c)?S[k++].c||c:c).join('');return}
    if(!pair)return;const all=items.map(i=>i.str||'').join('\u0001'),out=[...all];let open=false;const near=(i,d)=>{for(i+=d;i>=0&&i<out.length;i+=d)if(out[i]!=='\u0001')return out[i];return' '};
    out.forEach((c,i)=>{const p=pair[c];if(!p)return;const a=near(i,-1),b=near(i,1),L=/[\s([{,·:;'"“‘]/.test(a),R=/[\s,.)\]};:·'"”’]/.test(b)||/[)\]]/.test(a)&&/[에의은는이가을를과와로도]/.test(b)&&/[\u3400-\u9fff\uf900-\ufaff]\u0001*[)\]]\u0001*$/.test(all.slice(Math.max(0,i-9),i)),o=L!==R?L:!open;out[i]=o?p[0]:p[1];open=o});
    const T=out.join('').split('\u0001');items.forEach((i,j)=>{if(i.str!==undefined&&i.str!==T[j])i.str=T[j]});
  }
  const pairs=S=>{const P={};for(const s of S)if(s.c)(P[s.u]??=new Set()).add(s.c);const o={};for(const[u,x]of Object.entries(P)){const a=[...x];if(a.length===2){const p=['『』','「」'].find(z=>x.has(z[0])&&x.has(z[1]));if(p)o[u]=[p[0],p[1]]}}return o};

  /* ---------- 쪽 읽기: 글자, 선, 그림 ---------- */
  async function scan(p,O){
    const tc=await O.content(p),ol=await p.page.getOperatorList(),X=O.OPS,seen={},ang=[0,0,0,0];for(const i of tc.items)if(i.str?.trim())ang[(Math.round(Math.atan2(i.transform[1],i.transform[0])/(Math.PI/2))+4)%4]+=i.str.length;
    let vp=p.page.getViewport({scale:1});const base=((360-p.page.rotate)%360)/90,best=ang.indexOf(Math.max(...ang));let rot=p.page.rotate;if(ang[best]>30&&ang[best]>ang[(4-base)%4]*4&&best!==(4-base)%4){rot=(best*90)%360;vp=p.page.getViewport({scale:1,rotation:rot})}
    const T=vp.transform,pg={W:vp.width,H:vp.height,rot,items:[],rules:[],vec:[],ink:[],imgs:[],fills:[]},fonts={};
    for(const i of tc.items){if(!i.str)continue;const t=mul(T,i.transform),h=Math.hypot(t[2],t[3]);if(!h||Math.abs(Math.atan2(t[1],t[0]))>.12)continue;const w=i.width;
      const f=fonts[i.fontName]??=(()=>{let o=null;try{o=p.page.commonObjs.get(i.fontName)}catch{}return face(o,tc.styles[i.fontName])})();if(t[4]>pg.W+20||t[4]+w<-20||t[5]<-20||t[5]>pg.H+20)continue;pg.items.push({s:i.str.replace(/[\u0000-\u0008\u000b-\u001f]/g,'').normalize('NFC'),x:t[4],y:t[5],w,h,f,eol:i.hasEOL})}
    // 굵게 보이려고 같은 자리에 겹쳐 찍은 글은 한 번만 옮긴다
    {const by=new Map();pg.items=pg.items.filter(i=>{if(!i.s.trim())return true;const l=by.get(i.s)||[];if(l.some(o=>Math.abs(o.x-i.x)<i.h*.2&&Math.abs(o.y-i.y)<i.h*.2&&Math.abs(o.h-i.h)<i.h*.1))return false;l.push(i);by.set(i.s,l);return true})}
    // 글꼴로 그린 네모 바코드(A~P 열 자 안팎의 묶음)는 글이 아니라 그림으로 옮긴다
    const code=pg.items.filter(i=>/^\s*[A-P]{8,14}(\s+[A-P]{8,14})*\s*$/.test(i.s)),box=[];if(code.reduce((s,i)=>s+i.s.trim().split(/\s+/).length,0)>=5){pg.items=pg.items.filter(i=>!code.includes(i));box.push(code.map(i=>({x0:i.x-1,x1:i.x+i.w+1,y0:i.y-i.h,y1:i.y+i.h*.3})).reduce(join))}
    let m=T,fc='#000000',al=1;const tone=()=>al>=.99||!/^#[0-9a-f]{6}$/i.test(fc)?fc:'#'+[1,3,5].map(i=>Math.round(255-(255-parseInt(fc.substr(i,2),16))*al).toString(16).padStart(2,'0')).join('');const st=[],bb=(m,a,b,c,d)=>{const q=[pt(m,a,b),pt(m,c,b),pt(m,a,d),pt(m,c,d)],x=q.map(v=>v[0]),y=q.map(v=>v[1]);return{x0:Math.min(...x),y0:Math.min(...y),x1:Math.max(...x),y1:Math.max(...y)}},rule=(x0,y0,x1,y1)=>{if(Math.abs(y1-y0)<=Math.abs(x1-x0)){if(Math.abs(x1-x0)>=4)pg.rules.push({h:1,p:(y0+y1)/2,a:Math.min(x0,x1),b:Math.max(x0,x1)})}else if(Math.abs(y1-y0)>=4)pg.rules.push({h:0,p:(x0+x1)/2,a:Math.min(y0,y1),b:Math.max(y0,y1)})};
    const mark=[],glyph=(a,b)=>{ // 작은 그림으로 넣은 낫표
      const w=b.x1-b.x0,h=b.y1-b.y0,id=a?.[0];if(w>30||h>36||w<3||h<5||h>w*5||w>h*1.4||typeof id!=='string')return false;if(!(id in seen)){seen[id]=null;try{const im=(id.startsWith('g_')?p.page.commonObjs:p.page.objs).get(id),s=im?.bitmap||null,W=im?.width,H=im?.height;if(W&&H&&W<=600&&H<=600){const[c,x]=sheet(W,H);if(s)x.drawImage(s,0,0);else if(im.data&&im.data.length===W*H*4)x.putImageData(new ImageData(new Uint8ClampedArray(im.data),W,H),0,0);else if(im.data&&im.data.length===W*H*3){const D=x.createImageData(W,H);for(let i=0,j=0;i<im.data.length;i+=3,j+=4){D.data[j]=im.data[i];D.data[j+1]=im.data[i+1];D.data[j+2]=im.data[i+2];D.data[j+3]=255}x.putImageData(D,0,0)}else return false;seen[id]=shape(x,W,H);c.width=0}}catch{}}
      const g=seen[id];if(!g)return false;mark.push({s:g.c,b,x0:b.x0+w*g.x0,x1:b.x0+w*g.x1});return true};
    const pic=b=>{const w=Math.min(b.x1,pg.W)-Math.max(b.x0,0),h=Math.min(b.y1,pg.H)-Math.max(b.y0,0);if(w<=0||h<=0)return;if(w<3||h<3)return rule(b.x0,(b.y0+b.y1)/2,b.x1,(b.y0+b.y1)/2),void 0;if(w>=10&&h>=10)pg.imgs.push({x0:Math.max(0,b.x0),y0:Math.max(0,b.y0),x1:Math.min(pg.W,b.x1),y1:Math.min(pg.H,b.y1),ras:1})};
    for(let k=0;k<ol.fnArray.length;k++){const f=ol.fnArray[k],a=ol.argsArray[k];
      if(f===X.save)st.push([m,fc,al]);else if(f===X.restore){if(st.length)[m,fc,al]=st.pop()}else if(f===X.transform)m=mul(m,a);else if(f===X.setGState){for(const[k,v]of a[0]||[])if(k==='ca')al=+v}
      else if(f===X.paintFormXObjectBegin){st.push([m,fc,al]);if(a[0])m=mul(m,a[0])}else if(f===X.paintFormXObjectEnd){if(st.length)[m,fc,al]=st.pop()}
      else if(f===X.setFillRGBColor)fc=typeof a[0]==='string'?a[0]:'#'+[...a].slice(0,3).map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');else if(f===X.setFillGray||f===X.setFillColorN||f===X.setFillCMYKColor)fc=typeof a[0]==='string'?a[0]:'#808080';
      else if([X.paintImageXObject,X.paintInlineImageXObject,X.paintImageMaskXObject].includes(f)){const b=bb(m,0,0,1,1);if(f!==X.paintImageXObject||!glyph(a,b))pic(b)}
      else if(f===X.paintSolidColorImageMask){const b=bb(m,0,0,1,1);if(b.y1-b.y0<3||b.x1-b.x0<3)rule(b.x0,b.x1-b.x0<3?b.y0:(b.y0+b.y1)/2,b.x1-b.x0<3?b.x0:b.x1,b.x1-b.x0<3?b.y1:(b.y0+b.y1)/2)}
      else if(f===X.constructPath){
        const[op,data,mm]=a,stroke=[X.stroke,X.closeStroke,X.fillStroke,X.eoFillStroke,X.closeFillStroke,X.closeEOFillStroke].includes(op),fill=[X.fill,X.eoFill,X.fillStroke,X.eoFillStroke,X.closeFillStroke,X.closeEOFillStroke].includes(op);if(!stroke&&!fill||!mm||!isFinite(mm[0]))continue;
        const b=bb(m,mm[0],mm[1],mm[2],mm[3]),w=b.x1-b.x0,h=b.y1-b.y0;if(b.x1<0||b.y1<0||b.x0>pg.W||b.y0>pg.H)continue;const white=/^#(f[a-f0-9]){3}$/i.test(fc);if(fill&&!white&&w<40&&h<40&&(w>=2||h>=2)&&pg.ink.length<30000)pg.ink.push(b);
        if(fill&&!stroke&&(w<3||h<3)){if(!white)w<3?rule(b.x0+w/2,b.y0,b.x0+w/2,b.y1):rule(b.x0,b.y0+h/2,b.x1,b.y0+h/2);continue}
        const d=data?.[0];let S=[],odd=false;if(d&&d.length!==undefined){let i=0,q=null,s0=null;while(i<d.length){const c=d[i++];if(c===0){q=s0=pt(m,d[i],d[i+1]);i+=2}else if(c===1){const r=pt(m,d[i],d[i+1]);i+=2;if(q)S.push([q,r]);q=r}else if(c===2){q=pt(m,d[i+4],d[i+5]);i+=6;odd=true}else if(c===3){q=pt(m,d[i+2],d[i+3]);i+=4;odd=true}else if(c===4){if(q&&s0)S.push([q,s0]);q=s0}else break}}else odd=true;
        const flat=S.filter(([p,q])=>Math.abs(p[0]-q[0])<.8||Math.abs(p[1]-q[1])<.8),side=(k,v)=>flat.reduce((s,[p,q])=>s+(Math.abs(p[k]-v)<1.6&&Math.abs(q[k]-v)<1.6?Math.abs(p[1-k]-q[1-k]):0),0);
        if(odd&&w>40&&h>12&&flat.length===S.length&&side(1,b.y0)>w*.75&&side(1,b.y1)>w*.75&&side(0,b.x0)>h*.4&&side(0,b.x1)>h*.4){let mv=0;for(let i=0;i<d.length;){const c=d[i++];if(c===0)mv++;i+=c<2?2:c===2?6:c===3?4:0}
          if(stroke||mv>1&&!white){for(const y of[b.y0,b.y1])rule(b.x0,y,b.x1,y);for(const x of[b.x0,b.x1])rule(x,b.y0,x,b.y1)}else if(!white)pg.fills.push({...b,c:/^#[0-9a-f]{6}$/i.test(fc)?tone():''});continue}
        const slant=S.some(([p,q])=>Math.abs(p[0]-q[0])>1.5&&Math.abs(p[1]-q[1])>1.5);
        if(odd||slant){if(!(white&&!stroke))pg.vec.push({...b,n:1+Math.floor((d?.length||0)/90)});continue}
        if(stroke)for(const[p,q]of S)rule(p[0],p[1],q[0],q[1]);if(fill&&!white&&!stroke&&w>3&&h>3){let A=[],c=0,o=null;for(const[p,q]of S){if(o&&(Math.abs(p[0]-o[0])>.01||Math.abs(p[1]-o[1])>.01)){A.push(Math.abs(c/2));c=0}c+=p[0]*q[1]-q[0]*p[1];o=q}A.push(Math.abs(c/2));A.sort((x,y)=>y-x);const ar=A[0]-A.slice(1).reduce((x,y)=>x+y,0);if(ar<w*h*.5){for(const y of[b.y0,b.y1])if(side(1,y)>w*.75)rule(b.x0,y,b.x1,y);for(const x of[b.x0,b.x1])if(side(0,x)>h*.75)rule(x,b.y0,x,b.y1);continue}}
        if(fill&&!white)pg.fills.push({...b,c:/^#[0-9a-f]{6}$/i.test(fc)?tone():''});
      }}
    for(const b of box)pg.imgs.push({...b,ras:1});for(const k of mark){let n=null,d=1e9;for(const i of pg.items){if(!i.s.trim()||i.y<k.b.y0||i.y>k.b.y1+i.h*.3||i.h<(k.b.y1-k.b.y0)*.45)continue;const g=Math.max(i.x-k.x1,k.x0-i.x-i.w,0);if(g<d){d=g;n=i}}if(n&&d<n.h*4)pg.items.push({s:k.s,x:k.x0,y:n.y,w:k.x1-k.x0,h:n.h,f:n.f});else pic(k.b)}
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
      const open=[];if(!v.length)continue;{const far=(k,s)=>{const e=snap(v.map(r=>r[k])).filter(y=>s*(y-(s<0?ys[0]:ys.at(-1)))>7),y=s<0?e[0]:e.at(-1);return y!==undefined&&new Set(v.filter(r=>Math.abs(r[k]-y)<E).map(r=>Math.round(r.p/3))).size>1?y:undefined},t=far('a',-1),b=far('b',1);if(t!==undefined)ys.unshift(t);if(b!==undefined)ys.push(b)}if(xs[0]-l>8){xs.unshift(l);open.push(l)}if(r-xs.at(-1)>8){xs.push(r);open.push(r)}if(xs.length<2||ys.length<2||xs.length*ys.length>6000)continue;
      const n=ys.length-1,m=xs.length-1,b={x0:xs[0],y0:ys[0],x1:xs[m],y1:ys[n]},cover=(L,p,a,z)=>{let c=0;for(const q of L)if(Math.abs(q.p-p)<E)c+=Math.max(0,Math.min(q.b,z)-Math.max(q.a,a));return c>=(z-a)*.6};
      const W=(r,c)=>c===0||c===m?1:cover(v,xs[c],ys[r],ys[r+1]),Hh=(r,c)=>r===0||r===n?1:cover(h,ys[r],xs[c],xs[c+1]),id=Array.from({length:n*m},(_,i)=>i),fd=i=>{while(id[i]!==i)i=id[i]=id[id[i]];return i};
      for(let r=0;r<n;r++)for(let c=0;c<m;c++){if(c+1<m&&!W(r,c+1))id[fd(r*m+c+1)]=fd(r*m+c);if(r+1<n&&!Hh(r+1,c))id[fd((r+1)*m+c)]=fd(r*m+c)}
      const C={};for(let i=0;i<n*m;i++)(C[fd(i)]??=[]).push(i);const cells=[];
      for(const q of Object.values(C)){const rr=q.map(i=>Math.floor(i/m)),cc=q.map(i=>i%m),r0=Math.min(...rr),r1=Math.max(...rr),c0=Math.min(...cc),c1=Math.max(...cc);const L=(r1-r0+1)*(c1-c0+1)===q.length?[[r0,r1,c0,c1]]:q.map(i=>[Math.floor(i/m),Math.floor(i/m),i%m,i%m]);
        for(const[r0,r1,c0,c1]of L){const x={r:r0,c:c0,rs:r1-r0+1,cs:c1-c0+1,x0:xs[c0],x1:xs[c1+1],y0:ys[r0],y1:ys[r1+1]};x.e={l:c0>0||!open.includes(xs[0]),r:c1+1<m||!open.includes(xs[m]),t:1,b:1};cells.push(x)}}
      const big=(b.x1-b.x0)*(b.y1-b.y0)/(pg.W*pg.H);if(cells.length===1&&(big>.45||b.y1-b.y0<8))continue;out.push({...b,n,m,cells,tbl:1,rules:g});
    }
    // 가로선만 있는 표(학술지 방식): 좌우 끝이 같은 가로선이 셋 넘고, 그 사이의 글이 세로 틈으로 갈린다
    const mg=[];for(const r of R.filter(r=>r.h&&!out.some(t=>t.rules.includes(r))).sort((a,b)=>Math.abs(a.p-b.p)<.6?a.a-b.a:a.p-b.p)){const z=mg.at(-1);if(z&&Math.abs(z.p-r.p)<.8&&r.a<z.b+1.5)z.b=Math.max(z.b,r.b);else mg.push({...r})} // 칸마다 끊어 그은 가로선을 잇는다
    const free=mg.filter(r=>r.b-r.a>60),used=new Set();
    for(const r of free){if(used.has(r))continue;const S=free.filter(x=>!used.has(x)&&Math.abs(x.a-r.a)<4&&Math.abs(x.b-r.b)<4&&x.p>=r.p),ys=snap(S.map(x=>x.p));if(ys.length<3||ys.at(-1)-ys[0]>pg.H*.6)continue;
      const b={x0:r.a,x1:r.b,y0:ys[0],y1:ys.at(-1)},its=pg.items.filter(i=>i.s.trim()&&inside(b,i.x+i.w/2,i.y-i.h*.3,0)),Ls=lines(its);if(Ls.length<2||Ls.length>60)continue;
      const iv=its.map(i=>[i.x,i.x+i.w]).sort((p,q)=>p[0]-q[0]),cols=[];for(const[x,y]of iv){const c=cols.at(-1);if(c&&x<c[1]+4.5)c[1]=Math.max(c[1],y);else cols.push([x,y])}// 맨 위에 선이 없는 표의 첫 줄(제목 줄)도 넣는다
      if(cols.length>2){const rh=(b.y1-b.y0)/Ls.length,l=lines(pg.items.filter(i=>i.s.trim()&&i.x>=b.x0-2&&i.x+i.w<=b.x1+2&&i.y<b.y0+1&&i.y>b.y0-rh)).at(-1),G=[];for(const i of l?.its||[]){const g=G.at(-1);if(g&&i.x<g[1]+l.h*.8)g[1]=Math.max(g[1],i.x+i.w);else G.push([i.x,i.x+i.w])}
        if(G.length===cols.length&&G.every((g,k)=>Math.abs(g[0]-cols[k][0])<4||Math.abs(g[1]-cols[k][1])<4||Math.abs(g[0]+g[1]-cols[k][0]-cols[k][1])<8)){G.forEach((g,k)=>{cols[k][0]=Math.min(cols[k][0],g[0]);cols[k][1]=Math.max(cols[k][1],g[1])});its.push(...l.its);Ls.unshift(l);ys.unshift(b.y0=Math.min(l.y0-3,b.y0-l.h))}}
      const m=cols.length,n=Ls.length;if(m<2||m>20||its.reduce((s,i)=>s+i.s.length,0)/(n*m)>45)continue;
      const xs=[b.x0,...cols.slice(1).map((c,i)=>(cols[i][1]+c[0])/2),b.x1];
      const yy=[b.y0,...Ls.slice(1).map((l,i)=>{const lo=Ls[i].y+Ls[i].h*.25,hi=l.y-l.h*.85,z=ys.find(v=>v>lo-2&&v<hi+3);return z??(lo+hi)/2}),b.y1],on=y=>ys.some(v=>Math.abs(v-y)<1.5)?1:0,cells=[];
      for(let i=0;i<n;i++)for(let c=0;c<m;c++)cells.push({r:i,c,rs:1,cs:1,x0:xs[c],x1:xs[c+1],y0:yy[i],y1:yy[i+1],e:{l:0,r:0,t:on(yy[i]),b:on(yy[i+1])}});S.forEach(x=>used.add(x));out.push({...b,n,m,cells,tbl:1,rules:S})}
    return out;
  }

  // 선 없이 날짜와 금액이 줄마다 늘어선 표(거래 내역 등): 날짜와 금액이 함께 든 줄이 셋 넘게 이어지고, 그 줄들을 세로로 가르는 틈이 같다
  const VAL=/^[-+△▲(]?\d[\d,.\/:-]*만?[)%원건회]*$/;
  const NUMS=/^\(?\d[\d.,]*%?(~\d[\d.,]*%?)?\)?$/; // 좁은 칸에 붙어 놓인 값(1.76, 4.13~4.95, (3.19))
  const DAY=/^\d{2,4}[.\/-]\d\d?[.\/-]\d\d?(?![\d,])/;
  // 폭이 좁은 글꼴은 다른 글꼴로 바뀌면 자리를 넘치므로 그만큼 작게 한다
  const est=i=>[...i.s].reduce((a,c)=>a+(/[가-힣]/.test(c)?.92:/[\d*]/.test(c)?i.f.b?.59:.555:/[.,:; ]/.test(c)?.28:/[※☞【】→]/.test(c)?1:.55),0)*i.h,slim=i=>{const w=est(i);if(w>i.w*1.04)i.h*=Math.max(.75,i.w/w)};
  // 세로로 늘어선 것들이 왼쪽, 오른쪽, 가운데 가운데 어디에 맞추어 있나. E: [[왼쪽 끝, 오른쪽 끝]]
  const side=E=>{if(E.length<2)return'';const sp=f=>{const v=E.map(f).sort((a,b)=>a-b),m=v[v.length>>1];return v.reduce((s,x)=>s+Math.min(8,Math.abs(x-m)),0)/v.length},l=sp(e=>e[0]),r=sp(e=>e[1]),c=sp(e=>(e[0]+e[1])/2);return l<=r+.2&&l<=c+.2?'left':r<=c+.2?'right':'center'};
  function ledger(pg,T){
    const L=lines(pg.items.filter(i=>i.s.trim()&&!T.some(t=>inside(t,i.x+i.w/2,i.y-i.h*.3)))),segs=l=>{const S=[];for(const i of l.its){const s=S.at(-1);if(s&&i.x-s.r<l.h*.6){s.t+=i.s;s.r=Math.max(s.r,i.x+i.w)}else S.push({t:i.s,x:i.x,r:i.x+i.w})}return S};
    // day: 날짜로 시작하는 줄, core: 표의 줄로 볼 만한 줄
    const I=L.map(l=>{const S=segs(l),v=S.filter(s=>VAL.test(s.t.trim())).length,day=DAY.test(S[0]?.t.trim()||'')&&S.length>=3&&v>=1;return{l,n:S.length,v,day,core:day||S.length>=3&&v>=2||S.length>=4&&v>=1}}),out=[],near=(a,b)=>{const p=I[a].l,q=I[b].l;return Math.abs(q.y-p.y)<Math.max(p.h,q.h)*4.5&&Math.abs(p.h-q.h)<Math.max(p.h,q.h)*.35};let used=0;
    for(let i=0;i<I.length;){if(!I[i].core){i++;continue}
      // 날짜로 시작하는 줄이 있는 표와 그렇지 않은 표는 칸이 다르므로 따로 묶는다. 날짜 표에 든 합계 줄은 칸을 정할 때 쓰지 않는다
      const day=I[i].day;let e=i,k=1;for(let j=i+1;j<I.length&&j-e<=(day?3:2)&&near(j-1,j);j++){if(!day&&I[j].day)break;if(day?I[j].day:I[j].core){e=j;k++}}const from=i;i=from+1;if(k<3)continue;i=e+1;
      const C=I.slice(from,e+1).filter(r=>day?r.day:r.core),h=med(C.map(r=>r.l.h)),iv=C.flatMap(r=>r.l.its.map(i=>[i.x,i.x+i.w])).sort((a,b)=>a[0]-b[0]),cols=[];for(const[x,y]of iv){const c=cols.at(-1);if(c&&x<c[1]+h*.15)c[1]=Math.max(c[1],y);else cols.push([x,y])}
      const m=cols.length;if(m<3||m>20||C.reduce((s,r)=>s+r.l.t.length,0)/C.length>160)continue;let a=from,b=e;for(let q=0;q<2&&a>used&&I[a-1].n>=3&&near(a-1,a);q++)a--;while(b+1<I.length&&(I[b+1].n>=2&&I[b+1].v)&&!(I[b+1].day&&!day)&&near(b,b+1))b++;
      const R=I.slice(a,b+1).map(r=>r.l),n=R.length,x0=Math.min(...R.map(l=>l.x0))-2,x1=Math.max(...R.map(l=>l.x1))+2,xs=[x0,...cols.slice(1).map((c,i)=>(cols[i][1]+c[0])/2),x1],ys=[R[0].y0-1,...R.slice(1).map((l,i)=>(R[i].y+R[i].h*.25+l.y-l.h*.85)/2),R[n-1].y1+1],cells=[];
      R.forEach((l,r)=>{const S=[];for(const i of l.its){slim(i);let c0=0,c1=0,z=-1;for(let c=0;c<m;c++){const o=Math.min(xs[c+1],i.x+i.w)-Math.max(xs[c],i.x);if(o>l.h*.3||o>i.w*.5){if(z<0)c0=c;c1=c;z=c}}const s=S.at(-1);if(s&&c0<=s[1]){s[1]=Math.max(s[1],c1);s[2]+=i.s;s[3]=i.x+est(i)}else S.push([c0,c1,i.s,i.x+est(i)])}
        // 글이 칸을 넘으면 비어 있는 다음 칸까지 쓴다
        for(const s of S)while(!VAL.test(s[2].trim())&&s[3]>xs[s[1]+1]-3&&s[1]+1<m&&!S.some(q=>q[0]===s[1]+1))s[1]++;
        for(let c=0;c<m;){const s=S.find(s=>s[0]===c)||[c,c];cells.push({r,c,rs:1,cs:s[1]-c+1,num:VAL.test((s[2]||'').trim()),x0:xs[c],x1:xs[s[1]+1],y0:ys[r],y1:ys[r+1],e:{l:0,r:0,t:0,b:0}});c=s[1]+1}
});
      for(let c=0;c<m;c++){const at=L=>L.map(l=>l.its.filter(i=>i.x+i.w/2>xs[c]&&i.x+i.w/2<xs[c+1])).filter(a=>a.length),I0=at(C.map(r=>r.l)),I1=I0.length>1?I0:at(R),E=I1.map(a=>[a[0].x,a.at(-1).x+a.at(-1).w]),num=I0.length&&I0.every(a=>VAL.test(a.at(-1).s.trim())&&!DAY.test(a[0].s.trim())),r1=E.map(e=>e[1]),al=(num&&Math.max(...r1)-Math.min(...r1)<2?'right':side(E))||(I0[0]&&VAL.test(I0[0].at(-1).s.trim())?'right':'');for(const q of cells)if(q.cs===1?q.c===c:q.num?q.c+q.cs-1===c:q.c===c&&al!=='right')q.al=al}
      out.push({x0,x1,y0:ys[0],y1:ys[n],n,m,cells,tbl:1,led:1,rules:[],len:R.reduce((s,l)=>s+l.t.trim().length,0)});used=i=Math.max(i,b+1)}
    return out;
  }

  /* ---------- 줄과 문단 ---------- */
  function lines(its){
    const L=[];for(const i of its.filter(i=>i.s.trim()).sort((a,b)=>b.h-a.h)){let l=null,bd=1e9;for(const q of L){const d=Math.abs(q.y-i.y),h=q.h;if(d<h*(i.h<h*.8?.62:.45)&&d<bd){l=q;bd=d}}if(!l)L.push(l={y:i.y,h:i.h,its:[]});l.its.push(i)}
    for(const l of L){l.its.sort((a,b)=>a.x-b.x);const hc={};for(const i of l.its)hc[Math.round(i.h*2)/2]=(hc[Math.round(i.h*2)/2]||0)+i.s.trim().length;l.h=+Object.entries(hc).sort((a,b)=>b[1]-a[1]||b[0]-a[0])[0][0]||l.h;l.x0=Math.min(...l.its.map(i=>i.x));l.x1=Math.max(...l.its.map(i=>i.x+i.w));l.y0=l.y-l.h*.88;l.y1=l.y+l.h*.24}
    for(const s of its)if(s.s&&!s.s.trim()){const l=L.find(l=>Math.abs(l.y-s.y)<l.h*.3&&s.x>=l.x0-1&&s.x<=l.x1+l.h);if(l)(l.sp??=[]).push(s)}
    for(const l of L){ // 같은 모양끼리 이어 붙인 조각: {t,f,h,sup}
      const R=[];let p=null;for(const i of l.its){let t=i.s;const tie=p&&p.f!==i.f&&i.x-p.x-p.w<l.h*.3&&JOSA.test(t)&&/[A-Za-z0-9.)\]%”’"']$/.test(p.s);const sup=i.h<l.h*.8&&i.y<l.y-l.h*.12,g=p?i.x-p.x-p.w:0;let sep='';if(p&&!tie&&!/^[」』]/.test(t)&&!/[「『]$/.test(p.s)&&!/\s$/.test(R.at(-1).t)&&!/^\s/.test(t)){if(g>l.h*2.5)sep='\t';else if(g>l.h*.17||l.sp?.some(s=>s.x>=p.x+p.w-1.5&&s.x<=i.x+1&&g>l.h*.06))sep=' '}
        const q=R.at(-1);if(q&&q.f===i.f&&q.sup===sup&&Math.abs(q.h-i.h)<.3)q.t+=sep+t;else{if(q)q.t+=sep;R.push({t,f:i.f,h:i.h,sup})}p=i}
      l.R=R;l.t=R.map(r=>r.t).join('')+(l.sp?.some(s=>s.x>=l.x1-1)?' ':'')}
    return L.sort((a,b)=>a.y-b.y||a.x0-b.x0);
  }
  // 두 단인가: 가운데를 지나는 줄이 드물고 왼쪽 단의 줄이 단 끝까지 차 있으면 두 단이다
  function gutter(L){
    if(L.length<8)return 0;const all=L.flatMap(l=>l.its),a=Math.min(...all.map(i=>i.x)),b=Math.max(...all.map(i=>i.x+i.w)),n=i=>i.s.trim().length,tot=all.reduce((s,i)=>s+n(i),0);let best=0,bs=1e9;
    for(let x=a+(b-a)*.36;x<=a+(b-a)*.64;x+=1.5){let cr=0,e=-1e9,s0=1e9,nl=0,nr=0,nv=0;const le=[],re=[];
      for(const l of L){if(l.its.some(i=>i.x<x-1&&i.x+i.w>x+1)){cr++;continue}const lt=l.its.filter(i=>i.x+i.w<=x+1),rt=l.its.filter(i=>i.x>=x-1);if(lt.length){const z=Math.max(...lt.map(i=>i.x+i.w));e=Math.max(e,z);le.push([z,l.h]);nl+=lt.reduce((s,i)=>s+n(i),0)}if(rt.length){s0=Math.min(s0,...rt.map(i=>i.x));re.push(1);if(VAL.test(rt.at(-1).s.trim()))nv++;nr+=rt.reduce((s,i)=>s+n(i),0)}}
      if(cr>L.length*.3||s0-e<5||nl<tot*.2||nr<tot*.14||le.length<5||re.length<4||nv>re.length*.3)continue;if(le.filter(([z,h])=>z>e-h*2.5).length<le.length*.45||nl/le.length<9)continue;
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
      for(const t of T)t.len=len(t);const real=T.filter(t=>t.len&&!(t.cells.length>1&&t.cells.filter(c=>len(c)).length<t.cells.length*.12)),dead=T.filter(t=>!real.includes(t)&&t.cells.length>1);real.push(...ledger(g,real));
      const loose=g.vec.length&&g.rules.length<1500?g.rules.filter(r=>!real.some(t=>t.rules.includes(r))).map(r=>r.h?{x0:r.a,x1:r.b,y0:r.p,y1:r.p,n:1,v:0}:{x0:r.p,x1:r.p,y0:r.a,y1:r.b,n:1,v:0}):[],vec=g.vec.length>3000?[]:merge([...g.vec.map(v=>({...v,v:v.n})),...dead.map(t=>({x0:t.x0,y0:t.y0,x1:t.x1,y1:t.y1,n:6,v:2})),...loose],11).filter(v=>v.n>=5&&v.v>=2&&v.x1-v.x0>50&&v.y1-v.y0>35);
      g.imgs=g.imgs.length>1500?[]:merge(g.imgs,2);const scanned=p.odd&&!(O.ocr&&p.fix)||g.txt<8&&g.imgs.some(b=>(b.x1-b.x0)*(b.y1-b.y0)>area*.4);if(scanned){g.scan=true;info.scan++}g.form=isForm(g,real,scanned);
      // 그림 자리의 글이 바깥의 글과 한 줄로 이어지면, 글 위에 놓인 투명한 그림이나 바탕 무늬이지 따로 떼어 낼 그림이 아니다
      const T0=g.items.filter(i=>i.s.trim()),torn=b=>{const I=T0.filter(i=>inside(b,i.x+i.w/2,i.y-i.h*.3));if(!I.length)return false;let c=0,n=0;for(const i of I){const k=i.s.trim().length;n+=k;if(i.x<b.x0-i.h*.6||i.x+i.w>b.x1+i.h*.6){c+=k;continue}
          const R=I.filter(o=>Math.abs(o.y-i.y)<i.h*.3),a=Math.min(...R.map(o=>o.x)),z=Math.max(...R.map(o=>o.x+o.w));if(T0.some(o=>!I.includes(o)&&Math.abs(o.y-i.y)<i.h*.3&&(Math.abs(o.x-z)<i.h*.9||Math.abs(a-o.x-o.w)<i.h*.9)))c+=k}return c>n*.3};
      g.figs=merge([...g.imgs.filter(b=>b.x1-b.x0>=16&&b.y1-b.y0>=12),...(g.form?vec.filter(v=>!len(v)):vec)],3).filter(b=>{const n=len(b),a=(b.x1-b.x0)*(b.y1-b.y0)/area;return!scanned&&!(n&&torn(b))&&!(a>.8&&g.txt>40)&&!(b.ras?n>80:n>400&&a>.4)&&!real.some(t=>t.x0>=b.x0-2&&t.x1<=b.x1+2&&t.y0>=b.y0-2&&t.y1<=b.y1+2&&t.len>40)});
      // 글자를 도형으로 그려 넣은 제목은 꺼낼 글이 없다. 글자 정보가 잘못된 쪽(명세서 등)에서는 한 줄씩 그림으로 옮긴다
      if((p.odd||g.form)&&g.ink.length<4000){const H=[];for(const v of merge(g.ink,6).filter(v=>v.y1-v.y0>=6&&v.y1-v.y0<36&&v.x1-v.x0>=24&&(v.n||1)>=3&&!len(v)&&!g.figs.some(f=>inside(f,(v.x0+v.x1)/2,(v.y0+v.y1)/2))&&!real.some(t=>inside(t,(v.x0+v.x1)/2,(v.y0+v.y1)/2))).sort((a,b)=>a.y0-b.y0)){const h=H.find(h=>Math.abs((h.y0+h.y1-v.y0-v.y1)/2)<(h.y1-h.y0)*.5);if(h)Object.assign(h,join(h,v));else H.push({...v,ras:1})}g.figs.push(...H.filter(h=>!len(h)).map(h=>({...h,x0:h.x0-1,x1:h.x1+1,y0:h.y0-1,y1:h.y1+1})));
        // 큰 숫자 바로 뒤에 도형으로 그린 단위(원, P)
        for(const v of merge(g.ink,2.5).filter(v=>{const w=v.x1-v.x0,h=v.y1-v.y0;return w>=5&&w<30&&h>=7&&h<30&&!g.figs.some(f=>inside(f,(v.x0+v.x1)/2,(v.y0+v.y1)/2))&&!real.some(t=>inside(t,(v.x0+v.x1)/2,(v.y0+v.y1)/2))&&g.items.some(i=>/\d\s*$/.test(i.s)&&v.x0-i.x-i.w>-1&&v.x0-i.x-i.w<i.h&&v.y1>i.y-i.h*.5&&v.y1<i.y+i.h*.35&&i.h>=h*.8)}))g.figs.push({...v,x0:v.x0-1,x1:v.x1+1,y0:v.y0-1,y1:v.y1+1,ras:1})}
      // 글자를 도형으로 그린 것 가운데 어디에도 옮기지 못한 것이 많으면 그 쪽을 알린다. 점선이나 네모 칸은 세지 않는다
      if(O.tail&&!scanned&&!(p.ai&&O.ocr)){let n=0;for(const v of g.ink)if(v.y1-v.y0>=2.4&&v.x1-v.x0>=1.2&&!g.figs.some(f=>inside(f,(v.x0+v.x1)/2,(v.y0+v.y1)/2)))n++;if(n>=(p.odd||g.form?40:150))g.lost=n}
      // 자리를 맞추어 옮기는 쪽에서는 남은 도형 글자도 덩어리로 묶어 제자리에 그림으로 넣는다
      if(g.form&&g.ink.length<4000){
        const cell=v=>{const x=(v.x0+v.x1)/2,y=(v.y0+v.y1)/2,t=real.find(t=>inside(t,x,y));return t?t.cells.find(c=>inside(c,x,y,.5))||t:null},free=v=>!g.figs.some(f=>near(f,v,-.5)),txt=T0.map(i=>({x0:i.x,x1:i.x+i.w,y0:i.y-i.h*.75,y1:i.y+i.h*.15})),clear=v=>!txt.some(i=>near(i,v,-.5)),beside=v=>txt.some(i=>i.y0<v.y1&&i.y1>v.y0&&Math.max(i.x0-v.x1,v.x0-i.x1)<120);
        let K=merge(g.ink.filter(v=>v.y1-v.y0>=1&&v.x1-v.x0>=.4&&!g.figs.some(f=>inside(f,(v.x0+v.x1)/2,(v.y0+v.y1)/2))),2.6).filter(clear).map(v=>({...v,cell:cell(v)}));
        for(let ch=true;ch;){ch=false;for(let i=0;i<K.length;i++)for(let j=i+1;j<K.length;j++){const a=K[i],b=K[j];if(a.cell!==b.cell||!near(a,b,7))continue;const u=join(a,b);if((b.y0>a.y1||a.y0>b.y1)&&(beside(a)||beside(b)))continue;if(!clear(u)||!free(u)||!a.cell&&real.some(t=>near(t,u,-.5)))continue;K[i]={...u,cell:a.cell};K.splice(j--,1);ch=true}}
        g.figs.push(...K.filter(v=>v.x1-v.x0>=8&&v.y1-v.y0>=4&&free(v)).map(v=>({x0:v.x0-.6,x1:v.x1+.6,y0:v.y0-.6,y1:v.y1+.6,ras:1,ink:1})))}
      // 겹친 그림은 하나로 합친다. 따로 넣으면 같은 제목이 두 번 나온다
      if(g.form)for(let i=0;i<g.figs.length;i++)for(let j=i+1;j<g.figs.length;j++)if(near(g.figs[i],g.figs[j],-1)){const u=join(g.figs[i],g.figs[j]);if(len(u)>len(g.figs[i])+len(g.figs[j]))continue;g.figs[i]={...g.figs[i],...u,ras:1};g.figs.splice(j,1);j=i}
      for(const b of g.figs)if(!b.ras){const near2=g.items.filter(i=>!real.some(t=>inside(t,i.x+i.w/2,i.y-i.h*.3))&&i.s.trim()&&i.s.trim().length<=6&&!inside(b,i.x+i.w/2,i.y-i.h*.3,0)&&inside(b,i.x+i.w/2,i.y-i.h*.3,13)&&!g.items.some(o=>o!==i&&o.s.trim()&&Math.abs(o.y-i.y)<2&&Math.min(Math.abs(o.x-i.x-i.w),Math.abs(i.x-o.x-o.w))<i.h*.8));for(const i of near2)Object.assign(b,join(b,{x0:i.x-1,x1:i.x+i.w+1,y0:i.y-i.h*.85,y1:i.y+i.h*.25}))}
      g.items=g.items.filter(i=>!g.figs.some(b=>inside(b,i.x+i.w/2,i.y-i.h*.3,0)));// 이름표가 도형이거나 선이 칸을 다 가르지 않은 표는 한 칸에 여럿이 쌓인다. 표를 풀어 자리대로 놓는다
      const loosen=t=>g.form&&(t.led?g.figs.some(b=>b.ink&&inside(t,(b.x0+b.x1)/2,(b.y0+b.y1)/2)):t.cells.some(c=>{const L=lines(g.items.filter(i=>inside(c,i.x+Math.min(i.w/2,i.h),i.y-i.h*.3,.5)));return L.some(l=>segs(l).length>2||g.figs.some(b=>inside(c,(b.x0+b.x1)/2,(b.y0+b.y1)/2)&&b.y0<l.y1-1&&b.y1>l.y0+1))||g.figs.some((a,k)=>inside(c,(a.x0+a.x1)/2,(a.y0+a.y1)/2)&&g.figs.some((b,q)=>q>k&&inside(c,(b.x0+b.x1)/2,(b.y0+b.y1)/2)&&b.y0<a.y1-1&&b.y1>a.y0+1))}));
      g.T=real.filter(t=>!loosen(t)&&!g.figs.some(b=>t.x0>=b.x0-3&&t.x1<=b.x1+3&&t.y0>=b.y0-3&&t.y1<=b.y1+3)).sort((a,b)=>(a.x1-a.x0)*(a.y1-a.y0)-(b.x1-b.x0)*(b.y1-b.y0));
      // 글자와 그림을 가장 안쪽 칸에 넣는다
      for(const t of g.T)for(const c of t.cells){c.items=[];c.B=[]}const slack=()=>{if(g.form)for(const t of g.T)if(!t.led)for(const c of t.cells)for(const l of lines(c.items)){const w=l.its.reduce((s,i)=>s+est(i),0),k=Math.min(1,Math.max(l.its.reduce((s,i)=>s+i.w,0)*1.02,0)/w);if(k<1)for(const i of l.its)i.h*=Math.max(.6,k)}};const cellAt=(x,y,not)=>{for(const t of g.T)if(t!==not&&inside(t,x,y,0)&&(!not||(t.x1-t.x0)*(t.y1-t.y0)>(not.x1-not.x0)*(not.y1-not.y0)))return t.cells.find(c=>inside(c,x,y,.5));return null};
      g.free=[];for(const i of g.items){const c=cellAt(i.x+Math.min(i.w/2,i.h),i.y-i.h*.3);(c?c.items:g.free).push(i)}slack();g.B=[];for(const b of[...g.figs,...g.T]){const c=cellAt((b.x0+b.x1)/2,(b.y0+b.y1)/2,b.tbl?b:null);(c?c.B:g.B).push(b)}
      g.L=lines(g.free);
      // 도형으로 그린 글머리 점(브라우저에서 만든 PDF 등)을 글자로 되살린다
      if(g.vec.length<3000){const dots=[...g.vec,...g.fills].filter(v=>{const w=v.x1-v.x0,h=v.y1-v.y0;return w>1.2&&w<9&&h>1.2&&h<9&&Math.abs(w-h)<1.5&&!g.figs.some(b=>inside(b,(v.x0+v.x1)/2,(v.y0+v.y1)/2))}),bul=ls=>{for(const l of ls){if(O.head.test(l.t))continue;const v=dots.find(v=>v.x1<=l.x0&&l.x0-v.x1<l.h*1.6&&(v.y0+v.y1)/2>l.y-l.h*.75&&(v.y0+v.y1)/2<l.y+l.h*.05&&v.x1-v.x0<l.h*.65);if(v&&l.R[0]){l.R[0].t='• '+l.R[0].t;l.t='• '+l.t;l.x0=v.x0}}return ls};if(dots.length)g.bul=bul}
      g.bul?.(g.L);p.page.cleanup?.();
    }
    // 되풀이되는 머리말·꼬리말과 쪽 번호
    const norm=t=>t.replace(/\d+/g,'#').replace(/\s+/g,''),NUM=/^[-–—\s·|<\[(]*(\d{1,4}|[ivxlc]{1,6})(\s*\/\s*\d{1,4})?[-–—\s·|>\])]*$/i,seen={};const edge=g=>{const y=Math.max(...g.L.map(l=>l.y));return g.L.filter(l=>l.y<g.H*.115||l.y>g.H*.9||l.y>g.H*.84&&l.y>y-2&&NUM.test(l.t.trim()))};
    for(const g of PG)for(const k of new Set(edge(g).map(l=>(l.y<g.H/2?'t':'b')+norm(l.t))))seen[k]=(seen[k]||0)+1;let nums=0;
    for(const g of PG){const E=new Set(edge(g).filter(l=>{const k=(l.y<g.H/2?'t':'b')+norm(l.t),num=NUM.test(l.t.trim())&&l.h<med(g.L.map(o=>o.h))*1.6;if(num&&(PG.length>1||l.y>g.H*.9)){nums++;return true}return PG.length>=3&&seen[k]>=Math.max(3,PG.length*.25)&&l.t.length<120}));if(E.size){g.L=g.L.filter(l=>!E.has(l));info.dropped+=E.size}}
    const hist={},pit=[];for(const g of PG)for(const l of g.L){const k=Math.round(l.h*2)/2;hist[k]=(hist[k]||0)+l.t.length}if(O.hist){for(const k in hist)delete hist[k];Object.assign(hist,O.hist)}const body=+Object.entries(hist).sort((a,b)=>b[1]-a[1])[0]?.[0]||10;for(const g of PG)for(let i=1;i<g.L.length;i++){const a=g.L[i-1],b=g.L[i],d=b.y-a.y;if(Math.abs(a.h-b.h)<.6&&d>a.h&&d<a.h*2.6)pit.push(d/a.h)}const LH=Math.min(2.2,Math.max(1.15,med(pit)||1.6));
    const sizes=[...new Set(Object.keys(hist).map(Number).filter(s=>s>=body*1.12))].sort((a,b)=>b-a),glue=(()=>{for(const g of PG)g.RG=regions(g.L,g.B,g.W);return O.glue||O.joiner(PG.flatMap(g=>g.RG.map(r=>r.L)))})();
    // 여백: 글이 놓인 자리로 짐작한다
    const q=(a,k)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(s.length*k))]};
    {const c={};for(const g of PG)for(const i of g.items)if(Math.abs(i.h-body)<.6){const k=i.f.font+'|'+i.f.latin;c[k]=(c[k]||0)+i.s.length}const[f,l]=(Object.entries(c).sort((a,b)=>b[1]-a[1])[0]?.[0]||'맑은 고딕|맑은 고딕').split('|');cid({font:f,latin:l,size:body})}
    const mk=(line,ps)=>line.R.map(r=>({t:r.t,cs:cid({font:r.f.font,latin:r.f.latin,size:Math.round((r.sup?line.h:r.h)*2)/2,...(r.f.b?{b:1}:{}),...(r.f.i?{i:1}:{}),...(r.sup?{sup:1}:{}),...(ps?.white?{color:'#FFFFFF'}:{})})}));
    // 줄 묶음 → 문단. box: 글이 놓일 수 있는 좌우 끝
    function paras(L,box,cell,opt={}){
      const out=[];let a=null,cur=null;const G=[];for(let i=1;i<L.length;i++){const d=L[i].y-L[i-1].y;if(d>0)G.push(d)}const mid=med(G);
      L.forEach((b,k)=>{let j=false;if(a){const g=b.y-a.y,h=Math.max(a.h,b.h);let right=cell?box.x1-2:a.x1;if(!cell)for(let z=Math.max(0,k-9);z<Math.min(L.length,k+8);z++)if(Math.abs(L[z].x0-a.x0)<h*4)right=Math.max(right,L[z].x1);
          const cen=!cell&&Math.abs((a.x0+a.x1)-(box.x0+box.x1))<h&&a.x0-box.x0>h*3&&!(Math.abs(b.x0-a.x0)<h*.6||cur.ls.length>1);const ww=(b.x1-b.x0)*Math.min(1,(b.t.trim().split(/\s/)[0].length+.6)/Math.max(1,b.t.trim().length)),fit=right-a.x1>h*(cell?1.6:2)&&(right-a.x1>ww+h*.2||/[.?!。]\s*$/.test(a.t)||right-a.x1>h*7),hang=cur.ls.length===1&&O.head.test(a.t)&&b.x0<a.x0+h*3.2;run=!cell&&a.x1>right-h*.7&&(/\bp{1,2}\.\s*$/.test(a.t)||!/[.?!。:;]['"”’)\]]*\s*$/.test(a.t))&&/^\s*([가-하][.)]|[①-⑳]|\d{1,3}[.)])/.test(b.t)&&(cur.ls.length>1?Math.abs(b.x0-cur.ls.at(-1).x0)<h*.5:b.x0<=a.x0+2)&&(cur.ls.length>1||!O.head.test(a.t)),j=!fit&&!cen&&(run||!O.head.test(b.t))&&!/\t/.test(a.t+b.t)&&Math.abs(a.h-b.h)<h*.15&&(b.x0<a.x0+h*.8||hang)&&g<Math.max(mid*1.35,h*1.2)&&g<h*3&&!(!cell&&g>h*2.35&&/[.?!。]\s*$/.test(a.t));if(j&&opt.form&&!cell&&(Math.abs(b.x0-a.x0)>h*.8&&!hang||g>h*2.1||a.x1-a.x0<h*12))j=false}
        if(j)cur.ls.push(b);else out.push(cur={ls:[b],gap:a?b.y-a.y:0});a=b});
      return out.map((p,i)=>{const l=p.ls,f=l[0],h=f.h,rest=l.slice(1),lm=f.x0-box.x0,rm=box.x1-f.x1,o={y0:f.y0,y1:l.at(-1).y1,full:l.at(-1).x1>box.x1-h*2,x0:f.x0,h,ls:l,head:O.head.test(f.t)};
        const pitch=l.length>1?med(l.slice(1).map((x,i)=>x.y-l[i].y)):0,s={align:'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:0,lh:cell?1.3:pitch?Math.round(Math.min(2.4,Math.max(1.1,pitch/h))*20)/20:Math.round(LH*20)/20};
        const cen=l.every(x=>Math.abs((x.x0-box.x0)-(box.x1-x.x1))<Math.max(cell?3:h*.8,2))&&lm>(cell?3:h*1.5)&&!(l.length>1&&!cell&&l.slice(1).every((x,i)=>!i||Math.abs(x.x0-l[1].x0)<h*.5)&&(l.length>2||Math.abs(l[1].x0-f.x0)<h*.5));
        if(cen)s.align='center';else if(lm>h*3&&rm<(cell?6:h*.6)&&l.length===1)s.align='right';
        else{if(l.length>1&&!cell)s.align='justify';const r=rest.length?Math.min(...rest.map(x=>x.x0)):f.x0,d=f.x0-r;if(rest.length){s.left=Math.max(0,r-box.x0);if(d>h*.4){s.indent=d}else if(d<-h*.4)s.indent=d;if(d<-h*.4)s.left=Math.max(0,f.x0-box.x0)}else if(lm>h*.4&&!cell)if(lm<h*2.6)s.indent=lm;else s.left=lm;for(const k of['left','indent'])s[k]=Math.abs(s[k])<2?0:Math.round(s[k]*2)/2}
        if(!cell&&!cen&&s.align!=='right'&&l.length>1){const r=box.x1-Math.max(...l.map(x=>x.x1));if(r>h*1.8)s.right=Math.round(opt.form?Math.max(0,r-(box.x1-box.x0-r)*.07):r)}
        if(!cell){const x=p.gap-Math.max(mid&&mid<h*2.6?mid:h*LH,h*s.lh);if(p.gap&&x>h*.35)s.before=Math.round(Math.min(30,x));const n=l.reduce((a,x)=>a+x.t.length,0),k=sizes.findIndex(z=>Math.abs(z-Math.round(h*2)/2)<.3);if(k>=0&&n<=90&&l.length<=3&&!opt.nohead){s.head='OUTLINE';s.level=Math.min(2,k)}}
        if(opt.al){s.align=opt.al;s.left=s.indent=s.right=0}if(opt.form&&cell){s.ex=1;s.lh=1.2;if(l.length===1){s.indent=0;if(s.align==='left')s.left=Math.max(0,Math.round(lm*2)/2);if(s.align==='right')s.right=Math.max(0,Math.round(rm*2)/2)}}
        const items=[];l.forEach((x,i)=>{const it=mk(x,opt);if(i&&items.length){const z=items.at(-1);if(/[a-z]-\s*$/.test(z.t)&&/^[a-z]/.test(x.t))z.t=z.t.replace(/-\s*$/,'');else if(/[「『(\[‘“]\s*$/.test(z.t)||/^[」』]/.test(x.t))z.t=z.t.trimEnd();else if(!/\s$/.test(z.t)&&!/^\s/.test(x.t)&&!glue(l[i-1].t,x.t))z.t+=' '}items.push(...it)});
        const m=[];for(const x of items){const z=m.at(-1);if(z&&z.cs===x.cs)z.t+=x.t;else m.push(x)}if(m.length){m[0].t=m[0].t.trimStart();m.at(-1).t=m.at(-1).t.trimEnd()}for(const x of m)x.t=x.t.replace(/ {2,}/g,' ');
        o.s=s;o.items=m.filter(x=>x.t);return o});
    }
    let cv=null,cvp=null;const crop=async(g,b)=>{if(cvp!==g){if(cv)cv.width=cv.height=0;const s=Math.min(O.scale||(g.form?3.4:2.6),(g.form?3000:2600)/Math.max(g.W,g.H)),vp=g.p.page.getViewport({scale:s,rotation:g.rot});cv=document.createElement('canvas');cv.width=Math.ceil(vp.width);cv.height=Math.ceil(vp.height);await g.p.page.render({canvas:cv,viewport:vp}).promise;cvp=g;cv.k=s}
      const k=cv.k,x=Math.max(0,Math.floor(b.x0*k)),y=Math.max(0,Math.floor(b.y0*k)),w=Math.min(cv.width-x,Math.ceil((b.x1-b.x0)*k)+1),h=Math.min(cv.height-y,Math.ceil((b.y1-b.y0)*k)+1),c=document.createElement('canvas');c.width=Math.max(1,w);c.height=Math.max(1,h);const X=c.getContext('2d');X.fillStyle='#fff';X.fillRect(0,0,w,h);X.drawImage(cv,x,y,w,h,0,0,w,h);
      {const t=document.createElement('canvas');t.width=t.height=48;const Y=t.getContext('2d');Y.drawImage(c,0,0,48,48);if(Y.getImageData(0,0,48,48).data.every(v=>v>252)){c.width=c.height=0;return-1}} // 아무것도 없는 그림
      const u=await new Promise(r=>c.toBlob(r,b.ras?'image/jpeg':'image/png',.9));c.width=c.height=0;info.pics++;return pics.push(new Uint8Array(await u.arrayBuffer()))-1};
    const picP=async(g,b,al)=>{const k=await crop(g,b);return{ps:pid({align:al,head:'',level:0,left:0,right:0,indent:0,before:k<0?0:4,after:k<0?0:4,lh:0,num:0}),items:k<0?[]:[{img:k,w:b.x1-b.x0,h:b.y1-b.y0,inl:true}]}},out=p=>({ps:pid({...p.s,num:0}),items:p.items});
    // 클로드가 쪽의 그림을 보고 적은 글(Markdown)을 문단과 표로 만든다. U+FFFF로 감싼 곳은 PDF에서 확인하지 못한 숫자이다
    function drawn(g){
      const ps=(o={})=>pid({align:'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:4,lh:1.4,num:0,...o}),bits=(s,o={})=>s.replace(/(^|[^*])\*\*(?=[^\s*])([^*]+?)\*\*(?!\*)/g,'$1$2').replace(/\\([*_|~#>-])/g,'$1').replace(/<br\s*\/?>/gi,'\n').split('\uffff').map((t,i)=>({t,cs:cid({font:'맑은 고딕',latin:'맑은 고딕',size:9.5,...o,...i%2?{bg:'#FFF2A8'}:{}})})).filter(x=>x.t),W=g.W-sec.page.l-sec.page.r,L=g.p.ai.split('\n'),out=[];
      for(let i=0;i<L.length;i++){let s=L[i].trim();if(!s||/^```|^(-{3,}|\*{3,})$/.test(s))continue;
        if(s[0]==='|'){const R=[];for(;i<L.length&&L[i].trim()[0]==='|';i++){const r=L[i].trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(c=>c.trim().replace(/\\\|/g,'|'));if(!r.every(c=>/^:?-+:?$/.test(c)))R.push(r)}i--;if(!R.length)continue;
          const m=Math.min(63,Math.max(...R.map(r=>r.length))),em=t=>[...t].reduce((a,c)=>a+(/[ -~]/.test(c)?.56:1),0),raw=(r,c)=>(r[c]||'').replace(/\uffff/g,''),need=Array.from({length:m},(_,c)=>Math.max(1.5,...R.map((r,y)=>Math.max(...raw(r,c).split(/[\s(]+/).map(t=>Math.min(y?12:4,em(t))))))+1.6),min=need.reduce((a,b)=>a+b,0),size=Math.max(5.5,Math.min(8,W/min)),want=Array.from({length:m},(_,c)=>Math.max(...R.map(r=>Math.min(26,em(raw(r,c)))))),room=Math.max(0,W/size-min),more=want.map((w,c)=>Math.max(0,w-need[c])),ms=more.reduce((a,b)=>a+b,0),len=need.map((n,c)=>n+(ms?room*more[c]/ms:room/m)),sum=len.reduce((a,b)=>a+b,0),k='0.7px solid #000000',f=fid({l:k,r:k,t:k,b:k,bg:''}),num=t=>/^[-+(]?[\d,.%\uffff]+[)원건%]*$/.test(t);info.tables++;
          out.push({o:{ps:ps(),items:[{table:{rows:R.length,cols:m,w:W,cells:R.flatMap((r,y)=>len.map((w,c)=>({c,r:y,cs:1,rs:1,w:W*w/sum,h:14,fill:f,va:'middle',ps:[{ps:ps({align:num(r[c]||'')?'right':'left',after:0,lh:1.2}),items:bits(r[c]||'',{size})}]})))}}]}});continue}
        const h=/^(#{1,6})\s+(.*)/.exec(s);if(h)s=h[2];out.push({o:{ps:ps(h?{before:6}:{}),items:bits(s,h?{b:true,size:h[1].length<2?14:11.5}:{})}})}
      return out}
    /* ---------- 자리를 맞추어 옮기는 쪽 ----------
       명세서처럼 글과 그림이 여기저기 놓인 쪽은 차례대로 이어 붙이면 자리가 쏠린다. 가로 띠로 나누고, 띠 안에 나란히 놓인 것은 선 없는 표의 칸에 넣는다. 세로 자리는 문단 앞의 간격으로 맞춘다 */
    function isForm(g,T,scanned){
      if(!O.tail||scanned||g.p.ai&&O.ocr)return false;if(g.p.odd)return!!(O.ocr&&g.p.fix);
      // 글자가 바른 PDF: 낱말과 금액이 떨어져 놓인 줄이 많고, 두 단으로 적은 글이 아닐 때만
      const L=lines(g.items.filter(i=>i.s.trim()&&!T.some(t=>inside(t,i.x+i.w/2,i.y-i.h*.3)))),R=L.map(l=>segs(l).map(a=>a.map(i=>i.s).join('').trim())).filter(r=>r.length>1),led=T.filter(t=>t.led).reduce((s,t)=>s+t.n,0),n=R.length+led,val=R.filter(r=>r.some(t=>VAL.test(t))).length+led;
      return n>=6&&n>=(L.length+led)*.3&&val>=n*.5&&!gutter(L)}
    // 한 줄을 넓은 틈에서 나눈다
    function segs(l,slimmed){const G=[];let r=0;for(const i of l.its){if(G.length&&i.x-r<l.h*(NUMS.test(i.s.trim())&&NUMS.test(G.at(-1).at(-1).s.trim())?.12:1.3))G.at(-1).push(i);else G.push([i]);r=Math.max(r,i.x+i.w)}if(!slimmed)return G;
      return G.flatMap(a=>{const x0=a[0].x,x1=Math.max(...a.map(i=>i.x+i.w)),dot=/^•/.test(l.t)&&a[0]===l.its[0]&&!/^\s*•/.test(a[0].s);const L=lines([...a,...(l.sp||[]).filter(s=>s.x>=x0-1&&s.x<=x1+1)]);if(dot&&L[0]?.R[0]){L[0].R[0].t='• '+L[0].R[0].t;L[0].t='• '+L[0].t;L[0].x0=l.x0}return L})}
    const span=E=>E.reduce((a,b)=>join(a,b),E[0]);
    // 옆으로 겹치는 것끼리 모아 열로 나눈다
    function columns(E){const C=[];for(const e of[...E].sort((a,b)=>a.x0-b.x0)){const c=C.at(-1);if(c&&e.x0<c.x1-1){c.E.push(e);c.x1=Math.max(c.x1,e.x1)}else C.push({x0:e.x0,x1:e.x1,E:[e]})}return C}
    // 키가 큰 것 하나가 옆의 여러 줄에 걸쳐 있으면, 그 줄들은 열로 쪼개지 않고 한 덩어리로 둔다
    function blocks(E){const C=columns(E);if(C.length<3)return C;const hs=E.map(e=>e.y1-e.y0),mh=med(hs),tall=e=>e.y1-e.y0>mh*2.2,rest=E.filter(e=>!tall(e));if(rest.length===E.length||strips(rest).length<2)return C;
      const out=[];for(const c of C){const t=c.E.some(tall),p=out.at(-1);if(p&&!t&&!p.t){p.E.push(...c.E);p.x1=Math.max(p.x1,c.x1)}else out.push({...c,E:[...c.E],t})}return out}
    function strips(E){
      const B=[];for(const e of[...E].sort((a,b)=>a.y0-b.y0)){const b=B.at(-1);if(b&&e.y0<b.y1-Math.min(e.y1-e.y0,b.lo)*.25){b.E.push(e);b.y1=Math.max(b.y1,e.y1);b.lo=Math.min(b.lo,e.y1-e.y0)}else B.push({y0:e.y0,y1:e.y1,lo:e.y1-e.y0,E:[e]})}
      // 두 단으로 적은 글: 같은 틈이 이어지고 양쪽이 모두 문장이면 줄마다 나누지 않고 단으로 나눈다
      const out=[],free=b=>{const C=columns(b.E);return C.slice(1).map((c,i)=>[C[i].x1,c.x0]).filter(([a,z])=>z-a>7)};
      for(let i=0;i<B.length;){let best=0;for(const f of free(B[i])){let[a,z]=f,j=i+1;for(;j<B.length&&B[j].y0-B[j-1].y1<26;j++){const F=free(B[j]).map(([x,y])=>[Math.max(a,x),Math.min(z,y)]).find(([x,y])=>y-x>7),one=columns(B[j].E),w=one.length===1&&(one[0].x1<=z-7?[Math.max(a,one[0].x1),z]:one[0].x0>=a+7?[a,Math.min(z,one[0].x0)]:null),n=F||w;if(!n)break;[a,z]=n}
          const E=B.slice(i,j).flatMap(b=>b.E),ok=s=>{const T=E.filter(e=>e.its&&(s?e.x0>=z-1:e.x1<=a+1));return T.length>=3&&T.reduce((n,e)=>n+e.t.trim().length,0)/T.length>=13};if(j-i>best&&j-i>=3&&ok(0)&&ok(1))best=j-i}
        if(best){const S=B.slice(i,i+best);out.push({y0:S[0].y0,y1:Math.max(...S.map(b=>b.y1)),E:S.flatMap(b=>b.E)});i+=best}else out.push(B[i++])}
      return out}
    // E를 box 안에 놓는다. top: 지금까지 쓴 세로 자리. → {out: 문단들, y: 끝난 자리}
    async function flow(g,E,box,top,cut=0){
      const out=[],blank={align:'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:0,lh:0,num:0},B=strips(E);let y=top,run=[];
      const words=()=>{if(!run.length)return;for(const p of paras(run,box,false,{form:1})){const n=p.ls.length,h=p.h,lh=n>1?Math.max(1.12,(p.ls[n-1].y-p.ls[0].y)/(n-1)/h):1.2,at=p.y0-(lh-1.12)*h/2;const s={...p.s,lh,ex:1,after:0,before:Math.max(0,Math.round((at-y)*2)/2),num:0};y=Math.max(y,at)+n*lh*h;out.push({ps:pid(s),items:p.items})}run=[]};
      // 그림이나 진짜 표 하나
      const thing=async e=>{words();const gap=Math.max(0,e.y0-y),w=e.x1-e.x0,l=e.x0-box.x0,r=box.x1-e.x1,al=Math.abs(l-r)<6?'center':r<3&&l>6?'right':'left',s={...blank,...(e.tbl?{}:{pic:1}),align:al,left:al==='left'&&l>2?Math.round(l*2)/2:0,ex:al==='left'?1:0,before:Math.round(gap*2)/2};
        if(e.tbl){const t=await tableP(g,e);
          // 왼쪽에서 띄운 표: 표의 들여쓰기를 지나치는 프로그램이 있어(docx-preview) 선 없는 빈 열로 띄운다
          if(s.left>0){const T=t.items[0].table,f=fid({l:'',r:'',t:'',b:'',bg:''}),z=[{ps:pid({...blank,pic:1,lh:1,ex:1}),items:[{t:' ',cs:cid({font:'맑은 고딕',latin:'맑은 고딕',size:1})}]}];for(const c of T.cells)c.c++;for(let r=0;r<T.rows;r++)T.cells.push({c:0,r,cs:1,rs:1,w:s.left,h:0,fill:f,va:'top',ps:z});T.cols++;T.w+=s.left;s.left=0}
          if(gap>4){const z=out.at(-1);if(z&&!z.items[0]?.table)z.ps=pid({...M.paras[z.ps],after:gap});else out.push({ps:pid({...blank,pic:1,lh:1,ex:1,before:Math.max(0,gap-2)}),items:[{t:' ',cs:cid({font:'맑은 고딕',latin:'맑은 고딕',size:1})}]})}out.push({...t,ps:pid({...s,before:0})})}
        else{const p=await picP(g,e,'left');if(!p.items.length)return;out.push({...p,ps:pid(s)})}y=Math.max(y,e.y0)+e.y1-e.y0};
      // 프로그램마다 줄 높이가 조금씩 다르므로, 쪽 끝까지 찬 쪽은 넓은 빈자리를 조금 줄여 다음 쪽으로 넘치지 않게 한다
      const hole=i=>{const h=i?B[i].y0-B[i-1].y1:B[0].y0-top;return h>14?h:0},holes=cut>0?B.reduce((s,_,i)=>s+hole(i),0):0;
      for(let i=0;i<B.length;i++){const b=B[i],C=blocks(b.E);if(holes&&hole(i)){words();y+=Math.min(.6,cut/holes)*hole(i)}
        if(C.length===1){if(b.E.length===1){if(b.E[0].its)run.push(b.E[0]);else await thing(b.E[0])}
          else if(B.length>1){words();const r=await flow(g,b.E,box,y);out.push(...r.out);y=r.y}
          else for(const e of[...b.E].sort((a,b)=>a.y0-b.y0))if(e.its)run.push(e);else await thing(e);continue}
        // 나란히 놓인 띠: 열이 맞는 다음 띠까지 한 표로 만든다
        words();if(out.at(-1)?.items[0]?.table)y+=1;let U=C.map(c=>({x0:c.x0,x1:c.x1})),R=[C],k=i+1;
        for(;k<B.length&&B[k].y0-B[k-1].y1<16;k++){const D=columns(B[k].E);if(D.length<2)break;const V=columns([...U,...D].map(c=>({x0:c.x0,x1:c.x1}))),on=(v,L)=>L.filter(c=>c.x0<v.x1-.5&&c.x1>v.x0+.5).length;if(V.length>Math.max(U.length,D.length)||V.some(v=>on(v,U)>1||on(v,D)>1))break;U=V.map(v=>({x0:v.x0,x1:v.x1}));R.push(D)}
        const n=U.length;U.forEach((u,c)=>{const L=R.map(D=>D.find(d=>d.x0>=u.x0-1&&d.x1<=u.x1+1)).filter(Boolean);u.one=L.every(d=>d.E.length===1&&d.E[0].its);u.sg=L.every(d=>d.E.length===1);
          u.al=L.length>1?side(L.map(d=>[d.x0,d.x1])):u.one&&VAL.test(L[0].E[0].t.trim())&&(c===n-1||L[0].E[0].t.trim().length>2)||c===n-1&&box.x1-u.x1<4?'right':'left';if(!u.one)u.al='left'});
        const xs=[box.x0],E0=[];for(let c=0;c<n;c++){const a=U[c],z=U[c+1],w=!z?box.x1:a.al==='right'?Math.min(a.x1+1,(a.x1+z.x0)/2):z.al==='right'?a.al==='center'?(a.x1+z.x0)/2:a.x1+(z.x0-a.x1)*.4:Math.max(z.x0-1,(a.x1+z.x0)/2);xs.push(w)}
        // 오른쪽에 맞춘 마지막 열은 글의 끝에서 칸도 끝난다
        // 가로선이 끝나는 곳에서도 끝난다
        const z=U[n-1],end0=Math.max(0,...g.rules.filter(o=>o.h&&o.p>B[i].y0-5&&o.p<B[k-1].y1+6&&o.a<=(z.x0+z.x1)/2&&o.b>=(z.x0+z.x1)/2).map(o=>o.b)),stop=z.al==='right'?z.x1:end0?Math.max(end0,z.x1+2):1e9,tail=box.x1-stop>2;if(tail)xs[n]=stop;const m=n+(tail?1:0);if(tail)xs.push(box.x1);const cells=[],K='0.7px solid #000000',
          // PDF에 그은 가로선과 바탕색을 칸에 옮긴다
          rule=(u,a,z,d)=>u&&(!d||!d.E.some(e=>e.y1>z+1)&&Math.max(...d.E.map(e=>e.y1))>a-8)&&g.rules.some(o=>o.h&&o.b-o.a>20&&o.p>=a&&o.p<=z&&o.a<=(u.x0+u.x1)/2&&o.b>=(u.x0+u.x1)/2),tint=(u,b)=>u&&g.fills.filter(o=>o.c&&o.x0<=(u.x0+u.x1)/2&&o.x1>=(u.x0+u.x1)/2&&o.x1-o.x0>u.x1-u.x0&&o.y0<=(b.y0+b.y1)/2&&o.y1>=(b.y0+b.y1)/2&&o.y1-o.y0<(b.y1-b.y0)*2.5).at(-1)?.c||'';
        for(const[r,D]of R.entries()){const b=B[i+r],y0=y;let end=Math.max(y0,b.y1);
          for(let c=0;c<m;c++){const u=U[c],d=u&&D.find(d=>d.x0>=u.x0-1&&d.x1<=u.x1+1);let ps=[];if(d){const q=await flow(g,d.E,{x0:xs[c],x1:xs[c+1]},y0);ps=q.out;end=Math.max(end,q.y);
              if(u.one&&ps.length===1){const s=M.paras[ps[0].ps],l=u.al==='left'?Math.max(0,d.x0-xs[c]):0,mv=u.al==='center'?(u.x0+u.x1)-(xs[c]+xs[c+1]):0;ps[0]={...ps[0],ps:pid({...s,align:u.al,left:Math.round(Math.max(l,mv)*2)/2,right:Math.round(Math.max(0,-mv,u.al==='right'?xs[c+1]-u.x1:0)*2)/2,indent:0})}}}
            if(!ps.length)ps.push({ps:pid({...blank,pic:1,lh:1,ex:1}),items:[{t:' ',cs:cid({font:'맑은 고딕',latin:'맑은 고딕',size:1})}]});
            const nx=B[i+r+1]?.y0??1e9;cells.push({r,c,rs:1,cs:1,w:xs[c+1]-xs[c],h:0,fill:fid({l:'',r:'',t:!r&&!out.at(-1)?.items[0]?.table&&rule(u,Math.max(b.y0-5,B[i-1]?.y1??0),b.y0+1,d&&u.sg?null:d)?K:'',b:rule(u,b.y1-2.5,Math.min(b.y1+6,nx+1),d)?K:'',bg:tint(u,b)}),va:'top',ps,row:r})}
          for(const q of cells)if(q.row===r)q.h=Math.max(1,end-y0);y=end}
        out.push({ps:pid({...blank}),items:[{table:{rows:R.length,cols:m,w:box.x1-box.x0,cells,lay:1}}]});i=k-1}
      words();return{out,y}}
    async function form(g){
      const H={},key=i=>Math.round(i.h*2)+i.f.font+i.f.b,I=g.L.flatMap(l=>l.its);for(const i of I)if(i.s.trim().length>3)(H[key(i)]??=[]).push(i.w/est(i));for(const k in H)H[k]=Math.min(1,Math.max(.75,q(H[k],.2)*1.02));
      for(const l of g.L)for(const a of segs(l)){const own=a.reduce((s,i)=>s+i.w,0)/a.reduce((s,i)=>s+est(i),0),k=Math.min(...a.map(i=>H[key(i)]??1)),short=a.reduce((s,i)=>s+i.s.trim().length,0)<14,z=own<k*(short?1:.93)?Math.max(.62,own*(short?.97:1)):k;for(const i of a)i.h*=z}
      const E=[...g.L.flatMap(l=>segs(l,true)),...g.B];if(!E.length)return[];const r=await flow(g,E,{x0:sec.page.l,x1:g.W-sec.page.r},sec.page.t,Math.max(...E.map(e=>e.y1))+18-(g.H-sec.page.b));return r.out.map(o=>({o}))}
    async function tableP(g,t,bx){info.tables++;const cells=[],av=g.W-sec.page.l-sec.page.r,K=bx&&!g.form?Math.max(1,Math.min(1.15,av/(t.x1-t.x0))):1;
      for(const c of t.cells){const x=(c.x0+c.x1)/2,y=(c.y0+c.y1)/2,f=g.fills.filter(f=>f.c&&inside(f,x,y,0)&&!(t.cells.length>2&&f.x0<=t.x0+3&&f.x1>=t.x1-3&&f.y0<=t.y0+3&&f.y1>=t.y1-3)&&f.x1-f.x0>=(c.x1-c.x0)*.8&&f.y1-f.y0>=(c.y1-c.y0)*.6).at(-1)?.c||'',lum=f?[1,3,5].reduce((s,i,k)=>s+parseInt(f.substr(i,2),16)*[.3,.59,.11][k],0):255,white=lum<110;
        const L0=lines(c.items),L=g.bul?.(L0)||L0,ps=[],box={x0:c.x0+1,x1:c.x1-1},P=paras(L,box,true,{white,al:c.al,form:g.form}),E=[...P.map(p=>({y:p.y0,p})),...c.B.map(b=>({y:b.y0,b}))].sort((a,b)=>a.y-b.y);for(const e of E)ps.push(e.p?out(e.p):e.b.tbl?await tableP(g,e.b):await picP(g,e.b,'center'));if(!ps.length)ps.push(g.form?{ps:pid({align:'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:0,lh:1,ex:1,pic:1,num:0}),items:[{t:' ',cs:cid({font:'맑은 고딕',latin:'맑은 고딕',size:1})}]}:{ps:pid({align:'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:0,lh:1.3,num:0}),items:[]});
        const top=L.length?L[0].y0-c.y0:0,bot=L.length?c.y1-L.at(-1).y1:0,k='0.7px solid #000000';cells.push({c:c.c,r:c.r,cs:c.cs,rs:c.rs,w:(c.x1-c.x0)*K,h:c.y1-c.y0,fill:fid({l:c.e.l?k:'',r:c.e.r?k:'',t:c.e.t?k:'',b:c.e.b?k:'',bg:f}),va:top>bot*1.6&&top>8?'bottom':bot>top*1.8&&bot>8?'top':'middle',ps})}
      const mid=(t.x0+t.x1)/2;return{ps:pid({align:Math.abs(mid-(bx?(bx.x0+bx.x1)/2:g.W/2))<14?'center':'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:0,lh:0,num:0}),items:[{table:{rows:t.n,cols:t.m,w:(t.x1-t.x0)*K,cells,...(g.form?{tight:1}:{})}}]}}
    // 쪽을 차례로 이어 붙인다. 쪽 끝에서 끊긴 문단은 다음 쪽 첫 문단과 합친다
    let sec=null,last=null,wait=[],short=false;const flush=()=>{for(const w of wait)sec.paras.push(w);wait=[]};
    for(const g of PG){if(!O.alive())throw Error('stale');O.prog(`문서를 만드는 중… ${g.n}/${P.length}`);
      if(!sec||Math.abs(sec.W-g.W)>4||Math.abs(sec.H-g.H)>4){if(sec)flush();const S=PG.filter(x=>Math.abs(x.W-g.W)<4&&Math.abs(x.H-g.H)<4),xs=S.flatMap(x=>[...x.L.map(l=>l.x0),...x.T.map(t=>t.x0)]),xe=S.flatMap(x=>[...x.L.map(l=>l.x1),...x.T.map(t=>t.x1)]),yt=S.map(x=>Math.min(...x.L.map(l=>l.y0),...x.B.map(t=>t.y0))).filter(isFinite),yb=S.map(x=>Math.max(...x.L.map(l=>l.y1),...x.B.map(t=>t.y1))).filter(isFinite),cl=(v,d)=>Math.min(140,Math.max(28,v??d));
        let l=cl(xs.length?q(xs,.03):undefined,72),r=cl(xe.length?g.W-q(xe,.97):undefined,72),t=cl(yt.length?q(yt,.1):undefined,72),b=cl(yb.length?g.H-q(yb,.9)-4:undefined,72);if(S.some(x=>x.form)){const e=S.filter(x=>x.form).flatMap(x=>[...x.L,...x.B]),lo=k=>Math.min(...e.map(o=>o[k])),hi=k=>Math.max(...e.map(o=>o[k]));l=Math.max(18,Math.min(l,lo('x0')));r=Math.max(18,Math.min(r,g.W-hi('x1')-2));t=Math.max(18,Math.min(t,lo('y0')));b=Math.max(5,Math.min(b,g.H-hi('y1')-8))};sec={W:g.W,H:g.H,outline:0,paras:[],page:{w:g.W,h:g.H,l,r,t,b,hd:Math.min(28,t),ft:Math.min(28,b)}};if(nums>=Math.max(1,PG.length*.4))sec.pn={top:false,at:'center',l:'',r:''};M.sections.push(sec);last=null;short=false}
      const FN=/^\s*(\d{1,3}|\*{1,3})\s*[).]?\s*/,foot=[],box0={x0:sec.page.l,x1:g.W-sec.page.r},N=[];
      if(g.p.ai&&O.ocr){info.ai=(info.ai||0)+1;N.push(...drawn(g));if(N.length)N[0].o.brk=1}
      else if(g.scan){const b={x0:0,y0:0,x1:g.W,y1:g.H,ras:1};let done=false;if(O.ocr){const t=await O.ocr(g.p,g.n);if(!O.alive())throw Error('stale');if(t?.trim()){info.ocr++;done=true;for(const blk of t.split(/\n{2,}/)){const l=blk.split('\n').filter(x=>x.trim());let s='';const P2=[];l.forEach((x,i)=>{x=x.trim();if(i&&O.head.test(x)){P2.push(s);s=x}else s+=(i&&s?glue(l[i-1],x)?'':' ':'')+x});P2.push(s);for(const x of P2)if(x)N.push({o:{ps:pid({align:'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:4,lh:1.6,num:0}),items:[{t:x,cs:cid({font:'맑은 고딕',latin:'맑은 고딕',size:10})}]}})}if(N.length)N[0].o.brk=1}}
        if(!done)N.push({o:{...await picP(g,g.p.odd&&!(O.ocr&&g.p.fix)?b:g.imgs.reduce((a,x)=>join(a,x),g.imgs[0]),'center'),brk:1}})}
      else if(g.form){N.push(...await form(g));if(N.length)N[0].o.brk='st'}
      else for(const r of g.RG){let kk=r.L.length;const bar=g.rules.filter(x=>x.h&&x.b-x.a>30&&x.b-x.a<g.W*.42&&x.p>g.H*.4&&!g.T.some(t=>t.y0<x.p+3&&t.y1>x.p-3)).map(x=>x.p).sort((a,b)=>b-a)[0];while(kk>0&&(r.L[kk-1].h<body*.95||bar&&r.L[kk-1].y0>bar-2))kk--;while(kk<r.L.length&&!FN.test(r.L[kk].t))kk++;const ft=r.L.slice(kk);if(ft.length&&(ft[0].y>g.H*.5)&&!r.B.some(b=>b.y0>ft[0].y)){r.L=r.L.slice(0,kk);const bf={x0:Math.min(...ft.map(l=>l.x0)),x1:Math.max(...ft.map(l=>l.x1))};for(const p of paras(ft,bf,false,{nohead:1}))foot.push({p})}if(!r.L.length&&!r.B.length)continue;
        const bx=r.col&&r.L.length?{x0:Math.min(...r.L.map(l=>l.x0)),x1:Math.max(...r.L.map(l=>l.x1))}:r.L.length?{x0:Math.min(box0.x0,...r.L.map(l=>l.x0)),x1:Math.max(q(r.L.map(l=>l.x1),1),box0.x1)}:box0,seg=[];let cur=[];for(const o of[...r.L,...r.B].sort((a,b)=>(a.its?a.y:a.y0)-(b.its?b.y:b.y0)))if(o.its)cur.push(o);else{if(cur.length)seg.push(cur);seg.push(o);cur=[]}if(cur.length)seg.push(cur);
        for(const s of seg)if(Array.isArray(s))for(const p of paras(s,bx,false))N.push({p,edge:bx});else N.push({o:s.tbl?await tableP(g,s,bx):await picP(g,s,'center')})}
      // 각주: 쪽 아래의 작은 글자이고 번호로 시작하며, 본문에 같은 위 첨자가 있으면 진짜 각주로 바꾼다
      const left=[];let nt=null;
      for(const f of foot){const m=FN.exec(f.p.items.map(i=>i.t).join(''));if(m&&f.p.items.length)left.push(nt={n:m[1],cut:m[0].length,ps:[f.p]});else if(nt)nt.ps.push(f.p)}
      for(const f of left){let hit=null;for(const x of N){if(!x.p)continue;hit=x.p.items.find(i=>i.t&&M.chars[i.cs].sup&&i.t.replace(/[)\s]/g,'')===f.n);if(hit){const at=x.p.items.indexOf(hit),ps=f.ps.map((p,i)=>{if(!i){let c=f.cut;for(const t of p.items){const d=Math.min(c,t.t.length);t.t=t.t.slice(d);c-=d}p.items=p.items.filter(t=>t.t).map(t=>M.chars[t.cs].sup?{...t,cs:cid({...M.chars[t.cs],sup:undefined})}:t)}return out({...p,s:{...p.s,before:0,left:0,indent:0}})});if(/\s$/.test(hit.t)&&x.p.items[at+1]?.t&&!/^\s/.test(x.p.items[at+1].t))x.p.items[at+1].t=' '+x.p.items[at+1].t;x.p.items.splice(at,1,{note:ps,num:f.n});info.notes++;break}}if(!hit)f.keep=true}
      // 앞쪽과 잇기
      const first=N[0]?.p;if(last&&first&&!first.head&&!first.s.head&&first.s.align!=='center'&&last.full&&Math.abs(first.h-last.h)<last.h*.12&&!/[.?!。:]["'”’)\]]*\s*$/.test(last.ls.at(-1).t)&&first.x0<N[0].edge.x0+first.h*.8){const z=last.o.items.at(-1);if(z?.t&&!/\s$/.test(z.t)&&!glue(last.ls.at(-1).t,first.ls[0].t))z.t+=' ';last.o.items.push(...first.items);const f=N.shift();last.ls=f.p.ls;last.full=f.p.full;if(f.p.s.lh&&last.ls.length>1&&last.o.items.length)last.o.ps=pid({...M.paras[last.o.ps],align:'justify'})}else if(N.length&&(short||g.W>g.H*1.2||PG[PG.indexOf(g)-1]?.form)&&sec.paras.length)N[0].brk=PG[PG.indexOf(g)-1]?.form?'st':1;
      flush();for(const x of N){if(x.p&&last&&last.col&&0)continue;const o=x.o||out(x.p);o.n=g.n;if(x.brk)o.brk=x.brk;
        // 같은 쪽 안에서 단이 바뀌며 끊긴 문단
        const pr=sec.paras.at(-1);if(x.p&&last&&last.o===pr&&x.edge!==last.edge&&!x.brk&&last.full&&!x.p.head&&!x.p.s.head&&Math.abs(x.p.h-last.h)<last.h*.12&&!/[.?!。:]["'”’)\]]*\s*$/.test(last.ls.at(-1).t)&&x.p.x0<x.edge.x0+x.p.h*.8&&x.p.s.align!=='center'){const z=pr.items.at(-1);if(z?.t&&!/\s$/.test(z.t)&&!glue(last.ls.at(-1).t,x.p.ls[0].t))z.t+=' ';pr.items.push(...o.items);last={...x.p,o:pr,edge:x.edge};continue}
        sec.paras.push(o);last=x.p?{...x.p,o,edge:x.edge}:null}
      for(const f of left)if(f.keep)for(const p of f.ps)wait.push({...out(p),n:g.n,foot:1});
      const bot=Math.max(0,...g.L.map(l=>l.y1),...g.B.map(b=>b.y1));short=bot<g.H*.62;await moaStay.rest();
    }
    if(sec)flush();for(const s of M.sections)if(!s.paras.length)s.paras.push({ps:pid({align:'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:0,lh:0,num:0}),items:[]});if(!M.chars.length)cid({font:'맑은 고딕',latin:'맑은 고딕',size:10});
    // 다 옮기지 못한 쪽은 그림을 문서 끝에 붙인다
    const miss=PG.filter(g=>g.lost);info.lost=miss.map(g=>g.n);for(const[i,g]of miss.entries()){if(!O.alive())throw Error('stale');const z=M.sections.at(-1);if(!i)z.paras.push({n:g.n,brk:'st',ps:pid({align:'left',head:'',level:0,left:0,right:0,indent:0,before:0,after:4,lh:1.4,num:0}),items:[{t:`아래는 글로 다 옮기지 못한 쪽의 그림입니다.`,cs:cid({font:'맑은 고딕',latin:'맑은 고딕',size:9.5,b:true})}]});const k=await crop(g,{x0:0,y0:0,x1:g.W,y1:g.H,ras:1}),r=Math.min(1,(z.W-z.page.l-z.page.r)/g.W,(z.H-z.page.t-z.page.b-30)/g.H);if(k>=0)z.paras.push({n:g.n,...(i?{brk:'st'}:{}),ps:pid({align:'center',head:'',level:0,left:0,right:0,indent:0,before:0,after:0,lh:0,num:0}),items:[{img:k,w:g.W*r,h:g.H*r,inl:true}]})}
    if(cv)cv.width=cv.height=0;return{model:M,info};
  }
  /* ---------- 읽기 화면 ----------
     모형을 휴대폰 폭에 맞춰 흐르는 HTML로 만든다. 쪽 번호 → 그 쪽의 요소들 */
  const LI=/^\s*([■□◆◇●○▶▷▪◦•·※☞]|[-–]\s|\(?\d{1,3}[.)]\s|[①-⑳㉠-㉻]|[가-하][.)]\s|ㅇ\s)/;
  async function html(M,url){
    const E=(n,c)=>{const e=document.createElement(n);if(c)e.className=c;return e},H=new Map(),notes=new Map(),base=M.chars[0]?.size||10,at=n=>H.get(n)||(H.set(n,[]),H.get(n));
    const wide=t=>{let w=0;for(const c of t)w+=/[\u1100-\uffdc]/.test(c)?1:.56;return w};
    async function para(p,n,cell){
      let s=M.paras[p.ps]||{};if(s.head&&/^\s*[•·▪◦–-]\s/.test(p.items.map(i=>i.t||'').join('').slice(0,6)))s={...s,head:''};const out=[],mk=()=>{const e=E('p');if(s.head){e.className='h'+(1+s.level);e.setAttribute('role','heading');e.setAttribute('aria-level',2+s.level)}if(s.align==='center'||s.align==='right')e.style.textAlign=s.align;return e};
      let e=mk(),tx='';const push=()=>{if(e.childNodes.length)out.push(e);e=mk()};
      for(const i of p.items){
        if(i.table){push();out.push(await table(i.table,n));continue}
        if(i.img!==undefined){push();const f=E('div','fig'),g=E('img');g.alt='그림';g.draggable=false;g.width=Math.round(i.w*1.33);g.height=Math.round(i.h*1.33);g.src=url(await M.image(i.img));f.append(g);out.push(f);continue}
        if(i.note){const u=E('sup');u.textContent=i.num||'*';e.append(u);const L=notes.get(n)||(notes.set(n,[]),notes.get(n));let k=0;for(const q of i.note){const r=await para(q,n);if(!k++&&r[0]?.localName==='p')r[0].prepend((i.num||'*')+') ');L.push(...r)}continue}
        const c=M.chars[i.cs]||{};let t=i.t;if(!tx&&LI.test(t))t=t.replace(/^(\s*\S+)\t/,'$1 ');t=t.replace(/\t/g,'\u2003');tx+=t;let x=document.createTextNode(t);
        for(const[k,g]of[['b','b'],['i','i'],['sup','sup']])if(c[k]&&!(k==='b'&&s.head)){const w=E(g);w.append(x);x=w}if(c.color==='#FFFFFF'){const w=E('span');w.style.color='#fff';w.append(x);x=w}e.append(x)}
      push();const f=out[0];
      if(f?.localName==='p'&&!s.head){const z=(M.chars[p.items.find(i=>i.t)?.cs]?.size||base),L=Math.min(4,(s.left||0)/z);
        if(LI.test(tx)&&!f.style.textAlign){f.classList.add('li');const K=((s.left||0)+Math.max(0,s.indent||0))/z;if(!cell&&K>2.6)f.style.marginLeft=Math.min(3,K-1.8).toFixed(1)+'em'}else if(!cell&&!f.style.textAlign){if(L>1.4)f.style.marginLeft=Math.min(2,L).toFixed(1)+'em';else if((s.indent||0)>z*.4)f.style.textIndent='1em'}
        if(z<base*.88&&!cell)f.classList.add('sm')}
      return out;
    }
    async function table(t,n){
      const w=E('div','tw'),b=E('table'),B=E('tbody'),R=Array.from({length:t.rows},()=>E('tr')),min=[];b.append(B);B.append(...R);w.append(b);
      for(const c of[...t.cells].sort((a,b)=>a.r-b.r||a.c-b.c)){const d=E('td');if(c.cs>1)d.colSpan=c.cs;if(c.rs>1)d.rowSpan=c.rs;const bg=M.fills[c.fill]?.bg;if(bg)d.style.background=bg;d.style.verticalAlign=c.va==='top'?'top':'middle';
        for(const p of c.ps)d.append(...await para(p,n,true));if(c.cs===1)min[c.c]=Math.max(min[c.c]||0,...[...d.querySelectorAll(':scope>p')].map(p=>wide(p.textContent)));d.c=c;R[c.r]?.append(d)}
      if(t.rows===1&&t.cols===1)w.classList.add('one');else for(const d of b.querySelectorAll('td'))if(d.c?.cs===1)d.style.minWidth=(Math.min(9,Math.max(2,min[d.c.c]||0))+1.3).toFixed(1)+'em';
      return w;
    }
    for(const s of M.sections)for(const p of s.paras){if(p.n===undefined)continue;const r=await para(p,p.n);if(p.foot){const L=notes.get(p.n)||(notes.set(p.n,[]),notes.get(p.n));L.push(...r)}else at(p.n).push(...r)}
    for(const[n,L]of notes)if(L.length){const d=E('div','notes');d.append(...L);at(n).push(d)}
    return H;
  }
  return{model,html,learn,mend,pairs,PUA};
})();
