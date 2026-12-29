// EPUB 2·3을 읽는다. 책 안의 HTML은 그대로 넣지 않고, 허용한 태그와 속성만 새로 만들어 옮긴다(스크립트는 들어올 수 없다).
const Epub=(()=>{
const el=(n,c)=>{const e=document.createElement(n);if(c)e.className=c;return e},all=(e,n)=>e?[...e.getElementsByTagNameNS('*',n)]:[],at=(e,a)=>e?.getAttribute(a)||'';
class EpubError extends Error{}
const BLOCK=new Set('address article aside blockquote body center dd details div dl dt fieldset figcaption figure footer h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section summary table tbody td tfoot th thead tr ul caption'.split(' '));
const INLINE=new Set('a abbr b bdi bdo big br cite code del dfn em font i img ins kbd mark q rp rt rtc ruby s samp small span strike strong sub sup time tt u var wbr col colgroup'.split(' '));
const SVG=new Set('svg g path rect circle ellipse line polyline polygon text tspan image defs lineargradient radialgradient stop title desc'.split(' ')),SKIP=new Set('script style link meta head title iframe object embed form input button select textarea audio video canvas template noscript base'.split(' '));
const ATTR=/^(class|title|lang|dir|colspan|rowspan|width|height|align|valign|start|value|type|color|face|size|border|cellpadding|cellspacing|span)$/,SATTR=/^(class|d|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height|viewBox|preserveAspectRatio|points|transform|fill|fill-opacity|fill-rule|stroke|stroke-width|stroke-opacity|stroke-linecap|stroke-linejoin|stroke-dasharray|opacity|offset|stop-color|stop-opacity|font-size|font-family|font-weight|text-anchor|gradientUnits|gradientTransform)$/;
const mime=b=>b[0]===0x89?'image/png':b[0]===0xff&&b[1]===0xd8?'image/jpeg':b[0]===0x47?'image/gif':b[0]===0x52&&b[8]===0x57?'image/webp':b[0]===0x42&&b[1]===0x4d?'image/bmp':b[0]===0x3c||b[0]===0xef?'image/svg+xml':'';

async function parse(zip,light){
  const names=Object.keys(zip.files),low=new Map(names.map(n=>[n.toLowerCase(),n])),file=n=>zip.file(n)||zip.file(low.get(String(n).toLowerCase())||'\0');
  const text=async n=>{const f=file(n);if(!f)return null;const b=await f.async('uint8array');if(b[0]===0xFF&&b[1]===0xFE)return new TextDecoder('utf-16le').decode(b);if(b[0]===0xFE&&b[1]===0xFF)return new TextDecoder('utf-16be').decode(b);const enc=/encoding=["']([\w-]+)/i.exec(new TextDecoder('latin1').decode(b.subarray(0,200)))?.[1];try{return new TextDecoder(enc||'utf-8').decode(b)}catch{return new TextDecoder().decode(b)}};
  const xml=async n=>{const t=await text(n);if(t===null)return null;const d=new DOMParser().parseFromString(t.replace(/^\ufeff/,'').trimStart(),'application/xml');return d.querySelector('parsererror')?new DOMParser().parseFromString(t,'text/html'):d};
  const join=(base,h)=>{try{const u=new URL(h,'http://x/'+base.split('/').map(encodeURIComponent).join('/'));return u.host==='x'?[decodeURIComponent(u.pathname.slice(1)),decodeURIComponent(u.hash.slice(1))]:null}catch{return null}};
  const box=await xml('META-INF/container.xml'),opfN=at(all(box,'rootfile')[0],'full-path')||names.find(n=>/\.opf$/i.test(n)),opf=opfN&&await xml(opfN);if(!opf)throw new EpubError('EPUB 구조를 찾을 수 없습니다. 파일이 손상되었을 수 있습니다.');
  const enc=new Map();for(const e of all(await xml('META-INF/encryption.xml'),'EncryptedData'))enc.set(decodeURIComponent(at(all(e,'CipherReference')[0],'URI')).toLowerCase(),at(all(e,'EncryptionMethod')[0],'Algorithm'));
  const items=new Map();for(const i of all(all(opf,'manifest')[0],'item')){const p=join(opfN,at(i,'href'));if(p)items.set(at(i,'id'),{n:p[0],type:at(i,'media-type'),prop:at(i,'properties')})}
  const spineE=all(opf,'spine')[0],spine=all(spineE,'itemref').map(r=>({...items.get(at(r,'idref')),own:at(r,'properties')})).filter(i=>i.n&&(/html|svg/.test(i.type)||/\.x?html?$/i.test(i.n)));
  if(!spine.length)throw new EpubError('EPUB에서 본문을 찾을 수 없습니다.');
  if(spine.some(i=>enc.has(i.n.toLowerCase()))||(names.some(n=>/^META-INF\/(sinf|rights)\.xml$/i.test(n))&&enc.size))throw new EpubError('DRM으로 보호된 전자책입니다. 구입한 서점의 앱에서만 열 수 있습니다.');
  const meta=k=>all(all(opf,'metadata')[0],k).map(e=>e.textContent.trim()).filter(Boolean),fixed=all(opf,'meta').some(m=>at(m,'property')==='rendition:layout'&&/pre-paginated/.test(m.textContent)||at(m,'name')==='fixed-layout'&&at(m,'content')==='true');
  const ex=new Map(),lo=new Map();spine.forEach((s,i)=>{if(!ex.has(s.n))ex.set(s.n,i+1);const k=s.n.toLowerCase();if(!lo.has(k))lo.set(k,i+1)});const order={get:n=>ex.get(n)??lo.get(String(n).toLowerCase())}, // 이름이 똑같은 것을 먼저 찾고, 없으면 대소문자를 가리지 않는다
    urls={},blob=n=>urls[n]??=(async()=>{const f=file(n);if(!f)return'';const b=await f.async('uint8array'),t=mime(b);return t?URL.createObjectURL(new Blob([b],{type:t})):''})();
  const d={urls,fixed,meta:{title:meta('title')[0]||'',author:meta('creator').join(', '),publisher:meta('publisher')[0]||'',date:(meta('date')[0]||'').slice(0,10)},toc:[],chapters:[],css:[],lang:meta('language')[0]||''};
  // 목차
  const add=(t,h,base,lv)=>{const p=h&&join(base,h),n=p&&order.get(p[0]);t=t.replace(/\s+/g,' ').trim();if(n&&t)d.toc.push({t,n,id:p[1],lv})};
  const nav=[...items.values()].find(i=>/\bnav\b/.test(i.prop)),ncx=items.get(at(spineE,'toc'))||[...items.values()].find(i=>/ncx/.test(i.type));
  if(nav){const x=await xml(nav.n),navs=all(x,'nav'),k=navs.find(e=>[...e.attributes].some(a=>/type$/.test(a.name)&&/\btoc\b/.test(a.value)))||navs[0],walk=(ol,lv)=>{for(const li of [...ol?.children||[]].filter(c=>c.localName==='li')){const a=[...li.children].find(c=>c.localName==='a');if(a)add(a.textContent,at(a,'href'),nav.n,lv);walk([...li.children].find(c=>c.localName==='ol'),lv+1)}};walk(all(k,'ol')[0],0)}
  if(!d.toc.length&&ncx){const x=await xml(ncx.n),walk=(e,lv)=>{for(const p of [...e?.children||[]].filter(c=>c.localName==='navPoint')){const k=n=>[...p.children].find(c=>c.localName===n);add(k('navLabel')?.textContent||'',at(k('content'),'src'),ncx.n,lv);walk(p,lv+1)}};walk(all(x,'navMap')[0],0)}
  if(light)return{...d,spine,items,opf,opfN,file,text,join,enc,rtl:at(spineE,'page-progression-direction')==='rtl'}; // 나누기·합치기에는 뼈대만 쓴다
  // 책의 CSS: 선택자 앞에 장 표시를 붙여 앱 화면에 새지 않게 한다
  const sheets=new Map(),fontOK=n=>!enc.has(n.toLowerCase());
  const data=async n=>{const f=file(n);if(!f||!fontOK(n))return'';const b=await f.async('uint8array');if(b.length>6e6)return'';return'data:font/'+(/\.woff2$/i.test(n)?'woff2':/\.woff$/i.test(n)?'woff':/\.otf$/i.test(n)?'otf':'ttf')+';base64,'+await f.async('base64')};
  // 책의 클래스 이름에는 ep_를 붙인다. 앱도 row, tx, ch 같은 이름을 쓰므로 그대로 두면 앱의 꾸밈이 책에 붙는다. 책의 CSS도 같은 이름으로 바꾼다
  const ren=s=>s.trim().split(/\s+/).filter(Boolean).map(c=>'ep_'+c).join(' '),
    renSel=s=>s.replace(/\\[\s\S]|"(?:\\.|[^"\\])*"|\[class([~|^]?=)"((?:\\.|[^"\\])*)"|\.(?=[-_a-zA-Z\\\u0080-\uffff])/g,(m,op,v)=>m==='.'?'.ep_':op?(v?`[class${op}"${op==='='?ren(v):'ep_'+v}"`:m):m);
  async function css(t,base,cls,deep=0){
    t=t.replace(/\/\*[\s\S]*?\*\//g,'').replace(/@charset[^;]*;/gi,'');let pre='';
    for(const m of [...t.matchAll(/@import\s+(?:url\()?["']?([^"')\s;]+)["']?\)?[^;]*;/gi)]){const p=join(base,m[1]);if(p&&deep<4)pre+=await css(await text(p[0])||'',p[0],cls,deep+1);t=t.replace(m[0],'')}
    const seen=new Map();for(const m of t.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)){if(seen.has(m[0])||/^data:/i.test(m[2]))continue;const p=join(base,m[2]);seen.set(m[0],p?/\.(ttf|otf|woff2?)$/i.test(p[0])?await data(p[0]):await blob(p[0]):'')}
    for(const [k,v] of seen)t=t.split(k).join(v?`url("${v}")`:'url("data:,")');
    let s;try{s=new CSSStyleSheet();s.replaceSync(t)}catch{return pre}
    const sel=x=>{const o=[];let q=0,b='';for(const c of x){if('([' .includes(c))q++;if(')]'.includes(c))q--;if(c===','&&!q){o.push(b);b=''}else b+=c}o.push(b);return o.map(y=>{y=y.trim().replace(/^html\b[^\s>+~]*\s*[> ]?\s*(?=body\b)/i,'').replace(/^(html|body|:root)\b/i,'');return/^[\s>+~]/.test(y)||!y?`#pages .${cls}${y}`:`#pages .${cls}${/^[.#:\[]/.test(y)&&/^(html|body)/i.test(x.trim())?'':' '}${y}`}).join(',')};
    const out=rs=>[...rs].map(r=>{if(r.selectorText!==undefined&&r.style){if(/fixed|sticky/.test(r.style.position))r.style.position='static';return sel(renSel(r.selectorText)).replace(/#(?!pages)([\w-]+)/g,'[data-id="$1"]')+'{'+r.style.cssText+'}'}if(r.type===5)return/data:,/.test(r.cssText)?'':r.cssText;if(r.type===4)return`@media ${r.conditionText??r.media.mediaText}{${out(r.cssRules)}}`;return''}).join('\n');
    return pre+out(s.cssRules);
  }
  const jobs=[];
  function copy(node,to,C){
    for(const c of node.childNodes){
      if(c.nodeType===3||c.nodeType===4){to.append(c.data);continue}if(c.nodeType!==1)continue;
      const k=c.localName.toLowerCase();if(SKIP.has(k))continue;let e;
      if(SVG.has(k)&&(k==='svg'||C.svg)){
        e=document.createElementNS('http://www.w3.org/2000/svg',k==='lineargradient'?'linearGradient':k==='radialgradient'?'radialGradient':k);for(const a of c.attributes)if(SATTR.test(a.name)&&!/url\(|javascript:/i.test(a.value))e.setAttribute(a.name,a.name==='class'?ren(a.value):a.value);
        if(k==='image'){const h=[...c.attributes].find(a=>/href$/.test(a.name))?.value,p=h&&join(C.n,h);if(p)jobs.push(blob(p[0]).then(u=>u&&e.setAttribute('href',u)))}
        const was=C.svg;C.svg=true;copy(c,e,C);C.svg=was;to.append(e);continue;
      }
      if(k==='math'||C.math){e=document.createElementNS('http://www.w3.org/1998/Math/MathML',k==='annotation'||k==='annotation-xml'?'none':/^m[a-z]+$/.test(k)||k==='semantics'?k:'mrow');if(/^annotation/.test(k))continue;const was=C.math;C.math=true;copy(c,e,C);C.math=was;to.append(e);continue}
      if(!BLOCK.has(k)&&!INLINE.has(k)){copy(c,to,C);continue}
      e=el(k==='body'?'div':k);for(const a of c.attributes)if(ATTR.test(a.name)&&a.value.length<300)e.setAttribute(a.name,a.name==='class'?ren(a.value):a.value);
      const id=at(c,'id')||(k==='a'?at(c,'name'):'');if(id){e.dataset.id=id;e.id=`e${C.i}-${id}`}
      const st=at(c,'style');if(st&&!/url\(|expression|fixed/i.test(st))e.style.cssText=st;
      if(k==='img'){const p=join(C.n,at(c,'src'));e.alt=at(c,'alt')||'그림';jobs.push((p?blob(p[0]):Promise.resolve('')).then(async u=>{if(u){e.src=u;await e.decode?.().catch(()=>{})}else{const m=el('span','miss');m.textContent='[표시할 수 없는 그림]';e.replaceWith(m)}}))}
      if(k==='a'){const h=at(c,'href');if(/^(https?|mailto):/i.test(h)){e.href=h;e.target='_blank';e.rel='noopener'}else if(h){const p=join(C.n,h),n=p&&order.get(p[0]);if(n){e.href='#';e.dataset.go=n+'|'+p[1]}}}
      copy(c,e,C);to.append(e);
    }
  }
  // 글이 든 가장 안쪽 묶음에 표시를 달아 검색·주목·글자수가 문단처럼 다루게 한다
  function leaves(e){
    const kids=[...e.childNodes],isB=n=>n.nodeType===1&&(BLOCK.has(n.localName)||n.querySelector?.('p,div,li,h1,h2,h3,h4,h5,h6,blockquote,table'));
    if(!kids.some(isB)){if(e.textContent.trim()&&e.localName!=='p')e.dataset.p='';return}
    let run=[];const flush=()=>{if(run.some(n=>n.textContent.trim())){const s=el('span');s.dataset.p='';run[0].before(s);s.append(...run)}run=[]};
    for(const n of kids){if(isB(n)){flush();leaves(n)}else run.push(n)}flush();
  }
  for(let i=0;i<spine.length;i++){
    const it=spine[i],root=el('div','ep'),t=await text(it.n);let w=0,h=0;
    if(t!==null){
      let x=new DOMParser().parseFromString(t.replace(/^\ufeff/,'').trimStart(),'application/xhtml+xml');if(x.querySelector('parsererror'))x=new DOMParser().parseFromString(t.replace(/<(script|title|a|div|span|p|i|b)\b([^>]*)\/>/gi,'<$1$2></$1>'),'text/html');
      const body=all(x,'body')[0],C={n:it.n,i:i+1};
      if(body){
        root.className=('ep '+ren(at(body,'class'))).trim();const bs=at(body,'style');if(bs&&!/url\(|fixed/i.test(bs))root.style.cssText=bs;copy(body,root,C);if(at(body,'id')){root.dataset.id=at(body,'id')}
        const vp=all(x,'meta').find(m=>at(m,'name')==='viewport');if(vp){w=+(/width\s*=\s*(\d+)/.exec(at(vp,'content'))||[])[1]||0;h=+(/height\s*=\s*(\d+)/.exec(at(vp,'content'))||[])[1]||0}
        const use=async(key,src,base)=>{if(!sheets.has(key)){const c='es'+sheets.size;sheets.set(key,c);d.css.push(await css(src,base,c))}root.classList.add(sheets.get(key))};
        for(const s of [...all(x,'link'),...all(x,'style')]){if(s.localName==='style')await use(s.textContent,s.textContent,it.n);else if(/stylesheet/i.test(at(s,'rel'))&&!/alternate/i.test(at(s,'rel'))){const p=join(it.n,at(s,'href'));if(p&&file(p[0]))await use('f:'+p[0],await text(p[0]),p[0])}}
      }else if(x.documentElement?.localName==='svg')copy(x,root,{...C});
      const sv=root.querySelector('svg');if(!w&&sv?.getAttribute('viewBox')){const v=sv.getAttribute('viewBox').split(/[\s,]+/).map(Number);if(fixed){w=v[2];h=v[3]}}
      leaves(root);
    }
    const first=d.toc.find(e=>e.n===i+1),prev=d.toc.filter(e=>e.n<=i+1).at(-1),hd=root.querySelector('h1,h2,h3')?.textContent.replace(/\s+/g,' ').trim();
    d.chapters.push({root,w,h,name:first?.t||hd?.slice(0,60)||prev?.t||`${i+1}번째 부분`});
  }
  if(!d.toc.length)d.toc=d.chapters.map((c,i)=>({t:c.name,n:i+1,id:'',lv:0}));
  await Promise.all(jobs);return d;
}
// 읽기용: 책의 꾸밈을 걷어 내고 글과 그림만 남긴다
function plain(root){const c=root.cloneNode(true);c.className='';c.removeAttribute('style');for(const e of c.querySelectorAll('*')){e.removeAttribute('style');if(!e.closest('svg'))for(const a of['class','width','height','align','valign','color','face','size','border','cellpadding','cellspacing'])e.removeAttribute(a)}return c}
const release=d=>Object.values(d.urls).forEach(p=>p.then(u=>u&&URL.revokeObjectURL(u)));
return{parse,plain,release,EpubError};
})();
