// 텍스트 찍기. 책이나 유인물을 한 쪽씩 찍으면 휜 글줄을 펴고 글자를 읽어 한 문서로 모은다. 사진과 글은 이 브라우저 안(shot)에만 둔다. 두 언어를 함께 담는다
const $=i=>document.getElementById(i),en=window.UILANG==='en',T=(k,e)=>en?e:k,A=window.moaShelf,el=(n,c,t)=>{const e=document.createElement(n);if(c)e.className=c;if(t!=null)e.textContent=t;return e},btn=(t,f,c)=>{const b=el('button',c,t);b.type='button';b.addEventListener('click',f);return b};
const inWide=(()=>{try{return window.frameElement?.id==='wide'}catch{return false}})(),at=p=>new URL(p,document.baseURI).href;
if(!inWide&&A&&$('newnote')){
  const css=el('style');css.textContent=`#sdlg{width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;border:0;border-radius:0;padding:0;background:var(--bg)}#sdlg[open]{display:flex;flex-direction:column}#sdlg button,#sdlg .pick{width:auto;margin:0}
#sh1{display:flex;gap:8px;align-items:center;padding:10px 14px;background:var(--bar);border-bottom:1px solid var(--line)}#sh1 h2{flex:1;margin:0;font-size:19px}
#sbd{flex:1;overflow:auto;padding:14px max(14px,calc((100vw - 760px)/2)) 24px}#sbd p{word-break:keep-all;margin-top:10px}.sact{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.sact .pick{flex:1 1 180px;min-height:52px}.sact .pick.alt{background:var(--up);color:var(--ink);border-color:var(--line)}
#sdlg :is(select,input[type=text]){font:inherit;font-size:16px;min-height:44px;width:100%;padding:6px 12px;border:1px solid var(--line);border-radius:var(--r);background:var(--bg);color:var(--ink)}#sopt{display:flex;gap:10px;align-items:center;font-size:15px}#sopt select{width:auto;flex:1}
#slst{list-style:none;margin:16px 0 0;padding:0}#slst li{display:grid;grid-template-columns:76px 1fr;gap:4px 12px;padding:12px 0;border-top:1px solid var(--line)}#slst img{width:76px;height:96px;object-fit:cover;border-radius:6px;grid-row:1/4;background:var(--up)}#slst b{font-weight:600}#slst span{color:var(--sub);font-size:14px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}#slst .bad{color:var(--pink)}#slst div{display:flex;flex-wrap:wrap;gap:6px}#slst button{font-size:14px;font-weight:500;padding:0 12px;min-height:40px}
#send{margin-top:18px;border-top:1px solid var(--line);padding-top:16px;display:grid;gap:10px}#send .sact{margin:0}#send .sact button{flex:1 1 150px}
#srev{position:fixed;inset:0;z-index:3;background:var(--bg);display:flex;flex-direction:column}#spic{position:relative;flex:0 0 40%;overflow:auto;background:#0a161b;border-bottom:1px solid var(--line)}#spic>div{position:relative}#spic canvas,#spic img{display:block;width:100%}#sbx{position:absolute;outline:3px solid var(--sky);outline-offset:2px;border-radius:2px}#scr{position:absolute;border:3px solid var(--sky);background:#e6b17233}
#sfix{display:flex;gap:6px;padding:8px 10px;background:var(--bar);align-items:center}#sfix input{flex:1}#scand{display:flex;gap:6px;overflow-x:auto;padding:0 10px 10px;background:var(--bar)}#scand button{flex:none;font-size:22px;min-width:48px;padding:0 8px;font-weight:500}#scand span{color:var(--sub);font-size:14px}#snum{font-size:14px;color:var(--sub);padding:6px 12px 0;background:var(--bar)}#stxt{flex:1;width:100%;border:0;resize:none;padding:12px 14px;font:inherit;font-size:17px;line-height:1.7;background:var(--bg);color:var(--ink);outline-offset:-3px}
@media(min-width:900px){#srev{display:grid;grid-template:auto auto auto auto 1fr/1fr 1fr}#srev>.shd{grid-column:1/-1}#spic{grid-row:2/6}#srev>:not(.shd):not(#spic){grid-column:2}}`;document.head.append(css);
  const b=el('button','',T('텍스트 찍기','Scan text'));b.type='button';b.id='shotb';$('newnote').after(b);
  const d=el('dialog');d.id='sdlg';d.setAttribute('aria-labelledby','sh2');document.body.append(d);
  let S={scan:'ke',title:'',L:[]},busy=false,run=0,loaded=null,urls=[]; // L: [{id, img: 사진, rot, crop, st: wait|ok|err, why, P: [{img: 편 그림, w, h, lines: [{x,r,y,n}], raw, text, K: 의심되는 낱말 [{a,b,c,box}]}]}]
  const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  // 카메라로 넘어간 사이에 브라우저가 앱을 닫을 수 있어 사진을 받는 대로 저장한다
  let sv=Promise.resolve();const save=()=>sv=sv.then(()=>A.idb('shot',S)).catch(e=>{console.error(e);note(T('이 브라우저에 저장하지 못했습니다. 앱을 닫으면 찍은 것이 사라집니다.','Could not save in this browser. Closing the app will lose these photos.'))});
  const load=()=>loaded??=A.idb('shot').then(v=>{if(v?.L)S=v}).catch(e=>console.error(e));

  /* ---------- 화면 뼈대 ---------- */
  const hd=el('div');hd.id='sh1';const h2=el('h2','',b.textContent);h2.id='sh2';hd.append(h2,btn(T('닫기','Close'),()=>d.close()));
  const bd=el('div');bd.id='sbd';d.append(hd,bd);
  const file=(id,label,cam,alt)=>{const i=el('input','vh');i.type='file';i.id=id;i.accept=cam?'image/*':'image/*,.heic,.heif,.tif,.tiff';if(cam)i.setAttribute('capture','environment');else i.multiple=true;i.addEventListener('change',e=>{const f=[...e.target.files];e.target.value='';add(f)});const l=el('label','pick'+(alt?' alt':''),label);l.htmlFor=id;return[i,l]};
  const act=el('div','sact'),[ci,cl]=file('scam',T('카메라로 찍기','Take a photo'),true),[pi,pl]=file('sphoto',T('찍어 둔 사진 고르기','Choose photos'),false,true);act.append(ci,cl,pi,pl);
  const opt=el('div');opt.id='sopt';const ol=el('label','',T('글자 종류','Letters'));ol.htmlFor='sscan';const sel=el('select');sel.id='sscan';opt.append(ol,sel);
  const tip=el('p','',T('글줄이 가로로 놓이게, 종이가 화면을 채우도록 밝은 곳에서 찍으세요. 펼친 두 면을 한꺼번에 찍어도 나누어 읽습니다. 한자와 중국어는 틀리는 곳이 많고, 세로쓰기는 읽지 못합니다.','Shoot in good light with the lines level and the page filling the frame. A two-page spread is split automatically. Chinese characters are often misread, and vertical text is not supported.')),msg=el('p');msg.setAttribute('role','status');msg.style.cssText='color:var(--sky);font-weight:600;margin-top:8px';msg.hidden=true;
  const ul=el('ol');ul.id='slst';const end=el('div');end.id='send';end.hidden=true;const ti=el('input');ti.type='text';ti.maxLength=80;ti.placeholder=T('문서 이름','Document name');ti.setAttribute('aria-label',ti.placeholder);ti.addEventListener('input',()=>{S.title=ti.value;clearTimeout(ti.t);ti.t=setTimeout(save,500)});
  const ea=el('div','sact');end.append(ti,ea);bd.append(act,opt,tip,msg,ul,end);
  const note=t=>{msg.textContent=t||'';msg.hidden=!t};
  let R,F;const mods=async()=>{[R,F]=await Promise.all([import(at('pair-read.js')),import(at('flat.js'))]);if(!sel.options.length){sel.append(...['ke','en','zs','kh'].map(k=>{const o=el('option','',R.SCAN[k][0]);o.value=k;return o}));sel.value=S.scan}};
  sel.addEventListener('change',()=>{S.scan=sel.value;const n=S.L.length;save();if(n&&confirm(T(`찍어 둔 ${n}장을 이 글자로 다시 읽을까요? 고친 글은 사라집니다.`,`Read the ${n} photos again with these letters? Your corrections will be lost.`))){for(const p of S.L){p.st='wait';p.P=[]}list();work()}});

  async function add(L){
    try{await load();await mods()}catch(e){console.error(e);note(T('필요한 부분을 불러오지 못했습니다. 인터넷 연결을 확인하세요.','Could not load. Check your internet connection.'));return}
    note(T('사진을 여는 중…','Opening photos…'));const was=S.L.length,bad=[];for(const[n,f]of L.entries()){
      const heic=/\.hei[cf]$/i.test(f.name||'')||/hei[cf]/.test(f.type);if(heic||L.length>1)note((heic?T('HEIC 사진을 바꾸는 중… 한 장에 몇 초 걸립니다.','Converting HEIC… a few seconds each.'):T('사진을 여는 중…','Opening photos…'))+(L.length>1?` ${n+1}/${L.length}`:''));
      try{for(const i of await A.images(f)){const c=F.load(i);S.L.push({id:uid(),img:await jpg(c),rot:0,crop:null,st:'wait',P:[]});c.width=0;URL.revokeObjectURL(i.src)}}catch(e){console.error(e);bad.push(f.name||T('사진','photo'))}}
    note(bad.length?T(`열지 못한 사진 ${bad.length}장: ${bad.slice(0,3).join(', ')}. 갤러리에서 JPEG로 저장한 뒤 고르세요.`,`Could not open ${bad.length}: ${bad.slice(0,3).join(', ')}. Save as JPEG and try again.`):'');
    if(S.L.length>was){await save();list();work();ul.lastChild?.scrollIntoView({block:'nearest'})}
  }
  const pic=async f=>{const u=URL.createObjectURL(f),i=new Image();i.src=u;try{await i.decode();return i}finally{setTimeout(()=>URL.revokeObjectURL(u),20000)}},jpg=(c,q=.88)=>new Promise((k,no)=>c.toBlob(b=>b?k(b):no(Error('blob')),'image/jpeg',q));

  /* ---------- 읽기 ---------- */
  // 줄마다의 글을 모으고, 신뢰도가 낮은 낱말의 자리를 적는다
  function gather(L){let t='';const K=[],A=[],lines=[];for(const l of L){if(t)t+='\n';const o=t.length;t+=l.t;lines.push({x:l.x,r:l.r,y:l.y});for(const w of l.w){const x=l.t.slice(w.a,w.b);if(/[\p{L}\p{N}]/u.test(x))(w.c<(/^\p{Script=Han}$/u.test(x)?65:80)?K:A).push({a:o+w.a,b:o+w.b,c:Math.round(w.c),box:w.box})}}return{raw:t,text:t,lines,K,A}}
  async function work(){
    if(busy)return;busy=true;const me=run;
    try{let p;while((p=S.L.find(x=>x.st==='wait'))&&me===run){
      const go=()=>S.L.includes(p)&&p.st==='wait'&&me===run,key=JSON.stringify([p.rot,p.crop,S.scan]);say(p,T('펴는 중…','Straightening…'));
      try{const c=F.load(await pic(p.img),p.rot,p.crop),L=await F.flatten(c),P=[];c.width=0;
        for(const[i,x]of L.entries()){if(!go())break;say(p,T('글자를 읽는 중…','Reading text…')+(L.length>1?` ${i+1}/${L.length}`:''));const o=await R.readLines(x,S.scan,'4',S.scan==='kh'?25:S.scan==='zs'?20:45,true);P.push({...gather(o),w:x.width,h:x.height,img:await jpg(x,.8)});x.width=0}
        if(!go()||key!==JSON.stringify([p.rot,p.crop,S.scan]))continue;p.P=P;p.st=P.some(x=>x.text)?'ok':'err';p.why=p.st==='err'?T('글자를 찾지 못했습니다. 사진을 바로 세우거나 다시 찍어 보세요.','No text found. Rotate it or take it again.'):'';
      }catch(e){if(!go())continue;console.error(e);p.st='err';p.why=e instanceof R.Fail?e.message:T('읽지 못했습니다.','Could not be read.')}
      save();list();}
    }finally{busy=false;if(!S.L.some(x=>x.st==='wait')){clearTimeout(idle);idle=setTimeout(()=>{if(!busy)R?.endOcr()},60000)}else if(me!==run)work()}
  }
  let idle;const say=(p,t)=>{const e=ul.querySelector(`[data-id="${p.id}"] span`);if(e)e.textContent=t};
  const redo=p=>{p.st='wait';p.P=[];save();list();work()},left=p=>p.P.reduce((n,x)=>n+x.K.length,0);

  function list(){
    urls.forEach(u=>URL.revokeObjectURL(u));urls=[];const url=b=>{const u=URL.createObjectURL(b);urls.push(u);return u};let no=0;
    ul.replaceChildren(...S.L.map((p,i)=>{
      const li=el('li'),m=el('img'),n=Math.max(1,p.P.length),k=left(p);li.dataset.id=p.id;m.alt='';m.src=url(p.P[0]?.img||p.img);const from=no+1;no+=n;
      const t=el('span',p.st==='err'?'bad':'',p.st==='err'?p.why:p.st==='wait'?T('기다리는 중…','Waiting…'):p.P.map(x=>x.text).join(' ').replace(/\s+/g,' ').slice(0,140)),c=el('div');
      let sure=0;const x=btn(T('지우기','Delete'),()=>{if(!sure){sure=1;x.textContent=T('정말 지우기','Really delete');setTimeout(()=>{sure=0;x.textContent=T('지우기','Delete')},4000);return}S.L=S.L.filter(q=>q!==p);save();list()});
      if(p.st==='ok')c.append(btn(T('확인·고치기','Check'),()=>review(p,0)));c.append(btn(T('90도 회전','Rotate 90°'),()=>{p.rot=(p.rot+90)%360;p.crop=null;redo(p)}),btn(T('읽을 곳 고르기','Choose area'),()=>crop(p)));if(i)c.append(btn(T('위로','Move up'),()=>{S.L.splice(i,1);S.L.splice(i-1,0,p);save();list()}));c.append(x);
      li.append(m,el('b','',(n>1?T(`${from}~${no}번째 면`,`Pages ${from}–${no}`):T(`${from}번째 면`,`Page ${from}`))+(p.st==='ok'?k?T(` · 의심되는 곳 ${k}`,` · ${k} doubtful`):T(' · 의심되는 곳 없음',' · nothing doubtful'):'')),t,c);return li}));
    const any=S.L.length>0,ok=S.L.some(p=>p.st==='ok'),all=ok&&!S.L.some(p=>p.st==='wait');cl.textContent=any?T('다음 쪽 찍기','Take the next page'):T('카메라로 찍기','Take a photo');tip.hidden=any;end.hidden=!any;ti.value=S.title;for(const x of ea.querySelectorAll('button[data-w]'))x.disabled=!all;
  }

  /* ---------- 모으기 ---------- */
  // 고친 글의 줄을 원래 줄의 자리에 다시 맞춘다. 줄 수가 달라졌으면 비슷한 줄끼리 잇고, 새 줄은 바로 앞 줄 밑에 둔다
  function relines(p){
    const N=p.text.split('\n').map(t=>t.trim()),O=p.raw.split('\n'),G=p.lines,h=G.length>1?Math.max(8,(G.at(-1).y-G[0].y)/(G.length-1)):40;let q=0,last=null;const same=N.length===O.length;
    return N.map((t,i)=>{let g=same?G[i]:null;if(!same){const k=O.findIndex((o,j)=>j>=q&&j<q+4&&(o===t||o.slice(0,6)===t.slice(0,6)||o.slice(-6)===t.slice(-6)));if(k>=0){g=G[k];q=k+1}}g??=last?{x:last.x,r:last.r,y:last.y+h*.9}:G[0]||{x:0,r:1000,y:0};last=g;return{...g,t,n:Math.max(t.split(' ').length,Math.round((t.match(/\p{Script=Han}/gu)||[]).length/3)),c:100}}).filter(l=>l.t);
  }
  const name=()=>S.title.trim()||T('찍은 글 ','Scanned text ')+new Date().toLocaleDateString(en?'en-CA':'ko-KR').replace(/[. ]+$/,'').replace(/[. /]+/g,'-');
  // 읽지 못한 사진이 있으면 그 자리에 표시를 남기고, 그 앞뒤의 글을 한 문단으로 잇지 않는다
  function made(){const U=[];let no=0,cur=null;for(const p of S.L){const n=Math.max(1,p.P.length);if(p.st==='ok'){const q=p.P.filter(p=>p.text.trim());if(q.length){if(!cur)U.push(cur=[]);cur.push(...q)}}else{U.push(T(`[${no+1}번째 면: 사진을 읽지 못해 빠졌습니다]`,`[Page ${no+1}: missing, the photo could not be read]`));cur=null}no+=n}
    // 쪽마다 사진의 크기가 다르므로 줄 간격이 같아지도록 맞춘 뒤 문단을 되살린다
    const L=U.map(u=>typeof u==='string'?u:u.map(relines)),gap=l=>{const g=l.slice(1).map((x,i)=>x.y-l[i].y).filter(v=>v>4).sort((a,b)=>a-b);return g[g.length>>1]||40},g0=gap(L.filter(Array.isArray).flat().reduce((a,b)=>b.length>a.length?b:a,[]));const o={list:[],notes:[],ocr:true};
    for(const u of L){if(typeof u==='string'){o.list.push({t:u});continue}const r=R.paragraphs(u.map(l=>{const k=g0/gap(l);return l.length>2?l.map(x=>({...x,x:x.x*k,r:x.r*k,y:x.y*k})):l}));o.list.push(...r.list);o.notes.push(...r.notes)}return o}
  const plain=o=>o.list.map(x=>x.t).join('\n\n')+(o.notes.length?'\n\n'+T('각주','Notes')+'\n\n'+o.notes.map(n=>n.n+'. '+n.t).join('\n\n'):'');
  // 마크다운으로 저장할 때 글 속의 기호가 서식으로 바뀌지 않게 한다
  const esc=t=>t.replace(/([\\`*_[\]<>|~])/g,'\\$1').replace(/^(\s*)([#+-])(?=\s)/,'$1\\$2').replace(/^(\d+)([.)])(?=\s)/,'$1\\$2'),md=o=>'# '+esc(name())+'\n\n'+o.list.map(x=>(x.h?'## ':'')+esc(x.t)).join('\n\n')+(o.notes.length?'\n\n## '+T('각주','Notes')+'\n\n'+o.notes.map(n=>esc(n.n+'. '+n.t)).join('\n\n'):'')+'\n';
  let told='';const w=(t,f,c)=>{const x=btn(t,async()=>{const b=S.L.filter(p=>p.st==='err').map(p=>p.id).join();if(b&&b!==told){told=b;const n=b.split(',').length;return note(T(`읽지 못한 사진이 ${n}장 있습니다. 다시 찍거나 지우세요. 한 번 더 누르면 빠진 자리에 표시를 남기고 계속합니다.`,`${n} ${n>1?'photos':'photo'} could not be read. Retake or delete ${n>1?'them':'it'}, or press again to continue with a mark in the gap.`))}x.disabled=true;try{await f()}catch(e){console.error(e);note(T('하지 못했습니다. 다시 해 보세요.','That did not work. Try again.'))}finally{x.disabled=false}},c);x.dataset.w=1;return x};
  let sure=0;const clr=btn(T('새로 시작','Start over'),()=>{if(!sure){sure=1;clr.textContent=T('사진과 글을 모두 지우기','Delete all photos and text');setTimeout(()=>{sure=0;clr.textContent=T('새로 시작','Start over')},5000);return}sure=0;clr.textContent=T('새로 시작','Start over');run++;S={scan:S.scan,title:'',L:[]};save();list();note('')});
  const vox=w(T('소리로 읽기','Read aloud'),async()=>{const o=made();window.moaAloud.open({name:name(),units:[{n:1,name:T(`${S.L.length}장`,`${S.L.length} photos`),t:plain(o)}]})},'pick');vox.hidden=!window.moaAloud;ea.append(vox,w(T('보관하고 열기','Keep and open'),async()=>{const f=new File([md(made())],name().replace(/[\\/:*?"<>|]/g,' ')+'.md',{type:'text/markdown'});if(await A.keep(f)){d.close()}else note(T('보관하지 못했습니다.','Could not be kept.'))},'pick'),
    w(T('대조할 원문으로','Use as original'),()=>pair('src')),w(T('대조할 번역문으로','Use as translation'),()=>pair('tr')),
    w(T('글 복사','Copy text'),async()=>{const t=plain(made());try{await navigator.clipboard.writeText(t)}catch{const a=el('textarea');a.value=t;d.append(a);a.select();document.execCommand('copy');a.remove()}note(T('복사했습니다.','Copied.'))}),clr);
  async function pair(side){const o=made();d.close();await window.moaPair.open(side,{name:name(),data:o})}

  // 병음·독음 → 한자 표(lib/hanzi.json). 흔한 글자가 앞에 온다. 두음법칙이 걸린 소리로도 찾는다
  let hzP;const hanzi=()=>hzP??=fetch(at('lib/hanzi.json')).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).catch(e=>{hzP=null;throw e});
  const START={녀:'여',뇨:'요',뉴:'유',니:'이',랴:'야',려:'여',례:'예',료:'요',류:'유',리:'이',라:'나',래:'내',로:'노',뢰:'뇌',루:'누',릉:'능',량:'양',력:'역',련:'연',렬:'열',렴:'염',령:'영',륜:'윤',률:'율',륙:'육',림:'임',립:'입',락:'낙',란:'난',랑:'낭',랭:'냉',론:'논',롱:'농'};
  /* ---------- 한 면 확인하고 고치기 ---------- */
  let rv=null;
  const shut=()=>{if(!rv)return false;rv.box.remove();rv=null;save();list();return true};
  d.addEventListener('cancel',e=>{if(rv){e.preventDefault();shut()}});
  async function review(p,i){
    rv?.box.remove();const g=p.P[i],box=el('div');box.id='srev';rv={p,i,box};
    const h=el('div','row shd');h.style.cssText='padding:10px 14px;background:var(--bar);flex-wrap:wrap';h.append(btn(T('마침','Done'),shut));if(p.P.length>1)p.P.forEach((_,k)=>{const x=btn(k?T('오른쪽 면','Right page'):T('왼쪽 면','Left page'),()=>review(p,k));x.setAttribute('aria-pressed',k===i);h.append(x)});
    const pv=el('div'),wrap=el('div'),im=el('img'),bx=el('i');pv.id='spic';bx.id='sbx';bx.hidden=true;im.alt=T('편 사진','Straightened photo');im.src=URL.createObjectURL(g.img);wrap.append(im,bx);pv.append(wrap);
    const num=el('div');num.id='snum';num.setAttribute('role','status');const fx=el('div');fx.id='sfix';const inp=el('input');inp.type='text';inp.setAttribute('aria-label',T('이 낱말 고치기','Fix this word'));const tx=el('textarea');tx.id='stxt';tx.spellcheck=false;tx.value=g.text;tx.setAttribute('aria-label',T('읽은 글','Recognized text'));
    let now=null;g.A??=[];const cd=el('div');cd.id='scand';cd.hidden=true;
    const show=()=>{const k=now,n=g.K.indexOf(k);num.textContent=(g.K.length?T(`의심되는 곳 ${g.K.length}곳`,`${g.K.length} doubtful`):T('의심되는 곳이 없습니다. 그래도 틀린 글자가 있을 수 있습니다.','Nothing doubtful, but there may still be errors.'))+(n>=0?` · ${n+1}/${g.K.length} · ${T('신뢰도','confidence')} ${k.c}%`:k?T(' · 고른 글자',' · selected'):'');fx.hidden=!g.K.length&&!k;bx.hidden=!k?.box;inp.value=k?g.text.slice(k.a,k.b):'';tipc();if(!k)return;
      if(k.box){const[x,y,r,e]=k.box,z=Math.min(3.5,Math.max(1,26*g.w/((e-y)*pv.clientWidth)));wrap.style.width=z*100+'%';const s=wrap.clientWidth/g.w;bx.style.cssText=`left:${x/g.w*100}%;top:${y/g.h*100}%;width:${(r-x)/g.w*100}%;height:${(e-y)/g.h*100}%`;pv.scrollTo((x+r)/2*s-pv.clientWidth/2,(y+e)/2*s-pv.clientHeight/2)}};
    const reach=()=>{if(now)tx.scrollTop=(now.a/Math.max(1,g.text.length))*tx.scrollHeight-tx.clientHeight/2};
    const hop=n=>{if(!g.K.length)return;const i=g.K.indexOf(now);let j;if(i>=0)j=(i+n+g.K.length)%g.K.length;else{j=now?g.K.findIndex(k=>k.a>now.a):0;if(j<0)j=0;else if(n<0&&now)j=(j-1+g.K.length)%g.K.length}now=g.K[j];show();reach()};
    // 고친 만큼 뒤의 자리를 옮긴다
    const shift=(b,n,skip)=>{for(const k of[...g.K,...g.A])if(k!==skip&&k.a>=b){k.a+=n;k.b+=n}},later=()=>{if(rv){clearTimeout(rv.t);rv.t=setTimeout(save,600)}};
    const ok=btn(T('맞음','OK'),()=>{const k=now;if(!k)return hop(1);const v=inp.value.replace(/\n/g,' ');if(v!==g.text.slice(k.a,k.b)){const n=v.length-(k.b-k.a);g.text=g.text.slice(0,k.a)+v+g.text.slice(k.b);shift(k.b,n,k);k.b+=n;const y=tx.scrollTop;tx.value=g.text;tx.scrollTop=y}
      const i=g.K.indexOf(k);if(i>=0){g.K.splice(i,1);if(k.b>k.a)g.A.push(k);now=g.K.length?g.K[i%g.K.length]:null;show();reach()}else{if(k.b<=k.a){g.A=g.A.filter(x=>x!==k);now=null}show()}later()},'pick');ok.id='sok';
    // 한자 고르기: 고치는 칸에 병음이나 한글 독음을 적으면 후보가 나온다. 자판에 중국어를 더하지 않아도 된다
    const hz=S.scan==='zs'||S.scan==='kh';if(hz){inp.placeholder=T('병음이나 한글 독음','Pinyin or reading');inp.setAttribute('autocapitalize','off');inp.autocomplete='off'}
    const tipc=()=>{cd.replaceChildren(el('span','',T('위 칸이나 본문에 병음(huan)이나 한글 독음(환)을 적으면 여기에 한자가 나옵니다.','Type pinyin (huan) or a Korean reading in the box or the text to see characters here.')));cd.hidden=!hz};
    async function find(run){ // 글자 묶음의 첫 소리와 그 후보
      const H=await hanzi();let key='',L='';
      if(/[가-힣]/.test(run)){key=run[0];const t=H[S.scan==='kh'?'kt':'ko'],o=Object.keys(START).filter(k=>START[k]===key),Q=[t[key]||'',...o.map(k=>t[k]||'')];for(let i=0;Q.some(x=>i<x.length);i++)for(const x of Q)L+=x[i]||''}
      else{const w=run.toLowerCase().replace(/ü/g,'v');for(let n=Math.min(6,w.length);n&&!key;n--)if(H.py[w.slice(0,n)])key=w.slice(0,n);L=key?H.py[key]:''}
      return[key.length,[...new Set(L)].slice(0,60)]}
    const RUN=/([가-힣]+|[a-zü]+)$/i;
    // box: 글을 적는 칸(위의 칸 또는 본문). 커서 바로 앞의 소리를 찾아 후보를 보이고, 누르면 그 소리만 한자로 바꾼다
    async function offer(box){
      const v=box.value,p=box.selectionEnd??v.length,m=hz&&RUN.exec(v.slice(0,p));if(!m){tipc();return}let r;try{r=await find(m[0])}catch(e){console.error(e);tipc();return}if(box.value!==v)return;const[n,L]=r;
      cd.replaceChildren(...(L.length?L.map(c=>{const x=btn(c,()=>{const q=m.index+c.length+m[0].length-n;box.value=v.slice(0,m.index)+c+v.slice(m.index+n);box.setSelectionRange(q,q);if(box===tx)edited();if(m[0].length>n)offer(box);else tipc()});x.addEventListener('pointerdown',e=>e.preventDefault());x.lang=S.scan==='kh'?'zh-Hant':'zh-Hans';return x}):[el('span','',T(`"${m[0]}"에 맞는 한자가 없습니다`,`No match for "${m[0]}"`))]));cd.hidden=false;cd.scrollLeft=0}
    inp.addEventListener('input',()=>offer(inp));inp.addEventListener('focus',()=>{if(hz)inp.select()});
    inp.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();ok.click()}});
    const up=btn('↑',()=>hop(-1)),dn=btn('↓',()=>hop(1));up.setAttribute('aria-label',T('이전','Previous'));dn.setAttribute('aria-label',T('다음','Next'));fx.append(inp,ok,up,dn);
    const edited=()=>{const o=g.text,n=tx.value;if(o===n)return;let a=0;while(a<o.length&&a<n.length&&o[a]===n[a])a++;let z=0;while(z<o.length-a&&z<n.length-a&&o[o.length-1-z]===n[n.length-1-z])z++;const e=o.length-z,keep=k=>k.b<=a||k.a>=e;g.K=g.K.filter(keep);g.A=g.A.filter(keep);shift(e,n.length-o.length);if(now&&!g.K.includes(now)&&!g.A.includes(now))now=null;g.text=n;show();later()};
    tx.addEventListener('input',()=>{edited();offer(tx)});
    // 본문의 글자를 누르면 사진에서 그 자리를 보여 주고, 의심되지 않은 글자도 고칠 수 있게 한다
    tx.addEventListener('click',()=>{const p=tx.selectionStart;if(p!==tx.selectionEnd)return;const hit=l=>l.find(k=>p>=k.a&&p<k.b)||l.find(k=>p===k.b),k=[g.K,g.A].flatMap(l=>l.filter(k=>p>=k.a&&p<k.b))[0]||hit(g.K)||hit(g.A);if(k&&k!==now){now=k;show()}});
    box.append(h,pv,num,fx,cd,tx);d.append(box);try{await im.decode()}catch{}URL.revokeObjectURL(im.src);now=g.K[0]||null;show();reach();
  }
  // 읽을 곳 고르기: 사진 위에 네모를 그린다
  async function crop(p){
    rv?.box.remove();const box=el('div');box.id='srev';rv={p,box};box.style.display='flex';const h=el('div','row shd');h.style.cssText='padding:10px 14px;background:var(--bar);flex-wrap:wrap';const go=btn(T('이 부분만 읽기','Read this area'),()=>{const c=Z;shut();p.crop=c;redo(p)},'pick');go.disabled=true;let Z=null;
    h.append(btn(T('취소','Cancel'),shut),go,btn(T('전체 읽기','Read all'),()=>{shut();p.crop=null;redo(p)}));const pv=el('div'),wrap=el('div'),r=el('i');pv.id='spic';pv.style.cssText='flex:1;grid-column:1/-1';wrap.style.cssText='touch-action:none;margin:auto';r.id='scr';r.hidden=true;const c=F.load(await pic(p.img),p.rot,null,2e6);wrap.append(c,r);pv.append(wrap);box.append(h,el('div','','')&&Object.assign(el('div'),{id:'snum',textContent:T('읽을 부분에 손가락으로 네모를 그리세요.','Draw a box over the part to read.')}),pv);d.append(box);
    wrap.style.width=Math.min(pv.clientWidth,pv.clientHeight*c.width/c.height)+'px';let a=null;const xy=e=>{const q=wrap.getBoundingClientRect();return[Math.min(1,Math.max(0,(e.clientX-q.left)/q.width)),Math.min(1,Math.max(0,(e.clientY-q.top)/q.height))]};
    wrap.addEventListener('pointerdown',e=>{a=xy(e);wrap.setPointerCapture(e.pointerId)});wrap.addEventListener('pointermove',e=>{if(!a)return;const z=xy(e),x=Math.min(a[0],z[0]),y=Math.min(a[1],z[1]),w=Math.abs(a[0]-z[0]),h=Math.abs(a[1]-z[1]);r.hidden=false;r.style.cssText=`left:${x*100}%;top:${y*100}%;width:${w*100}%;height:${h*100}%`;Z=w>.04&&h>.02?[x,y,w,h]:null;go.disabled=!Z});for(const t of['pointerup','pointercancel'])wrap.addEventListener(t,()=>a=null);
  }

  /* ---------- 열기 ---------- */
  async function open(L){await load();if(!d.open)d.showModal();try{await mods()}catch(e){console.error(e);note(T('필요한 부분을 불러오지 못했습니다. 인터넷 연결을 확인하세요.','Could not load. Check your internet connection.'));return}sel.value=S.scan;list();if(L?.length)await add(L);else work()}
  b.addEventListener('click',()=>open());
  // 모아글방에서 연 그림이나 멈춘 동영상 장면을 보낸다
  const t=btn(T('텍스트로 모으기','Collect as text'),async()=>{const L=await A.shots().catch(e=>(console.error(e),[]));if(L.length)open(L)});t.id='tshot';t.hidden=true;$('ocr').after(t);
  new MutationObserver(()=>{t.hidden=!/^(image|video)$/.test(A.kind)||$('ocr').hidden}).observe($('name'),{childList:true,characterData:true,subtree:true});
  window.moaShot={open,get state(){return S}};
}
