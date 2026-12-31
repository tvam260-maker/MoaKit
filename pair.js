// 번역 대조. 원문과 번역문을 문단별로 짝지어 나란히 보고, 고치고, 메모한다. 모아글방 안의 틀(pairbox.js)에서 열린다. 두 언어를 함께 담는다
import{readPdf,readDocx,readText,Fail,SCAN}from'./pair-read.js';
import{align,pairNotes,cuts,fit,hints,langOf,SENT}from'./pair-align.js';
import{terms as askTerms,translate,syntax,explain,answer,FATAL,why as aiWhy}from'./pair-ai.js';
const en=window.UILANG==='en',T=(k,e)=>en?e:k,LN={en:T('영어','English'),ko:T('한국어','Korean'),zh:T('한문·중국어','Classical/modern Chinese'),ja:T('일본어','Japanese'),de:T('독일어','German'),fr:T('프랑스어','French'),es:T('스페인어','Spanish'),ru:T('러시아어','Russian'),el:T('그리스어','Greek'),pi:T('팔리어','Pali'),la:T('라틴어','Latin'),da:T('덴마크어','Danish')};
const HOST=(()=>{try{return parent!==window&&parent.moaPair?parent:null}catch{return null}})(),mPage=n=>T(n+'쪽','p. '+n),// 클로드 연결은 바깥 창의 것이 먼저이다. 틀 안의 창에도 같은 이름이 있을 수 있으나 답하지 않을 수 있다. 먼저 답한 쪽을 쓴다
CLS=()=>{const o=[];for(const f of[()=>HOST?.claude,()=>window.claude])try{const c=f();if(c?.use&&!o.includes(c))o.push(c)}catch{}return o},
use=(name,ms=0)=>new Promise(ok=>{const L=CLS();let n=L.length;if(!n)return ok(null);if(ms)setTimeout(()=>ok(null),ms);for(const c of L)Promise.resolve().then(()=>c.use(name)).catch(()=>null).then(x=>{if(x)ok(x);else if(!--n)ok(null)})});
if(en)for(const e of document.querySelectorAll('[data-en],[data-enl],[data-enp]')){if(e.dataset.en!=null){const x=[...e.childNodes].find(n=>n.nodeType===3&&n.data.trim());x?x.data=e.dataset.en:e.textContent=e.dataset.en}if(e.dataset.enl)e.setAttribute('aria-label',e.dataset.enl);if(e.dataset.enp)e.placeholder=e.dataset.enp}
const $=i=>document.getElementById(i),el=(n,c,t)=>{const e=document.createElement(n);if(c)e.className=c;if(t!=null)e.textContent=t;return e},btn=(t,f,c)=>{const b=el('button',c,t);b.type='button';b.addEventListener('click',f);return b};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6),low=c=>{const l=c.toLowerCase();return l.length===c.length?l:c},squeeze=s=>[...s].filter(c=>!/\s/.test(c)).map(low).join('');

/* ---------- 저장: 이 브라우저 안 ---------- */
let dbP;const db=()=>dbP??=new Promise((ok,no)=>{const r=indexedDB.open('moa-pair',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const kv=async(mode,f)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction('kv',mode),q=f(t.objectStore('kv'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error||Error('abort'))})}; // 저장 공간이 모자라면 onerror 없이 onabort만 온다
const get=k=>kv('readonly',s=>s.get(k)),put=(k,v)=>kv('readwrite',s=>s.put(v,k)),del=k=>kv('readwrite',s=>s.delete(k)),keys=()=>kv('readonly',s=>s.getAllKeys());
let tt;$('toast').addEventListener('click',()=>$('toast').hidden=true);// 창이 열려 있으면 그 안에 두어야 가려지지 않는다
const toast=(t,ms=5000)=>{([...document.querySelectorAll('dialog[open]')].at(-1)||document.body).append($('toast'));$('toast').textContent=t;$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,ms)};

// 작업 P: S = 문단들 {id: {t: 글, p: 원문 쪽, h: 제목}}, rows = [{e: [원문 id], k: [번역 id], fix, chk, end}], off = {e: [뺀 원문], k: [뺀 번역]}, ord = 번역 문단의 원래 차례
let P=null,docx=null,past=[],open=-1,only=null,sv;
const save=()=>{clearTimeout(sv);const p=P;if(p)sv=setTimeout(()=>{p.at=Date.now();put('p:'+p.id,p).catch(e=>{console.error(e);toast(T('이 브라우저에 저장하지 못했습니다. "작업 파일 저장"으로 보관하세요.','Could not save in this browser. Use "Save work file" to keep your work.'),9000)})},300)};
const act=f=>{past.push(JSON.stringify([P.S,P.rows,P.off,P.ord,P.eord,P.memos,P.notes]));while(past.length>60||past.length>3&&past.length*past.at(-1).length>3e7)past.shift();f();draw();save()};

/* ---------- 첫 화면 ---------- */
let src=null,tr=null,job=0;
// 고른 것: File이거나 {name, data: 읽은 글}(텍스트 찍기에서 온 것)
const chosen=(side,f)=>{if(side==='src')src=f;else tr=f;$(side==='src'?'nsrc':'ntr').textContent=f.name;$('start').disabled=!(src&&tr);aiOpen();$('err').hidden=true};
for(const[i,s]of[['fsrc','src'],['ftr','tr']])$(i).addEventListener('change',e=>{const f=e.target.files[0];if(f){chosen(s,f);$(s==='src'?'ksrc':'ktr').value=''}});
function kept(){const L=[...HOST?.moaShelf?.docs||[]].sort((a,b)=>b.t-a.t);for(const[i,s]of[['ksrc','src'],['ktr','tr']]){const e=$(i);e.hidden=!L.length;e.replaceChildren(...[['',T('보관한 문서에서 고르기','Choose a kept document')],...L.map(d=>[d.id,d.name])].map(([v,n])=>{const o=el('option','',n);o.value=v;return o}));
  e.onchange=async()=>{if(!e.value)return;try{const v=await HOST.moaShelf.idb('d'+e.value);chosen(s,new File([v[0].b],v[0].n,{type:v[0].t}))}catch(x){console.error(x);e.value='';$('err').textContent=T('보관한 사본을 읽지 못했습니다.','The kept copy could not be read.');$('err').hidden=false}}}}
