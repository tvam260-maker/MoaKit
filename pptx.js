// PowerPoint(.pptx)를 읽어 슬라이드 모양(원본)과 읽기용 글을 만든다.
const Ppt=(()=>{
const kids=(e,n)=>e?[...e.children].filter(c=>c.localName===n):[],kid=(e,...p)=>p.reduce((x,n)=>x&&kids(x,n)[0],e),at=(e,a)=>e?.getAttribute(a)??null,all=(e,n)=>e?[...e.getElementsByTagNameNS('*',n)]:[];
const rid=(e,n='id')=>e&&[...e.attributes].find(a=>a.localName===n&&a.prefix)?.value,num=(e,a,d=0)=>{const v=at(e,a);return v===null?d:+v||0},yes=v=>v==='1'||v==='true',PX=9525;
const el=(n,c)=>{const e=document.createElement(n);if(c)e.className=c;return e},NS='http://www.w3.org/2000/svg',sv=(n,a)=>{const e=document.createElementNS(NS,n);for(const k in a)if(a[k]!==undefined&&a[k]!=='')e.setAttribute(k,a[k]);return e};
let uid=0;

async function parse(zip){
  const docs=new Map(),xml=n=>{if(!n)return null;if(!docs.has(n))docs.set(n,(async()=>{const f=zip.file(n);return f?new DOMParser().parseFromString(await f.async('string'),'application/xml').documentElement:null})());return docs.get(n)};
  const rels=async n=>{const m={},i=n.lastIndexOf('/'),r=await xml(n.slice(0,i)+'/_rels'+n.slice(i)+'.rels');for(const x of kids(r,'Relationship')){const t=at(x,'Target')||'',ext=at(x,'TargetMode')==='External';m[at(x,'Id')]={type:(at(x,'Type')||'').split('/').pop(),to:ext?t:t[0]==='/'?t.slice(1):new URL(t,'http://x/'+n).pathname.slice(1),ext}}return m};
  const of=(r,t)=>Object.values(r).find(x=>x.type===t)?.to;
  const part=async n=>n?{name:n,root:await xml(n),rels:await rels(n)}:null;
  const main=(await xml('_rels/.rels')&&kids(await xml('_rels/.rels'),'Relationship').find(r=>/officeDocument$/.test(at(r,'Type')))?.getAttribute('Target')?.replace(/^\//,''))||'ppt/presentation.xml';
  const pres=await part(main),sz=kid(pres.root,'sldSz'),d={w:num(sz,'cx',9144000)/PX,h:num(sz,'cy',6858000)/PX,pres,slides:[],hidden:0,urls:{},tstyles:await xml(of(pres.rels,'tableStyles')),
    media(n){return this.urls[n]??=(async()=>{const f=zip.file(n);if(!f)return'';const b=await f.async('uint8array'),t=b[0]===0x89?'image/png':b[0]===0xff&&b[1]===0xd8?'image/jpeg':b[0]===0x47&&b[1]===0x49?'image/gif':b[0]===0x42&&b[1]===0x4d?'image/bmp':b[0]===0x52&&b[8]===0x57?'image/webp':/\.svg$/i.test(n)?'image/svg+xml':'';return t?URL.createObjectURL(new Blob([b],{type:t})):''})()}};
  for(const s of kids(kid(pres.root,'sldIdLst'),'sldId')){
    const p=await part(pres.rels[rid(s)]?.to);if(!p?.root)continue;
    const layout=await part(of(p.rels,'slideLayout')),master=layout&&await part(of(layout.rels,'slideMaster')),theme=master&&await xml(of(master.rels,'theme')),notes=await xml(of(p.rels,'notesSlide'));
    const extra={};for(const r of Object.values(p.rels))if(r.type==='chart')extra[r.to]=await xml(r.to);
    const dia=Object.values(p.rels).filter(r=>r.type==='diagramDrawing').map(r=>r.to),drawings=[];for(const n of dia)drawings.push(await part(n));
    if(at(p.root,'show')==='0')d.hidden++;
    d.slides.push({p,layout,master,theme,notes,extra,drawings,n:d.slides.length+1});
  }
  if(!d.slides.length)throw Error('no slides');return d;
}

/* ---------- 색 ---------- */
const PRE={black:'000000',white:'FFFFFF',red:'FF0000',green:'008000',blue:'0000FF',yellow:'FFFF00',gray:'808080',orange:'FFA500'};
function ctxOf(d,s){
  const T={},sch=kid(s.theme,'themeElements','clrScheme');for(const c of sch?sch.children:[]){const x=c.firstElementChild;T[c.localName]=at(x,'lastClr')||at(x,'val')||'000000'}
  const map={},cm=kid(s.p.root,'clrMapOvr','overrideClrMapping')||kid(s.layout?.root,'clrMapOvr','overrideClrMapping')||kid(s.master?.root,'clrMap');for(const a of cm?.attributes||[])map[a.name]=a.value;
  const font=(k,e)=>{const f=kid(s.theme,'themeElements','fontScheme',k);return e==='ea'?at(kid(f,'ea'),'typeface')||[...kids(f,'font')].find(x=>at(x,'script')==='Hang')?.getAttribute('typeface')||'':at(kid(f,'latin'),'typeface')||''};
  return{d,s,T,map,font};
}
const lin=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4},gam=v=>255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055),mixW=(y,x)=>gam(lin(y)*x+1-x);
function color(e,C,ph){ // e: solidFill 등 색을 감싼 요소
  const c=e&&[...e.children].find(x=>/Clr$/.test(x.localName));if(!c)return null;
  let v=at(c,'val')||'',h;
  if(c.localName==='srgbClr')h=v;else if(c.localName==='sysClr')h=at(c,'lastClr')||'000000';else if(c.localName==='prstClr')h=PRE[v]||'808080';
  else if(c.localName==='schemeClr'){if(v==='phClr')h=ph?.hex||'000000';else h=C.T[C.map[v]||{bg1:'lt1',tx1:'dk1',bg2:'lt2',tx2:'dk2'}[v]||v]||'000000'}
  else if(c.localName==='scrgbClr')h=['r','g','b'].map(k=>Math.round(num(c,k)/1e5*255).toString(16).padStart(2,'0')).join('');else h='000000';
  let [r,g,b]=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)||0),a=1;
  for(const m of c.children){const k=m.localName,x=num(m,'val')/1e5;
    if(k==='alpha')a=x;else if(k==='shade')[r,g,b]=[r,g,b].map(y=>gam(lin(y)*x));else if(k==='tint')[r,g,b]=[r,g,b].map(y=>mixW(y,x));
    else if(k==='lumMod'||k==='lumOff'){let [H,S,L]=hsl(r,g,b);L=Math.max(0,Math.min(1,k==='lumMod'?L*x:L+x));[r,g,b]=rgb(H,S,L)}}
  const hex=[r,g,b].map(y=>Math.max(0,Math.min(255,Math.round(y))).toString(16).padStart(2,'0')).join('');
  return{hex,a,css:a<1?`rgba(${parseInt(hex.slice(0,2),16)},${parseInt(hex.slice(2,4),16)},${parseInt(hex.slice(4),16)},${a})`:'#'+hex};
}
function hsl(r,g,b){r/=255;g/=255;b/=255;const M=Math.max(r,g,b),m=Math.min(r,g,b),l=(M+m)/2,d=M-m;if(!d)return[0,0,l];const s=d/(1-Math.abs(2*l-1));return[(M===r?((g-b)/d+6)%6:M===g?(b-r)/d+2:(r-g)/d+4)*60,s,l]}
function rgb(h,s,l){const f=n=>{const k=(n+h/30)%12;return 255*(l-s*Math.min(l,1-l)*Math.max(-1,Math.min(k-3,9-k,1)))};return[f(0),f(8),f(4)]}
const FILL=['noFill','solidFill','gradFill','blipFill','pattFill','grpFill'],fillOf=e=>e&&[...e.children].find(c=>FILL.includes(c.localName));
function grad(f,C,ph){const g=kids(kid(f,'gsLst'),'gs').map(x=>[num(x,'pos')/1000,color(x,C,ph)?.css||'#000']).sort((a,b)=>a[0]-b[0]);return{stops:g,ang:num(kid(f,'lin'),'ang')/60000,rad:!!kid(f,'path')}}
const cssGrad=g=>(g.rad?'radial-gradient(circle,':`linear-gradient(${g.ang+90}deg,`)+g.stops.map(([p,c])=>`${c} ${p}%`).join(',')+')';

