// 한글 문서(HWP·HWPX)를 Word 문서(DOCX)로 바꾼다. Conv.docx(model,title) → {blob, lost}
const Conv=(()=>{
  const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',RT='http://schemas.openxmlformats.org/officeDocument/2006/relationships',H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',NS=`xmlns:w="${W}" xmlns:r="${RT}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"`;
  const esc=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),tw=pt=>Math.round(pt*20),hex=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c.slice(1).toUpperCase():'';
  const TINY='<w:p><w:pPr>%<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>',tiny=(a='')=>TINY.replace('%',a),serif=n=>/바탕|명조|궁서|순명|신문|batang|myeongjo|times|serif/i.test(n);
  async function docx(m,title=''){
    const count={},media={},fonts=new Set(),notes=[],lost={eq:0,pic:0},parts=[];let pid=0,tinySt=false,brkSt=false;
    const newPart=(name,type)=>{const p={name,type,rels:[],x:''};parts.push(p);return p},doc=newPart('document'),fnp=newPart('footnotes','footnotes');
    const rel=(part,type,target)=>{let r=part.rels.find(x=>x.target===target);if(!r)part.rels.push(r={id:'rId'+(part.rels.length+1),type,target});return r.id};
    const rPr=(c,x='')=>{
      if(!c)return x&&`<w:rPr>${x}</w:rPr>`;let s='';const f=c.font||c.latin,l=c.latin||f;if(f){fonts.add(f);fonts.add(l);s+=`<w:rFonts w:ascii="${esc(l)}" w:hAnsi="${esc(l)}" w:eastAsia="${esc(f)}" w:cs="${esc(l)}"/>`}
      if(c.b)s+='<w:b/>';if(c.i)s+='<w:i/>';if(c.s)s+='<w:strike/>';const k=hex(c.color);if(k&&k!=='000000')s+=`<w:color w:val="${k}"/>`;if(c.sp&&c.size)s+=`<w:spacing w:val="${Math.round(c.size*20*c.sp/100)}"/>`;if(c.wd&&c.wd!==100)s+=`<w:w w:val="${Math.min(600,c.wd)}"/>`;
      if(c.size)s+=`<w:sz w:val="${Math.max(2,Math.round(c.size*2))}"/><w:szCs w:val="${Math.max(2,Math.round(c.size*2))}"/>`;if(c.u)s+='<w:u w:val="single"/>';const g=hex(c.bg);if(g&&g!=='FFFFFF')s+=`<w:shd w:val="clear" w:color="auto" w:fill="${g}"/>`;s+=c.sup?'<w:vertAlign w:val="superscript"/>':c.sub?'<w:vertAlign w:val="subscript"/>':x;return s&&`<w:rPr>${s}</w:rPr>`};
    const run=(t,c)=>t.split(/([\n\t])/).filter(Boolean).reduce((o,x)=>o+(x==='\n'?'<w:br/>':x==='\t'?'<w:tab/>':`<w:t xml:space="preserve">${esc(x)}</w:t>`),`<w:r>${rPr(c)}`)+'</w:r>';
    const head=(s,sec)=>{ // 번호는 보이는 글자 그대로 옮긴다
      if(!s?.head)return'';if(s.head==='BULLET'){const c=m.heads.bul[s.num]||'•';return/[\ue000-\uf8ff]/.test(c)?'•':c}
      const id=s.head==='OUTLINE'?sec.outline:s.num,lv=m.heads.num[id];if(!lv?.[s.level]?.text)return'';const c=count[s.head+id]??=[];c[s.level]=(c[s.level]??lv[s.level].start-1)+1;c.length=s.level+1;
      return lv[s.level].text.replace(/\^(\d)/g,(_,d)=>{const l=lv[d-1];return l?Hwp.label(c[d-1]??l.start,l.fmt):''})};
    // 그림: Word가 아는 형식은 그대로, 나머지는 PNG로 바꾼다
    async function picture(id){
      const b=await m.image(id).catch(()=>null);if(!b?.length)return null;const u=(o)=>b[o]|b[o+1]<<8,i16=o=>u(o)<<16>>16,i32=o=>u(o)|u(o+2)<<16,png=b[0]===0x89,jpg=b[0]===0xFF&&b[1]===0xD8,gif=b[0]===0x47&&b[1]===0x49,bmp=b[0]===0x42&&b[1]===0x4D;let ext=png?'png':jpg?'jpeg':gif?'gif':bmp?'bmp':'',data=b,w=0,h=0;
      if(b[0]===0xD7&&b[1]===0xCD){ext='wmf';w=i16(10)-i16(6);h=i16(12)-i16(8)}else if(i32(0)===1&&b[40]===0x20&&b[41]===0x45&&b[42]===0x4D&&b[43]===0x46){ext='emf';w=i32(32)-i32(24);h=i32(36)-i32(28)}else if(b[0]===1&&u(2)===9)ext='wmf';
      else try{const im=await createImageBitmap(new Blob([b],{type:ext?'image/'+ext:'image/webp'}));w=im.width;h=im.height;if(!ext){const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0);data=new Uint8Array(await(await new Promise(r=>c.toBlob(r,'image/png'))).arrayBuffer());ext='png'}im.close?.()}catch{if(!ext)return null}
      return{name:`media/image${Object.keys(media).length}.${ext}`,ext,data,w:Math.abs(w),h:Math.abs(h),meta:/mf$/.test(ext)}}
    async function image(it,ctx){
      const g=await(media[it.img]??=picture(it.img));if(!g){lost.pic++;return run('[그림]',{color:'#777777'})}
      let w=it.w||(g.w?g.w*(g.meta?.05:.75):200),h=g.w&&g.h?w*g.h/g.w:it.h||w*.75;const k=Math.min(1,ctx.w/w,ctx.h/h);w*=k;h*=k;const X=Math.max(1,Math.round(w*12700)),Y=Math.max(1,Math.round(h*12700)),n=++pid,id=rel(ctx.part,'image',g.name);
      return`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${X}" cy="${Y}"/><wp:docPr id="${n}" name="그림 ${n}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="그림 ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${X}" cy="${Y}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`}
    const PAGE=c=>{const r=rPr(c);return`<w:r>${r}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${r}<w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r>${r}<w:fldChar w:fldCharType="separate"/></w:r><w:r>${r}<w:t>1</w:t></w:r><w:r>${r}<w:fldChar w:fldCharType="end"/></w:r>`};
    // ctx: {w,h 쓸 수 있는 크기(pt), part, sec, top?}. out: 조각 목록, out.tbl: 마지막이 표인가
    const newOut=()=>Object.assign([],{tbl:false});
    async function para(p,ctx,out){
      const s=m.paras[p.ps],sec=ctx.sec;let R='',first=true,brk=p.brk&&ctx.top&&out.has;const size=Math.max(0,...p.items.map(i=>'t'in i?m.chars[i.cs]?.size||0:0))||m.chars[p.items.find(i=>i.cs!=null)?.cs]?.size||10;
      const put=x=>{out.push(x);out.tbl=false;if(out.has!==undefined)out.has=true},ppr=()=>{
        let o=s?.pic?'<w:pStyle w:val="Tiny"/>':'';if(s?.pic)tinySt=true;if(brk){o+='<w:pageBreakBefore/>';brk=false}if(s){const hang=s.indent<0?-s.indent:0,L=Math.min(s.left+hang,ctx.w*(s.ex?.97:.6));
          o+=`<w:spacing w:before="${first?tw(Math.max(0,s.before)):0}" w:after="${tw(Math.max(0,s.after))}"${s.lh?` w:line="${tw(Math.max(1,s.lh)*size)}" w:lineRule="${s.ex?'exact':'atLeast'}"`:''}/>`;
          if(L>0||s.right>0||s.indent)o+=`<w:ind w:left="${tw(Math.max(0,L))}" w:right="${tw(Math.max(0,s.right))}"${first&&hang?` w:hanging="${tw(Math.min(hang,L))}"`:first&&s.indent>0?` w:firstLine="${tw(s.indent)}"`:''}/>`;
          o+=`<w:jc w:val="${{justify:'both',center:'center',right:'right'}[s.align]||'left'}"/>`;if(s.head==='OUTLINE'&&first)o+=`<w:outlineLvl w:val="${Math.min(8,s.level)}"/>`}return o},
      flush=(force)=>{if(!R&&!force)return;const e=!R&&m.chars[p.items.find(i=>i.cs!=null)?.cs];put(`<w:p><w:pPr>${ppr()}${s?.pic?'<w:rPr><w:sz w:val="2"/></w:rPr>':e?rPr(e):''}</w:pPr>${R}</w:p>`);R='';first=false};
      // 'st': 쪽 나눔을 문단 모양(Break)으로 넣는다. 앱의 DOCX 보기(docx-preview)는 문단에 바로 적은 쪽 나눔을 지나친다
      if(brk&&p.brk==='st'){put(tiny('<w:pStyle w:val="Break"/>'));brk=false;brkSt=true}
      if(p.col&&ctx.top&&ctx.top.n>1&&out.has)R+='<w:r><w:br w:type="column"/></w:r>';
      const h=head(s,sec);if(h)R+=run(h+' ',m.chars[p.items.find(i=>i.t)?.cs]);if(ctx.lead){R+=ctx.lead;ctx.lead=''}
      const solid=async x=>{flush();if(brk){put(tiny('<w:pageBreakBefore/>'));brk=false}if(out.tbl)put(tiny());out.push(x);out.tbl=true;if(out.has!==undefined)out.has=true;first=false};
      let any=false;for(const it of p.items){
        if(it.brk)continue;if(it.cold){if(ctx.top&&(it.cold.n!==ctx.top.n||it.cold.gap!==ctx.top.gap)){flush();if(out.has)ctx.top.close();Object.assign(ctx.top,it.cold)}continue}any=true;
        if('t'in it)R+=run(it.t,m.chars[it.cs]);
        else if(it.pno)R+=PAGE(m.chars[it.cs]);
        else if(it.eq!==undefined){lost.eq++;R+=run(`[수식: ${it.eq.replace(/\s+/g,' ').trim()}]`,{...m.chars[0],color:'#7A4B00'})}
        else if(it.note){if(ctx.part!==doc)continue;const n=notes.length+2;notes.push(1);const c={part:fnp,sec,w:ctx.pw,h:ctx.h,lead:'<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteRef/></w:r><w:r><w:t xml:space="preserve"> </w:t></w:r>'};fnp.x+=`<w:footnote w:id="${n}">${await blocks(it.note,c)}</w:footnote>`;R+=`<w:r>${rPr({size:m.chars[0]?.size},'<w:vertAlign w:val="superscript"/>')}<w:footnoteReference w:id="${n}"/></w:r>`}
        else if('img'in it){if(it.inl){const x=await image(it,ctx);R+=s?.pic?x.replace('<w:r>','<w:r><w:rPr><w:sz w:val="2"/></w:rPr>'):x}else{flush();R+=await image(it,ctx);flush()}}
        else if(it.box){if(!it.box.length)continue;if(it.cap){flush();for(const q of it.box)await para(q,{...ctx,top:null},out);first=false}else{const w=tw(ctx.w);await solid(`<w:tbl><w:tblPr><w:tblW w:w="${w}" w:type="dxa"/>${bord()}<w:tblLayout w:type="fixed"/>${mar}</w:tblPr><w:tblGrid><w:gridCol w:w="${w}"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${await blocks(it.box,{...ctx,top:null,w:ctx.w-10})}</w:tc></w:tr></w:tbl>`)}}
        else if(it.table)await solid(await table(it.table,ctx,s?.align,s?.ex?s.left:0));
      }
      if(R||!any)flush(true);
    }
    const bord=()=>`<w:tblBorders>${['top','left','bottom','right'].map(k=>`<w:${k} w:val="single" w:sz="4" w:space="0" w:color="555555"/>`).join('')}</w:tblBorders>`,mar='<w:tblCellMar><w:top w:w="28" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="28" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>';
    async function blocks(ps,ctx){const o=newOut();for(const p of ps)await para(p,ctx,o);if(!o.length||o.tbl)o.push(o.length?tiny():'<w:p/>');return o.join('')}
    const edge=(k,v)=>{const x=/^([\d.]+)px (\w+) ?(#\w{6})?/.exec(v||'');return x?`<w:${k} w:val="${{solid:'single',double:'double',dotted:'dotted',dashed:'dashed'}[x[2]]||'single'}" w:sz="${Math.max(2,Math.min(48,Math.round(+x[1]*.75*8)))}" w:space="0" w:color="${hex(x[3])||'000000'}"/>`:`<w:${k} w:val="nil"/>`};
    // t.lay: 자리를 맞추려고 쓰는 선 없는 표(칸 안쪽 여백 없음), t.tight: 위아래 여백이 없는 표, ind: 왼쪽에서 띄우는 거리
    async function table(t,ctx,al,ind=0){
      // Word의 표는 63열까지이다. 넘는 표는 열을 잘라 버리지 않고 63열씩 나누어 이어 놓는다
      const wide=Math.min(t.cols||1,Math.max(...t.cells.map(c=>c.c+c.cs)));
      if(wide>63){lost.wide=(lost.wide||0)+1;const o=[];for(let s=0;s<wide;s+=63){const L=t.cells.filter(c=>c.c<s+63&&c.c+c.cs>s).map(c=>{const a=Math.max(c.c,s),b=Math.min(c.c+c.cs,s+63);return{...c,c:a-s,cs:b-a,w:c.w&&c.w*(b-a)/c.cs,ps:c.c>=s?c.ps:[]}});if(L.length)o.push(await table({...t,cols:Math.min(63,wide-s),cells:L,w:0},ctx,al,ind))}return o.join('<w:p/>')}
      const C=Math.max(1,Math.min(63,t.cols||1,Math.max(...t.cells.map(c=>c.c+c.cs)))),cells=t.cells.filter(c=>c.c<C),rows=Math.min(20000,Math.max(1,t.rows||1,...cells.map(c=>c.r+1))),cw=Array(C).fill(0);
      for(const c of cells)if(c.cs===1&&c.w)cw[c.c]=Math.max(cw[c.c],c.w);
      for(const c of[...cells].sort((a,b)=>a.cs-b.cs)){if(c.cs<2||!c.w)continue;const z=[];let sum=0;for(let i=c.c;i<Math.min(C,c.c+c.cs);i++){sum+=cw[i];if(!cw[i])z.push(i)}for(const i of z)cw[i]=Math.max(8,(c.w-sum)/z.length)}
      const tot0=cw.reduce((a,b)=>a+b,0),fill=tot0?Math.max(10,((t.w||ctx.w)-tot0)/Math.max(1,cw.filter(x=>!x).length)):(t.w||ctx.w)/C;for(let i=0;i<C;i++)cw[i]||=fill;let tot=cw.reduce((a,b)=>a+b,0);const k=Math.min(1,ctx.w/tot);for(let i=0;i<C;i++)cw[i]*=k;tot*=k;
      const at=Array.from({length:rows},()=>Array(C).fill(null));for(const c of cells)for(let r=c.r;r<Math.min(rows,c.r+c.rs);r++)for(let i=c.c;i<Math.min(C,c.c+c.cs);i++)at[r][i]??=c;
      const sw=(a,n)=>{let x=0;for(let i=a;i<Math.min(C,a+n);i++)x+=cw[i];return x};let o=`<w:tbl><w:tblPr><w:tblW w:w="${tw(tot)}" w:type="dxa"/>${al==='center'||al==='right'?`<w:jc w:val="${al}"/>`:ind>0?`<w:tblInd w:w="${tw(ind)}" w:type="dxa"/>`:''}<w:tblLayout w:type="fixed"/>${t.lay?mar.replace(/w:w="\d+"/g,'w:w="0"'):t.tight?mar.replace(/w:w="28"/g,'w:w="0"').replace(/w:w="100"/g,'w:w="20"'):mar}</w:tblPr><w:tblGrid>${cw.map(x=>`<w:gridCol w:w="${tw(x)}"/>`).join('')}</w:tblGrid>`;
      for(let r=0;r<rows;r++){const hs=cells.filter(c=>c.r===r&&c.rs===1&&c.h).map(c=>c.h),hh=hs.length?Math.max(...hs):0;o+=`<w:tr>${hh?`<w:trPr><w:trHeight w:val="${tw(Math.min(hh,ctx.h*.9))}" w:hRule="atLeast"/></w:trPr>`:''}`;
        for(let i=0;i<C;){const c=at[r][i];if(!c){o+=`<w:tc><w:tcPr><w:tcW w:w="${tw(cw[i])}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`;i++;continue}
          let n=1;while(i+n<C&&at[r][i+n]===c)n++;const f=m.fills[c.fill],w=sw(i,n),bg=hex(f?.bg),own=c.r===r&&c.c===i;
          o+=`<w:tc><w:tcPr><w:tcW w:w="${tw(w)}" w:type="dxa"/>${n>1?`<w:gridSpan w:val="${n}"/>`:''}${c.rs>1?`<w:vMerge${own?' w:val="restart"':''}/>`:''}${f?`<w:tcBorders>${edge('top',f.t)}${edge('left',f.l)}${edge('bottom',f.b)}${edge('right',f.r)}</w:tcBorders>`:''}${bg&&bg!=='FFFFFF'?`<w:shd w:val="clear" w:color="auto" w:fill="${bg}"/>`:''}<w:vAlign w:val="${{middle:'center',bottom:'bottom'}[c.va]||'top'}"/></w:tcPr>${own?await blocks(c.ps,{...ctx,top:null,w:Math.max(20,w-(t.lay?0:t.tight?2:10))}):'<w:p/>'}</w:tc>`;i+=n}
        o+='</w:tr>'}
      return o+'</w:tbl>'}
    const body=newOut();body.has=false;let final='',hn=0;
    for(const[si,sec]of m.sections.entries()){
      const g=sec.page?.w?sec.page:{w:595,h:842,l:85,r:85,t:85,b:71,hd:42,ft:42},pw=Math.max(72,g.w-g.l-g.r),ph=Math.max(72,g.h-g.t-g.b),refs=[];
      const band=async(k,kind)=>{const pn=sec.pn&&sec.pn.top===(k==='head')?sec.pn:null;if(!sec[k]&&!pn)return;const p=newPart(kind+(++hn),kind),c={part:p,sec,w:pw,h:ph};let x=sec[k]?await blocks(sec[k],c):'';if(pn){const y=run;x+=`<w:p><w:pPr><w:jc w:val="${pn.at}"/></w:pPr>${pn.l?y(pn.l+' ',null):''}${PAGE(null)}${pn.r?y(' '+pn.r,null):''}</w:p>`}p.x=x;refs.push(`<w:${kind}Reference w:type="default" r:id="${rel(doc,kind,p.name+'.xml')}"/>`)};
      await band('head','header');await band('foot','footer');refs.sort();
      const S={n:1,gap:0,type:'nextPage'},sect=()=>`<w:sectPr>${refs.sort((a,b)=>b.includes('headerRef')-a.includes('headerRef')).join('')}<w:type w:val="${S.type}"/><w:pgSz w:w="${tw(g.w)}" w:h="${tw(g.h)}"${g.w>g.h?' w:orient="landscape"':''}/><w:pgMar w:top="${tw(g.t)}" w:right="${tw(g.r)}" w:bottom="${tw(g.b)}" w:left="${tw(g.l)}" w:header="${tw(g.hd??g.t/2)}" w:footer="${tw(g.ft??g.b/2)}" w:gutter="0"/><w:cols${S.n>1?` w:num="${S.n}"`:''} w:space="${tw(S.gap||20)}"/></w:sectPr>`;
      S.close=()=>{body.push(tiny().replace('<w:rPr><w:sz w:val="2"/></w:rPr>','<w:rPr><w:sz w:val="2"/></w:rPr>'+sect()));body.tbl=false;body.has=false;S.type='continuous'};
      body.has=false;let q=0;for(const p of sec.paras){const cold=p.items.find(i=>i.cold)?.cold,n=cold?.n??S.n;await para(p,{part:doc,sec,w:Math.max(40,(pw-(n-1)*(cold?.gap??S.gap))/n),pw,h:ph,top:S},body);if(++q%200===0)await new Promise(r=>setTimeout(r))}
      if(si<m.sections.length-1)S.close();else{if(body.tbl||!body.length)body.push(tiny());final=sect()}
    }
    doc.x=body.join('')+final;
    const z=new JSZip(),base=m.chars[0],F=n=>{fonts.add(n);return`<w:rFonts w:ascii="${esc(n)}" w:hAnsi="${esc(n)}" w:eastAsia="${esc(n)}" w:cs="${esc(n)}"/>`},pics=(await Promise.all(Object.values(media))).filter(Boolean),bf=F(base?.font||'맑은 고딕');
    const use=parts.filter(p=>p!==fnp||notes.length),ct=k=>`application/vnd.openxmlformats-officedocument.wordprocessingml.${k}+xml`;
    if(notes.length){rel(doc,'footnotes','footnotes.xml');fnp.x='<w:footnote w:type="separator" w:id="0"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="1"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>'+fnp.x}
    rel(doc,'styles','styles.xml');rel(doc,'fontTable','fontTable.xml');rel(doc,'settings','settings.xml');
    z.file('[Content_Types].xml',H+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${[...new Set(pics.map(p=>p.ext))].map(e=>`<Default Extension="${e}" ContentType="image/${{wmf:'x-wmf',emf:'x-emf'}[e]||e}"/>`).join('')}${use.map(p=>`<Override PartName="/word/${p.name}.xml" ContentType="${ct(p===doc?'document.main':p.type)}"/>`).join('')}${['styles','fontTable','settings'].map(k=>`<Override PartName="/word/${k}.xml" ContentType="${ct(k)}"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`);
    z.file('_rels/.rels',H+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RT}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`);
    z.file('docProps/core.xml',H+`<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(title)}</dc:title></cp:coreProperties>`);
    const ROOT={document:['w:document','w:body'],footnotes:['w:footnotes'],header:['w:hdr'],footer:['w:ftr']};
    for(const p of use){const[a,b]=ROOT[p.type||'document'];z.file(`word/${p.name}.xml`,H+`<${a} ${NS}>${b?`<${b}>`:''}${p.x}${b?`</${b}>`:''}</${a}>`);if(p.rels.length)z.file(`word/_rels/${p.name}.xml.rels`,H+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${p.rels.map(r=>`<Relationship Id="${r.id}" Type="${RT}/${r.type}" Target="${r.target}"/>`).join('')}</Relationships>`)}
    z.file('word/styles.xml',H+`<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr>${bf}<w:sz w:val="${Math.round((base?.size||10)*2)}"/><w:szCs w:val="${Math.round((base?.size||10)*2)}"/><w:lang w:val="en-US" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:widowControl w:val="0"/><w:autoSpaceDE w:val="0"/><w:autoSpaceDN w:val="0"/><w:spacing w:before="0" w:after="0"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${tinySt?'<w:style w:type="paragraph" w:customStyle="1" w:styleId="Tiny"><w:name w:val="Tiny"/><w:basedOn w:val="Normal"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr></w:style>':''}${brkSt?'<w:style w:type="paragraph" w:customStyle="1" w:styleId="Break"><w:name w:val="Break"/><w:basedOn w:val="Normal"/><w:pPr><w:pageBreakBefore/></w:pPr><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr></w:style>':''}</w:styles>`);
    z.file('word/settings.xml',H+`<w:settings xmlns:w="${W}">${notes.length?'<w:footnotePr><w:footnote w:id="0"/><w:footnote w:id="1"/></w:footnotePr>':''}<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
    z.file('word/fontTable.xml',H+`<w:fonts xmlns:w="${W}">${[...fonts].filter(Boolean).map(n=>`<w:font w:name="${esc(n)}">${/^(바탕|맑은 고딕|굴림|돋움|궁서|batang|malgun gothic)$/i.test(n)?'':`<w:altName w:val="${serif(n)?'바탕':'맑은 고딕'}"/>`}<w:family w:val="${serif(n)?'roman':'swiss'}"/></w:font>`).join('')}</w:fonts>`);
    for(const p of pics)z.file('word/'+p.name,p.data,{compression:/png|jpeg|gif/.test(p.ext)?'STORE':'DEFLATE'});
    return{blob:await z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),lost,notes:notes.length};
  }
  return{docx};
})();
