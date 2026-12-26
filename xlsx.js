// Excel(.xlsx, .xlsm)과 CSV를 읽어 시트별 표와 읽기용 카드로 만든다. 값은 파일에 저장된 계산 결과를 쓴다.
const Xls=(()=>{
const kids=(e,n)=>e?[...e.children].filter(c=>c.localName===n):[],kid=(e,n)=>kids(e,n)[0],at=(e,a)=>e?.getAttribute(a),all=(e,n)=>e?[...e.getElementsByTagNameNS('*',n)]:[];
const el=(n,c)=>{const e=document.createElement(n);if(c)e.className=c;return e},MAX=20000;
const colNo=s=>{let n=0;for(const c of s)n=n*26+c.charCodeAt(0)-64;return n-1},colName=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s};
const ref=r=>{const m=/^\$?([A-Z]+)\$?(\d+)$/.exec(r);return m?[+m[2]-1,colNo(m[1])]:[0,0]};

/* ---------- 표시 형식 ---------- */
const Y='yyyy-mm-dd',C27='yyyy"年" mm"月" dd"日"',BUILT={0:'General',1:'0',2:'0.00',3:'#,##0',4:'#,##0.00',5:'"₩"#,##0;-"₩"#,##0',6:'"₩"#,##0;-"₩"#,##0',7:'"₩"#,##0.00;-"₩"#,##0.00',8:'"₩"#,##0.00;-"₩"#,##0.00',9:'0%',10:'0.00%',11:'0.00E+00',12:'# ?/?',13:'# ??/??',14:Y,15:'d-mmm-yy',16:'d-mmm',17:'mmm-yy',18:'h:mm AM/PM',19:'h:mm:ss AM/PM',20:'h:mm',21:'h:mm:ss',22:Y+' h:mm',27:C27,28:'mm-dd',29:'mm-dd',30:'mm-dd-yy',31:'yyyy"년" mm"월" dd"일"',32:'h"시" mm"분"',33:'h"시" mm"분" ss"초"',34:Y,35:Y,36:C27,37:'#,##0_-;-#,##0',38:'#,##0_-;-#,##0',39:'#,##0.00_-;-#,##0.00',40:'#,##0.00_-;-#,##0.00',41:'_-* #,##0_-;-* #,##0_-;_-* "-"_-;_-@_-',42:'_-"₩"* #,##0_-;-"₩"* #,##0_-;_-"₩"* "-"_-;_-@_-',43:'_-* #,##0.00_-;-* #,##0.00_-;_-* "-"??_-;_-@_-',44:'_-"₩"* #,##0.00_-;-"₩"* #,##0.00_-;_-"₩"* "-"??_-;_-@_-',45:'mm:ss',46:'[h]:mm:ss',47:'mm:ss.0',48:'##0.0E+0',49:'@',50:C27,51:'mm-dd',52:Y,53:Y,54:'mm-dd',55:Y,56:Y,57:C27,58:'mm-dd'};
const cache=new Map();
function tokens(code){ // [[종류,값]...] 구역 목록
  if(cache.has(code))return cache.get(code);
  const secs=[];let t=[],i=0;const lit=s=>{const l=t.at(-1);if(l?.[0]==='s')l[1]+=s;else t.push(['s',s])};
  while(i<code.length){
    const c=code[i],r=code.slice(i);let m;
    if(c===';'){secs.push(t);t=[];i++}
    else if(c==='"'){const j=code.indexOf('"',i+1);lit(code.slice(i+1,j<0?undefined:j));i=j<0?code.length:j+1}
    else if(c==='\\'){lit(code[i+1]||'');i+=2}
    else if(c==='_'){lit(' ');i+=2}else if(c==='*'){i+=2}
    else if(m=/^\[\$([^\]-]*)(-[^\]]*)?\]/.exec(r)){if(m[1])lit(m[1]);i+=m[0].length}
    else if(m=/^\[(h+|m+|s+)\]/i.exec(r)){t.push(['e',m[1].toLowerCase()]);i+=m[0].length}
    else if(m=/^\[([<>=]+)(-?[\d.]+)\]/.exec(r)){t.cond=[m[1],+m[2]];i+=m[0].length}
    else if(m=/^\[[^\]]*\]/.exec(r))i+=m[0].length;
    else if(m=/^General/i.exec(r)){t.push(['g']);i+=7}
    else if(m=/^(AM\/PM|A\/P|오전\/오후)/i.exec(r)){t.push(['ap',m[1]]);i+=m[0].length}
    else if(m=/^(y+|m+|d+|h+|s+|a{3,4}|b+|g+|e+(?![+-]))/i.exec(r)){t.push(['d',m[1].toLowerCase()]);i+=m[0].length}
    else if(m=/^E[+-]/i.exec(r)){t.push(['x',m[0]]);i+=2}
    else if('0#?'.includes(c)){t.push(['n',c]);i++}else if(c==='.'||c===','||c==='%'||c==='/'||c==='@'){t.push([c]);i++}
    else{lit(c);i++}
  }
  secs.push(t);cache.set(code,secs);return secs;
}
const round=(v,n)=>{const a=Math.abs(v);if(a>=1e21)return String(a);const e=String(a).includes('e')?a.toFixed(n):(Math.round(+(a+'e'+n))/10**n).toFixed(n);return e};
const general=v=>{const a=Math.abs(v);if(v===0)return'0';if(a>=1e15||a<1e-9){const [m,e]=v.toExponential(5).split('e');return+m+'E'+e[0]+e.slice(1).padStart(2,'0')}return String(+(+v.toPrecision(a>=1e11?15:11)).toFixed(10))};
const DOW=['일','월','화','수','목','금','토'],MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],p2=(n,l=2)=>String(n).padStart(l,'0');
function date(v,t,d1904){
  const frac=t.reduce((a,x,i)=>x[0]==='.'?t.slice(i+1).filter(y=>y[0]==='n').length:a,0),unit=86400*10**frac;
  let day=Math.floor(v),k=Math.round((v-day)*unit);if(k>=unit){day++;k=0}
  const s=Math.floor(k/10**frac),ms=k%10**frac,h=Math.floor(s/3600),mi=Math.floor(s/60)%60,se=s%60;
  const D=new Date(Date.UTC(1899,11,d1904?30+1462:day<60?31:30)+day*864e5),ap=t.some(x=>x[0]==='ap'),q=t.map(x=>x[0]==='d'||x[0]==='e'?x[1]:null);
  const isMin=i=>{for(let j=i-1;j>=0;j--)if(q[j]){if(q[j][0]==='h')return true;break}for(let j=i+1;j<q.length;j++)if(q[j])return q[j][0]==='s';return false};
  let out='',dot=false;
  t.forEach(([k,x],i)=>{
    if(k==='s')out+=x;else if(k==='.'){dot=t[i+1]?.[0]==='n';out+='.'}else if(k==='n'){if(dot){out+=p2(ms,frac);dot=false}}
    else if(k==='/'||k===',')out+=k;else if(k==='ap')out+=/오전/.test(x)?(h<12?'오전':'오후'):x.length===3?(h<12?'A':'P'):h<12?'AM':'PM';
    else if(k==='e'){const n=x[0]==='h'?Math.floor(v*24+1e-9):x[0]==='m'?Math.floor(v*1440+1e-9):Math.round(v*86400);out+=p2(n,x.length)}
    else if(k==='d'){const c=x[0],l=x.length;
      if(c==='y'||c==='e')out+=l>2||c==='e'?D.getUTCFullYear():p2(D.getUTCFullYear()%100);
      else if(c==='m'&&l<3&&isMin(i))out+=l>1?p2(mi):mi;
      else if(c==='m'){const m=D.getUTCMonth();out+=l===1?m+1:l===2?p2(m+1):l===5?MON[m][0]:l===3?MON[m]:['January','February','March','April','May','June','July','August','September','October','November','December'][m]}
      else if(c==='d'){const w=D.getUTCDay();out+=l===1?D.getUTCDate():l===2?p2(D.getUTCDate()):l===3?['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][w]:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][w]}
      else if(c==='a')out+=DOW[D.getUTCDay()]+(l>3?'요일':'');
      else if(c==='h'){const H=ap?h%12||12:h;out+=l>1?p2(H):H}else if(c==='s')out+=l>1?p2(se):se}
  });
  return out.trim();
}
function number(v,t){
  const X=t.findIndex(x=>x[0]==='x'),S=t.findIndex(x=>x[0]==='/');
  if(S>0&&t[S-1]?.[0]==='n'){ // 분수
    const n=t.slice(S+1).filter(x=>x[0]==='n').length,whole=t.slice(0,S).some((x,i)=>x[0]==='s'&&i),W=whole?Math.floor(v):0,f=v-W;let b=[0,1,9];
    for(let d=1;d<10**Math.min(n||1,3);d++){const k=Math.round(f*d),e=Math.abs(f-k/d);if(e<b[2]-1e-12)b=[k,d,e]}
    return b[0]===b[1]?String(W+1):b[0]?(W?W+' ':'')+b[0]+'/'+b[1]:String(W);
  }
  v*=100**t.filter(x=>x[0]==='%').length;
  const end=X<0?t.length:X,dot=t.findIndex((x,i)=>x[0]==='.'&&i<end),I=[],F=[];t.forEach((x,i)=>{if(x[0]==='n'&&i<end)(dot>=0&&i>dot?F:I).push(i)});
  const lastN=Math.max(-1,...I,...F);let group=false;
  t.forEach((x,i)=>{if(x[0]!==','||i>=end)return;if(i>lastN)v/=1000;else if(I.length&&i>I[0])group=true});
  let ex='';
  if(X>=0){const step=Math.max(1,I.length);let e=v?Math.floor(Math.log10(v)):0;if(step>1)e=Math.floor(e/step)*step;let m=v/10**e;if(+round(m,F.length)>=10**step){e+=step;m=v/10**e}v=m;const w=t.slice(X).filter(x=>x[0]==='n').length;ex='E'+(e<0?'-':t[X][1][1]==='+'?'+':'')+p2(Math.abs(e),w)}
  let [a,b='']=round(v,F.length).split('.');if(a==='0'&&!I.some(i=>t[i][1]==='0'))a='';
  const put={};let k=a.length;
  for(let j=I.length-1;j>=0;j--){const c=t[I[j]][1];let s=k>0?a[--k]:c==='0'?'0':c==='?'?' ':'';if(j===0&&k>0){s=a.slice(0,k)+s;k=0}put[I[j]]=s}
  if(group){let n=0;for(let j=I.length-1;j>=0;j--)put[I[j]]=[...put[I[j]]].reverse().map(d=>{const c=/\d/.test(d)&&n&&n%3===0?d+',':d;if(/\d/.test(d))n++;return c}).reverse().join('')}
  let z=b.length;while(z&&b[z-1]==='0'&&t[F[z-1]][1]!=='0')z--;F.forEach((i,j)=>put[i]=j<z?b[j]:t[i][1]==='?'?' ':'');
  let out='',done=false;t.forEach((x,i)=>{if(X>=0&&i>=X){if(i===X)out+=ex;else if(x[0]==='s')out+=x[1];return}
    if(x[0]==='s')out+=x[1];else if(x[0]==='n')out+=put[i];else if(x[0]==='.')out+='.';else if(x[0]==='%')out+='%';else if(x[0]==='g')out+=general(v)});
  return out;
}
function format(v,code,d1904){
  const S=tokens(code||'General');
  if(typeof v==='string'){const t=S[3]||(S.length===1&&S[0].some(x=>x[0]==='@')?S[0]:null);return t?t.map(x=>x[0]==='@'?v:x[0]==='s'?x[1]:'').join('').replace(/^ +| +$/g,'')||'':v}
  let t,neg=v<0;
  if(S.some(s=>s.cond)){const ok=s=>{if(!s.cond)return true;const [o,n]=s.cond;return o==='>'?v>n:o==='<'?v<n:o==='>='?v>=n:o==='<='?v<=n:o==='='?v===n:v!==n};t=S.slice(0,3).find(ok)||S[0]}
  else{t=v<0&&S.length>1?S[1]:v===0&&S.length>2?S[2]:S[0];if(t===S[1]&&S.length>1&&v<0)neg=false}
  if(!t.length)return'';if(t.some(x=>x[0]==='@'))return general(v);
  if(t.some(x=>x[0]==='d'||x[0]==='e'||x[0]==='ap'))return v<0?general(v):date(v,t,d1904);
  const o=number(Math.abs(v),t).trim();return(neg&&/[1-9]/.test(o)?'-':'')+o;
}

/* ---------- 색 ---------- */
const PAL='000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333'.split(' ');
function tint(hex,t){if(!t)return'#'+hex;const c=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)),f=x=>Math.round(t<0?x*(1+t):x+(255-x)*t);return'#'+c.map(x=>p2(Math.max(0,Math.min(255,f(x))).toString(16))).join('')}