$('scan').replaceChildren(...Object.entries(SCAN).map(([k,v])=>{const o=el('option','',v[0]);o.value=k;return o}));try{$('scan').value=localStorage.getItem('pairscan')||'en'}catch{}if(!$('scan').value)$('scan').value='en';$('scan').addEventListener('change',()=>{try{localStorage.setItem('pairscan',$('scan').value)}catch{}});
const tell=(t,v)=>{$('pmsg').textContent=t;$('pbar').value=v??0};
// PDF에서 꺼낸 글자는 이 브라우저에 남겨 두고 다시 쓴다. 파일 내용의 지문으로 찾으므로 이름이 달라도 된다. pair-read.js의 읽는 방식을 바꾸면 READV를 올린다
const READV=3,KEEPT=8;
async function pdfText(b,alive){
  const scan=$('scan').value;let id='';try{id=`t:${READV}:`+[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].slice(0,12).map(x=>x.toString(16).padStart(2,'0')).join('')}catch{}
  if(id)try{for(const k of[id,id+':'+scan]){const c=await get(k);if(c){put(k,{...c,at:Date.now()}).catch(()=>{});return{...JSON.parse(c.j),key:k}}}}catch(e){console.error(e)}
  const r=await readPdf(b,tell,alive,scan);if(!id||!r.list.length||r.lack)return r;const k=r.ocr?id+':'+scan:id;
  try{await put(k,{j:JSON.stringify(r),at:Date.now()});const o=[];for(const q of await keys())if(String(q).startsWith('t:'))o.push([q,String(q).startsWith(`t:${READV}:`)?(await get(q))?.at||0:0]);o.sort((x,y)=>y[1]-x[1]);for(const[q]of o.slice(KEEPT))await del(q)}catch(e){console.error(e)}
  return{...r,key:k};
}
// 작업을 지우면 다른 작업이 쓰지 않는 글자도 지운다
async function dropText(p){try{const U=new Set();for(const k of await keys())if(String(k).startsWith('p:'))for(const x of(await get(k))?.read||[])U.add(x);for(const x of p.read||[])if(!U.has(x))await del(x)}catch(e){console.error(e)}}
async function read(f,alive){
  if(f.data)return f.data;const b=await f.arrayBuffer(),h=new Uint8Array(b.slice(0,5));
  if(String.fromCharCode(...h)==='%PDF-')return pdfText(b,alive);
  if(h[0]===0x50&&h[1]===0x4B&&/\.docx?m?$/i.test(f.name))return readDocx(b);
  // 한글, 전자책, 마크다운 등은 모아글방이 읽은 글을 쓴다. 각주는 따로 나누지 않는다
  if(HOST&&(h[0]===0xD0&&h[1]===0xCF||h[0]===0x50&&h[1]===0x4B||/\.(md|markdown|html?|xhtml)$/i.test(f.name))){const r=await HOST.moaShelf.text(f).catch(e=>{console.error(e);throw new Fail(e?.message==='cancel'?T('암호가 걸린 문서입니다.','This document is password-protected.'):T(`"${f.name}"을 읽지 못했습니다.`,`Could not read "${f.name}".`))});return{list:r.pages.flatMap(p=>p[2].filter(x=>!x[1]).map(x=>({t:x[0].replace(/\s+/g,' ').trim()}))).filter(x=>x.t),notes:[]}}
  if(h[0]===0x50&&h[1]===0x4B)return readDocx(b);if(h[0]===0xD0&&h[1]===0xCF)throw new Fail(T(`"${f.name}"은 한글이나 옛 Word 문서입니다. DOCX로 저장한 뒤 고르세요.`,`"${f.name}" is an HWP or old Word file. Save it as DOCX first.`));
  let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{t=new TextDecoder('euc-kr').decode(b)}return readText(t);
}
$('start').addEventListener('click',async()=>{
  const me=++job,alive=()=>me===job;$('err').hidden=true;$('prog').hidden=false;$('start').disabled=true;
  try{
    tell(T('번역문을 읽는 중…','Reading the translation…'),0);const k=await read(tr,alive);if(!k.list.length)throw new Fail(T('번역문에 글자가 없습니다.','No text was found in the translation.'));tell(T('원문을 읽는 중…','Reading the original…'),0);const e=await read(src,alive);if(!alive())return;if(!e.list.length)throw new Fail(T('원문에서 글자를 찾지 못했습니다.','No text was found in the original.'));
    tell(T('문단을 짝짓는 중…','Pairing paragraphs…'),1);await new Promise(r=>setTimeout(r,30));if(!alive())return;
    const isDocx=!tr.data&&/\.docx$/i.test(tr.name),S={},lang={e:langOf(e.list.map(x=>x.t).join(' ')),k:langOf(k.list.map(x=>x.t).join(' '))};
    // PDF의 한문은 글자 사이에 빈칸이 끼는 일이 있다
    for(const[r,l]of[[e,lang.e],[k,lang.k]])if(l==='zh'||l==='ja')for(const x of r.list)x.t=x.t.replace(/(?<=[\p{Script=Han}ぁ-ヿ、。，；：？！」』）])\s+(?=[\p{Script=Han}ぁ-ヿ「『（])/gu,'');
    // 원문의 문단이 번역문보다 훨씬 적으면 번역문의 문단에 맞추어 문장 끝에서 나눈다. 긴 글(책)은 이름과 낱말을 단서로 차례대로 맞춘다
    await readings(lang.e,lang.k);if(!alive())return;let made=0,G=null;const long=e.list.length*1.6<k.list.length&&k.list.length>40;
    if(long){tell(T('원문을 번역문의 문단에 맞추어 나누는 중…','Splitting the original to follow the translation…'),1);await new Promise(r=>setTimeout(r,30));await hints(lang.e,lang.k,py).catch(x=>console.error(x));if(!alive())return;G=fit(e.list,k.list,lang.e,lang.k,py)}
    if(G){const o=e.list;e.list=G.cut.map(c=>({...(o[c.i].p!=null?{p:o[c.i].p}:{}),...(o[c.i].h?{h:1}:{}),t:o[c.i].t.slice(c.a,c.b).trim()}));made=G.cut.length-o.length;for(const n of e.notes)delete n.ref}
    else{const C=cuts(e.list,k.list);if(C){const o=e.list;e.list=o.flatMap((x,i)=>{const B=[0,...C[i],x.t.length];made+=C[i].length;return B.slice(0,-1).map((a,q)=>({...x,t:x.t.slice(a,B[q+1]).trim()}))});if(made)for(const n of e.notes)delete n.ref}}
    const add=(l,c)=>l.map((x,i)=>{const id=c+i;S[id]={t:x.t,...(x.p!=null?{p:x.p}:{}),...(x.h?{h:1}:{})};return id});
    const E=add(e.list,'e'),K=add(k.list,'k'),cap=id=>!G&&/^(그림|표|Figure|Table)\s*\d+\.?$/i.test(S[id].t),name=tr.name.replace(/\.\w+$/,'')||T('번역 대조','Compare');
    P={v:3,id:uid(),lang,name,src:src.name,tr:tr.name,S,ord:K,eord:E,off:{e:E.filter(cap),k:K.filter(cap)},rows:[],memos:[],notes:pairNotes(e.notes,k.notes,lang.e,lang.k).map((x,i)=>({id:'n'+i,en:x.en&&{n:x.en.n,p:x.en.p,t:x.en.t,...(x.en.ref?{seg:E[x.en.ref.i]}:{})},ko:x.ko,...(x.ref?{seg:K[x.ref.i],at:x.ref.at}:{}),...(x.why?{why:x.why}:{})})),terms:[],ocr:!!e.ocr,read:[e.key,k.key].filter(Boolean),docx:isDocx,at:Date.now()};
    const L=G?{R:0,rows:G.rows.map(r=>({...r,e:r.e.map(i=>E[i]),k:r.k.map(i=>K[i])}))}:pair(E.filter(i=>!cap(i)),K.filter(i=>!cap(i)));if(!L.R)delete L.R;P.R=L.R;P.rows=L.rows;// 번역하지 않은 장의 각주는 따지지 않는다
    for(const n of P.notes)if(!n.ko&&(noteRow(n)<0||P.rows[noteRow(n)].end))n.away=1;docx=isDocx?tr:null;
    try{if(docx)await put('d:'+P.id,docx);await put('p:'+P.id,P)}catch(x){console.error(x);toast(T('이 브라우저에 저장할 수 없습니다. "작업 파일 저장"으로 보관하세요.','This browser cannot save. Use "Save work file" to keep your work.'),9000)}
    past=[];enter();const tried=lang.k==='ko'&&/^(en|zh|de|fr)$/.test(lang.e)||lang.e==='ko'&&/^(en|zh|de|fr)$/.test(lang.k);
    const lone=s=>L.rows.filter(r=>r.end).reduce((n,r)=>n+r[s].length,0),many=lone('e')>E.length*.6||lone('k')>K.length*.6;const pp=r=>r.length>8?r.slice(0,8).join(', ')+' …':r.join(', '),say=[...[[e,T('원문','the original')],[k,T('번역문','the translation')]].filter(([r])=>r.lack).map(([r,n])=>T(`${n}의 ${pp(r.lack)}쪽은 그림이라 글자를 넣지 못했습니다. 표지나 삽화이면 괜찮고, 글이 있는 쪽이면 인터넷 연결을 확인하고 다시 하세요.`,`Pages ${pp(r.lack)} of ${n} are images, and their text was not read. If they are only covers or pictures this is fine; if not, check your connection and try again.`)),...[[e,T('원문','the original')],[k,T('번역문','the translation')]].filter(([r])=>r.part).map(([r,n])=>T(`${n}의 ${pp(r.part)}쪽은 그림으로 되어 있어 글자를 읽어 넣었습니다. 틀린 글자가 있을 수 있습니다.`,`Pages ${pp(r.part)} of ${n} were scans and were recognized. They may contain errors.`)),e.ocr&&!e.part||k.ocr&&!k.part?T(`${e.ocr&&k.ocr?'두 글':e.ocr?'원문':'번역문'}은 그림에서 읽은 글이라 틀린 글자가 있을 수 있습니다.`,'Text recognized from images may contain errors.'):'',made?G?T(`원문을 번역문의 문단에 맞추어 나누어 ${L.rows.filter(r=>r.e.length&&r.k.length).length.toLocaleString()}쌍을 지었습니다. 번역문에만 있는 해설과 주석은 접어 두었습니다. 한두 문단씩 밀린 곳이 있을 수 있습니다.`,`Split the original to follow the translation: ${L.rows.filter(r=>r.e.length&&r.k.length).length.toLocaleString()} pairs. Introductions and notes found only in the translation are folded. Some places may be off by a paragraph.`):T('원문에 문단이 적어 번역문에 맞추어 나누었습니다. 자리가 맞는지 확인하세요.','The original had few paragraphs, so it was split to follow the translation. Check the breaks.'):'',tried||many||G?'':T(`짝을 지었습니다. 다만 ${LN[lang.e]||'원문'}에서 ${LN[lang.k]||'번역문'}로 옮긴 글은 충분히 시험하지 않아 어긋난 짝이 있을 수 있습니다.`,`Paired. ${LN[lang.e]||'This original'} to ${LN[lang.k]||'this translation'} has not been tested much, so some pairs may be off.`)].filter(Boolean);if(many)say.unshift(T('짝이 없는 문단이 많습니다. 두 글이 같은 부분인지 확인하세요. 짝이 없는 글은 위아래에 접혀 있습니다.','Many paragraphs have no pair. Check that both texts cover the same part. Unpaired text is folded above or below.'));if(say.length)toast(say.join(' '),9000);
  }catch(x){if(alive()){if(!(x instanceof Fail))console.error(x);$('err').textContent=x instanceof Fail?x.message:T('처리하지 못했습니다. 다른 파일로 해 보세요.','This could not be processed. Try another file.');$('err').hidden=false}}
  finally{if(alive()){$('prog').hidden=true;$('start').disabled=!(src&&tr)}}
});
/* ---------- 클로드로 번역하기 ---------- */
let sample=null,ctl=null;
// 공개 사이트처럼 클로드가 없는 곳에서는 칸을 두지 않고, 클로드 안에서는 처음부터 보이면서 연결 상태를 알려 준다
const aiSay=t=>{$('aist').textContent=t||'';$('aist').hidden=!t},aiOpen=()=>{$('aigo').disabled=!sample||!(src||$('aitext').value.trim())};
// 물을 때는 모아글방 본체의 창을 거친다. 답은 글자로만 받아 이 창에서 푼다
async function link(){
  const H=HOST?.moaPair;if(H?.ask){if(!await H.sampler())return null;const go=async(kind,t,o)=>{const on={text:o.onText};const stop=()=>on.stop?.();if(o.signal?.aborted)throw{code:'cancelled'};const p=H.ask(kind,t,{tier:o.tier,fresh:o.fresh},on);o.signal?.addEventListener('abort',stop);try{return JSON.parse(await p)}finally{o.signal?.removeEventListener('abort',stop)}};const f=(t,o={})=>go('text',t,o);f.json=(t,o={})=>go('json',t,o);return f}
  const x=await use('sample');if(!x)return null;const opt=o=>({signal:o.signal,modelTier:o.tier,...(o.fresh?{cache:false}:{}),...(o.onText?{onText:u=>o.onText(u.text)}:{})}),f=(t,o={})=>x(t,opt(o));f.json=(t,o={})=>x.json(t,opt(o));return f;
}
for(const i of['aiterm','aisyn']){try{$(i).checked=localStorage.getItem(i)!=='0'}catch{}$(i).addEventListener('change',()=>{try{localStorage.setItem(i,$(i).checked?'1':'0')}catch{}})}
$('aiask').hidden=!HOST||!!HOST.MOA_AI; // 클로드 기능이 없는 판에서는 문답판으로 안내한다
async function aiJoin(){if(!CLS().length||HOST&&!HOST.MOA_AI){$('aibox').hidden=$('ainote').hidden=true;return}$('aibox').hidden=false;if(sample)return;aiSay(T('클로드에 연결하는 중…','Connecting to Claude…'));const late=setTimeout(()=>aiSay(T('연결이 늦어지고 있습니다. 1분쯤 지나도 그대로이면 페이지를 새로 고치세요.','This is taking a while. If nothing changes in a minute, reload the page.')),12000);sample=await link();clearTimeout(late);
  aiSay(sample?'':T('이 화면에서는 클로드 번역을 쓸 수 없습니다. 무료 회원도 이 앱을 복제하면 쓸 수 있습니다. claude.ai에 가입하거나 로그인하고, 맨 위의 앱 제목을 눌러 ‘복제(Duplicate)’를 고른 뒤 복제본을 열면 됩니다. 번역문 파일이 있으면 대조는 여기서도 할 수 있습니다.','Claude translation is not available here. Anyone with a Claude account, free ones included, can make a copy and use it: sign up or sign in at claude.ai, press the app title at the top, choose Duplicate, and open the copy. You can still compare a translation file here.'));aiOpen()}