/* ---------- 도형 ---------- */
function shape(name,w,h,adj){
  const m=Math.min(w,h),A=(k,d)=>(adj[k]??d)/1e5,P=p=>'M'+p.map(q=>q.map(x=>+x.toFixed(2)).join(' ')).join('L')+'Z',L=p=>P(p).slice(0,-1);
  const star=(n,i)=>P(Array.from({length:n*2},(_,k)=>{const r=k%2?i:1,t=-Math.PI/2+k*Math.PI/n;return[w/2+w/2*r*Math.cos(t),h/2+h/2*r*Math.sin(t)]})),arrow=(L0,W0,hd,th)=>{const a=Math.min(hd*W0,L0),t=W0*(1-th)/2;return[[0,t],[L0-a,t],[L0-a,0],[L0,W0/2],[L0-a,W0],[L0-a,W0-t],[0,W0-t]]};
  const rr=(r,c=[1,1,1,1])=>`M${c[0]*r} 0H${w-c[1]*r}`+(c[1]?`Q${w} 0 ${w} ${r}`:'')+`V${h-c[2]*r}`+(c[2]?`Q${w} ${h} ${w-r} ${h}`:'')+`H${c[3]*r}`+(c[3]?`Q0 ${h} 0 ${h-r}`:'')+`V${c[0]*r}`+(c[0]?`Q0 0 ${r} 0`:'')+'Z';
  switch(name){
    case'ellipse':case'flowChartConnector':return`M0 ${h/2}A${w/2} ${h/2} 0 1 1 ${w} ${h/2}A${w/2} ${h/2} 0 1 1 0 ${h/2}Z`;
    case'roundRect':case'flowChartAlternateProcess':return rr(m*Math.min(.5,A('adj',16667)));case'flowChartTerminator':return rr(m/2);
    case'round2SameRect':return rr(m*A('adj1',16667),[1,1,0,0]);case'round1Rect':return rr(m*A('adj',16667),[0,1,0,0]);
    case'triangle':{const x=w*A('adj',50000);return P([[x,0],[w,h],[0,h]])}case'rtTriangle':return P([[0,0],[w,h],[0,h]]);
    case'diamond':case'flowChartDecision':return P([[w/2,0],[w,h/2],[w/2,h],[0,h/2]]);
    case'parallelogram':case'flowChartInputOutput':{const x=m*A('adj',25000);return P([[x,0],[w,0],[w-x,h],[0,h]])}case'trapezoid':{const x=m*A('adj',25000);return P([[x,0],[w-x,0],[w,h],[0,h]])}
    case'hexagon':{const x=m*A('adj',25000);return P([[x,0],[w-x,0],[w,h/2],[w-x,h],[x,h],[0,h/2]])}case'octagon':{const x=m*A('adj',29289);return P([[x,0],[w-x,0],[w,x],[w,h-x],[w-x,h],[x,h],[0,h-x],[0,x]])}
    case'pentagon':return star(5,.809);case'star5':return star(5,.382);case'star4':return star(4,.25);case'star6':return star(6,.577);case'star8':return star(8,.75);
    case'homePlate':{const x=m*A('adj',50000);return P([[0,0],[w-x,0],[w,h/2],[w-x,h],[0,h]])}case'chevron':{const x=m*A('adj',50000);return P([[0,0],[w-x,0],[w,h/2],[w-x,h],[0,h],[x,h/2]])}
    case'rightArrow':return P(arrow(w,h,A('adj2',50000)*m/h,A('adj1',50000)));case'leftArrow':return P(arrow(w,h,A('adj2',50000)*m/h,A('adj1',50000)).map(([x,y])=>[w-x,y]));
    case'downArrow':return P(arrow(h,w,A('adj2',50000)*m/w,A('adj1',50000)).map(([x,y])=>[y,x]));case'upArrow':return P(arrow(h,w,A('adj2',50000)*m/w,A('adj1',50000)).map(([x,y])=>[y,h-x]));
    case'leftRightArrow':{const a=Math.min(w/2,m*A('adj2',50000)),t=h*(1-A('adj1',50000))/2;return P([[0,h/2],[a,0],[a,t],[w-a,t],[w-a,0],[w,h/2],[w-a,h],[w-a,h-t],[a,h-t],[a,h]])}
    case'plus':case'mathPlus':{const x=m*A('adj',25000);return P([[x,0],[w-x,0],[w-x,x],[w,x],[w,h-x],[w-x,h-x],[w-x,h],[x,h],[x,h-x],[0,h-x],[0,x],[x,x]])}
    case'line':case'straightConnector1':return L([[0,0],[w,h]]);case'bentConnector2':return L([[0,0],[w,0],[w,h]]);
    case'bentConnector3':{const x=w*A('adj1',50000);return L([[0,0],[x,0],[x,h],[w,h]])}case'curvedConnector3':return`M0 0C${w/2} 0 ${w/2} ${h} ${w} ${h}`;
    case'wedgeRectCallout':case'wedgeRoundRectCallout':{const x=w/2+w*A('adj1',-20833),y=h/2+h*A('adj2',62500);return y>h?P([[0,0],[w,0],[w,h],[w*(x<w/2?.42:.83),h],[x,y],[w*(x<w/2?.17:.58),h],[0,h]]):y<0?P([[0,0],[w*(x<w/2?.17:.58),0],[x,y],[w*(x<w/2?.42:.83),0],[w,0],[w,h],[0,h]]):x>w?P([[0,0],[w,0],[w,h*.4],[x,y],[w,h*.6],[w,h],[0,h]]):P([[0,0],[w,0],[w,h],[0,h],[0,h*.6],[x,y],[0,h*.4]])}
    case'leftBracket':return`M${w} 0H0V${h}H${w}`;case'rightBracket':return`M0 0H${w}V${h}H0`;
    default:return`M0 0H${w}V${h}H0Z`}
}
function custom(g,w,h){
  let out='';for(const p of kids(kid(g,'pathLst'),'path')){
    const sx=w/(num(p,'w')||w*PX)*1,sy=h/(num(p,'h')||h*PX)*1;let cx=0,cy=0,bad=false;const pt=e=>kids(e,'pt').map(q=>{const x=+at(q,'x'),y=+at(q,'y');if(isNaN(x)||isNaN(y))bad=true;cx=x;cy=y;return`${(x*sx).toFixed(2)} ${(y*sy).toFixed(2)}`}).join(' ');
    for(const c of p.children){const k=c.localName;if(k==='moveTo')out+='M'+pt(c);else if(k==='lnTo')out+='L'+pt(c);else if(k==='cubicBezTo')out+='C'+pt(c);else if(k==='quadBezTo')out+='Q'+pt(c);else if(k==='close')out+='Z';
      else if(k==='arcTo'){const a=+at(c,'wR'),b=+at(c,'hR'),s=+at(c,'stAng')/6e4*Math.PI/180,q=+at(c,'swAng')/6e4*Math.PI/180;if([a,b,s,q].some(isNaN)){bad=true;break}const n=Math.max(1,Math.ceil(Math.abs(q)/1.6)),ox=cx-a*Math.cos(s),oy=cy-b*Math.sin(s);for(let i=1;i<=n;i++){const t=s+q*i/n;cx=ox+a*Math.cos(t);cy=oy+b*Math.sin(t);out+=`A${a*sx} ${b*sy} 0 0 ${q>0?1:0} ${(cx*sx).toFixed(2)} ${(cy*sy).toFixed(2)}`}}}
    if(bad)return null;
  }
  return out||null;
}