/* ---------- 파일 읽기 ---------- */
async function parse(zip){
  const xml=async n=>{const f=n&&zip.file(n);return f?new DOMParser().parseFromString(await f.async('string'),'application/xml'):null},base='xl/';
  const rels=async(n,dir)=>{const m={};for(const r of all(await xml(n),'Relationship')){const t=at(r,'Target')||'';m[at(r,'Id')]=t[0]==='/'?t.slice(1):new URL(t,'http://x/'+dir).pathname.slice(1)}return m};
  const wb=await xml(base+'workbook.xml'),rl=await rels(base+'_rels/workbook.xml.rels',base),d1904=/^(1|true)$/.test(at(all(wb,'workbookPr')[0],'date1904')||'');
  const find=r=>Object.values(rl).find(x=>r.test(x)),th=await xml(find(/theme\d*\.xml$/)),st=await xml(find(/styles\.xml$/)),ss=await xml(find(/sharedStrings\.xml$/i));
  const sch=all(th,'clrScheme')[0],T=sch?[...sch.children].map(c=>{const x=c.firstElementChild;return at(x,'lastClr')||at(x,'val')||'000000'}):['000000','FFFFFF'];[T[0],T[1],T[2],T[3]]=[T[1],T[0],T[3]||'FFFFFF',T[2]||'000000'];
  const color=c=>{if(!c)return'';const r=at(c,'rgb'),i=at(c,'indexed'),h=at(c,'theme'),t=+(at(c,'tint')||0);if(r)return tint(r.slice(-6),t);if(h!==null&&h!==undefined)return tint(T[+h]||'000000',t);if(i!==null&&+i<64)return'#'+PAL[+i];return''};
  const txt=si=>kids(si,'r').length||kid(si,'t')?[...si.children].map(c=>c.localName==='t'?c.textContent:c.localName==='r'?kid(c,'t')?.textContent||'':'').join(''):'';
  const strs=kids(ss?.documentElement,'si').map(txt),root=st?.documentElement,num={};for(const n of all(kid(root,'numFmts'),'numFmt'))num[at(n,'numFmtId')]=at(n,'formatCode');
  const on=(e,n)=>{const x=kid(e,n);return!!x&&!/^(0|false|none)$/.test(at(x,'val')||'1')};
  const fonts=kids(kid(root,'fonts'),'font').map(f=>({b:on(f,'b'),i:on(f,'i'),u:on(f,'u'),s:on(f,'strike'),size:+at(kid(f,'sz'),'val')||11,color:color(kid(f,'color'))}));
  const fills=kids(kid(root,'fills'),'fill').map(f=>{const p=kid(f,'patternFill');if(!p)return color(all(f,'color')[0]);const k=at(p,'patternType');return!k||k==='none'?'':k==='solid'?color(kid(p,'fgColor')):color(kid(p,'bgColor'))||'#dddddd'});
  const BW={thin:'1px solid',hair:'1px dotted',dotted:'1px dotted',dashed:'1px dashed',medium:'2px solid',thick:'3px solid',double:'3px double',mediumDashed:'2px dashed'};
  const borders=kids(kid(root,'borders'),'border').map(b=>Object.fromEntries(['left','right','top','bottom'].map(s=>{const x=kid(b,s),k=at(x,'style');return[s,k&&k!=='none'?(BW[k]||'1px dashed')+' '+(color(kid(x,'color'))||'#000'):'']})));
  const xfs=kids(kid(root,'cellXfs'),'xf').map(x=>{const a=kid(x,'alignment'),id=at(x,'numFmtId')||'0';return{fmt:num[id]??BUILT[id]??'General',font:fonts[+at(x,'fontId')]||fonts[0],fill:fills[+at(x,'fillId')]||'',bd:borders[+at(x,'borderId')]||{},h:at(a,'horizontal')||'',v:at(a,'vertical')||'bottom',wrap:/^(1|true)$/.test(at(a,'wrapText')||''),ind:+(at(a,'indent')||0)}});
  const m={sheets:[],hidden:0,raw:0,blank:0,formulas:0};
  // 수식 칸에 값이 없을 때: 다른 수식에는 결과가 저장돼 있고 ""(빈칸)를 돌려줄 수 있는 식이면 결과가 빈칸인 것이다
  const docs=new Map(),load=async s=>xml(rl[at(s,'r:id')||at(s,'id')||[...s.attributes].find(a=>a.localName==='id')?.value]);let saved=false;
  for(const s of all(wb,'sheet')){if(/hidden/i.test(at(s,'state')||''))continue;const d=await load(s);docs.set(s,d);saved||=all(d,'f').some(f=>kid(f.parentNode,'v')?.textContent)}
  for(const s of all(wb,'sheet')){
    if(/hidden/i.test(at(s,'state')||'')){m.hidden++;continue}
    const shared={},doc=docs.get(s),ws=doc?.documentElement;if(!ws||ws.localName!=='worksheet')continue;
    const sf=kid(ws,'sheetFormatPr'),dw=+(at(sf,'defaultColWidth')||0)||+(at(sf,'baseColWidth')||8)+.71,px=w=>Math.round(w*7+5),sh={name:at(s,'name')||'시트',rows:[],w:[],hc:new Set(),dw:px(dw),dh:+(at(sf,'defaultRowHeight')||15),grid:!/^(0|false)$/.test(at(all(ws,'sheetView')[0],'showGridLines')||''),merges:[],R:0,C:0,filled:0,hr:0};
    for(const c of all(kid(ws,'cols'),'col')){const a=+at(c,'min')-1,b=Math.min(+at(c,'max')-1,16383),hid=/^(1|true)$/.test(at(c,'hidden')||'');for(let i=a;i<=b;i++){if(at(c,'width'))sh.w[i]=px(+at(c,'width'));if(hid)sh.hc.add(i)}}
    let r=-1;const boxed=[];
    for(const row of kids(kid(ws,'sheetData'),'row')){
      r=at(row,'r')?+at(row,'r')-1:r+1;const R={r,ht:+(at(row,'ht')||0),hidden:/^(1|true)$/.test(at(row,'hidden')||''),cells:new Map()};let c=-1;
      for(const e of kids(row,'c')){
        c=at(e,'r')?ref(at(e,'r'))[1]:c+1;const x=xfs[+(at(e,'s')||0)]||xfs[0]||{fmt:'General',font:{size:11},bd:{},v:'bottom'},t=at(e,'t'),V=kid(e,'v'),F=kid(e,'f');let v=V?.textContent,o={x,t:''};
        let ft='';if(F){m.formulas++;const si=at(F,'si');ft=F.textContent;if(at(F,'t')==='shared'){if(ft)shared[si]=ft;else ft=shared[si]||''}}
        if(t==='inlineStr')o.t=txt(kid(e,'is'));
        else if(v===undefined||v===''){if(F&&t!=='str'&&saved&&/""/.test(ft))m.blank++;else if(F&&t!=='str'){m.raw++;o.t='='+(ft||'수식');o.raw=true}}
        else if(t==='s')o.t=format(strs[+v]??'',x.fmt);else if(t==='str')o.t=v;else if(t==='b')o.t=v==='1'?'TRUE':'FALSE',o.mid=true;else if(t==='e')o.t=v,o.mid=true;
        else if(t==='d'){o.t=v.replace('T',' ');o.num=true}
        else{o.num=true;o.t=format(+v,x.fmt,d1904)}
        const full=o.t.trim()!=='',deco=x.fill||x.bd.left||x.bd.right||x.bd.top||x.bd.bottom;if(!full&&!deco)continue;R.cells.set(c,o);
        if(full){sh.R=Math.max(sh.R,r+1);sh.C=Math.max(sh.C,c+1);sh.filled++}else boxed.push([r,c]);
      }
      sh.rows[r]=R;
    }
    const R0=sh.R,C0=sh.C;for(const [a,b] of boxed)if(a<R0+30&&b<C0+15){sh.R=Math.max(sh.R,a+1);sh.C=Math.max(sh.C,b+1)}
    for(const g of all(kid(ws,'mergeCells'),'mergeCell')){const [a,b]=(at(g,'ref')||'').split(':'),A=ref(a),B=ref(b||a);if(A[0]<sh.R&&A[1]<sh.C){sh.merges.push([...A,...B]);if(B[1]<C0+15)sh.C=Math.max(sh.C,B[1]+1);if(B[0]<R0+30)sh.R=Math.max(sh.R,B[0]+1)}}
    // 합친 칸의 첫 행이나 첫 열이 숨겨져 있으면 내용을 보이는 첫 칸으로 옮긴다(Excel도 남은 칸에 보여 준다)
    for(const g of sh.merges){const[a,b,c,d]=g;let r=a,k=b;while(r<=c&&sh.rows[r]?.hidden)r++;while(k<=d&&sh.hc.has(k))k++;if(r>c||k>d||r===a&&k===b)continue;const o=sh.rows[a]?.cells.get(b);if(o){sh.rows[a].cells.delete(b);(sh.rows[r]??={r,ht:0,cells:new Map()}).cells.set(k,o);sh.R=Math.max(sh.R,r+1);sh.C=Math.max(sh.C,k+1)}g[0]=r;g[1]=k}
    m.sheets.push(sh);
  }
  return finish(m);
}
function csv(text,name){
  const first=(()=>{let q=false,o='';for(let i=0;i<text.length&&i<1e5;i++){const k=text[i];if(k==='"')q=!q;else if(!q){if(k==='\n')break;o+=k}}return o})(), // 따옴표 안의 쉼표와 쌍반점은 세지 않는다
    cnt=c=>first.split(c).length,d=['\t',';',','].reduce((a,b)=>cnt(b)>=cnt(a)?b:a),x={fmt:'General',font:{size:11,color:''},fill:'',bd:{},h:'',v:'bottom'},sh={name,rows:[],w:[],hc:new Set(),dw:90,dh:15,grid:true,merges:[],R:0,C:0,filled:0,hr:0};
  let r=0,c=0,t='',q=false;const cell=()=>{if(t.trim()){(sh.rows[r]??={r,ht:0,cells:new Map()}).cells.set(c,{x,t,num:/^\s*-?[\d,]+(\.\d+)?%?\s*$/.test(t)});sh.R=r+1;sh.C=Math.max(sh.C,c+1);sh.filled++;sh.w[c]=Math.min(320,Math.max(sh.w[c]||60,est(t,11)+14))}t='';c++};
  for(let i=0;i<text.length;i++){const k=text[i];if(q){if(k==='"'){if(text[i+1]==='"'){t+='"';i++}else q=false}else t+=k}else if(k==='"'&&!t)q=true;else if(k===d)cell();else if(k==='\n'){cell();r++;c=0}else if(k!=='\r')t+=k}
  if(t||c)cell();return finish({sheets:[sh],hidden:0,raw:0,formulas:0});
}
const est=(t,s)=>{let w=0;for(const c of t)w+=/[ᄀ-ᇿ⺀-鿿가-힣＀-￯₩]/.test(c)?1:/[.,:;' -]/.test(c)?.36:.6;return w*s*96/72};
function finish(m){
  if(!m.sheets.length)throw Error('no sheets');let left=MAX;
  for(const s of m.sheets){
    s.head=-1;const most=Math.max(0,...Array.from(s.rows.slice(0,200),r=>r?[...r.cells.values()].filter(o=>o.t.trim()).length:0));
    for(let r=0;r<Math.min(s.R,15);r++){const L=s.rows[r]?[...s.rows[r].cells.values()].filter(o=>o.t.trim()):[];if(L.length>1&&L.length>=most*.6&&L.every(o=>!o.num)){s.head=r;break}}
    // 숫자는 잘리면 다른 값으로 보이므로 열 너비를 글자에 맞춰 넓힌다
    const wide=[],merged=new Set(s.merges.map(g=>g[0]+','+g[1]));for(const R of s.rows)if(R)for(const [c,o] of R.cells)if(!o.num&&o.t&&!merged.has(R.r+','+c)&&R.cells.get(c+1)?.t.trim()&&!/\n/.test(o.t)){const w=s.w[c]??s.dw,k=est(o.t,o.x.font.size)+10;(wide[c]??=w);if(k>w)s.w[c]=Math.max(w,Math.min(k,wide[c]*1.4))}else if(o.num&&!merged.has(R.r+','+c))s.w[c]=Math.max(s.w[c]??s.dw,Math.ceil(est(o.t,o.x.font.size)*(o.x.font.b?1.06:1))+10);
    for(let r=0;r<s.R;r++)if(s.rows[r]?.hidden)s.hr++;
    s.show=0;while(s.show<s.R&&(left>0||s.show===0)){if(!s.rows[s.show]?.hidden)left-=s.C;s.show++}
  }
  return m;
}

/* ---------- 화면 출력 ---------- */
function note(s){if(s.show>=s.R)return null;const d=el('div','cut');d.textContent=`행이 많아 ${s.R.toLocaleString()}행 중 처음 ${s.show.toLocaleString()}행만 표시합니다.`;return d}
function paint(e,o){const f=o.x.font,y=e.style;y.fontSize=f.size+'pt';if(f.b)y.fontWeight=700;if(f.i)y.fontStyle='italic';const d=[f.u&&'underline',f.s&&'line-through'].filter(Boolean).join(' ');if(d)y.textDecoration=d;if(f.color)y.color=f.color;if(o.raw)y.color='#77818b'}
function table(s){
  const node=el('div','sh'),name=el('div','sn'),T=el('table'),g=el('colgroup'),vis=[],edges=[0],LEFT=38;name.textContent=s.name;let w=LEFT;
  const addCol=x=>{const c=el('col');c.style.width=x+'px';g.append(c)};addCol(LEFT);
  for(let c=0;c<s.C;c++)if(!s.hc.has(c)){vis.push(c);const x=s.w[c]??s.dw;addCol(x);edges.push(w);w+=x}edges.push(w);
  const hr=el('tr');hr.append(el('th'));for(const c of vis){const h=el('th');h.dataset.h=colName(c);hr.append(h)}T.append(g,hr);
  const cover=new Map(),start=new Map();for(const [a,b,c,d] of s.merges){start.set(a+','+b,[c,d]);for(let r=a;r<=Math.min(c,s.show);r++)for(let k=b;k<=Math.min(d,s.C);k++)if(r!==a||k!==b)cover.set(r+','+k,1)}
  for(let r=0;r<s.show;r++){
    const R=s.rows[r];if(R?.hidden)continue;const tr=el('tr'),n=el('th');n.dataset.h=r+1;tr.append(n);tr.style.height=(R?.ht||s.dh)+'pt';
    vis.forEach((c,i)=>{
      if(cover.has(r+','+c))return;const d=el('td'),o=R?.cells.get(c),mg=start.get(r+','+c);
      if(mg){let cs=0,rs=0;for(let k=c;k<=mg[1];k++)if(!s.hc.has(k)&&k<s.C)cs++;for(let k=r;k<=mg[0]&&k<s.show;k++)if(!s.rows[k]?.hidden)rs++;if(cs>1)d.colSpan=cs;if(rs>1)d.rowSpan=rs}
      if(o){const x=o.x,y=d.style;if(x.fill)y.background=x.fill;for(const k of['left','right','top','bottom'])if(x.bd[k])y['border'+k[0].toUpperCase()+k.slice(1)]=x.bd[k];
        if(mg){const z=s.rows[mg[0]]?.cells.get(mg[1])?.x.bd;if(z?.right)y.borderRight=z.right;if(z?.bottom)y.borderBottom=z.bottom}
        y.verticalAlign={top:'top',center:'middle'}[x.v]||'bottom';
        if(o.t){const p=el('p');p.textContent=o.t;paint(p,o);const h=x.h==='centerContinuous'?'center':x.h;p.style.textAlign=['left','right','center','justify'].includes(h)?h:o.num?'right':o.mid?'center':'left';if(x.ind)p.style[h==='right'?'paddingRight':'paddingLeft']=x.ind*9+'px';
          if(x.wrap||/\n/.test(o.t))p.style.whiteSpace='pre-wrap';else if(!o.num){const full=k=>R.cells.get(vis[k])?.t.trim(),al=p.style.textAlign;if(mg||o.raw||al!=='right'&&full(i+1)||al!=='left'&&full(i-1)){p.style.overflow='hidden';if(o.raw)p.style.textOverflow='ellipsis'}}d.append(p)}}
      tr.append(d);
    });T.append(tr);
  }
  T.style.width=w+'px';if(!s.grid)T.className='nogrid';node.append(name);const c=note(s);if(c)node.append(c);if(s.R)node.append(T);else{const e=el('div','cut');e.textContent='빈 시트입니다.';node.append(e)}node.style.width=w+'px';
  return{node,w:Math.max(w,200),name:s.name,cut:edges.reduce((a,b)=>Math.abs(b-w/2)<Math.abs(a-w/2)?b:a,0)||w/2};
}
function cards(s){
  const out=el('div'),H=s.head>=0?s.rows[s.head].cells:null,c=note(s);if(c)out.append(c);if(!s.R)out.append(Object.assign(el('div','cut'),{textContent:'빈 시트입니다.'}));
  for(let r=0;r<s.show;r++){
    const R=s.rows[r];if(!R||R.hidden)continue;const L=[...R.cells].filter(([k,o])=>o.t.trim()&&!s.hc.has(k)).sort((a,b)=>a[0]-b[0]);if(!L.length)continue;
    const kv=H&&r>s.head,d=el('div',kv?'card':r===s.head?'card hd':'card pl');d.dataset.r=r+1;
    for(const [k,o] of L){const p=el('p');p.textContent=o.t;if(o.x.font.b)p.style.fontWeight=700;if(o.raw)p.style.color='#77818b';if(kv)p.dataset.k=H.get(k)?.t.trim()||colName(k)+'열';d.append(p)}out.append(d);
  }
  return out;
}
const strings=m=>m.sheets.flatMap(s=>s.rows.flatMap(R=>R?[...R.cells.values()].filter(o=>o.t.trim()).map(o=>o.t):[]));
const tsv=m=>m.sheets.map(s=>(m.sheets.length>1?`[${s.name}]\n`:'')+Array.from({length:s.R},(_,r)=>Array.from({length:s.C},(_,c)=>{const t=s.rows[r]?.cells.get(c)?.t||'';return/[\t\n"]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t}).join('\t')).join('\n')).join('\n\n');
return{parse,csv,table,cards,strings,tsv,format};
})();