aiJoin();
// 분석한 문장이 어느 문단의 것인지 찾아 둔다
const place=(p,L,only)=>L.map(x=>{const q=squeeze(x.s);return{...x,seg:only||p.eord.find(i=>squeeze(p.S[i].t).includes(q))||p.eord.find(i=>q.length>8&&squeeze(p.S[i].t).includes(q.slice(0,8)))||''}});
let syBusy=false;async function parse1(w){
  if(syBusy||!sample)return;syBusy=true;const mine=P,seg=w.e[0];toast(T('클로드가 구문을 분석하는 중… 1분쯤 걸립니다.','Claude is analysing the syntax… about a minute.'),90000);
  try{const L=await syntax(sample,[{t:w.e.map(i=>mine.S[i].t).join(' '),tr:w.k.map(i=>mine.S[i].t).join(' ')}],en?'en':'ko',1);if(!L.length)throw{code:'empty_completion'};mine.syn=[...(mine.syn||[]).filter(x=>!(x.own&&!x.pick&&x.seg===seg)),...place(mine,L,seg).map(x=>({...x,own:1}))];mine.at=Date.now();await put('p:'+mine.id,mine).catch(()=>{});$('toast').hidden=true;if(P===mine)draw()}
  catch(x){console.error(x);toast(aiWhy(x,T),8000)}finally{syBusy=false}
}
/* ---------- 받은 답을 복사하기, 원문만 보기 ---------- */
// 항목 하나를 복사한다. 클립보드를 막아 둔 화면이면 글상자를 잠깐 만들어 복사한다
async function copyOut(t,box){let ok=true;try{await navigator.clipboard.writeText(t)}catch{const a=el('textarea','',t);a.style.cssText='position:fixed;top:0;left:0;opacity:0';box.append(a);a.select();ok=document.execCommand('copy');a.remove()}toast(ok?T('복사했습니다.','Copied.'):T('복사하지 못했습니다. 글을 길게 눌러 고른 뒤 복사하세요.','Could not copy. Select the text and copy it.'))}
// 다른 AI나 사람에게 붙여 넣어 물을 수 있게 출전, 원문, 질문, 답을 한데 묶는다
const askElse=(R,sel,ques,ans,tag)=>[T('아래 답이 맞는지 근거를 들어 검토해 주십시오. 틀린 곳, 빠진 해석, 직접 확인해야 할 출처를 나누어 알려 주십시오. 웹을 검색할 수 있으면 원전과 주석의 원문을 찾아 링크를 붙이고, 찾지 못한 것은 못 찾았다고 쓰십시오. 기억으로 쓴 인용은 기억이라고 밝히십시오. 주석가 자신의 견해와 그가 전하는 다른 이의 견해를 구분하십시오.','Please check whether the answer below is right, giving grounds. List separately any errors, missing interpretations and sources that need checking. If you can search the web, find the original text and commentaries and give links; say which you could not find, and mark any quotation given from memory. Keep a commentator’s own view apart from views he only reports.'),T('[출전] ','[Source] ')+P.name,T('[원문 문단]','[Original passage]')+'\n'+R.flatMap(w=>w.e).map(i=>P.S[i].t).join('\n'),sel&&T('[고른 부분]','[Selected part]')+'\n'+sel,ques&&T('[질문]','[Question]')+'\n'+ques,T('[답]','[Answer]')+(tag?` (${tag})`:'')+'\n'+ans].filter(Boolean).join('\n\n');
const synText=x=>x.com||[...x.parts.map(q=>`· ${q.t} — ${q.r}`),...[[T('직역','Literal'),x.lit],[T('풀이','Why it is hard'),x.why],[T('다른 해석','Another reading'),x.other]].filter(q=>q[1]).map(q=>q[0]+': '+q[1])].join('\n');
function synCopy(x,d){
  const tag=T('AI 답변','AI answer'),sel=x.from||x.s;
  d.append(btn(T('복사','Copy'),()=>copyOut([sel,x.q&&T('질문: ','Question: ')+x.q,synText(x),`[${tag} — ${P.name}]`].filter(Boolean).join('\n\n'),d)),btn(T('다른 곳에 물을 글로 복사','Copy to ask elsewhere'),()=>copyOut(askElse(P.rows.filter(w=>w.e.includes(x.seg)||w.k.includes(x.seg)),sel,x.q||(x.com?T('이 부분을 해설해 주십시오.','Please explain this part.'):T('이 부분의 구문을 분석해 주십시오.','Please analyse the syntax of this part.')),synText(x),tag),d)));
}
// 원문만 보기. 찾기를 할 때는 번역도 함께 보인다
const solo=()=>!!P?.solo&&!$('find').value.trim();
function viewBar(){const d=el('div','rest lit'),r=el('div','opt'),s=el('select');s.id='mview';s.setAttribute('aria-label',T('보기','View'));for(const[v,t]of[['',T('원문과 번역','Original and translation')],['1',T('원문만 보기','Original only')]]){const o=el('option','',t);o.value=v;s.append(o)}s.value=P.solo?'1':'';s.addEventListener('change',()=>{if(s.value)P.solo=1;else delete P.solo;open=-1;draw();save()});r.append(el('span','',T('보기','View')),s);d.append(r);return d}
/* ---------- 원문이나 번역문에서 고른 부분을 묻기 ---------- */
// 고르기 시작한 칸(원문이나 번역문)의 글만 모은다. 여러 문단에 걸치면 사이의 다른 칸과 쪽 번호는 뺀다
let picked=null,pickT;
function pickOf(){
  const g=getSelection();if(!g.rangeCount||g.isCollapsed||$('work').hidden)return null;const r=g.getRangeAt(0),o=[],c=r.startContainer,n=(c.nodeType===1?c:c.parentElement)?.closest('.row>:is(.src,.tr)');if(!n)return null;const side=n.matches('.src')?'e':'k';
  for(const p of document.querySelectorAll(`.row>.${side==='e'?'src':'tr'} p[data-seg]`))if(r.intersectsNode(p)){const x=document.createRange();x.selectNodeContents(p);if(p.contains(r.startContainer))x.setStart(r.startContainer,r.startOffset);if(p.contains(r.endContainer))x.setEnd(r.endContainer,r.endOffset);const t=x.toString().trim();if(t)o.push([p.dataset.seg,t])}
  return o.length?{side,segs:o.map(x=>x[0]),t:o.map(x=>x[1]).join('\n')}:null;
}
document.addEventListener('selectionchange',()=>{if(!sample||!P||syBusy)return;const p=pickOf();clearTimeout(pickT);if(p){picked=p;$('pick').hidden=false}else pickT=setTimeout(()=>{$('pick').hidden=true},400)});
$('pick').addEventListener('pointerdown',e=>e.preventDefault()); // 단추를 눌러도 고른 것이 풀리지 않게
$('pkx').addEventListener('click',()=>{getSelection().removeAllRanges();$('pick').hidden=true});
async function ask(kind,ques=''){
  const q=picked;clearTimeout(pickT);$('pick').hidden=true;if(!q||syBusy||!sample||!P)return;if(weigh(q.t)>6000)return toast(T('고른 부분이 너무 깁니다. 한두 쪽 안으로 줄이세요.','That is too much text. Select less than a page or two.'),7000);
  getSelection().removeAllRanges();syBusy=true;const mine=P,to=en?'en':'ko',k=q.side==='k',R=mine.rows.filter(w=>w[q.side].some(i=>q.segs.includes(i))),ctx=R.flatMap(w=>w.e).map(i=>mine.S[i].t).join('\n'),tr=R.flatMap(w=>w.k).map(i=>mine.S[i].t).filter(t=>t!=='…').join('\n');
  const x={id:uid(),own:1,pick:1,seg:q.segs[0],...(k?{side:'k'}:{}),s:q.t,...(ques?{q:ques}:{}),parts:[],wait:kind},from=k&&ctx,gone=()=>{mine.syn=(mine.syn||[]).filter(y=>y.id!==x.id)};(mine.syn??=[]).push(x);$('find').value=$('alts').value='';pctl=new AbortController();const signal=pctl.signal;
  draw();document.querySelector(`[data-syn="${x.id}"]`)?.scrollIntoView({block:'center'});
  const onText=t=>{const e=document.querySelector(`[data-syn="${x.id}"] .com`);if(e)e.textContent=t};
  try{
    if(kind==='ask'){
      // 질문에는 앞뒤 문단의 원문까지 함께 보낸다
      const near=nearOf(mine,R);
      x.com=await answer(sample,q.t,ques,to,near===q.t?'':near,tr===q.t?'':tr,{signal,onText});if(!x.com)throw{code:'empty_completion'};
    }
    else if(kind==='com'){x.com=await explain(sample,q.t,k?'':tr,to,k?tr===q.t?'':tr:ctx===q.t?'':ctx,{signal,org:k?ctx:'',onText});if(!x.com)throw{code:'empty_completion'}}
    else{const L=await syntax(sample,[from?{t:ctx,tr}:{t:q.t,...(k?{}:{tr})}],to,1,signal,from?'':k?tr===q.t?'':tr:ctx===q.t?'':ctx,from?q.t:'');if(!L.length)throw{code:'empty_completion'};const i=mine.syn.indexOf(x);mine.syn.splice(i,1,...L.map(y=>({...y,id:uid(),own:1,pick:1,seg:x.seg,...(from?{from:q.t}:k?{side:'k'}:{})})))}
    delete x.wait;mine.at=Date.now();await put('p:'+mine.id,mine).catch(()=>{});
  }catch(e){gone();if(ques&&!$('taq').value)$('taq').value=ques;if(!signal.aborted){console.error(e);toast(aiWhy(e,T),9000)}}finally{syBusy=false;pctl=null;if(P===mine)draw()}
}
let pctl=null;$('pksyn').addEventListener('click',()=>ask('syn'));$('pkcom').addEventListener('click',()=>ask('com'));
// 직접 쓴 질문. 창을 열면 고른 자리가 풀리므로 따로 들고 있는다. 취소하거나 답을 받지 못하면 쓴 질문을 남겨 둔다
let held=null;$('pkask').addEventListener('click',()=>{if(!picked)return;held=picked;clearTimeout(pickT);$('pick').hidden=true;$('aq0').textContent=held.t.length>300?held.t.slice(0,300)+'…':held.t;$('aq0').lang=P.lang[held.side];$('dask').showModal();$('taq').focus()});
const nearOf=(p,R)=>{const I=R.map(w=>p.rows.indexOf(w));return p.rows.slice(Math.max(0,Math.min(...I)-1),Math.max(...I)+2).flatMap(w=>w.e).map(i=>p.S[i].t).join('\n')};
$('asend').addEventListener('click',()=>{const t=$('taq').value.trim();if(!t)return $('taq').focus();if(syBusy||!sample)return toast(T('앞의 답을 받는 중입니다. 끝난 뒤에 다시 누르세요.','Still answering. Try again when it finishes.'));if(weigh(held.t)>6000)return toast(T('고른 부분이 너무 깁니다. 한두 쪽 안으로 줄이세요.','That is too much text. Select less than a page or two.'),7000);picked=held;$('dask').close();$('taq').value='';ask('ask',t)});
// 구문 분석이나 해설 한 건을 그린다
function synBox(x,jump){
  if(x.wait||x.com){const d=el('article','syn'),h=el('p','sq',x.s);d.dataset.syn=x.id;h.lang=P.lang[x.side||'e'];d.append(h);if(x.q)d.append(el('p','ques',T('질문: ','Question: ')+x.q));d.append(el('p','com',x.com||(x.wait==='ask'?T('클로드가 답을 쓰는 중… 1분쯤 걸립니다.','Claude is writing an answer… about a minute.'):x.wait==='com'?T('클로드가 해설을 쓰는 중… 1분쯤 걸립니다.','Claude is writing an explanation… about a minute.'):T('클로드가 구문을 분석하는 중… 1분쯤 걸립니다.','Claude is analysing the syntax… about a minute.'))));if(x.wait)d.append(btn(T('멈추기','Stop'),()=>pctl?.abort()));else synCopy(x,d);return d}
  const d=el('article','syn'),h=el('p','sq',x.s);h.lang=P.lang[x.side||'e'];if(x.from)d.append(el('p','from',T('고른 번역: ','Selected translation: ')+x.from));if(jump&&x.seg){const b=btn(T('이 문단으로','Go to paragraph'),()=>{const i=P.rows.findIndex(w=>w.e.includes(x.seg));if(i>=0){open=i;draw();at(i)}});d.append(h,b)}else d.append(h);
  if(x.parts.length){const u=el('ol');for(const p of x.parts){const li=el('li'),b=el('b','',p.t);b.lang=P.lang.e;li.append(b,el('span','',p.r));u.append(li)}d.append(u)}
  for(const[k,t]of[[T('직역','Literal'),x.lit],[T('풀이','Why it is hard'),x.why],[T('다른 해석','Another reading'),x.other]])if(t){const p=el('p');p.append(el('b','',k),' '+t);d.append(p)}synCopy(x,d);return d;
}
const AIMAX=17000; // 한 번에 번역할 원문의 양(한자 1자를 2.6자로 침). 책 5쪽 안팎
const weigh=t=>t.length+(t.match(/[\p{Script=Han}ぁ-ヿ]/gu)||[]).length*1.6;
$('aitext').addEventListener('input',()=>{aiOpen();$('airng').hidden=!!$('aitext').value.trim()});
$('aigo').addEventListener('click',async()=>{
  const me=++job,alive=()=>me===job,to=$('ailang').value,typed=$('aitext').value.trim();$('err').hidden=true;$('prog').hidden=false;$('aigo').disabled=true;let entered=false;ctl=new AbortController();const signal=ctl.signal;
  try{
    tell(T('원문을 읽는 중…','Reading the original…'),0);const r=typed?readText(typed):await read(src,alive);if(!alive())return;let L=r.list;const el0=langOf(L.map(x=>x.t).join(' '));if(!L.length)throw new Fail(T('원문에서 글자를 찾지 못했습니다.','No text was found in the original.'));
    if(el0==='zh'||el0==='ja')for(const x of L)x.t=x.t.replace(/(?<=[\p{Script=Han}ぁ-ヿ、。，；：？！」』）])\s+(?=[\p{Script=Han}ぁ-ヿ「『（])/gu,'');
    if(!typed&&L.some(x=>x.p!=null)){const a=Math.max(1,+$('aifrom').value||1),b=Math.max(a,+$('aito').value||a+4);L=L.filter(x=>x.p>=a&&x.p<=b);if(!L.length)throw new Fail(T(`${a}~${b}쪽에는 글자가 없습니다. 이 문서의 쪽 번호는 ${r.list[0].p}~${r.list.at(-1).p}입니다.`,`No text on pages ${a}–${b}. Page numbers here run ${r.list[0].p}–${r.list.at(-1).p}.`))}
    // 긴 문단은 문장 끝에서 나눈다
    L=L.flatMap(x=>{if(weigh(x.t)<900)return[x];const C=[0,...[...x.t.matchAll(SENT)].map(m=>m.index),x.t.length],o=[];let a=0;for(let i=1;i<C.length;i++)if(weigh(x.t.slice(a,C[i]))>520||i===C.length-1){o.push({...x,t:x.t.slice(a,C[i]).trim()});a=C[i]}return o.filter(y=>y.t)});
    let w=0,n=0;while(n<L.length&&w<AIMAX)w+=weigh(L[n++].t);const over=L.length-n;L=L.slice(0,n);
    const S={},E=L.map((x,i)=>{S['e'+i]={t:x.t,...(x.p!=null?{p:x.p}:{}),...(x.h?{h:1}:{})};return'e'+i}),K=L.map((x,i)=>{S['k'+i]={t:'…'};return'k'+i}),name=typed?typed.slice(0,18).replace(/\s+/g,' '):src.name.replace(/\.\w+$/,'');
    const t0=Date.now(),tick=()=>{if(alive()&&!entered)tell(T(`클로드가 주요 용어를 고르는 중… ${Math.round((Date.now()-t0)/1000)}초 (보통 1분 안팎). 허용할지 묻는 창이 나오면 허용을 누르세요.`,`Claude is choosing key terms… ${Math.round((Date.now()-t0)/1000)} s (usually about a minute). If asked, press Allow.`),.05)};let gloss=[];if($('aiterm').checked){tick();const ti=setInterval(tick,1000);try{gloss=await askTerms(sample,L,to,signal)}catch(x){if(signal.aborted||FATAL.test(x?.code||''))throw x;console.error(x)}finally{clearInterval(ti)}}if(!alive())return;
    P={v:3,id:uid(),ai:1,lang:{e:el0,k:to},name:name+T(' (클로드 번역)',' (Claude)'),src:typed?T('붙여 넣은 글','Pasted text'):src.name,tr:'Claude',S,ord:K,eord:E,off:{e:[],k:[]},rows:E.map((x,i)=>({e:[x],k:[K[i]],fix:1})),memos:[],notes:[],terms:[],gloss,ocr:!!r.ocr,read:r.key?[r.key]:[],docx:false,at:Date.now()};docx=null;past=[];entered=true;enter();save();
    const mine=P,node=i=>document.querySelector(`[data-seg="k${i}"]`);if(!over&&!$('aiterm').checked)toast(T('클로드가 번역하고 있습니다. 첫 글이 나오기까지 1분쯤 걸릴 수 있습니다. 허용할지 묻는 창이 나오면 허용을 누르세요.','Claude is translating. The first text can take about a minute. If asked, press Allow.'),12000);if(over)toast(T(`한 번에 5쪽쯤만 번역합니다. 뒤의 ${over}문단은 넣지 않았습니다. 이어서 번역하려면 시작 쪽을 옮기세요.`,`About 5 pages are translated at a time. The last ${over} paragraphs were left out.`),9000);
    const miss=await translate(sample,L,to,gloss,{signal,onStep:(a,b)=>{if(P===mine)$('title').textContent=mine.name+T(` · 번역하는 중 ${a}/${b}`,` · translating ${a}/${b}`)},onPart:(i,t,done)=>{const s=mine.S['k'+i];s.t=t;if(done)delete s.w;else s.w=1;if(P===mine){const e=node(i);if(e)e.textContent=t}if(done&&P===mine)save()}});
    for(const i of miss){delete mine.S['k'+i].w;mine.S['k'+i].t=T('(번역하지 못함)','(not translated)');mine.rows[i].chk=1}let noSyn='';if($('aisyn').checked&&!signal.aborted){if(P===mine)$('title').textContent=mine.name+T(' · 난해한 구문을 분석하는 중…',' · analysing hard sentences…');try{mine.syn=place(mine,await syntax(sample,L,to,5,signal))}catch(x){if(signal.aborted)throw x;console.error(x);noSyn=' '+T('구문 분석은 받지 못했습니다. ⋯에서 문단마다 따로 할 수 있습니다.','The syntax analysis failed. You can still do it paragraph by paragraph from ⋯.')}}
    mine.at=Date.now();await put('p:'+mine.id,mine).catch(()=>{});if(P===mine){$('title').textContent=mine.name;draw();toast(T('번역을 마쳤습니다. 초벌이므로 원문과 대조하세요. 문단 오른쪽의 ✎를 누르면 번역문을 고칠 수 있습니다.','Translation finished. Treat it as a draft and check it against the original. Press ✎ beside a paragraph to edit it.')+noSyn,9000)}
  }catch(x){if(alive()){if(!(x instanceof Fail))console.error(x);const m=signal.aborted?T('번역을 멈추었습니다.','Stopped.'):x instanceof Fail?x.message:aiWhy(x,T);if(entered&&P?.ai&&!P.gloss.length&&P.ord.every(k=>P.S[k].t==='…')){const id=P.id;clearTimeout(sv);$('back').click();clearTimeout(sv);await del('p:'+id).catch(()=>{});shelf();$('err').textContent=m;$('err').hidden=false}else if(entered){settle(P);$('title').textContent=P?.name||'';if(P){draw();save()}toast(m,9000)}else{$('err').textContent=m;$('err').hidden=false}}}
  finally{if(alive()){$('prog').hidden=true;aiOpen();ctl=null}}
});
$('cancel').addEventListener('click',()=>{job++;ctl?.abort();aiOpen();$('prog').hidden=true;$('start').disabled=false});
// 중국어와 로마자 글을 견줄 때만 병음 표를 받는다. 받지 못해도 길이로 짝짓는다
let py=null;async function readings(e=P.lang.e,k=P.lang.k){const l=[e,k];if(py||!l.includes('zh')||!l.some(x=>/^(en|de|fr|es)$/.test(x)))return;try{const r=await fetch(new URL('lib/hanzi.json',document.baseURI));if(!r.ok)throw Error(r.status);const t=await r.json(),m=new Map();for(const x of[t.pt||{},t.py])for(const[k,v]of Object.entries(x))for(const c of v)m.set(c,k.replace('v','u'));py=m}catch(e){console.error(e)}}
function pair(E,K,R){const o=x=>x.map(id=>({id,t:P.S[id].t})),r=align(o(E),o(K),R,py),i=x=>x.map(s=>s.id);return{R:r.R,rows:r.map(q=>({e:i(q.e),k:i(q.k),...(q.end?{end:1}:!q.e.length||!q.k.length||q.c>2.8?{chk:1}:{})}))}}
// 번역이 도중에 끝난 작업: 받지 못한 문단과 잘린 문단에 표시를 남긴다(w: 아직 받는 중)
function settle(p){if(!p?.ai)return;for(const k of p.ord){const s=p.S[k];if(s.t==='…')s.t=T('(번역하지 못함)','(not translated)');else if(s.w)s.t+=T(' …(번역이 여기서 끊김)',' …(translation cut off here)');else continue;delete s.w;const r=p.rows.find(w=>w.k.includes(k));if(r)r.chk=1}}
async function shelf(){
  let L=[];try{for(const k of await keys())if(String(k).startsWith('p:')){const p=await get(k);if(p)L.push(p)}}catch(e){console.error(e)}
  L.sort((a,b)=>b.at-a.at);$('pbox').hidden=!L.length;
  $('plist').replaceChildren(...L.map(p=>{const li=el('li'),b=el('b','',p.name);b.append(el('small','',T(`원문 ${p.src} · 메모 ${p.memos.length}개 · ${new Date(p.at).toLocaleString('ko-KR',{dateStyle:'medium',timeStyle:'short'})}`,`Original ${p.src} · ${p.memos.length} notes · ${new Date(p.at).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})}`)));let sure=false;const x=btn(T('지우기','Delete'),async()=>{if(!sure){sure=true;x.textContent=T('정말 지우기','Really delete');setTimeout(()=>{sure=false;x.textContent=T('지우기','Delete')},4000);return}await del('p:'+p.id);await del('d:'+p.id);await dropText(p);shelf()});
    li.append(b,btn(T('이어서 하기','Continue'),async()=>{settle(p);P=p;docx=p.docx?await get('d:'+p.id).catch(()=>null):null;past=[];enter()},'go'),x);return li}));
}
// 각주가 놓일 짝: 번역문의 각주 번호가 있는 문단. 뺀 문단(그림 제목 등)에 있으면 그 앞 문단이고, 번역문에 없으면 원문의 쪽으로 정한다
function noteRow(n){
  if(n.seg){for(let i=P.ord.indexOf(n.seg);i>=0;i--){const r=P.rows.findIndex(w=>w.k.includes(P.ord[i]));if(r>=0)return r}return-1}
  if(n.en?.seg)return P.rows.findIndex(w=>w.e.includes(n.en.seg));if(n.en?.p==null)return-1;let r=-1;P.rows.forEach((w,i)=>{if(w.e.some(e=>P.S[e].p<=n.en.p))r=i});return r;
}
const srcOf=n=>n.ko?.s||n.en?.t||'';
const WHY=w=>w==='none'?T('번역이 없습니다','Not translated'):w==='lost'?T('원문에서 찾지 못했습니다','Not found in the original'):w==='gone'?T('번역문에 없는 각주입니다','Missing from the translation'):/^n\d+$/.test(w)?T(`원서에서는 ${w.slice(1)}번입니다`,`No. ${w.slice(1)} in the original`):w;
function enter(){P.notes??=[];if(P.syn)P.syn=P.syn.filter(x=>!x.wait);$('pick').hidden=true;P.lang??={e:'en',k:'ko'};if((P.v||1)<3){delete P.R;P.v=3}readings();open=-1;only=null;$('find').value=$('alts').value='';$('home').hidden=true;$('work').hidden=false;$('title').textContent=P.name;$('out').textContent=P.docx?T('Word 메모로 저장','Save as Word comments'):T('대역 DOCX로 저장','Save as two-column DOCX');draw();scrollTo(0,0)}
$('back').addEventListener('click',()=>{if(ctl){ctl.abort();ctl=null}pctl?.abort();$('pick').hidden=true;$('work').hidden=true;$('home').hidden=false;P=null;shelf();kept();scrollTo(0,0)});

