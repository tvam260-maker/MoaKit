const Edit=(()=>{
  const LOCK='▣',BR='⏎',SPLIT='\uFFFF',W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  class EditError extends Error{}
  const kids=e=>[...e.children],isText=n=>n.nodeType===3||n.nodeType===4;
  // 문단을 글자 단위로 편다: {c: 보이는 글자, n: Text 노드, i: 위치} 또는 {c, el: 요소}
  function units(p,x){
    const U=[],tok=(c,el)=>U.push({c,el}),chars=t=>{for(let i=0;i<t.data.length;i++){const c=t.data[i];U.push({c:/[\n\r\t]/.test(c)?' ':c,n:t,i})}};
    if(x){
      const run=r=>{for(const e of kids(r))switch(e.localName){case't':for(const n of e.childNodes)if(isText(n))chars(n);break;case'tab':case'ptab':tok('\t',e);break;case'br':tok(/page|column/.test(e.getAttributeNS(W,'type')||'')?LOCK:BR,e);break;case'cr':tok(BR,e);break;case'noBreakHyphen':tok('‑',e);break;case'sym':case'footnoteReference':case'endnoteReference':case'drawing':case'pict':case'object':case'AlternateContent':case'ruby':tok(LOCK,e)}};
      const walk=q=>{for(const e of kids(q))switch(e.localName){case'r':run(e);break;case'hyperlink':case'ins':case'moveTo':case'smartTag':case'sdt':case'sdtContent':case'fldSimple':case'customXml':walk(e);break;case'oMath':case'oMathPara':tok(LOCK,e)}};walk(p);
    }else for(const r of kids(p))if(r.localName==='run')for(const e of kids(r)){
      if(e.localName==='t'){let del=false;for(const n of e.childNodes){if(isText(n)){if(!del)chars(n);continue}switch(n.localName){case'lineBreak':tok(BR,n);break;case'tab':tok('\t',n);break;case'nbSpace':case'fwSpace':tok('\u00a0',n);break;case'hyphen':tok('‑',n);break;case'deleteBegin':del=true;break;case'deleteEnd':del=false}}}
      else if(e.localName==='ctrl'){if(kids(e).some(k=>/^(footNote|endNote|autoNum|newNum)$/.test(k.localName)))tok(LOCK,e)}
      else if(!/^(secPr|markpen|trackchange)/i.test(e.localName))tok(LOCK,e);
    }
    return U;
  }
  const str=U=>U.map(u=>u.c).join('');
  const TOK=/[▣⏎\t\u00a0‑]/;
  function diff(a,b){let s=0,e=0;const n=Math.min(a.length,b.length);while(s<n&&a[s]===b[s])s++;while(e<n-s&&a[a.length-1-e]===b[b.length-1-e])e++;const lo=c=>c>='\uDC00'&&c<='\uDFFF';if(s&&(lo(a[s]||'')||lo(b[s]||'')))s--;if(e&&lo(a[a.length-e]||''))e--;return[s,a.length-e,b.slice(s,b.length-e)]}
  async function open(bytes,name){
    const zip=await JSZip.loadAsync(bytes),names=Object.keys(zip.files),x=!!zip.file('word/document.xml')||names.some(n=>/^word\/document\d*\.xml$/.test(n));
    if(!x&&zip.file('META-INF/manifest.xml')&&/encryption-data/i.test(await zip.file('META-INF/manifest.xml').async('string')))throw new EditError("Password-protected documents cannot be edited.");
    const paths=x?names.filter(n=>/^word\/document\d*\.xml$/.test(n)).slice(0,1):names.filter(n=>/^Contents\/section\d+\.xml$/i.test(n)).sort((a,b)=>parseInt(a.replace(/\D/g,''))-parseInt(b.replace(/\D/g,'')));
    if(!paths.length)throw new EditError("The text was not found, so this cannot be edited.");
    const d={zip,x,name,parts:[],undo:[],count:0,styles:{}};
    if(x){const s=await zip.file('word/styles.xml')?.async('string');if(s)for(const e of new DOMParser().parseFromString(s,'application/xml').getElementsByTagNameNS(W,'style')){const n=e.getElementsByTagNameNS(W,'name')[0]?.getAttributeNS(W,'val')||'',m=/^(?:heading|제목)\s*(\d)/i.exec(n);d.styles[e.getAttributeNS(W,'styleId')]=m?+m[1]:/^(title|제목)$/i.test(n)?1:0}}
    for(const path of paths){const t=await zip.file(path).async('string'),dom=new DOMParser().parseFromString(t.replace(/^\ufeff/,''),'application/xml');if(dom.querySelector('parsererror'))throw new EditError("The document structure could not be read, so it cannot be edited.");d.parts.push({path,dom,decl:/^\ufeff?\s*(<\?xml[^>]*\?>\s*)/.exec(t)?.[1]||'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',dirty:false})}
    return d;
  }
  // 고칠 수 있는 문단: 본문과 표 안. 글상자·각주·머리말 안은 뺀다
  function paras(d){
    const o=[];for(const part of d.parts)for(const p of part.dom.getElementsByTagNameNS('*','p')){
      let cell=false,skip=!(d.x?p.namespaceURI===W:true);for(let e=p.parentNode;e&&e.nodeType===1&&!skip;e=e.parentNode){if(d.x?/^(txbxContent|Fallback|del|moveFrom)$/.test(e.localName):/^(ctrl|drawText|caption)$/.test(e.localName))skip=true;if(e.localName==='tc')cell=true}
      if(!skip)o.push({p,part,cell});
    }return o;
  }
  const text=(d,it)=>str(units(it.p,d.x));
  function look(d,it){if(!d.x)return{};const P=kids(it.p).find(e=>e.localName==='pPr'),g=n=>P&&kids(P).find(e=>e.localName===n);return{h:d.styles[g('pStyle')?.getAttributeNS(W,'val')]||(g('outlineLvl')?+g('outlineLvl').getAttributeNS(W,'val')+1:0),li:!!g('numPr')}}
  // 되돌리기용 기록. 노드를 복제하지 않고 원래 노드와 순서를 적어 두어, 여러 번 겹쳐 고쳐도 차례로 되돌아간다
  const XS='http://www.w3.org/XML/1998/namespace',snap=n=>n.nodeType===1?{n,k:[...n.childNodes].map(snap),sp:n.getAttributeNS(XS,'space')}:{n,d:n.data},back=q=>{if(q.k){q.k.forEach(back);if([...q.n.childNodes].some((c,i)=>c!==q.k[i]?.n)||q.n.childNodes.length!==q.k.length)q.n.replaceChildren(...q.k.map(c=>c.n));if(q.sp===null)q.n.removeAttributeNS(XS,'space');else if(q.n.getAttributeNS(XS,'space')!==q.sp)q.n.setAttributeNS(XS,'xml:space',q.sp)}else if(q.n.data!==q.d)q.n.data=q.d};
  function setText(n,s,x){n.data=s;if(x)n.parentNode.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve')}
  function commit(d,it,next){
    const{p,part}=it,U=units(p,d.x),old=str(U);next=next.replace(/\r\n?/g,'\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\uFFFE\uFFFF]/g,'');if(next===old)return null;
    const locks=s=>[...s].filter(c=>c===LOCK).length;if(locks(old)!==locks(next))throw new EditError(`${LOCK} marks a picture, table or footnote. It cannot be deleted or added.`);
    // 같은 표시들이 그대로 있으면 그 사이사이를 따로 견주고, 달라졌으면 잠긴 표시만 기준으로 견준다
    const seq=s=>[...s].filter(c=>TOK.test(c)).join(''),re=seq(old)===seq(next)?/[▣⏎\t\u00a0‑]/:/▣/,ins=new Map(),gone=new Set();
    const a=old.split(re),b=next.split(re);let at=0;
    a.forEach((s,k)=>{if(s!==b[k]){const[i,j,t]=diff(s,b[k]);for(let q=i;q<j;q++)gone.add(at+q);if(t)ins.set(at+i,t.replace(/[\n⏎]/g,SPLIT).replace(/\t/g,' '))}at+=s.length+1});
    const old0=snap(p),buf=new Map(),fresh=[];for(const u of U)if(u.n&&!buf.has(u.n))buf.set(u.n,'');
    for(let i=0;i<=U.length;i++){
      const t=ins.get(i);if(t!==undefined){const l=U[i-1],r=U[i];if(gone.has(i)&&r.n)buf.set(r.n,buf.get(r.n)+t);else if(l?.n)buf.set(l.n,buf.get(l.n)+t);else if(r?.n)buf.set(r.n,buf.get(r.n)+t);else fresh.push([l,r,t])}
      const u=U[i];if(u&&!gone.has(i)){if(u.n)buf.set(u.n,buf.get(u.n)+u.n.data[u.i])}
    }
    for(const[l,r,t]of fresh)newText(d,p,l,r,t);
    for(const i of gone)U[i].el?.remove();
    for(const[n,s]of buf)if(s!==n.data)setText(n,s,d.x);
    if(!d.x)for(const e of kids(p))if(e.localName==='linesegarray')e.remove(); // 한글이 줄 배치를 다시 계산하게 한다
    const made=split(d,p);part.dirty=true;d.count++;d.undo.push({part,p,old0,made});return made;
  }
  function newText(d,p,l,r,t){
    const doc=p.ownerDocument,near=l?.el||r?.el,ns=p.namespaceURI,pre=p.prefix?p.prefix+':':'';let run=near;while(run&&run!==p&&run.localName!==(d.x?'r':'run'))run=run.parentNode;if(run===p)run=null;
    const T=doc.createElementNS(ns,pre+'t'),n=doc.createTextNode('');T.append(n);
    if(d.x){
      const R=doc.createElementNS(ns,pre+'r'),src=run||kids(p).find(e=>e.localName==='r'),P=kids(p).find(e=>e.localName==='pPr'),rp=(src&&kids(src).find(e=>e.localName==='rPr'))||(P&&kids(P).find(e=>e.localName==='rPr'));
      if(rp){const c=rp.cloneNode(true);for(const e of kids(c))if(/^(ins|del|rPrChange|vertAlign|rStyle)$/.test(e.localName))e.remove();R.append(c)}R.append(T);
      if(run)l?.el?run.after(R):run.before(R);else if(near)l?.el?near.after(R):near.before(R);else p.append(R);
    }else{
      if(run&&near.parentNode===run)l?.el?near.after(T):near.before(T);else if(near)l?.el?near.after(n):near.before(n);
      else{let q=kids(p).filter(e=>e.localName==='run').at(-1);if(!q){q=doc.createElementNS(ns,pre+'run');q.setAttribute('charPrIDRef','0');p.prepend(q)}q.append(T)}
    }
    setText(n,t,d.x&&n.parentNode.localName==='t');
  }
  // Enter를 넣은 자리에서 문단을 나눈다. 새 문단은 앞 문단의 모양을 물려받는다
  function split(d,p){
    const out=[p];for(let g=0;g<2000;g++){
      const q=out.at(-1),u=units(q,d.x).find(u=>u.c===SPLIT);if(!u)break;const t=u.n,i=u.i,doc=q.ownerDocument;t.data=t.data.slice(0,i)+t.data.slice(i+1);
      const r=doc.createRange();r.setStart(t,i);r.setEnd(q,q.childNodes.length);let run=t;while(run.localName!=='r'&&run.localName!=='run')run=run.parentNode;
      const f=r.extractContents(),n=q.cloneNode(false);for(const a of[...n.attributes])if(/^(paraId|textId)$/.test(a.localName))n.removeAttributeNode(a);if(!d.x)for(const k of['pageBreak','columnBreak'])if(n.hasAttribute(k))n.setAttribute(k,'0');
      if(d.x){const P=kids(q).find(e=>e.localName==='pPr');if(P){const c=P.cloneNode(true);n.append(c);for(const e of kids(P))if(e.localName==='sectPr')e.remove();for(const e of kids(c))if(e.localName==='pageBreakBefore')e.remove()}
        const rp=kids(run).find(e=>e.localName==='rPr'),first=f.querySelector?[...f.querySelectorAll('*')].find(e=>e.localName==='r'):null;if(rp&&first&&!kids(first).some(e=>e.localName==='rPr'))first.prepend(rp.cloneNode(true))}
      n.append(f);q.after(n);out.push(n);
    }return out;
  }
  function remove(d,it){
    const{p,part}=it,s=str(units(p,d.x));if(s.includes(LOCK))throw new EditError("A paragraph with a picture, table or footnote cannot be deleted.");
    const deep=n=>[...p.getElementsByTagNameNS('*',n)].length;if(deep('sectPr')||deep('secPr'))throw new EditError("This paragraph holds page settings and cannot be deleted. Delete only its text.");
    if(it.cell&&kids(p.parentNode).filter(e=>e.localName==='p').length<2)throw new EditError("A table cell needs at least one paragraph. Delete only its text.");
    const u={part,p,parent:p.parentNode,after:p.nextSibling};p.remove();part.dirty=true;d.count++;d.undo.push(u);
  }
  function undo(d){const u=d.undo.pop();if(!u)return null;if(u.made){u.made.slice(1).forEach(e=>e.remove());back(u.old0)}else u.parent.insertBefore(u.p,u.after);d.count--;return u.p}
  // 저장하지 않은 수정을 따로 보관하고 되살리는 데 쓴다
  const serial=q=>q.decl+new XMLSerializer().serializeToString(q.dom).replace(/^\s*<\?xml[^>]*\?>\s*/,'');
  const draft=d=>Object.fromEntries(d.parts.filter(q=>q.dirty).map(q=>[q.path,serial(q)]));
  function restore(d,m,n){for(const q of d.parts)if(m[q.path]){q.dom=new DOMParser().parseFromString(m[q.path],'application/xml');q.dirty=true}d.count=n;d.undo=[]}
  const MIME={docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',hwpx:'application/hwp+zip'};
  async function save(d){
    for(const q of d.parts)if(q.dirty)d.zip.file(q.path,serial(q),{createFolders:false});
    if(!d.x&&d.zip.file('mimetype'))d.zip.file('mimetype',await d.zip.file('mimetype').async('uint8array'),{compression:'STORE',createFolders:false});
    return d.zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:MIME[d.x?'docx':'hwpx']});
  }

  /* ---------- 새 글 → DOCX ---------- */
  const esc=s=>s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\uFFFE\uFFFF]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  async function fromMd(src){
    const x=new DOMParser().parseFromString('<body>'+Web.md(src)+'</body>','text/html').body,nums=[],BLK=/^(p|h[1-6]|ul|ol|li|table|pre|blockquote|hr|div|section|article|header|footer|main|details|summary|dl|dt|dd|center)$/;let out='';
    const rp=f=>{const s=(f.b?'<w:b/>':'')+(f.i?'<w:i/>':'')+(f.s?'<w:strike/>':'')+(f.u?'<w:color w:val="1F5FA8"/><w:u w:val="single"/>':'')+(f.sup?'<w:vertAlign w:val="superscript"/>':'');return(f.c?'<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>':'')+s},wrap=s=>s?`<w:rPr>${s}</w:rPr>`:'';
    function runs(n,f,pre){
      let o='';for(const c of n.childNodes){
        if(c.nodeType===3){const L=pre?c.data.split('\n'):[c.data.replace(/\s+/g,' ')];L.forEach((t,i)=>{if(i)o+='<w:r><w:br/></w:r>';if(t)o+=`<w:r>${wrap(rp(f))}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`});continue}
        if(c.nodeType!==1||/^(script|style|ul|ol|table)$/.test(c.localName)||c.textContent==='↩')continue;const k=c.localName;
        if(k==='br')o+='<w:r><w:br/></w:r>';else if(k==='img')o+=runs({childNodes:[document.createTextNode(`[Picture: ${c.alt||"Untitled"}]`)]},f);
        else{o+=runs(c,{...f,b:f.b||/^(strong|b|th)$/.test(k),i:f.i||/^(em|i)$/.test(k),s:f.s||/^(del|s)$/.test(k),c:f.c||k==='code',u:f.u||k==='a'&&/^https?:/.test(c.getAttribute('href')||''),sup:f.sup||k==='sup'},pre);if(k==='a'){const h=c.getAttribute('href')||'';if(/^https?:/.test(h)&&h!==c.textContent)o+=runs({childNodes:[document.createTextNode(` (${h})`)]},f)}}
      }return o}
    const para=(r,pp='')=>`<w:p>${pp?`<w:pPr>${pp}</w:pPr>`:''}${r}</w:p>`;
    // 줄 안의 글과 덩어리가 섞여 있으면 글은 모아 문단으로 만든다
    function block(n,ctx={}){
      let line=[],used=false;const pp=()=>{let s=ctx.style?`<w:pStyle w:val="${ctx.style}"/>`:'';if(ctx.num)s+=used?`<w:ind w:left="${(ctx.lv+1)*400}"/>`:`<w:numPr><w:ilvl w:val="${ctx.lv}"/><w:numId w:val="${ctx.num}"/></w:numPr>`;used=true;return s},flush=()=>{if(line.some(c=>c.nodeType===1||c.data?.trim())){const w=document.createElement('p');w.append(...line.map(c=>c.cloneNode(true)));w.normalize();if(w.firstChild?.nodeType===3)w.firstChild.data=w.firstChild.data.trimStart();if(w.lastChild?.nodeType===3)w.lastChild.data=w.lastChild.data.trimEnd();out+=para(runs(w,{}),pp())}line=[]};
      for(const c of n.childNodes){
        if(c.nodeType!==1||!BLK.test(c.localName)){line.push(c);continue}flush();const k=c.localName;
        if(/^h\d/.test(k))out+=para(runs(c,{}),`<w:pStyle w:val="Heading${Math.min(4,+k[1])}"/>`);
        else if(k==='p')out+=para(runs(c,{}),pp());
        else if(k==='pre')out+=para(runs(c,{},true),'<w:pStyle w:val="Code"/>');
        else if(k==='hr')out+=para('','<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr>');
        else if(k==='blockquote')block(c,{style:'Quote'});
        else if(k==='ul'||k==='ol'){const lv=Math.min(4,ctx.num?ctx.lv+1:0);nums.push({ol:k==='ol',start:+c.getAttribute('start')||1});const id=nums.length;for(const li of c.children)block(li,{num:id,lv})}
        else if(k==='table'){
          const R=[...c.querySelectorAll('tr')],n=Math.max(1,...R.map(r=>r.children.length)),w=Math.floor(9000/n);out+=`<w:tbl><w:tblPr><w:tblW w:w="${w*n}" w:type="dxa"/><w:tblBorders>${['top','left','bottom','right','insideH','insideV'].map(b=>`<w:${b} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(n)}</w:tblGrid>`;
          for(const r of R){out+='<w:tr>';for(let i=0;i<n;i++){const q=r.children[i],a=q?.getAttribute('align');out+=`<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${q?.localName==='th'?'<w:shd w:val="clear" w:color="auto" w:fill="EEF2F6"/>':''}</w:tcPr>${para(q?runs(q,{b:q.localName==='th'}):'','<w:spacing w:after="0"/>'+(a&&a!=='left'?`<w:jc w:val="${a}"/>`:''))}</w:tc>`}out+='</w:tr>'}
          out+='</w:tbl>'+para('','<w:spacing w:after="0"/>')}
        else block(c,ctx);
      }flush();
    }
    block(x);
    const NS=`xmlns:w="${W}"`,H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',F='<w:rFonts w:ascii="맑은 고딕" w:hAnsi="맑은 고딕" w:eastAsia="맑은 고딕" w:cs="맑은 고딕"/>',st=(id,name,pp,r,base='Normal')=>`<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>${id==='Normal'?'':`<w:basedOn w:val="${base}"/><w:next w:val="Normal"/>`}<w:qFormat/><w:pPr>${pp}</w:pPr><w:rPr>${r}</w:rPr></w:style>`;
    const lvl=(ol,start)=>Array.from({length:5},(_,i)=>`<w:lvl w:ilvl="${i}"><w:start w:val="${i?1:start}"/><w:numFmt w:val="${ol?'decimal':'bullet'}"/><w:lvlText w:val="${ol?`%${i+1}.`:['•','◦','▪'][i%3]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${(i+1)*400}" w:hanging="300"/></w:pPr></w:lvl>`).join('');
    const z=new JSZip(),t=x.querySelector('h1')?.textContent.trim()||'';
    z.file('[Content_Types].xml',H+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>');
    z.file('_rels/.rels',H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
    z.file('docProps/core.xml',H+`<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(t)}</dc:title></cp:coreProperties>`);
    z.file('word/_rels/document.xml.rels',H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>');
    z.file('word/styles.xml',H+`<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr>${F}<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="ko-KR" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>${st('Normal','Normal','','').replace('w:type="paragraph"','w:type="paragraph" w:default="1"')}${[36,30,26,24].map((s,i)=>st('Heading'+(i+1),'heading '+(i+1),`<w:keepNext/><w:spacing w:before="${i?280:120}" w:after="120"/><w:outlineLvl w:val="${i}"/>`,`<w:b/><w:sz w:val="${s}"/><w:szCs w:val="${s}"/>`)).join('')}${st('Quote','Quote','<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="8FB4D0"/></w:pBdr><w:ind w:left="300"/>','<w:color w:val="3F5364"/>')}${st('Code','Code','<w:shd w:val="clear" w:color="auto" w:fill="F2F5F8"/><w:spacing w:line="260" w:lineRule="auto"/>','<w:sz w:val="20"/>')}</w:styles>`);
    z.file('word/numbering.xml',H+`<w:numbering ${NS}>${nums.map((n,i)=>`<w:abstractNum w:abstractNumId="${i}"><w:multiLevelType w:val="hybridMultilevel"/>${lvl(n.ol,n.start)}</w:abstractNum>`).join('')}${nums.map((n,i)=>`<w:num w:numId="${i+1}"><w:abstractNumId w:val="${i}"/></w:num>`).join('')}</w:numbering>`);
    z.file('word/document.xml',H+`<w:document ${NS}><w:body>${out||para('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`);
    return z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:MIME.docx});
  }
  return{open,paras,text,look,commit,remove,undo,draft,restore,save,fromMd,EditError,LOCK,BR};
})();
