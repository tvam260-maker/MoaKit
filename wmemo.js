// 주목 표시와 메모를 Word 문서(DOCX)에 형광펜과 Word 메모로 넣은 사본을 만든다. 누를 때 처음 불러온다.
// 표시한 글을 본문 XML에서 다시 찾아 그 글이 든 조각(run)만 나누고, 나머지는 건드리지 않는다. 글상자·각주·머리말 안은 Word가 메모를 받지 않아 뺀다.
window.WMemo=(()=>{
  const CT='http://schemas.openxmlformats.org/package/2006/content-types',PR='http://schemas.openxmlformats.org/package/2006/relationships',XS='http://www.w3.org/XML/1998/namespace';
  const STRICT='http://purl.oclc.org/ooxml/wordprocessingml/main',RT=ns=>ns===STRICT?'http://purl.oclc.org/ooxml/officeDocument/relationships/comments':'http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments';
  const HEAD='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',kids=e=>[...e.children],low=c=>{const l=c.toLowerCase();return l.length===c.length?l:c};
  const read=async(z,p)=>{const t=await z.file(p)?.async('string');if(!t)return null;const d=new DOMParser().parseFromString(t.replace(/^\ufeff/,''),'application/xml');if(d.querySelector('parsererror'))throw Error('xml '+p);return d};
  const write=(z,p,d)=>z.file(p,HEAD+new XMLSerializer().serializeToString(d).replace(/^\s*<\?xml[^>]*\?>\s*/,''),{createFolders:false});
  // rPr 안에서 highlight 뒤에 와야 하는 것들. 차례가 틀리면 Word가 파일이 손상되었다고 한다
  const AFTER=/^(u|effect|bdr|shd|fitText|vertAlign|rtl|cs|em|lang|eastAsianLayout|specVanish|oMath|rPrChange)$/;

  // 본문 전체의 글자: 공백을 뺀 문자열과, 글자마다 그 자리 {r: 조각, e: 요소, n: Text 노드, i}
  function letters(doc,W){
    let s='';const U=[],put=(c,u)=>{if(!/\s/.test(c)){s+=low(c);U.push(u)}};
    const run=r=>{for(const e of kids(r))if(e.namespaceURI===W){if(e.localName==='t'){e.normalize();for(const n of e.childNodes)if(n.nodeType===3||n.nodeType===4)for(let i=0;i<n.data.length;i++)put(n.data[i],{r,e,n,i})}else if(e.localName==='noBreakHyphen')put('‑',{r,e})}};
    const walk=q=>{for(const e of kids(q))if(e.namespaceURI===W){if(e.localName==='r')run(e);else if(!/^(del|moveFrom|pPr|tblPr|trPr|tcPr|sectPr|sdtPr)$/.test(e.localName))walk(e)}};
    walk(doc.getElementsByTagNameNS(W,'body')[0]);return{s,U};
  }
  // 같은 글이 여럿이면 앞뒤 문맥이 가장 많이 맞는 곳, 그것도 같으면 문서에서의 비율(at)이 가까운 곳
  function find(s,m){
    const q=m.q;if(!q)return null;const pre=m.pre||'',post=m.post||'',N=q.length;let best=null,k=0;
    for(let i=s.indexOf(q);i>=0&&k++<5000;i=s.indexOf(q,i+1)){let a=0,b=0;while(a<pre.length&&s[i-1-a]===pre[pre.length-1-a])a++;while(b<post.length&&s[i+N+b]===post[b])b++;
      const v=a+b,d=Math.abs(i/s.length-(m.at??0));if(!best||v>best.v||v===best.v&&d<best.d)best={i,j:i+N,v,d}}
    return best;
  }
  // 조각을 e(또는 e의 i번째 글자) 앞에서 둘로 나누고 뒤 조각을 돌려준다. 앞에 아무것도 없으면 나누지 않는다
  function cut(u,i,W){
    const{r,e,n}=u,inner=n&&i>0,moved=[];
    if(inner&&i>=n.data.length)for(let x=e.nextSibling;x;x=x.nextSibling)moved.push(x);
    else{let x=inner?e.nextSibling:e;if(!inner&&!kids(r).some(k=>k!==e&&k.localName!=='rPr'&&k.compareDocumentPosition(e)&4))return r;for(;x;x=x.nextSibling)moved.push(x)}
    const mid=inner&&i<n.data.length;if(!mid&&!moved.length)return null;
    const R=r.cloneNode(false),P=kids(r).find(k=>k.localName==='rPr');for(const a of[...R.attributes])if(/^(paraId|textId)$/.test(a.localName))R.removeAttributeNode(a);if(P)R.append(P.cloneNode(true));
    if(mid){const t=e.cloneNode(false);t.append(r.ownerDocument.createTextNode(n.data.slice(i)));n.data=n.data.slice(0,i);for(const y of[e,t])y.setAttributeNS(XS,'xml:space','preserve');R.append(t)}
    R.append(...moved);r.after(R);return R;
  }
  const when=id=>{const t=parseInt(String(id).slice(0,8),36),d=new Date(t>1.5e12&&t<4e12?t:Date.now()),p=x=>String(x).padStart(2,'0');return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`};
  const clean=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g,'');

  // marks: [{q, pre, post, at, memo, id}] → {blob, put: 넣은 표시, memos: 넣은 메모, lost: 자리를 찾지 못한 표시}
  async function make(bytes,marks,author='MoaReads'){
    const z=await JSZip.loadAsync(bytes),path=Object.keys(z.files).find(n=>/^word\/document\d*\.xml$/.test(n));if(!path)throw Error('no document');
    const doc=await read(z,path),W=doc.documentElement.namespaceURI,pre=doc.documentElement.prefix||'w',mk=(d,n,a={})=>{const e=d.createElementNS(W,pre+':'+n);for(const k in a)e.setAttributeNS(W,pre+':'+k,a[k]);return e};
    const{s,U}=letters(doc,W),hit=[],lost=[];for(const m of marks){const f=find(s,m);f?hit.push({m,...f}):lost.push(m)}
    // 메모 목록: 이미 있으면 뒤에 더한다
    const rp=path.replace(/([^/]+)$/,'_rels/$1.rels'),rels=await read(z,rp)||new DOMParser().parseFromString(`<Relationships xmlns="${PR}"/>`,'application/xml'),R=[...rels.getElementsByTagNameNS(PR,'Relationship')],old=R.find(r=>/\/comments$/.test(r.getAttribute('Type')));
    const cp=old?old.getAttribute('Target').replace(/^\//,'').replace(/^(?!word\/)/,'word/'):'word/comments.xml',C=old&&await read(z,cp)||new DOMParser().parseFromString(`<${pre}:comments xmlns:${pre}="${W}"/>`,'application/xml');
    let id=Math.max(-1,...['comment','commentRangeStart','commentReference'].flatMap(n=>[...C.getElementsByTagNameNS(W,n),...doc.getElementsByTagNameNS(W,n)]).map(e=>+e.getAttributeNS(W,'id')||0)),memos=0;const notes=[];
    // 뒤에서부터 넣어야 앞쪽 글자의 자리가 그대로 남는다
    hit.sort((a,b)=>b.i-a.i);
    for(const h of hit){
      const a=U[h.i],b=U[h.j-1];if(b.n)cut(b,b.i+1,W);else if(b.e.nextElementSibling)cut({r:b.r,e:b.e.nextElementSibling},0,W);
      const first=cut(a,a.n?a.i:0,W)||a.r,last=b.r===a.r?first:b.r;
      const span=[];for(const r of doc.getElementsByTagNameNS(W,'r')){if(r===first||span.length)span.push(r);if(r===last)break}
      if(!h.m.plain)for(const r of span){ // plain: 문단 전체에 단 메모. 형광펜은 칠하지 않는다
        if(!kids(r).some(e=>/^(t|noBreakHyphen|tab|sym)$/.test(e.localName)))continue;let P=kids(r).find(e=>e.localName==='rPr');if(!P)r.prepend(P=mk(doc,'rPr'));if(kids(P).some(e=>e.localName==='highlight'))continue;const H=mk(doc,'highlight',{val:'yellow'}),q=kids(P).find(e=>AFTER.test(e.localName));q?q.before(H):P.append(H)}
      if(h.m.memo){id++;memos++;first.before(mk(doc,'commentRangeStart',{id}));const E=mk(doc,'commentRangeEnd',{id}),X=mk(doc,'r');X.append(mk(doc,'commentReference',{id}));last.after(E,X);
        const c=mk(C,'comment',{id,author,date:when(h.m.id),initials:'M'});for(const l of clean(h.m.memo).split('\n')){const p=mk(C,'p'),r=mk(C,'r'),t=mk(C,'t');t.setAttributeNS(XS,'xml:space','preserve');t.textContent=l;r.append(t);p.append(r);c.append(p)}notes.push(c)}
    }
    write(z,path,doc);
    if(memos){
      C.documentElement.append(...notes.reverse());write(z,cp,C);
      if(!old){let k=1;while(R.some(r=>r.getAttribute('Id')==='rIdMoa'+k))k++;const r=rels.createElementNS(PR,'Relationship');r.setAttribute('Id','rIdMoa'+k);r.setAttribute('Type',RT(W));r.setAttribute('Target','comments.xml');rels.documentElement.append(r);write(z,rp,rels);
        const T=await read(z,'[Content_Types].xml');if(![...T.getElementsByTagNameNS(CT,'Override')].some(o=>o.getAttribute('PartName')==='/word/comments.xml')){const o=T.createElementNS(CT,'Override');o.setAttribute('PartName','/word/comments.xml');o.setAttribute('ContentType','application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml');T.documentElement.append(o);write(z,'[Content_Types].xml',T)}}
    }
    return{blob:await z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),put:hit.length,memos,lost};
  }
  return{make};
})();