/* ---------- 용어 찾기 ---------- */
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// 낱말이 이 차례로 가까이 나오면 찾는다. 영어는 앞부분만 맞아도 된다: hold account → holding registrations to account
function rx(q){const w=q.trim().split(/\s+/).filter(Boolean),A='\\p{Script=Latin}\\p{Script=Cyrillic}\\p{Script=Greek}';if(!w.length)return null;return new RegExp(w.map(x=>/^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}'’-]+$/u.test(x)?`(?<![${A}])${esc(x)}${x.length>3?`[${A}'’-]*`:`(?![${A}])`}`:esc(x)).join('[^]{1,45}?'),'giu')}
let NR=[];const inRow=(i,s)=>P.rows[i][s].map(x=>P.S[x].t).concat((NR[i]||[]).map(n=>s==='e'?srcOf(n):n.ko?.t||'')).join('\n');
const spans=(t,r,c)=>r?[...t.matchAll(r)].filter(m=>m[0]).map(m=>[m.index,m.index+m[0].length,c]):[];
const alts=()=>$('alts').value.split(/[,，/]/).map(s=>s.trim()).filter(Boolean);
function scan(){
  const q=$('find').value.trim(),r=rx(q);$('alts').hidden=!r;$('res').hidden=!r;if(!r)return null;
  const hit=P.rows.map((w,i)=>i).filter(i=>inRow(i,'e').match(r)||inRow(i,'k').match(r)),A=alts(),box=$('res');box.replaceChildren(el('span','',hit.length?T(`${hit.length}곳`,`${hit.length} found`):T('찾지 못했습니다','Not found')));let show=hit;
  if(hit.length&&A.length){const has=(i,a)=>inRow(i,'k').match(rx(a)),G=A.map(a=>[a,hit.filter(i=>has(i,a))]);G.push([T('어느 것도 없음','None of these'),hit.filter(i=>!A.some(a=>has(i,a)))]);
    G.forEach(([n,l],g)=>{const b=btn(`${n} ${l.length}`,()=>{only=only===g?null:g;draw()});b.setAttribute('aria-pressed',only===g);box.append(b)});if(only!=null&&G[only])show=G[only][1];
    box.append(btn(T('용어 기억','Remember term'),()=>{P.terms=[{q,a:$('alts').value},...P.terms.filter(t=>t.q!==q)].slice(0,60);save();toast(T('이 용어를 기억했습니다. 찾기 칸을 비우면 목록이 나옵니다.','Term remembered. Clear the search box to see the list.'));draw()}))}
  return{r,A:A.map(rx),show:new Set(show)};
}
function terms(){if($('find').value.trim()||!P.terms.length)return;$('res').hidden=false;$('res').replaceChildren(el('span','',T('기억한 용어','Remembered terms')),...P.terms.map(t=>btn(t.q,()=>{$('find').value=t.q;$('alts').value=t.a;only=null;draw()})))}
let ft;for(const i of['find','alts'])$(i).addEventListener('input',()=>{clearTimeout(ft);ft=setTimeout(()=>{only=null;if(!$('find').value.trim())$('alts').value='';draw()},220)});

