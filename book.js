// 전자책(EPUB)을 장 단위로 나누고, 여러 권을 한 권으로 묶는다. Book.bind([{file, ranges?:[[a,b]]}]) → Blob(EPUB 3, EPUB 2용 목차 포함)
const Book=(()=>{
  const esc=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),url=p=>p.split('/').map(encodeURIComponent).join('/'),isHtml=i=>/html/.test(i.type)||/\.x?html?$/i.test(i.n),STORE=/\.(jpe?g|png|gif|webp|woff2?|mp3|mp4|m4a)$/i;
  // 본문과 꾸밈 파일이 쓰는 다른 파일을 따라가며 모은다
  // 이름이 똑같은 파일을 먼저 찾고, 없으면 대소문자를 가리지 않고 찾는다
  const names=b=>{const ex=new Map(),lo=new Map();for(const i of b.items.values()){if(!ex.has(i.n))ex.set(i.n,i);const k=i.n.toLowerCase();if(!lo.has(k))lo.set(k,i)}return{get:n=>n==null?undefined:ex.get(n)||lo.get(String(n).toLowerCase())}};
  async function reach(b,docs){
    const by=names(b),spine=new Set(b.spine.map(s=>s.n)),keep=new Set(docs.map(d=>d.n)),Q=[...keep];
    while(Q.length){const k=Q.pop(),i=by.get(k);if(!i||!(isHtml(i)||/css|svg/.test(i.type)||/\.(css|svg)$/i.test(i.n)))continue;const t=await b.text(i.n)||'';
      for(const m of t.matchAll(/(?:\b(?:src|href|poster|data)\s*=\s*(["'])(.*?)\1)|url\(\s*(["']?)(.*?)\3\s*\)|@import\s+(["'])(.*?)\5/gi)){const h=(m[2]??m[4]??m[6]??'').replace(/&amp;/g,'&');if(!h||/^(data|https?|mailto|javascript):|^#/i.test(h))continue;const p=by.get(b.join(i.n,h)?.[0])?.n;if(p&&!keep.has(p)&&!spine.has(p)){keep.add(p);Q.push(p)}}}
    return keep;
  }
  async function bind(L,say=()=>{}){
    const B=[];for(const[k,x]of L.entries()){say(`책을 살펴보는 중… ${k+1}/${L.length}`);let z;try{z=await JSZip.loadAsync(await x.file.arrayBuffer())}catch{throw new Epub.EpubError(`"${x.file.name}"을 열 수 없습니다.`)}let b;try{b=await Epub.parse(z,true)}catch(e){throw e instanceof Epub.EpubError?new Epub.EpubError(L.length>1?`"${x.file.name}": ${e.message}`:e.message):e}b.name=x.file.name.replace(/\.epub$/i,'');b.pick=x.ranges?b.spine.map((s,i)=>i).filter(i=>x.ranges.some(([a,c])=>i>=a&&i<=c)):b.spine.map((s,i)=>i);B.push(b)}
    const many=B.length>1,out=new JSZip(),man=[],spine=[],toc=[],used=new Set();let cover='';out.file('mimetype','application/epub+zip',{compression:'STORE'});
    for(const[k,b]of B.entries()){
      say(`책을 묶는 중… ${k+1}/${B.length}`);const dir=many?`b${k+1}/`:'',all=[...b.items.values()],docs=b.pick.map(i=>b.spine[i]),whole=b.pick.length===b.spine.length,cid=[...b.opf.getElementsByTagNameNS('*','meta')].find(m=>m.getAttribute('name')==='cover')?.getAttribute('content'),cov=all.find(i=>/\bcover-image\b/.test(i.prop))||b.items.get(cid);
      const keep=whole?new Set(all.map(i=>i.n)):await reach(b,docs);if(!k&&cov&&/^image/.test(cov.type))keep.add(cov.n);const ids=new Map();let q=0;
      for(const i of all){if(ids.has(i.n)||!keep.has(i.n)||/ncx/.test(i.type)||/\bnav\b/.test(i.prop)&&!b.spine.some(s=>s.n===i.n)||b.enc.has(i.n.toLowerCase()))continue;const f=b.file(i.n);if(!f)continue;const p=dir+i.n,id=`i${k+1}_${++q}`,isC=!k&&cov===i&&/^image/.test(i.type);ids.set(i.n,id);used.add(p);if(isC)cover=id;
        out.file(p,await f.async('uint8array'),STORE.test(p)?{compression:'STORE'}:{});const pr=i.prop.split(/\s+/).filter(x=>/^(svg|mathml|scripted|remote-resources)$/.test(x)).concat(isC?['cover-image']:[]).join(' ');man.push(`<item id="${id}" href="${esc(url(p))}" media-type="${esc(i.type||'application/octet-stream')}"${pr?` properties="${pr}"`:''}/>`)}
      const href=(n,id)=>{const s=b.spine[n-1],p=dir+s.n;return url(p)+(id?'#'+encodeURIComponent(id):'')};
      for(const i of b.pick){const s=b.spine[i],id=ids.get(s.n);if(!id)continue;const lay=B.some(x=>x.fixed!==B[0].fixed)?`rendition:layout-${b.fixed?'pre-paginated':'reflowable'}`:/rendition:layout-\S+/.exec(s.own||'')?.[0]||'',pg=/page-spread-(left|right)/.exec(s.own||'')?.[0]||'';spine.push(`<itemref idref="${id}"${lay||pg?` properties="${[lay,pg].filter(Boolean).join(' ')}"`:''}/>`)}
      const has=new Set(b.pick.map(i=>i+1)),E=b.toc.filter(t=>has.has(t.n));let base=many?1:0;if(many)toc.push({t:b.meta.title||b.name,h:href(b.pick[0]+1),lv:0});
      if(E.length){const min=Math.min(...E.map(e=>e.lv));for(const e of E)toc.push({t:e.t,h:href(e.n,e.id),lv:e.lv-min+base})}else if(!many)b.pick.forEach((i,j)=>toc.push({t:`${j+1}`,h:href(i+1),lv:0}));
    }
    let lv=-1;for(const t of toc){t.lv=Math.min(t.lv,lv+1);lv=t.lv} // 단계를 건너뛰지 않게 한다
    const tree=()=>{const root={c:[]},st=[root];for(const t of toc){const n={...t,c:[]};st.length=t.lv+1;st[t.lv].c.push(n);st[t.lv+1]=n}return root.c},T=tree(),li=L=>`<ol>${L.map(n=>`<li><a href="${esc(n.h)}">${esc(n.t)}</a>${n.c.length?li(n.c):''}</li>`).join('')}</ol>`;let po=0;const np=L=>L.map(n=>`<navPoint id="n${++po}" playOrder="${po}"><navLabel><text>${esc(n.t)}</text></navLabel><content src="${esc(n.h)}"/>${np(n.c)}</navPoint>`).join('');
    const F=B[0],t0=F.meta.title||F.name,title=many?`${t0} 외 ${B.length-1}권`:t0,lang=F.lang||'ko',uid='urn:uuid:'+(crypto.randomUUID?.()||'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(+c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>+c/4).toString(16))),au=[...new Set(B.map(b=>b.meta.author).filter(Boolean))];
    // 원래 책에 같은 이름의 파일이 있으면 새로 만드는 쪽이 다른 이름을 쓴다. 그래야 본문의 링크가 그대로 맞는다
    const free=n=>{let k=n,q=1;const L=new Set([...used].map(x=>x.toLowerCase()));while(L.has(k.toLowerCase()))k=`moakit${q++>1?q-1:''}-`+n;return k},NAV=free('nav.xhtml'),NCX=free('toc.ncx'),OPF=free('book.opf');
    out.file('META-INF/container.xml',`<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="${OPF}" media-type="application/oebps-package+xml"/></rootfiles></container>`);
    out.file(NAV,`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${esc(lang)}" xml:lang="${esc(lang)}"><head><title>${esc(title)}</title></head><body><nav epub:type="toc" id="toc"><h1>차례</h1>${li(T)}</nav></body></html>`);
    out.file(NCX,`<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${uid}"/></head><docTitle><text>${esc(title)}</text></docTitle><navMap>${np(T)}</navMap></ncx>`);
    out.file(OPF,`<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">${uid}</dc:identifier><dc:title>${esc(title)}</dc:title><dc:language>${esc(lang)}</dc:language>${au.map(a=>`<dc:creator>${esc(a)}</dc:creator>`).join('')}<meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z/,'Z')}</meta>${F.fixed&&B.every(b=>b.fixed)?'<meta property="rendition:layout">pre-paginated</meta>':''}${cover?`<meta name="cover" content="${cover}"/>`:''}</metadata><manifest><item id="nav" href="${NAV}" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="${NCX}" media-type="application/x-dtbncx+xml"/>${man.join('')}</manifest><spine toc="ncx"${F.rtl?' page-progression-direction="rtl"':''}>${spine.join('')}</spine></package>`);
    return out.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/epub+zip'});
  }
  return{bind};
})();