/* ---------- 글 ---------- */
const WING={l:'●',n:'■','§':'▪','Ø':'➢','ü':'✓',q:'❑',v:'❖','à':'→',u:'◆',o:'○'},ROM=n=>{let r='';for(const [v,s] of [[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']])while(n>=v){r+=s;n-=v}return r};
function auto(t,n){const k=/^(circleNum)/.test(t)?n<=20?String.fromCodePoint(0x245f+n):n:/^alpha/.test(t)?String.fromCharCode((/^alphaUc/.test(t)?65:97)+(n-1)%26):/^roman/.test(t)?/^romanUc/.test(t)?ROM(n).toUpperCase():ROM(n):n;return/^circle/.test(t)?k:/ParenBoth$/.test(t)?`(${k})`:/ParenR$/.test(t)?k+')':/Plain$/.test(t)?k:k+'.'}
function run(o,r,C,ph){ // 글자 속성을 덮어쓴다
  if(!r)return o;for(const k of['sz','b','i','u','strike','baseline','cap'])if(at(r,k)!==null)o[k]=at(r,k);
  const f=fillOf(r);if(f?.localName==='solidFill')o.color=color(f,C,ph)?.css;else if(f?.localName==='gradFill')o.color=grad(f,C,ph).stops[0]?.[1];
  const l=at(kid(r,'latin'),'typeface'),e=at(kid(r,'ea'),'typeface'),F=x=>x&&/^\+m[jn]-/.test(x)?C.font(x[2]==='j'?'majorFont':'minorFont',x.slice(4)==='ea'?'ea':'lt'):x;if(l)o.latin=F(l);if(e)o.ea=F(e);
  return o;
}
function text(tx,C,o){ // o: chain 상속 목록, read, tag, base 기본 글자 속성
  const out=document.createDocumentFragment(),count=[],scale=o.read?1:o.scale||1;
  for(const p of kids(tx,'p')){
    const pr=kid(p,'pPr'),lv=num(pr,'lvl'),a={},rp={...o.base},bu={},src=[...o.chain.map(c=>c.over?c:kid(c,`lvl${lv+1}pPr`)||null),pr];
    for(const x of src){if(!x)continue;if(x.over){Object.assign(rp,x.over);continue}for(const k of['algn','marL','indent','marR'])if(at(x,k)!==null)a[k]=at(x,k);
      for(const k of['lnSpc','spcBef','spcAft']){const y=kid(x,k)?.firstElementChild;if(y)a[k]=[y.localName,num(y,'val')]}
      for(const y of x.children){if(/^bu(None|Char|AutoNum|Blip)$/.test(y.localName))bu.t=y;else if(y.localName==='buFont')bu.f=at(y,'typeface');else if(y.localName==='buClr')bu.c=color(y,C)?.css}
      if(x!==pr)run(rp,kid(x,'defRPr'),C)}
    const q=el(o.tag||'p'),y=q.style;let any=false,first=null,max=0;
    for(const r of p.children){
      const k=r.localName;if(k==='br'){q.append(el('br'));any=true;continue}
      let t='';if(k==='r')t=kid(r,'t')?.textContent||'';else if(k==='fld')t=/^slidenum/.test(at(r,'type'))?String(C.s.n):kid(r,'t')?.textContent||'';else if(k==='AlternateContent'||k==='m'||k==='oMath'||k==='oMathPara')t=all(kid(r,'Choice')||r,'t').map(x=>x.textContent).join('');else continue;
      if(!t)continue;const R=kid(r,'rPr'),z=run({...rp},R,C),link=kid(R,'hlinkClick'),to=link&&C.s.p.rels[rid(link)],e=el(to?.ext&&/^(https?|mailto):/i.test(to.to)?'a':'span'),s=e.style;
      if(e.localName==='a'){e.href=to.to;e.target='_blank';e.rel='noopener'}
      const pt=(+z.sz||1800)/100*scale;first??={...z,pt};max=Math.max(max,pt);e.textContent=z.cap==='all'?t.toUpperCase():t;
      if(yes(z.b))s.fontWeight=700;if(yes(z.i))s.fontStyle='italic';const d=[(z.u&&z.u!=='none'||e.localName==='a')&&'underline',z.strike&&z.strike!=='noStrike'&&'line-through'].filter(Boolean).join(' ');if(d)s.textDecoration=d;
      if(+z.baseline){s.verticalAlign=+z.baseline>0?'super':'sub';if(!o.read)s.fontSize=pt*.66+'pt'}else if(!o.read)s.fontSize=pt.toFixed(2)+'pt';
      if(!o.read){s.color=(e.localName==='a'?'#'+(C.T.hlink||'0563C1'):z.color)||'#000';const f=[z.latin,z.ea].filter(x=>x&&!/^\+/.test(x));if(f.length)s.fontFamily=f.map(x=>JSON.stringify(x)).join(',')+',var(--sans)'}
      q.append(e);any=true;
    }
    const pt=first?.pt||(+(run({...rp},kid(p,'endParaRPr'),C).sz)||1800)/100*scale;
    if(!any){if(o.read)continue;q.append(el('br'));y.fontSize=pt+'pt'}
    const B=bu.t?.localName;let mark='';
    if(any&&B==='buChar'){const c=at(bu.t,'char')||'•';mark=/wingdings/i.test(bu.f||'')?WING[c]||'•':/[\ue000-\uf8ff]/.test(c)?'•':c}
    if(any&&B==='buAutoNum'){const s=num(bu.t,'startAt',1),t=at(bu.t,'type');count.length=lv+1;count[lv]=count[lv]?.[0]===t?[t,count[lv][1]+1]:[t,s];mark=String(auto(t,count[lv][1]))}else if(any)count.length=Math.min(count.length,lv);
    const L=+(a.marL||0)/PX,I=+(a.indent||0)/PX;
    if(mark){q.dataset.b=mark;if(!o.read){y.setProperty('--bw',Math.max(I<0?-I:0,0)+'px');y.setProperty('--bs',(first?.pt||pt)+'pt');y.setProperty('--bc',bu.c||first?.color||'#000')}}
    if(o.read){if(mark||lv)y.marginLeft=(lv+(mark?1:0))*1.1+'em';out.append(q);continue}
    y.fontSize=max?max+'pt':y.fontSize;y.textAlign={ctr:'center',r:'right',just:'justify',dist:'justify'}[a.algn]||'left';if(L)y.marginLeft=L+'px';if(I&&(I>0||mark))y.textIndent=I+'px';else if(I<0&&!mark)y.textIndent=I+'px';
    const ls=a.lnSpc;y.lineHeight=ls?ls[0]==='spcPts'?ls[1]/100*scale+'pt':(1.2*ls[1]/1e5*(1-(o.reduce||0))).toFixed(3):(1.2*(1-(o.reduce||0))).toFixed(3);
    const sp=x=>x[0]==='spcPts'?x[1]/100*scale:x[1]/1e5*pt*1.2;if(a.spcBef&&out.childNodes.length)y.marginTop=sp(a.spcBef)+'pt';if(a.spcAft)y.marginBottom=sp(a.spcAft)+'pt';
    out.append(q);
  }
  return out;
}

/* ---------- 개체 틀 상속 ---------- */
const phOf=sp=>kid([...sp.children].find(c=>/^nv.*Pr$/.test(c.localName)),'nvPr','ph'),tree=p=>kid(p?.root,'cSld','spTree');
const base=t=>({ctrTitle:'title',subTitle:'body',obj:'body',null:'body',undefined:'body'}[t]||t);
function heirs(sp,C){
  const ph=phOf(sp);if(!ph)return{ph:null,list:[],style:'otherStyle'};
  const t=at(ph,'type'),ix=at(ph,'idx'),L=tree(C.s.layout),M=tree(C.s.master),cand=(T,f)=>[...(T?.children||[])].find(x=>{const p=phOf(x);return p&&f(at(p,'type'),at(p,'idx'))});
  const l=(ix!==null&&cand(L,(a,b)=>b===ix))||cand(L,a=>a===t&&t!==null)||cand(L,a=>base(a)===base(t)),lt=l?at(phOf(l),'type'):t,m=cand(M,a=>base(a)===base(t??lt));
  const b=base(t??lt);return{ph:t??lt??'body',list:[m,l].filter(Boolean),style:b==='title'?'titleStyle':['dt','ftr','sldNum'].includes(b)?'otherStyle':'bodyStyle'};
}

/* ---------- 원본 모양 ---------- */
function place(e,x,o){const s=e.style;s.left=o.x+'px';s.top=o.y+'px';s.width=o.w+'px';s.height=o.h+'px';if(o.rot)s.transform=`rotate(${o.rot}deg)`}
const box=(x,G)=>{const o=kid(x,'off'),e=kid(x,'ext');return{x:(num(o,'x')/PX-G.cx)*G.sx,y:(num(o,'y')/PX-G.cy)*G.sy,w:num(e,'cx')/PX*G.sx,h:num(e,'cy')/PX*G.sy,rot:num(x,'rot')/6e4,fh:yes(at(x,'flipH')),fv:yes(at(x,'flipV'))}};
function line(ln,C,ph,ref){
  const f=fillOf(ln);if(f?.localName==='noFill'||!f&&!ref)return null;const c=f?(f.localName==='gradFill'?{css:grad(f,C,ph).stops[0]?.[1]}:color(f,C,ph)):ref;if(!c)return null;const d=at(kid(ln,'prstDash'),'val'),w=num(ln,'w',ref?.w||9525)/PX;
  return{c:c.css,w:Math.max(.75,w),dash:!d||d==='solid'?'':/dot|sysDot/i.test(d)&&!/dash/i.test(d)?`${w} ${w*1.5}`:`${w*4} ${w*3}`,head:kid(ln,'headEnd'),tail:kid(ln,'tailEnd')};
}
function geometry(e,sp,pr,o,C,style){
  const inh=k=>[pr,...(style.list||[]).slice().reverse().map(x=>kid(x,'spPr'))].find(x=>k(x)),g=kid(pr,'prstGeom')||kid(pr,'custGeom')||kid(inh(x=>kid(x,'prstGeom')),'prstGeom'),S=kid(sp,'style'),fr=kid(S,'fillRef'),lr=kid(S,'lnRef');
  let f=fillOf(inh(fillOf)),fill='none';const ph=color(fr,C);if(f?.localName==='grpFill')f=C.grp||null;
  if(!f&&num(fr,'idx')>0)fill=ph?.css||'none';
  const tid='g'+(++uid),svg=sv('svg',{width:o.w||1,height:o.h||1}),defs=sv('defs',{});
  if(f?.localName==='solidFill')fill=color(f,C,ph)?.css||'none';
  else if(f?.localName==='pattFill')fill=color(kid(f,'fgClr'),C)?.css||'#ccc';
  else if(f?.localName==='gradFill'){const q=grad(f,C,ph),a=q.ang*Math.PI/180,G=q.rad?sv('radialGradient',{id:tid}):sv('linearGradient',{id:tid,x1:.5-Math.cos(a)/2,y1:.5-Math.sin(a)/2,x2:.5+Math.cos(a)/2,y2:.5+Math.sin(a)/2});for(const [p,c] of q.stops)G.append(sv('stop',{offset:p+'%','stop-color':c}));defs.append(G);fill=`url(#${tid})`}
  const nm=at(g,'prst')||'rect',adj={};for(const x of kids(kid(g,'avLst'),'gd')){const v=/val (-?\d+)/.exec(at(x,'fmla')||'');if(v)adj[at(x,'name')]=+v[1]}
  const open=/onnector|^line$|Bracket/.test(nm),d=(g?.localName==='custGeom'&&custom(g,o.w,o.h))||shape(nm,o.w,o.h,adj);
  const lc=num(lr,'idx')>0&&color(lr,C),ln=line(kid(inh(x=>kid(x,'ln')),'ln'),C,ph,lc?{...lc,w:9525}:null);
  if(f?.localName==='blipFill'){const i=picture(f,C);i.style.cssText+=';position:absolute;inset:0;width:100%;height:100%';if(nm==='ellipse')i.style.borderRadius='50%';e.append(i)}
  if(fill==='none'&&!ln)return;
  const path=sv('path',{d,fill:open?'none':fill,stroke:ln?.c,'stroke-width':ln?.w,'stroke-dasharray':ln?.dash});
  for(const [k,v] of [['head','marker-start'],['tail','marker-end']])if(ln?.[k]&&!['none',null].includes(at(ln[k],'type'))){const id=tid+k,M=sv('marker',{id,viewBox:'0 0 10 10',refX:k==='tail'?9:1,refY:5,markerWidth:4.5,markerHeight:4.5,orient:'auto'});M.append(sv('path',{d:k==='tail'?'M0 0L10 5L0 10Z':'M10 0L0 5L10 10Z',fill:ln.c}));defs.append(M);path.setAttribute(v,`url(#${id})`)}
  if(o.fh||o.fv)svg.style.transform=`scale(${o.fh?-1:1},${o.fv?-1:1})`;
  if(defs.childNodes.length)svg.append(defs);svg.append(path);e.append(svg);
}
function picture(bf,C,rels){
  const blip=kid(bf,'blip'),to=(rels||C.rels)[rid(blip,'embed')]?.to,r=kid(bf,'srcRect'),w=el('div','pc'),i=el('img');i.alt='그림';w.append(i);
  const c=['l','t','r','b'].map(k=>num(r,k)/1e5);if(c.some(x=>x)){const W=1-c[0]-c[2],H=1-c[1]-c[3];i.style.cssText=`position:absolute;width:${100/W}%;height:${100/H}%;left:${-c[0]/W*100}%;top:${-c[1]/H*100}%`}
  C.jobs.push((async()=>{const u=to&&await C.d.media(to);if(u){i.src=u;await i.decode?.().catch(()=>{})}else{const m=el('span','miss');m.textContent='[표시할 수 없는 그림]';i.replaceWith(m)}})());return w;
}
function chainOf(sp,h,C,fc){const m=C.s.master?.root;return[kid(C.d.pres.root,'defaultTextStyle'),kid(m,'txStyles',h.style),fc&&{over:{color:fc.css}},...h.list.map(x=>kid(x,'txBody','lstStyle')),kid(sp,'txBody','lstStyle')].filter(Boolean)}
const live=t=>[...t.children].flatMap(x=>{if(x.localName!=='AlternateContent')return[x];const c=kid(x,'Choice'),f=kid(x,'Fallback');return[...((f&&f.children.length?f:c)?.children||[])]});
function draw(sp,C,G,to,own){
  const k=sp.localName,e=el('div','s');
  if(k==='grpSp'){
    const x=kid(sp,'grpSpPr','xfrm'),o=box(x,G),co=kid(x,'chOff'),ce=kid(x,'chExt'),kx=num(kid(x,'ext'),'cx')/(num(ce,'cx')||1)||1,ky=num(kid(x,'ext'),'cy')/(num(ce,'cy')||1)||1,g=C.grp;if(!x)Object.assign(o,{x:0,y:0,w:C.d.w,h:C.d.h});
    C.grp=fillOf(kid(sp,'grpSpPr'))||g;place(e,x,o);if(o.fh||o.fv)e.style.transform+=` scale(${o.fh?-1:1},${o.fv?-1:1})`;
    for(const c of live(sp))draw(c,C,{cx:num(co,'x')/PX,cy:num(co,'y')/PX,sx:G.sx*(x?kx:1),sy:G.sy*(x?ky:1)},e,own);C.grp=g;to.append(e);return;
  }
  if(k==='graphicFrame'){
    const o=box(kid(sp,'xfrm'),G),gd=kid(sp,'graphic','graphicData');place(e,null,o);const t=kid(gd,'tbl'),ch=kid(gd,'chart');
    if(t){e.append(table(t,C,own));e.style.height='auto'}
    else if(ch){const c=chart(C.s.extra[C.rels[rid(ch)]?.to]);if(c)e.append(chartSvg(c,o.w,o.h,C))}
    else if(/diagram/.test(at(gd,'uri')||'')){const q=C.s.drawings[C.dia++];if(q){const r=C.rels;C.rels=q.rels;for(const x of live(kid(q.root,'spTree')))draw(x,C,{cx:0,cy:0,sx:1,sy:1},e,own);C.rels=r}}
    else{const f=all(gd,'pic')[0];if(f)e.append(picture(kid(f,'blipFill'),C))}
    to.append(e);return;
  }
  if(!['sp','cxnSp','pic'].includes(k))return;
  const h=heirs(sp,C),pr=kid(sp,'spPr'),x=kid(pr,'xfrm')||h.list.slice().reverse().map(y=>kid(y,'spPr','xfrm')).find(Boolean);if(!x)return;
  const o=box(x,G);place(e,x,o);
  if(k==='pic'){const i=picture(kid(sp,'blipFill'),C);if(at(kid(pr,'prstGeom'),'prst')==='ellipse')i.style.borderRadius='50%';if(o.fh||o.fv)i.style.transform=`scale(${o.fh?-1:1},${o.fv?-1:1})`;e.append(i);const l=line(kid(pr,'ln'),C);if(l)i.style.outline=`${l.w}px solid ${l.c}`;to.append(e);return}
  geometry(e,sp,pr,o,C,h);
  const tx=kid(sp,'txBody');
  if(tx){
    const bp=[...h.list.map(y=>kid(y,'txBody','bodyPr')),kid(tx,'bodyPr')],B=(a,d)=>bp.reduce((v,b)=>at(b,a)??v,d),fit=bp.map(b=>kid(b,'normAutofit')||kid(b,'spAutoFit')||kid(b,'noAutofit')).filter(Boolean).at(-1),t=el('div','tx'),y=t.style,fc=color(kid(sp,'style','fontRef'),C),vert=B('vert','horz');
    const nm=at(kid(pr,'prstGeom'),'prst'),m=Math.min(o.w,o.h),R=({ellipse:[.146,.146,.146,.146],triangle:[.5,.25,0,.25],rtTriangle:[.5,.42,.08,.08],diamond:[.25,.25,.25,.25],flowChartDecision:[.25,.25,.25,.25],hexagon:[.12,.12,.12,.12],parallelogram:[.08,.1,.08,.1],trapezoid:[.2,.12,0,.12],star5:[.38,.31,.24,.31]})[nm]||[0,0,0,0],cv=nm==='chevron'?m*.5:0,hp=nm==='homePlate'?m*.25:0;
    y.padding=[B('tIns',45720)/PX+R[0]*o.h,B('rIns',91440)/PX+R[1]*o.w+cv+hp,B('bIns',45720)/PX+R[2]*o.h,B('lIns',91440)/PX+R[3]*o.w+cv].map(v=>v+'px').join(' ');y.justifyContent={ctr:'center',b:'flex-end'}[B('anchor','t')]||'flex-start';if(B('wrap','square')==='none'){y.whiteSpace='pre';y.alignItems='center'}
    if(/^(eaVert|vert|wordArtVert)$/.test(vert))y.writingMode='vertical-rl';else if(vert==='vert270'){y.writingMode='vertical-rl';y.transform='rotate(180deg)'}
    if(o.fv)y.transform='rotate(180deg)';if(+B('numCol',1)>1){y.display='block';y.columnCount=B('numCol',1)}
    t.append(text(tx,C,{chain:chainOf(sp,h,C,fc),base:{color:'#'+(C.T[C.map.tx1||'dk1']||'000000')},scale:fit?.localName==='normAutofit'?num(fit,'fontScale',1e5)/1e5:1,reduce:fit?.localName==='normAutofit'?num(fit,'lnSpcReduction')/1e5:0,tag:own?'p':'div'}));
    if(own||!h.ph)e.append(t);
  }
  to.append(e);
}
/* ---------- 표 ---------- */
function table(t,C,own,read){
  const T=el('table'),g=kids(kid(t,'tblGrid'),'gridCol').map(c=>num(c,'w')/PX),pr=kid(t,'tblPr'),id=kid(pr,'tableStyleId')?.textContent||'',st=kids(C.d.tstyles,'tblStyle').find(s=>at(s,'styleId')===id),fr=yes(at(pr,'firstRow')),bd=yes(at(pr,'bandRow')),fc=yes(at(pr,'firstCol')),ac={hex:C.T.accent1||'4472C4'},mix=(p)=>'#'+[0,2,4].map(i=>Math.round(mixW(parseInt(ac.hex.slice(i,i+2),16),p)).toString(16).padStart(2,'0')).join('');
  const rows=kids(t,'tr'),known=/^\{5C22544A/i.test(id);
  if(!read){T.style.width=g.reduce((a,b)=>a+b,0)+'px';const cg=el('colgroup');for(const w of g){const c=el('col');c.style.width=w+'px';cg.append(c)}T.append(cg)}
  rows.forEach((r,i)=>{const tr=el('tr');if(!read)tr.style.height=num(r,'h')/PX+'px';
    kids(r,'tc').forEach((c,j)=>{
      if(yes(at(c,'hMerge'))||yes(at(c,'vMerge')))return;const d=el('td'),q=kid(c,'tcPr'),s=d.style,cs=num(c,'gridSpan',1),rs=num(c,'rowSpan',1);if(cs>1)d.colSpan=cs;if(rs>1)d.rowSpan=rs;
      const part=[fr&&i===0&&'firstRow',fc&&j===0&&'firstCol',bd&&(i-(fr?1:0))%2===0&&'band1H','wholeTbl'].filter(Boolean),base={color:'#'+(C.T[C.map.tx1||'dk1']||'000000')};
      if(!read){let f=fillOf(q),bg='';
        for(const p of part){const S=kid(st,p),z=kid(S,'tcStyle','fill','solidFill'),x=kid(S,'tcTxStyle');if(z&&!bg)bg=color(z,C)?.css}
        for(const p of part.slice().reverse()){const x=kid(st,p,'tcTxStyle');if(x){const v=color(x,C);if(v)base.color=v.css;if(at(x,'b')==='on')base.b='1'}}
        if(!st&&known){bg=part[0]==='firstRow'?'#'+ac.hex:part.includes('band1H')?mix(.4):mix(.2);s.border='1px solid #fff';if(part[0]==='firstRow'){base.color='#fff';base.b='1'}}
        else if(st)s.border=known?'1px solid #fff':'';
        if(f?.localName==='solidFill')bg=color(f,C)?.css;else if(f?.localName==='gradFill')bg=cssGrad(grad(f,C));else if(f?.localName==='noFill')bg='';if(bg)s.background=bg;
        for(const [a,b] of [['lnL','Left'],['lnR','Right'],['lnT','Top'],['lnB','Bottom']]){const x=kid(q,a);if(!x)continue;const l=line(x,C);s['border'+b]=l?`${Math.max(1,l.w)}px ${l.dash?'dashed':'solid'} ${l.c}`:fillOf(x)?'none':s['border'+b]}
        s.padding=[at(q,'marT')??45720,at(q,'marR')??91440,at(q,'marB')??45720,at(q,'marL')??91440].map(v=>v/PX+'px').join(' ');s.verticalAlign={ctr:'middle',b:'bottom'}[at(q,'anchor')]||'top';
      }
      d.append(text(kid(c,'txBody'),C,{chain:[kid(C.d.pres.root,'defaultTextStyle'),{over:base}].filter(Boolean),base,read,tag:own?'p':'div'}));tr.append(d)});T.append(tr)});
  return T;
}
/* ---------- 차트: 파일에 저장된 값으로 간단히 그린다 ---------- */
function chart(x){
  const pa=kid(x,'chart','plotArea');if(!pa)return null;const val=e=>{const c=all(e,'numCache')[0]||all(e,'strCache')[0]||all(e,'numLit')[0]||all(e,'multiLvlStrCache')[0],o=[];for(const p of all(c,'pt'))o[num(p,'idx')]=kid(p,'v')?.textContent;return Array.from(o,v=>v??'')};
  const plots=[...pa.children].filter(c=>/Chart$/.test(c.localName)),ser=[];let cats=[];
  for(const p of plots)for(const s of kids(p,'ser')){const c=val(kid(s,'cat')||kid(s,'xVal'));if(c.length>cats.length)cats=c;ser.push({type:p.localName.replace('3D',''),name:all(kid(s,'tx'),'v')[0]?.textContent||`계열 ${ser.length+1}`,v:val(kid(s,'val')||kid(s,'yVal')),fill:kid(s,'spPr'),pt:kids(s,'dPt'),pct:/%/.test(all(kid(s,'val'),'formatCode')[0]?.textContent||'')})}
  return ser.length?{type:ser[0].type,dir:at(kid(plots[0],'barDir'),'val')||'col',group:at(kid(plots[0],'grouping'),'val')||'',title:all(kid(x,'chart','title'),'t').map(t=>t.textContent).join(''),cats,ser}:null;
}
const show=(v,p)=>v===''?'':p?+(v*100).toFixed(1)+'%':(+v===+v?(+(+v).toFixed(2)).toLocaleString():v);
function chartSvg(c,w,h,C){
  const g=sv('svg',{width:w,height:h,class:'ch'}),col=i=>'#'+(C.T['accent'+(i%6+1)]||'4472C4'),fs=Math.max(12,Math.min(20,h/16)),T=(x,y,t,a='middle',s=fs,m)=>{const e=sv('text',{x,y,'text-anchor':a,'font-size':s});e.textContent=m&&String(t).length>m?String(t).slice(0,m-1)+'…':t;g.append(e)};
  const sc=(s,i)=>{const f=fillOf(s.fill),l=fillOf(kid(s.fill,'ln'));return color(f?.localName==='solidFill'?f:l,C)?.css||col(i)},pie=/pie|doughnut/i.test(c.type);let top=8;if(c.title){T(w/2,fs*1.6,c.title,'middle',fs*1.2);top=fs*2.4}
  const L=pie?c.cats:c.ser.map(s=>s.name),lh=fs*1.5,bot=h-lh-6;let x=Math.max(8,(w-L.reduce((a,t)=>a+Math.min(14,String(t).length)*fs*.8+fs*2,0))/2);
  L.forEach((t,i)=>{const pc=pie&&c.ser[0].pt.find(p=>num(kid(p,'idx'),'val')===i);if(x>w-20)return;g.append(sv('rect',{x,y:h-lh+2,width:fs*.8,height:fs*.8,fill:pie?color(fillOf(kid(pc,'spPr')),C)?.css||col(i):sc(c.ser[i],i)}));T(x+fs,h-lh+2+fs*.75,t,'start',fs*.9,14);x+=Math.min(14,String(t).length)*fs*.8+fs*2});
  if(pie){const v=c.ser[0].v.map(Number),S=v.reduce((a,b)=>a+(b||0),0)||1,R=Math.min(w,bot-top)/2-6,cx=w/2,cy=(top+bot)/2;let a=-Math.PI/2;v.forEach((n,i)=>{const b=a+n/S*2*Math.PI*.99999,p=t=>`${cx+R*Math.cos(t)} ${cy+R*Math.sin(t)}`,pc=c.ser[0].pt.find(p=>num(kid(p,'idx'),'val')===i);g.append(sv('path',{d:`M${cx} ${cy}L${p(a)}A${R} ${R} 0 ${b-a>Math.PI?1:0} 1 ${p(b)}Z`,fill:color(fillOf(kid(pc,'spPr')),C)?.css||col(i),stroke:'#fff'}));const m=(a+b)/2;if(n/S>.04)T(cx+R*.65*Math.cos(m),cy+R*.65*Math.sin(m)+fs*.35,Math.round(n/S*100)+'%');a=b});return g}
  const n=Math.max(c.cats.length,...c.ser.map(s=>s.v.length)),stack=/stacked/i.test(c.group),full=/percent/i.test(c.group),tot=Array.from({length:n},(_,i)=>c.ser.reduce((a,s)=>a+Math.abs(+s.v[i]||0),0)||1),V=(s,i)=>full?(+s.v[i]||0)/tot[i]:+s.v[i]||0;
  let hi=Math.max(0,...Array.from({length:n},(_,i)=>stack||full?c.ser.reduce((a,s)=>a+Math.max(0,V(s,i)),0):Math.max(...c.ser.map(s=>V(s,i))))),lo=Math.min(0,...c.ser.flatMap(s=>Array.from({length:n},(_,i)=>V(s,i))));if(hi===lo)hi=1;
  const st=10**Math.floor(Math.log10((hi-lo)/4)),step=[1,2,2.5,5,10].map(k=>k*st).find(k=>(hi-lo)/k<=6);hi=full?1:Math.ceil(hi/step+1e-9)*step;lo=Math.floor(lo/step)*step;
  const hz=c.dir==='bar'&&/bar/i.test(c.type),X0=hz?w*.22:fs*4.2,X1=w-12,Y0=top+6,Y1=bot-fs*1.6,pos=v=>hz?X0+(v-lo)/(hi-lo)*(X1-X0):Y1-(v-lo)/(hi-lo)*(Y1-Y0),pct=full||c.ser[0].pct;
  for(let v=lo;v<=hi+step/1e3;v+=step){const p=pos(v);g.append(sv('line',hz?{x1:p,x2:p,y1:Y0,y2:Y1,stroke:'#d5dbe0'}:{x1:X0,x2:X1,y1:p,y2:p,stroke:'#d5dbe0'}));hz?T(p,Y1+fs*1.2,show(v,pct)):T(X0-5,p+fs*.35,show(v,pct),'end')}
  const band=(hz?Y1-Y0:X1-X0)/n,bars=c.ser.filter(s=>/bar/i.test(s.type)),every=hz?1:Math.ceil(n*fs*2.5/(X1-X0));
  for(let i=0;i<n;i++){if(i%every===0)hz?T(X0-6,Y1-(i+.5)*band+fs*.35,c.cats[i]??i+1,'end',fs,Math.floor(X0/fs)):T(X0+(i+.5)*band,Y1+fs*1.2,c.cats[i]??i+1,'middle',fs,Math.max(3,Math.floor(band*every/fs)));
    let u=0,dn=0;bars.forEach((s,j)=>{const v=V(s,i);let a=0,b=v,t=band*.7,o=band*.15;if(stack||full){a=v>=0?u:dn;b=a+v;v>=0?u=b:dn=b}else{t/=bars.length;o+=j*t}const p=pos(Math.min(a,b)),q=pos(Math.max(a,b));g.append(sv('rect',hz?{x:p,y:Y1-(i+1)*band+o,width:Math.abs(q-p),height:t,fill:sc(s,c.ser.indexOf(s))}:{x:X0+i*band+o,y:q,width:t,height:Math.abs(p-q),fill:sc(s,c.ser.indexOf(s))}))})}
  c.ser.forEach((s,k)=>{if(/bar/i.test(s.type))return;const p=s.v.map((v,i)=>v===''?null:[X0+(i+.5)*band,pos(V(s,i))]).filter(Boolean);if(!/scatter|bubble/i.test(s.type))g.append(sv('polyline',{points:p.join(' '),fill:'none',stroke:sc(s,k),'stroke-width':2.5}));p.forEach(([a,b])=>g.append(sv('circle',{cx:a,cy:b,r:3.2,fill:sc(s,k)})))});
  return g;
}
function chartTable(c){const T=el('table'),row=(a,h)=>{const r=el('tr');for(const t of a){const d=el(h?'th':'td'),p=el('p');p.textContent=t;d.append(p);r.append(d)}T.append(r)};row(['',...c.ser.map(s=>s.name)],1);for(let i=0;i<Math.max(c.cats.length,...c.ser.map(s=>s.v.length));i++)row([c.cats[i]??i+1,...c.ser.map(s=>show(s.v[i]??'',s.pct))]);return T}

/* ---------- 슬라이드 ---------- */
const G0={cx:0,cy:0,sx:1,sy:1};
async function pages(d){
  const out=[],jobs=[];
  for(const s of d.slides){
    const C=ctxOf(d,s);Object.assign(C,{jobs,rels:s.p.rels,dia:0,grp:null});const n=el('div','sl');n.style.width=d.w+'px';n.style.height=d.h+'px';
    for(const q of [s.p,s.layout,s.master]){const bg=kid(q?.root,'cSld','bg');if(!bg)continue;const p=kid(bg,'bgPr'),r=kid(bg,'bgRef'),f=fillOf(p);
      if(f?.localName==='solidFill')n.style.background=color(f,C)?.css;else if(f?.localName==='gradFill')n.style.background=cssGrad(grad(f,C));else if(f?.localName==='blipFill'){const i=picture(f,C,q.rels);i.className='pc bgp';n.append(i)}else if(r)n.style.background=color(r,C)?.css||'#fff';break}
    const ms=q=>{if(!q)return;C.rels=q.rels;for(const x of live(tree(q)||q.root))if(!phOf(x)||x.localName==='grpSp')draw(x,C,G0,n,false)};
    if(at(s.p.root,'showMasterSp')!=='0'){if(at(s.layout?.root,'showMasterSp')!=='0')ms(s.master);ms(s.layout)}
    C.rels=s.p.rels;for(const x of live(tree(s.p)))draw(x,C,G0,n,true);out.push({node:n,w:d.w,h:d.h});
  }
  await Promise.all(jobs);return out;
}
async function read(d){
  const out=[],jobs=[];
  for(const s of d.slides){
    const C=ctxOf(d,s);Object.assign(C,{jobs,rels:s.p.rels,dia:0});const n=el('div','rs');
    const walk=sp=>{const k=sp.localName;
      if(k==='grpSp')return live(sp).forEach(walk);
      if(k==='pic'){const i=picture(kid(sp,'blipFill'),C);i.className='rp';const e=kid(sp,'spPr','xfrm','ext');if(num(e,'cx')&&(num(e,'cx')<d.w*PX*.08||num(e,'cy')<d.h*PX*.08))return;n.append(i);return}
      if(k==='graphicFrame'){const gd=kid(sp,'graphic','graphicData'),t=kid(gd,'tbl'),ch=kid(gd,'chart'),w=el('div','tw');
        if(t){w.append(table(t,C,true,true));n.append(w)}else if(ch){const c=chart(s.extra[C.rels[rid(ch)]?.to]);if(c){const h=el('div','ct');h.textContent='차트'+(c.title?': '+c.title:'');w.append(chartTable(c));n.append(h,w)}}
        else if(/diagram/.test(at(gd,'uri')||'')){const q=s.drawings[C.dia++];if(q)live(kid(q.root,'spTree')).forEach(walk)}return}
      const tx=kid(sp,'txBody');if(!tx)return;const h=heirs(sp,C);if(['dt','ftr','sldNum'].includes(h.ph))return;
      const b=el('div',h.style==='titleStyle'?'tt':'');b.append(text(tx,C,{chain:chainOf(sp,h,C),base:{},read:true}));if(b.childNodes.length)n.append(b)};
    live(tree(s.p)).forEach(walk);
    const nt=[...(kid(s.notes,'cSld','spTree')?.children||[])].filter(x=>at(phOf(x),'type')==='body').map(x=>kid(x,'txBody')).filter(Boolean),nb=el('div','notes');for(const t of nt)nb.append(text(t,C,{chain:[],base:{},read:true}));if(nb.textContent.trim())n.append(nb);
    out.push(n);
  }
  await Promise.all(jobs);return out;
}
const release=d=>Object.values(d.urls).forEach(p=>p.then(u=>u&&URL.revokeObjectURL(u)));
return{parse,pages,read,release};
})();