/* ---------- 화면 ---------- */
function paint(p,t,M){const cut=new Set([0,t.length]);for(const[a,b]of M){cut.add(a);cut.add(b)}const C=[...cut].sort((a,b)=>a-b);for(let i=0;i<C.length-1;i++){const s=t.slice(C[i],C[i+1]),on=M.filter(m=>m[0]<=C[i]&&m[1]>=C[i+1]);let n=document.createTextNode(s);for(const c of['u','b','a'])if(on.some(m=>m[2]===c)){const w=el(c==='u'?'u':'mark',c==='b'?'b':'');w.append(n);n=w}p.append(n)}}
function cell(w,side,F){
  const c=el('div','cell '+(side==='e'?'src':'tr'));c.lang=P.lang[side];let last=null;
  for(const id of w[side]){const s=P.S[id],p=el('p',s.h||s.t.length<60&&/^\d+[a-z]?\s?[.—-]/.test(s.t)?'hd':'');p.dataset.seg=id;if(s.p!=null&&s.p!==last){c.append(el('span','pg',mPage(s.p)));last=s.p}
    const M=side==='k'?P.memos.filter(m=>m.seg===id&&m.a!=null).map(m=>[m.a,m.b,'u']):[];if(F){M.push(...spans(s.t,F.r,'a'));if(side==='k')for(const a of F.A)M.push(...spans(s.t,a,'b'))}paint(p,s.t,M);if(side==='k')sups(p,id);c.append(p)}
  if(!w[side].length)c.append(el('span','none',side==='e'?T('짝이 되는 원문이 없습니다','No matching original'):T('짝이 되는 번역이 없습니다','No matching translation')));
  if(side==='k')for(const m of P.memos)if(!m.note&&w.k.includes(m.seg)){const b=btn(m.t,()=>memo(m));b.className='memo';c.append(b)}
  return c;
}
// 글자 사이의 각주 번호. 고른 글자의 자리가 밀리지 않게 번호는 CSS로만 그린다
function sups(p,id){for(const n of P.notes.filter(n=>n.seg===id&&n.ko).sort((a,b)=>b.at-a.at||b.ko.n-a.ko.n)){const w=document.createTreeWalker(p,4);let left=n.at,t,last;while(t=w.nextNode()){last=t;if(left<=t.data.length)break;left-=t.data.length}t??=last;const u=el('sup');u.dataset.n=n.ko.n;if(!t){p.append(u);continue}const r=document.createRange();r.setStart(t,Math.min(left,t.data.length));r.insertNode(u)}}
function notesOf(i,F){
  const L=(NR[i]||[]).filter(n=>!n.away);if(!L.length)return null;const B=el('div','fn');
  for(const n of L){const f=(t,c,k)=>{const p=el('p',c);if(F&&t){const M=spans(t,F.r,'a');if(k)for(const a of F.A)M.push(...spans(t,a,'b'));paint(p,t,M)}else p.textContent=t;return p};
    const a=el('div','cell src'),b=el('div','cell tr');a.lang=P.lang.e;a.append(el('b','',T('각주 ','Note ')+(n.en?.n??'—')),f(srcOf(n)||T('원문에 없는 각주','Not in the original'),'',0));b.append(el('b','',T('각주 ','Note ')+(n.ko?.n??'—')));if(n.why)b.append(el('span','why',WHY(n.why)));b.append(f(n.ko?.t||(n.ko?T('(번역 없음)','(not translated)'):T('(각주 없음)','(no note)')),'',1));
    for(const m of P.memos)if(m.note===n.id){const x=btn(m.t,()=>memo(m));x.className='memo';b.append(x)}
    const g=el('div','fa');if(n.seg)g.append(btn(T('메모','Note'),()=>memo({note:n.id,seg:n.seg,a:null,b:null})));if(n.why)g.append(btn(T('확인함','Checked'),()=>act(()=>delete P.notes.find(x=>x.id===n.id).why)));b.append(g);B.append(a,b)}
  return B;
}
function draw(){document.body.classList.toggle('solo',solo());
  NR=[];for(const n of P.notes){const r=noteRow(n);if(r>=0)(NR[r]??=[]).push(n)}for(const l of NR)l?.sort((a,b)=>(a.ko?.n??a.en.n)-(b.ko?.n??b.en.n));
  const F=scan();if(!F)terms();const out=[];let rest=[];const flush=()=>{if(!rest.length)return;const d=el('details','rest'),e=rest.flatMap(i=>P.rows[i].e),k=rest.flatMap(i=>P.rows[i].k);d.append(el('summary','',[e.length&&T(`번역이 없는 원문 ${e.length}문단`,`${e.length} untranslated paragraphs`),k.length&&T(`원문이 없는 번역 ${k.length}문단`,`${k.length} paragraphs without an original`)].filter(Boolean).join(', ')));const u=el('ul');for(const i of[...e,...k])u.append(el('li','',(P.S[i].p!=null?mPage(P.S[i].p)+'  ':'')+P.S[i].t.slice(0,160)+(P.S[i].t.length>160?'…':'')));d.append(u);if(!F)out.push(d);rest=[]};
  if(!F&&P.rows.some(w=>w.e.length)&&P.rows.some(w=>w.k.length))out.push(viewBar());
  if(P.gloss?.length&&!F){const d=el('details','rest gl');d.open=true;d.append(el('summary','',T(`주요 용어 풀이 ${P.gloss.length}`,`Key terms ${P.gloss.length}`)));const u=el('dl');for(const g of P.gloss){const h=el('dt'),b=btn(g.term,()=>{$('find').value=g.term;$('alts').value=g.translation.replace(/\s*[(（].*$/,'');draw();scrollTo(0,0)});b.lang=P.lang.e;h.append(b,el('span','',[g.reading,g.translation].filter(Boolean).join(' · ')));u.append(h,el('dd','',g.note))}d.append(u);out.push(d)}
  if(P.syn?.some(x=>!x.own)&&!F){const L=P.syn.filter(x=>!x.own),d=el('details','rest');d.append(el('summary','',T(`난해한 구문 분석 ${L.length}`,`Hard sentences ${L.length}`)));for(const x of L)d.append(synBox(x,true));out.push(d)}
  P.rows.forEach((w,i)=>{
    if(w.end&&!F){rest.push(i);return}flush();if(F&&!F.show.has(i)||solo()&&!w.e.length)return;
    const r=el('article','row'+(w.chk?' chk':'')+(open===i?' now':''));r.dataset.i=i;const m=btn('⋯',()=>{open=open===i?-1:i;draw();at(i)});m.className='more';m.setAttribute('aria-label',(w.chk?T('확인이 필요한 짝. ','Needs checking. '):'')+T('이 짝 고치기와 메모','Edit this pair or add a note'));m.setAttribute('aria-expanded',open===i);const sd=el('div','sd');sd.append(m);if(!P.docx&&w.k.length){const q=btn('✎',()=>{if(w.k.length===1)return fixer(w.k[0]);open=i;draw();at(i)});q.className='pen';q.title=T('번역문 고치기','Edit the translation');q.setAttribute('aria-label',q.title);sd.append(q)}r.append(cell(w,'e',F),...(solo()?[]:[cell(w,'k',F)]),sd);if(open===i)r.append(tool(w,i));const fn=notesOf(i,F);if(fn)r.append(fn);const sy=F?[]:(P.syn||[]).filter(x=>x.own&&(w.e.includes(x.seg)||w.k.includes(x.seg)));if(sy.length){const b=el('div','syns');for(const x of sy){const d=synBox(x);if(!x.wait)d.append(btn(x.q?T('문답 지우기','Remove'):x.com?T('해설 지우기','Remove'):T('분석 지우기','Remove analysis'),()=>{P.syn=P.syn.filter(y=>y!==x);draw();save()}));b.append(d)}r.append(b)}out.push(r)});flush();
  if((P.off.e.length||P.off.k.length)&&!F){const d=el('details','rest');d.append(el('summary','',T(`짝에서 뺀 문단 ${P.off.e.length+P.off.k.length}개`,`${P.off.e.length+P.off.k.length} paragraphs set aside`)));const u=el('ul');for(const s of['e','k'])for(const id of P.off[s]){const li=el('li','',P.S[id].t.slice(0,160)+' ');li.append(btn(T('되살리기','Put back'),()=>act(()=>back(s,id))));u.append(li)}d.append(u);out.push(d)}
  $('rows').replaceChildren(...out);const n=P.rows.filter(w=>w.chk).length+P.notes.filter(x=>x.why&&!x.away).length;$('chk').textContent=n?T(`확인할 곳 ${n}`,`${n} to check`):T('모두 확인함','All checked');$('chk').disabled=!n;$('undo').disabled=!past.length;$('memos').textContent=T(`메모 ${P.memos.length}`,`Notes ${P.memos.length}`);$('memos').disabled=!P.memos.length;$('out').disabled=!!P.docx&&!P.memos.length;
}
const at=i=>{const e=document.querySelector(`.row[data-i="${i}"]`);if(!e)return;const q=e.getBoundingClientRect(),h=$('top').offsetHeight;if(q.top<h||q.top>innerHeight-160)scrollBy({top:q.top-h-12})};
$('chk').addEventListener('click',()=>{const L=P.rows.map((w,i)=>w.chk||NR[i]?.some(n=>n.why&&!n.away)?i:-1).filter(i=>i>=0);if(!L.length)return;$('find').value=$('alts').value='';open=L.find(i=>i>open)??L[0];draw();at(open)});
$('undo').addEventListener('click',()=>{const s=past.pop();if(!s)return;[P.S,P.rows,P.off,P.ord,P.eord,P.memos,P.notes]=JSON.parse(s);open=-1;draw();save()});

/* ---------- 짝 고치기 ---------- */
// r번 짝까지는 그대로 두고, 그 아래를 다음 '확인한 짝' 앞까지 다시 맞춘다
function redo(r,E=[],K=[]){let j=r+1;while(j<P.rows.length&&!P.rows[j].fix&&(P.rows.length<400||j-r<=16)){E.push(...P.rows[j].e);K.push(...P.rows[j].k);j++}const L=E.length||K.length?pair(E,K,P.R).rows:[];
  // 접어 두는 것은 문서 끝에 남은 문단뿐이다. 가운데에서 짝을 잃은 문단은 보이게 둔다
  let z=L.length;if(j>=P.rows.length)while(z&&L[z-1].end)z--;for(const w of L.slice(0,z))if(w.end){delete w.end;w.chk=1}P.rows.splice(r+1,j-r-1,...L)}
const fixed=w=>{w.fix=1;delete w.chk;delete w.end};
function pull(i,s){const w=P.rows[i];let j=i+1;while(j<P.rows.length&&!P.rows[j][s].length)j++;if(j>=P.rows.length)return;const n=P.rows[j];w[s].push(n[s].shift());fixed(w);if(!n.e.length&&!n.k.length)P.rows.splice(j,1);redo(i)}
function push(i,s){const w=P.rows[i],id=w[s].pop();fixed(w);if(!w.e.length&&!w.k.length){P.rows.splice(i,1);redo(i-1,s==='e'?[id]:[],s==='k'?[id]:[])}else redo(i,s==='e'?[id]:[],s==='k'?[id]:[])}
function drop(i,s,id){const w=P.rows[i];w[s]=w[s].filter(x=>x!==id);P.off[s].push(id);fixed(w);if(!w.e.length&&!w.k.length)P.rows.splice(i,1);else if(!w[s].length){delete w.fix;const e=w.e,k=w.k;P.rows.splice(i,1);redo(i-1,[...e],[...k])}}
// 뺀 문단을 원래 차례의 자리로 되돌린다
function back(s,id){P.off[s]=P.off[s].filter(x=>x!==id);const o=s==='k'?P.ord:P.eord,n=o.indexOf(id);let r=-1;P.rows.forEach((w,i)=>{if(w[s].some(x=>o.indexOf(x)<n))r=i});redo(r,s==='e'?[id]:[],s==='k'?[id]:[])}
function split(i,s,id,at){
  const S=P.S,t=S[id].t;let n=1;while(S[id+'.'+n])n++;const nid=id+'.'+n,b=t.slice(at),lead=b.length-b.trimStart().length;S[nid]={...S[id],t:b.trim()};delete S[nid].h;S[id]={...S[id],t:t.slice(0,at).trimEnd()};
  const w=P.rows[i];w[s].splice(w[s].indexOf(id)+1,0,nid);const o=s==='k'?P.ord:P.eord;o.splice(o.indexOf(id)+1,0,nid);
  if(s==='k')for(const n of P.notes)if(n.seg===id&&n.at>S[id].t.length){n.seg=nid;n.at=Math.max(0,n.at-at-lead)}for(const m of P.memos)if(m.note)m.seg=P.notes.find(n=>n.id===m.note)?.seg??m.seg;
  for(const m of P.memos)if(m.seg===id&&m.a!=null){if(m.a>=at){m.seg=nid;m.a-=at+lead;m.b-=at+lead}else m.b=Math.min(m.b,S[id].t.length)}
}
function tool(w,i){
  const X=el('div','tool');
  for(const s of['e','k']){const d=el('div');d.append(el('h3','',s==='e'?T('원문','Original'):T('번역문','Translation')));const more=P.rows.slice(i+1).some(x=>x[s].length);
    const a=btn(T('다음 문단 붙이기','Add next paragraph'),()=>act(()=>pull(i,s))),b=btn(w[s].length>1?T('끝 문단 아래로 보내기','Move last paragraph down'):T('아래로 보내기','Move down'),()=>act(()=>push(i,s)));a.disabled=!more;b.disabled=!w[s].length;d.append(a,b);
    for(const id of w[s]){const g=el('div','seg');g.append(el('span','',P.S[id].t));g.append(btn(T('나누기','Split'),()=>cutter(i,s,id)),btn(T('빼기','Set aside'),()=>{open=-1;act(()=>drop(i,s,id))}));if(s==='e'||!P.docx)g.append(btn(T('글자 고치기','Fix text'),()=>fixer(id)));for(const q of g.querySelectorAll('button')){q.style.cssText='margin:4px 6px 0 0;font-size:14px;padding:4px 12px;min-height:40px'}d.append(g)}X.append(d)}
  const f=el('div','full');const m=btn(T('메모 달기','Add note'),()=>{const q=sel&&w.k.includes(sel.seg)?sel:null;memo({seg:q?.seg||w.k[0],a:q?.a??null,b:q?.b??null})},'go');m.disabled=!w.k.length;f.append(m);if(sample&&w.e.length)f.append(btn(T('구문 분석(클로드)','Analyse syntax (Claude)'),()=>parse1(w)));if(w.chk)f.append(btn(T('이 짝이 맞음','This pair is right'),()=>{open=-1;act(()=>fixed(w))}));f.append(el('p','note',T('번역문에서 글자를 먼저 끌어 고르면 그 글자에만 메모가 붙습니다.','Select text in the translation first to attach the note to just that text.')));X.append(f);return X;
}
function cutter(i,s,id){const t=P.S[id].t,C=[...t.matchAll(SENT)].map(m=>m.index),B=[0,...C,t.length],box=$('cuts');box.replaceChildren();
  if(!C.length)box.append(el('p','',T('문장이 하나라 나눌 곳이 없습니다.','There is only one sentence, so it cannot be split.')));else B.slice(0,-1).forEach((a,n)=>{box.append(el('p','',t.slice(a,B[n+1]).trim()));if(n<B.length-2)box.append(btn(T('✂ 여기서 나누기','✂ Split here'),()=>{$('dcut').close();act(()=>split(i,s,id,B[n+1]));toast(T('둘로 나누었습니다. 필요하면 "아래로 보내기"나 "빼기"를 누르세요.','Split in two. Use "Move down" or "Set aside" if needed.'))}))});$('dcut').showModal()}
// 글을 고치면 그 글자에 단 메모와 각주 번호의 자리를 함께 옮긴다. o: 고치기 전, v: 고친 뒤
function follow(id,o,v){
  let a=0;while(a<o.length&&a<v.length&&o[a]===v[a])a++;let z=0;while(z<o.length-a&&z<v.length-a&&o[o.length-1-z]===v[v.length-1-z])z++;const oe=o.length-z,d=v.length-o.length,ne=v.length-z;
  const end=p=>p<=a?p:p>=oe?p+d:ne;
  for(const m of P.memos)if(m.seg===id&&!m.note&&m.a!=null){
    const q=o.slice(m.a,m.b);let x=m.a>=oe?m.a+d:Math.min(m.a,a),y=end(m.b);
    if(v.slice(x,y)!==q&&!(m.a<=a&&m.b>=oe)){ // 고른 글자 안에서만 고쳤으면 그 자리 그대로다
      let b=-1;for(let i=v.indexOf(q);q&&i>=0;i=v.indexOf(q,i+1))if(b<0||Math.abs(i-x)<Math.abs(b-x))b=i;if(b>=0){x=b;y=b+q.length}}
    while(x<y&&/\s/.test(v[x]))x++;while(y>x&&/\s/.test(v[y-1]))y--;if(y>x){m.a=x;m.b=y}else m.a=m.b=null}
  for(const n of P.notes)if(n.seg===id&&n.at!=null)n.at=end(n.at);
}
let fixing;function fixer(id){fixing=id;$('tfix').value=P.S[id].t;$('dfix').showModal()}
$('fsave').addEventListener('click',()=>{const v=$('tfix').value.replace(/\s+/g,' ').trim();$('dfix').close();if(v&&v!==P.S[fixing].t)act(()=>{const o=P.S[fixing].t;P.S[fixing]={...P.S[fixing],t:v};delete P.S[fixing].w;follow(fixing,o,v)})});
for(const b of document.querySelectorAll('dialog [data-x]'))b.addEventListener('click',()=>b.closest('dialog').close());

/* ---------- 메모 ---------- */
// 번역문에서 고른 글자. 단추를 누르면 선택이 풀리므로 마지막 것을 적어 둔다
let sel=null;document.addEventListener('selectionchange',()=>{const g=getSelection();if(!g.rangeCount||g.isCollapsed)return;const r=g.getRangeAt(0),p=r.startContainer.parentElement?.closest('.tr p[data-seg]');if(!p){sel=null;return}const x=document.createRange();x.selectNodeContents(p);x.setEnd(r.startContainer,r.startOffset);let a=x.toString().length,e=p.contains(r.endContainer)?a+r.toString().length:p.textContent.length;const t=p.textContent;while(a<e&&/\s/.test(t[a]))a++;while(e>a&&/\s/.test(t[e-1]))e--;sel=e>a?{seg:p.dataset.seg,a,b:e}:null});
const dk=m=>['draft',P.id,m.id||'',m.note||m.seg,m.a,m.b].join(':'); // 쓰다 만 메모는 작업과 자리마다 따로 둔다
let M=null;function memo(m){M=m;const t=P.S[m.seg].t;const nt=m.note&&P.notes.find(n=>n.id===m.note);$('q0').textContent=nt?T(`각주 ${nt.ko.n}: ${(nt.ko.t||nt.ko.s).slice(0,90)}`,`Note ${nt.ko.n}: ${(nt.ko.t||nt.ko.s).slice(0,90)}`):m.a!=null?T(`고른 글: ${t.slice(m.a,m.b)}`,`Selected: ${t.slice(m.a,m.b)}`):T('문단 전체: ','Whole paragraph: ')+t.slice(0,90)+(t.length>90?'…':'');let d='';try{d=sessionStorage.getItem(dk(m))||''}catch{}$('tmemo').value=d||m.t||'';$('mdel').hidden=!m.id;$('dmemo').showModal();$('tmemo').focus()}
const undraft=()=>{try{sessionStorage.removeItem(dk(M))}catch{}};
$('tmemo').addEventListener('input',()=>{try{sessionStorage.setItem(dk(M),$('tmemo').value)}catch{}});
$('msave').addEventListener('click',()=>{const v=$('tmemo').value.trim(),m=M;$('dmemo').close();undraft();if(m.id){if(v!==m.t)act(()=>{if(v)P.memos.find(x=>x.id===m.id).t=v;else P.memos=P.memos.filter(x=>x.id!==m.id)})}else if(v)act(()=>P.memos.push({id:uid(),seg:m.seg,a:m.a,b:m.b,...(m.note?{note:m.note}:{}),t:v}));sel=null});
$('mdel').addEventListener('click',()=>{const m=M;$('dmemo').close();undraft();act(()=>P.memos=P.memos.filter(x=>x.id!==m.id))});$('mno').addEventListener('click',()=>{undraft();$('dmemo').close()});
const sorted=()=>[...P.memos].sort((x,y)=>P.ord.indexOf(x.seg)-P.ord.indexOf(y.seg)||(x.a??-1)-(y.a??-1)),memoRow=m=>m.note?noteRow(P.notes.find(n=>n.id===m.note)):P.rows.findIndex(w=>w.k.includes(m.seg));
$('memos').addEventListener('click',()=>{$('mlist').replaceChildren(...sorted().map(m=>{const li=el('li'),t=P.S[m.seg].t,b=btn('',()=>{$('dlist').close();$('find').value=$('alts').value='';open=memoRow(m);draw();at(open)});b.append(el('b','',m.note?T('각주 ','Note ')+P.notes.find(n=>n.id===m.note).ko.n:m.a!=null?t.slice(m.a,m.b):t.slice(0,60)+'…'),'\n'+m.t);li.append(b);return li}));$('dlist').showModal()});

/* ---------- 내보내기 ---------- */
async function give(name,blob){
  if(HOST?.moaPair?.save){if(await HOST.moaPair.save(name,blob))return}
  let d=null;if(!HOST)try{d=await use('downloads',9000)}catch{}
  if(d){await d.save({filename:name,data:blob});return}const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
// 각주 안에는 Word 메모가 제대로 붙지 않으므로, 각주 번호 바로 앞의 낱말에 단다
function near(n){const t=P.S[n.seg].t;let b=Math.min(n.at,t.length);while(b>0&&/\s/.test(t[b-1]))b--;let a=b;while(a>0&&b-a<14&&!/\s/.test(t[a-1]))a--;if(a===b){a=0;b=Math.min(8,t.length)}return{a,b}}
const file=s=>s.replace(/[\\/:*?"<>|]/g,' ').trim()||T('번역 대조','Compare');
$('out').addEventListener('click',async()=>{
  const b=$('out'),n=b.textContent;b.disabled=true;b.textContent=T('만드는 중…','Working…');
  try{
    if(!P.docx){await give(file(P.name)+T('_대역.docx','_two-column.docx'),await twoCol());toast(T('원문과 번역을 나란히 놓은 DOCX를 만들었습니다.','Made a two-column DOCX.'));return}
    if(!docx)throw new Fail(T('번역문 파일이 이 브라우저에 없습니다. 저장한 작업 파일을 열어 주세요.','The translation file is not in this browser. Open your saved work file.'));
    const A={};let all='';for(const id of P.ord){A[id]=all.length;all+=squeeze(P.S[id].t)}
    const marks=sorted().map(m0=>{const nt=m0.note&&P.notes.find(n=>n.id===m0.note),m=nt?{...m0,...near(nt)}:m0,t=P.S[m.seg].t,x=m.a!=null?t.slice(0,m.a):'',i=A[m.seg]+squeeze(x).length,q=squeeze(m.a!=null?t.slice(m.a,m.b):t),w=P.rows[memoRow(m0)],p=nt?nt.en?.p:w?.e.map(e=>P.S[e].p).find(v=>v!=null);return{id:m.id,q,pre:all.slice(Math.max(0,i-24),i),post:all.slice(i+q.length,i+q.length+24),at:i/(all.length||1),memo:(nt?T(`각주 ${nt.ko.n}: `,`Note ${nt.ko.n}: `):'')+m.t+(p!=null?T(`\n(원문 ${p}쪽)`,`\n(original p. ${p})`):''),plain:m.a==null||!!nt}});
    const r=await WMemo.make(await docx.arrayBuffer(),marks,T('모아글방 번역 대조','MoaReads Compare'));if(!r.memos)throw new Fail(T('번역문에서 메모의 자리를 찾지 못했습니다.','The places for the notes were not found in the translation.'));
    await give(file(P.name)+T('_대조메모.docx','_notes.docx'),r.blob);toast(T(`메모 ${r.memos}개를 넣었습니다.${r.lost.length?` ${r.lost.length}개는 자리를 찾지 못해 넣지 못했습니다.`:''}`,`${r.memos} notes added.${r.lost.length?` ${r.lost.length} could not be placed.`:''}`));
  }catch(e){if(!(e instanceof Fail))console.error(e);toast(e instanceof Fail?e.message:T('저장하지 않았습니다.','Not saved.'))}finally{b.disabled=!!P?.docx&&!P.memos.length;b.textContent=n}
});
// 원문과 번역을 두 칸 표로, 용어 풀이와 메모를 뒤에 붙인 DOCX
async function twoCol(){
  const x=t=>String(t).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]),p=(t,b,sz=21)=>`<w:p><w:pPr><w:spacing w:after="80"/></w:pPr>${(t===''?[]:String(t).split('\n')).map((l,i)=>`<w:r><w:rPr>${b?'<w:b/>':''}<w:sz w:val="${sz}"/></w:rPr>${i?'<w:br/>':''}<w:t xml:space="preserve">${x(l)}</w:t></w:r>`).join('')}</w:p>`;
  const cell=(c,w)=>`<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${c||p('')}</w:tc>`,B='<w:tblBorders>'+['top','bottom','insideH','insideV'].map(k=>`<w:${k} w:val="single" w:sz="4" w:space="0" w:color="B8C4C8"/>`).join('')+'</w:tblBorders>',tbl=(R,a,b)=>`<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${a+b}" w:type="dxa"/>${B}<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="${a}"/><w:gridCol w:w="${b}"/></w:tblGrid>${R.map(([l,r])=>`<w:tr>${cell(l,a)}${cell(r,b)}</w:tr>`).join('')}</w:tbl>`;
  const rows=P.rows.filter(w=>!w.end||w.e.length).map(w=>[w.e.map(i=>p(P.S[i].t,P.S[i].h)).join(''),w.k.map(i=>p(P.S[i].t,P.S[i].h)).join('')]);
  // 짝이 없어 접어 둔 번역문과 각주도 빠뜨리지 않는다
  const lone=P.rows.filter(w=>w.end&&!w.e.length).flatMap(w=>w.k),fn=P.notes.filter(n=>!n.away).sort((a,b)=>(a.ko?.n??a.en.n)-(b.ko?.n??b.en.n)),rest=(fn.length?p('')+p(T('각주','Footnotes'),true,26)+tbl(fn.map(n=>[p(n.en?`${n.en.n}. ${srcOf(n)}`:T('(원문에 없는 각주)','(not in the original)')),p(n.ko?`${n.ko.n}. ${n.ko.t||T('(번역 없음)','(not translated)')}`:T('(각주 없음)','(no note)'))]),4500,4500):'')+(lone.length?p('')+p(T('원문이 없는 번역문','Translation without an original'),true,26)+lone.map(i=>p(P.S[i].t,P.S[i].h)).join(''):'');
  const body=p(P.name,true,30)+(P.ai?p(T('클로드가 번역한 초벌입니다. 원문과 대조하십시오.','Draft translation by Claude. Check it against the original.')):'')+tbl([[p(T('원문','Original'),true),p(T('번역','Translation'),true)],...rows],4500,4500)+(P.gloss?.length?p('')+p(T('주요 용어 풀이','Key terms'),true,26)+tbl(P.gloss.map(g=>[p(g.term,true)+p([g.reading,g.translation].filter(Boolean).join(' · ')),p(g.note)]),2700,6300):'')+rest+(P.syn?.some(x=>x.com)?p('')+p(T('해설과 문답','Explanations and answers'),true,26)+P.syn.filter(x=>x.com).map(x=>p(x.s,true)+(x.q?p(T('질문: ','Question: ')+x.q,true):'')+x.com.split(/\n+/).map(t=>p(t)).join('')+p('')).join(''):'')+(P.syn?.some(x=>!x.com&&!x.wait)?p('')+p(T('구문 분석','Syntax analysis'),true,26)+P.syn.filter(x=>!x.com&&!x.wait).map(x=>p(x.s,true)+(x.from?p(T('고른 번역: ','Selected translation: ')+x.from):'')+x.parts.map(q=>p('· '+q.t+' — '+q.r)).join('')+[[T('직역','Literal'),x.lit],[T('풀이','Why it is hard'),x.why],[T('다른 해석','Another reading'),x.other]].filter(q=>q[1]).map(q=>p(q[0]+': '+q[1])).join('')+p('')).join(''):'')+(P.memos.length?p('')+p(T('메모','Notes'),true,26)+sorted().map(m=>p('“'+(m.note?T('각주 ','Note ')+P.notes.find(n=>n.id===m.note)?.ko?.n:m.a!=null?P.S[m.seg].t.slice(m.a,m.b):P.S[m.seg].t.slice(0,40)+'…')+'”\n'+m.t)).join(''):'');
  // 한워드가 열 수 있게 Word가 만드는 것과 같은 부속(스타일·글꼴·설정·문서 정보)을 모두 넣고, 폴더 항목은 넣지 않는다
  const z=new JSZip(),H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',W='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',PK='http://schemas.openxmlformats.org/package/2006/',OR='http://schemas.openxmlformats.org/officeDocument/2006/relationships',CT='application/vnd.openxmlformats-officedocument.',put=(n,t)=>z.file(n,H+t,{createFolders:false}),now=new Date().toISOString().slice(0,19)+'Z',parts=['styles','settings','fontTable'],F='맑은 고딕';
  put('[Content_Types].xml',`<Types xmlns="${PK}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${CT}wordprocessingml.document.main+xml"/>${parts.map(k=>`<Override PartName="/word/${k}.xml" ContentType="${CT}wordprocessingml.${k}+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="${CT}extended-properties+xml"/></Types>`);
  put('_rels/.rels',`<Relationships xmlns="${PK}relationships"><Relationship Id="rId1" Type="${OR}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${PK}relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${OR}/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  put('docProps/app.xml','<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office Word</Application><AppVersion>16.0000</AppVersion></Properties>');
  put('docProps/core.xml',`<cp:coreProperties xmlns:cp="${PK}metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(P.name)}</dc:title><dc:creator>MoaReads</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  put('word/_rels/document.xml.rels',`<Relationships xmlns="${PK}relationships">${parts.map((k,i)=>`<Relationship Id="rId${i+1}" Type="${OR}/${k}" Target="${k}.xml"/>`).join('')}</Relationships>`);
  put('word/styles.xml',`<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${F}" w:eastAsia="${F}" w:hAnsi="${F}" w:cs="${F}"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-US" w:eastAsia="ko-KR" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr>${B}</w:tblPr></w:style></w:styles>`);
  put('word/settings.xml',`<w:settings ${W}><w:zoom w:percent="100"/><w:defaultTabStop w:val="800"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
  put('word/fontTable.xml',`<w:fonts ${W}><w:font w:name="${F}"><w:altName w:val="Malgun Gothic"/><w:charset w:val="81"/><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font></w:fonts>`);
  put('word/document.xml',`<w:document ${W} xmlns:r="${OR}"><w:body>${body}<w:p/><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1450" w:bottom="1300" w:left="1450" w:header="700" w:footer="700" w:gutter="0"/><w:cols w:space="720"/></w:sectPr></w:body></w:document>`);
  return z.generateAsync({type:'blob',mimeType:CT+'wordprocessingml.document',compression:'DEFLATE'});
}
const b64=async f=>{const u=new Uint8Array(await f.arrayBuffer());let s='';for(let i=0;i<u.length;i+=30000)s+=String.fromCharCode(...u.subarray(i,i+30000));return btoa(s)};
// 소리로 읽기: 모아글방 본체의 낭독 화면(aloud.js)에 문단을 넘긴다. 보고 있는 문단부터 읽고, 닫으면 읽던 문단으로 온다
$('loud').hidden=!HOST?.moaAloud;$('loud').addEventListener('click',()=>{const h=$('top').offsetHeight,r=[...document.querySelectorAll('.row')].find(x=>x.getBoundingClientRect().bottom>h+40);
  // 긴 문단이면 그 안에서 화면에 보이는 첫 글자부터
  const first=q=>{const N=[],w=document.createTreeWalker(q,NodeFilter.SHOW_TEXT);let n,L=0;while(n=w.nextNode())if(n.parentElement.closest('p')&&!n.parentElement.closest('button,rt,rp')){N.push([n,L]);L+=n.length}if(!L)return'';const box=i=>{const[x,o]=N.findLast(z=>z[1]<=i),g=document.createRange();g.setStart(x,i-o);g.setEnd(x,i-o+1);return g.getBoundingClientRect()};let a=0,b=L-1;while(a<b){const c=a+b>>1,k=box(c);if((k.top+k.bottom)/2>h+4)b=c;else a=c+1}return a&&a<L-1?N.map(x=>x[0].data).join('').slice(a,a+400):''};
  const top=r&&r.getBoundingClientRect().top<h?[...r.querySelectorAll('.tr,.src')].map(first).filter(Boolean):null;
  HOST.moaAloud.open({name:P.name,at:(+r?.dataset.i||0)+1,top,units:P.rows.map((w,i)=>({n:i+1,name:T(`${i+1}번째 문단`,`Passage ${i+1}`),parts:(solo()?['e']:['e','k']).filter(s=>w[s].length).map(s=>({k:s,lang:P.lang[s],t:w[s].map(x=>P.S[x].t).join('\n')}))})),onClose:n=>{if(n&&P&&n!==(+r?.dataset.i||0)+1)at(n-1)}})});
$('top0').hidden=!HOST?.moaPair?.home;$('top0').addEventListener('click',()=>{$('back').click();HOST.moaPair.home()});
$('keep').addEventListener('click',async()=>{try{await give(file(P.name)+T('_대조작업.json','_compare.json'),new Blob([JSON.stringify({app:'moa-pair',P,docx:docx?await b64(docx):null})],{type:'application/json'}));toast(T('작업 파일을 저장했습니다. 모아글방 번역 대조의 첫 화면에서 "저장한 작업 파일 열기"로 엽니다. 읽거나 나눌 글은 DOCX로 저장하세요.','Work file saved. Open it with “Open a saved work file” on the first compare screen. Use DOCX for reading or sharing.'),8000)}catch(e){console.error(e);toast(T('저장하지 않았습니다.','Not saved.'))}});
$('fjson').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;$('err').hidden=true;
  try{const j=JSON.parse(await f.text()),p=j.P;if(j.app!=='moa-pair'||!p?.S||!Array.isArray(p.rows)||!Array.isArray(p.memos)||!Array.isArray(p.ord)||!Array.isArray(p.eord)||!p.off)throw Error('form');P=p;P.id=uid();P.at=Date.now();P.terms??=[];P.lang??={e:'en',k:'ko'};docx=j.docx?new Blob([Uint8Array.from(atob(j.docx),c=>c.charCodeAt(0))]):null;P.docx=!!docx;try{if(docx)await put('d:'+P.id,docx);await put('p:'+P.id,P)}catch(x){console.error(x)}past=[];enter()}catch(x){console.error(x);$('err').textContent=T('번역 대조에서 저장한 작업 파일이 아닙니다.','This is not a saved comparison work file.');$('err').hidden=false}});
shelf();kept();
// 모아글방(pairbox.js)이 쓰는 창구
$('leave').hidden=!HOST;$('leave').addEventListener('click',()=>HOST.moaPair.close());
const goBack=()=>{const g=[...document.querySelectorAll('dialog[open]')].at(-1);if(g){g.close();return true}if(P){$('back').click();return true}return false};
addEventListener('keydown',e=>{if(e.key==='Escape'&&HOST&&!document.querySelector('dialog[open]')&&!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)&&!goBack())HOST.moaPair.close()});
// deep: 뒤로 가기를 몇 번 눌러야 이 화면의 맨 앞까지 오나. goBack이 하는 일과 같아야 한다
window.pairApi={deep:()=>document.querySelectorAll('dialog[open]').length+(P?1:0),back:goBack,set(side,f){if(P)$('back').click();chosen(side,f)},shown(){if(!P){shelf();kept()}if(!sample)aiJoin()}};
