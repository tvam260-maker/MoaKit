// 주목 표시의 메모, 그리고 고친 문서에 예전 판의 표시를 이어 주기. 표시는 app.js가 내놓는 window.moaMark로만 다룬다. 두 언어를 함께 담는다.
// 문서가 바뀌면 문서번호(내용의 지문)가 달라져 표시가 따라오지 않는다. 같은 글과 앞뒤 문맥으로 자리를 찾되, 다른 문서를 같은 문서로 알 수 있으므로 반드시 묻고 옮긴다.
const $=i=>document.getElementById(i),en=window.UILANG==='en',T=(k,e)=>en?e:k,A=window.moaMark,inWide=(()=>{try{return window.frameElement?.id==='wide'}catch{return false}})();
const el=(n,c,t)=>{const e=document.createElement(n);if(c)e.className=c;if(t!=null)e.textContent=t;return e};
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch{return d}},put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const btn=(id,t)=>{const b=el('button','',t);b.type='button';b.id=id;return b};
const AUTO=100; // 이보다 쪽이 많은 PDF는 단추를 눌렀을 때만 찾는다

if(A&&$('mpop')){
  const css=el('style');css.textContent=`#mbar #mn{flex:1 0 auto;white-space:nowrap}::highlight(memo){text-decoration:underline 2px #3f7d00}.rm.memo{border-bottom:3px solid #3f7d00}
#ml li{flex-wrap:wrap}#ml .mgo{min-width:0;padding-left:10px}#ml .mm{flex-basis:100%;margin:0 0 6px;padding:0 0 0 12px;border-left:2px solid var(--sky);color:var(--ink);font-size:15px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;word-break:keep-all}
#memot{display:block;box-sizing:border-box;width:100%;min-height:120px;margin-top:12px;padding:10px 12px;font:inherit;font-size:16px;line-height:1.5;border:1px solid var(--line);border-radius:var(--r);background:var(--bg);color:var(--ink);resize:vertical}#memoq{max-height:6em;overflow:auto;overflow-wrap:anywhere}#memod button{margin-top:10px}
#mib{position:fixed;z-index:5;left:12px;right:12px;bottom:16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px 12px 12px 16px;border-radius:12px;background:var(--bar);border:1px solid var(--sky)}#mib[hidden]{display:none}#mib p{flex:1 1 240px;margin:0;font-size:15px;line-height:1.5;word-break:keep-all;overflow-wrap:anywhere}.sided #mib{left:calc(var(--side) + 12px)}.full #mib{display:none}`;document.head.append(css);

  /* ---------- 메모 ---------- */
  const dlg=el('dialog');dlg.id='memod';dlg.setAttribute('aria-labelledby','memoh');
  const h=el('h2','',T('메모','Note'));h.id='memoh';const quote=el('p');quote.id='memoq';
  const box=el('textarea');box.id='memot';box.maxLength=5000;box.lang=en?'':'ko';box.setAttribute('aria-label',T('메모','Note'));
  const ok=btn('memook',T('저장','Save')),no=btn('memono',T('취소','Cancel'));ok.className='pick';dlg.append(h,quote,box,ok,no);document.body.append(dlg);
  let now=null; // {id, key}: 메모를 적는 표시
  function edit(id){const m=A.list.find(x=>x.id===id);if(!m)return;now={id,key:A.key};quote.textContent=m.t||T('그림 영역','Image area');box.value=m.memo||'';dlg.showModal();box.focus()}
  const done=()=>{const n=now;now=null;if(n&&n.key===A.key)A.memo(n.id,box.value.trim())};
  ok.addEventListener('click',()=>dlg.close());no.addEventListener('click',()=>{now=null;dlg.close()});
  dlg.addEventListener('close',done); // 뒤로 가기로 닫아도 적은 글을 잃지 않게 저장한다. 버리는 것은 '취소'뿐이다
  const word=m=>m.memo?T('메모 고치기','Edit note'):T('메모','Note');
  const pop=btn('mmemo',T('메모','Note'));$('mdel').before(pop);pop.addEventListener('click',()=>{$('mpop').hidden=true;edit(A.picked)});
  addEventListener('moapick',()=>{const m=A.list.find(x=>x.id===A.picked);if(!m)return;pop.textContent=word(m);if(m.memo)$('mtxt').textContent=m.memo.replace(/\s+/g,' ')});
  addEventListener('moalist',()=>{for(const li of $('ml').children){const m=A.list.find(x=>x.id===li.dataset.id);if(!m)continue;const b=el('button','mx',word(m));b.type='button';b.addEventListener('click',()=>edit(m.id));li.lastChild.before(b);if(m.memo)li.append(el('p','mm',m.memo))}});

  /* ---------- Word 메모로 저장 ---------- */
  const wb=btn('mword',T('Word 메모로 저장','Save as Word comments'));$('mcopy').before(wb);let making=false;
  addEventListener('moalist',()=>{wb.hidden=!/^(docx|hwp)$/.test(A.kind)||!A.list.length;if(!making)wb.textContent=T('Word 메모로 저장','Save as Word comments')});
  wb.addEventListener('click',async()=>{
    const f=A.file,key=A.key,L=A.list,hwp=A.kind==='hwp';if(!f||making)return;making=true;wb.disabled=true;wb.textContent=T('만드는 중…','Working…');
    try{
      await A.load('lib/jszip.min.js');await A.load('wmemo.js');let buf=await f.arrayBuffer();
      if(hwp){await A.load('lib/pako.min.js');await A.load((en?'en/':'')+'conv.js');buf=await(await Conv.docx(await A.parse(buf),A.stem(f.name))).blob.arrayBuffer()}
      const C=await A.text(),all=C.reduce((n,c)=>n+c.s.length,0)||1,M=L.map(m=>{const x=A.find(C,m);return{...m,at:x?x.i/all:0}}),r=await WMemo.make(buf,M,T('모아글방','MoaReads'));if(key!==A.key)return;
      if(!r.put){wb.textContent=T('표시한 자리를 찾지 못했습니다','Could not locate the highlights');return}
      $('mdlg').close();const n=r.lost.length;
      await A.offer({blob:r.blob,ext:'docx',only:true},A.stem(f.name)+T('_메모','_comments'),T(`표시 ${r.put}곳을 형광펜으로, 메모 ${r.memos}개를 Word 메모로 넣은 사본입니다. 원본은 그대로 있습니다.`,`A copy with ${r.put} highlight${r.put>1?'s':''} and ${r.memos} Word comment${r.memos===1?'':'s'}. The original is unchanged.`)+(hwp?T(' 한글 문서는 Word 문서로 바꾸었으므로 모양이 조금 다를 수 있습니다.',' The Hangul document was converted to Word, so its layout may differ.'):'')+(n?T(` ${n}곳은 글상자, 각주, 그림 등에 있어 넣지 못했습니다.`,` ${n} could not be placed (text boxes, footnotes or images).`):''));
    }catch(e){console.error(e);wb.textContent=T('만들지 못했습니다','Could not create the file')}finally{making=false;wb.disabled=false}
  });

  /* ---------- 예전 판의 표시 ---------- */
  // 표시에는 파일 이름이 없으므로, 안내에 보일 이름을 따로 적어 둔다
  const name=()=>{const n=$('name').textContent,k=A.key;if(!k||!A.list.length)return;const o=get('mnames',{});if(o[k]===n)return;delete o[k];o[k]=n;const K=Object.keys(o);for(const x of K.slice(0,Math.max(0,K.length-300)))delete o[x];put('mnames',o)};
  addEventListener('moasave',name);
  if(!inWide){
    const bar=el('div');bar.id='mib';bar.hidden=true;bar.setAttribute('role','status');const msg=el('p'),yes=btn('mibok',T('가져오기','Bring over')),nope=btn('mibno',T('아니요','No'));yes.className='pick';bar.append(msg,yes,nope);document.body.append(bar);
    const look=btn('mfind',T('예전 표시 찾기','Find older highlights'));look.hidden=true;$('mundo').after(look);
    // 좁은 화면에서 개수를 가리지 않게, 표시가 있으면 단추를 목록 창에 두고 없을 때만 도구 줄에 둔다
    const place=()=>{const on=A.list.length>0;if(on)$('mcopy').before(look);else $('mundo').after(look);look.hidden=!A.ok||!others().length};addEventListener('moasave',place);
    let offer=null,timer=0,run=0,off=0;
    const others=()=>Object.entries(A.all()).filter(([k,v])=>k!==A.key&&v.some(m=>m.q)),pair=o=>A.key+'|'+o;
    const show=(t,ask)=>{clearTimeout(off);msg.textContent=t;yes.hidden=!ask;nope.textContent=ask?T('아니요','No'):T('닫기','Close');bar.hidden=false;if(!ask)off=setTimeout(()=>bar.hidden=true,7000)};
    // 가장 많이 맞는 예전 문서 하나를 고른다. 같으면 나중에 칠한 쪽이다
    async function seek(auto){
      const me=++run,key=A.key,L=others(),skip=new Set(auto?get('mno',[]):[]);if(!L.length)return null;
      const C=await A.text();if(!C||me!==run||key!==A.key)return null;let best=null;
      for(const[k,v]of L){
        if(skip.has(pair(k)))continue;const Q=v.filter(m=>m.q),hit=[];for(const m of Q){const f=A.find(C,m);if(f)hit.push([m,f])}
        await new Promise(r=>setTimeout(r));if(me!==run||key!==A.key)return null;
        // 우연히 같은 글귀 하나로 묻지 않도록, 절반 이상 맞아야 하고 하나뿐이면 문맥까지 길게 맞아야 한다
        if(!hit.length||hit.length<Q.length/2||hit.length===1&&hit[0][1].sure<30)continue;
        const at=Math.max(...v.map(m=>parseInt(String(m.id).slice(0,8),36)||0));if(!best||hit.length>best.hit.length||hit.length===best.hit.length&&at>best.at)best={k,key,hit,at,left:v.length-hit.length};
      }
      return best;
    }
    const nameOf=k=>get('mnames',{})[k]||A.docs.find(d=>d.id===k)?.name||'';
    async function check(auto){
      if(!auto)show(T('예전 표시를 찾는 중…','Looking for older highlights…'));
      let b;try{b=await seek(auto)}catch(e){console.error(e);if(!auto)show(T('예전 표시를 찾지 못했습니다.','Could not look for older highlights.'));return}
      if(!b){if(!auto&&A.ok)show(T('이 문서와 맞는 예전 표시가 없습니다.','No matching older highlights.'));return}
      if(auto&&A.list.length)return;offer=b;const n=nameOf(b.k),q=b.hit.length;
      show(T(`예전 문서${n?`(${n})`:''}의 표시 가운데 ${q}곳과 같은 글이 이 문서에 있습니다. 표시를 가져올까요?`,`${q} highlight${q>1?'s':''} from an older document${n?` (${n})`:''} match${q>1?'':'es'} text here. Bring ${q>1?'them':'it'} over?`)+(b.left?T(` ${b.left}곳은 찾지 못했습니다.`,` ${b.left} not found.`):''),true);
    }
    yes.addEventListener('click',()=>{const b=offer;offer=null;if(!b||b.key!==A.key)return void(bar.hidden=true);const n=A.add(b.hit.map(([m,f])=>A.at(m,f)));show(n?T(`표시 ${n}곳을 가져왔습니다. 예전 문서의 표시는 그대로 있습니다. 취소하려면 "주목"에서 "되돌리기"를 누르세요.`,`Brought over ${n}. The older highlights are kept. To cancel, press Highlight, then Undo.`):T('이미 모두 있는 표시입니다.','They are already here.'))});
    nope.addEventListener('click',()=>{const b=offer;offer=null;bar.hidden=true;if(b)put('mno',[...get('mno',[]).filter(x=>x!==b.key+'|'+b.k),b.key+'|'+b.k].slice(-200))});
    look.addEventListener('click',()=>{if($('mdlg').open)$('mdlg').close();check(false)});
    addEventListener('moadoc',()=>{clearTimeout(timer);run++;offer=null;bar.hidden=true;name();place();
      if(A.ok&&!A.list.length&&A.pages<=AUTO&&others().length){const k=A.key;timer=setTimeout(()=>{if(k===A.key&&!A.list.length)check(true)},1500)}});
  }
}
