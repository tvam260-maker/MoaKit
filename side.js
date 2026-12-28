// 넓은 화면(폭 1000px 이상)에서 자료 목록을 왼쪽에 늘 보여 준다. 좁은 화면에서는 아무것도 바꾸지 않는다.
// 문서와 재생은 app.js가 내놓는 window.moaSide로만 다룬다. 파일은 어디에도 전송하지 않는다.
const $=i=>document.getElementById(i),en=window.UILANG==='en',T=(k,e)=>en?e:k,M=window.moaSide;
const el=(n,c,t)=>{const e=document.createElement(n);if(c)e.className=c;if(t!=null)e.textContent=t;return e};
const inWide=(()=>{try{return window.frameElement?.id==='wide'}catch{return false}})();
const ls=(k,v)=>{try{return v===undefined?localStorage.getItem(k):localStorage.setItem(k,v)}catch{return null}};
// 열 수 있는 형식(index.html의 accept)을 늘리면 여기에도 더한다. tests/run.py가 빠진 것을 알린다
const KIND={doc:/\.(pdf|hwpx?|doc[xm]|dotx|xls[xm]|csv|tsv|pp[ts][xm]|potx|txt|md|markdown|mkd|mdown|x?html?|mht|mhtml)$/i,zip:/\.(zip|cbz|lzh|lha)$/i,book:/\.epub$/i,snd:/\.(mp3|m4a|m4b|aac|wav|flac|ogg|oga|opus|wma|amr|awb|aiff?|aifc|3ga)$/i,vid:/\.(mp4|m4v|mov|mkv|webm|3gp|avi)$/i,pic:/\.(jpe?g|png|gif|webp|bmp|heic|heif|tiff?|svg|avif)$/i};
const kindOf=n=>Object.keys(KIND).find(k=>KIND[k].test(n))||'';
const CHIP=[['','전체','All'],['doc','문서','Docs'],['book','전자책','Books'],['zip','압축파일','Archives'],['snd','소리','Audio'],['vid','동영상','Video'],['pic','그림','Images']];
const size=n=>n<1e6?Math.max(1,Math.round(n/1e3))+'KB':n<1e9?(n/1e6).toFixed(n<1e7?1:0)+'MB':(n/1e9).toFixed(1)+'GB';
const pathOf=f=>f.webkitRelativePath||f.name,dirOf=f=>pathOf(f).split('/').slice(0,-1).join('/');
let shelf=[],subs=[],root='',kind='',rows=new Map();

if(!inWide&&M){
  const side=el('aside');side.id='side';side.hidden=true;side.setAttribute('aria-label',T('자료 목록','Library'));
  const top=el('div','stop'),a=el('label','pick',T('파일 열기','Open files')),b=el('label','fold',T('폴더 열기','Open folder'));a.htmlFor='file';b.htmlFor='sdir';
  const dir=el('input','vh');Object.assign(dir,{type:'file',id:'sdir',multiple:true,webkitdirectory:true});dir.setAttribute('aria-label',T('자료 폴더 고르기','Choose a folder'));
  top.append(dir,a,b);
  const list=el('div','slist'),fold=el('section');fold.id='sfold';
  const tip=el('p','stip',T('"폴더 열기"로 폴더를 고르면 그 안의 문서, 전자책, 압축파일, 소리, 동영상, 그림이 여기에 나옵니다. 누르면 오른쪽에 열립니다.','Choose "Open folder" to list its documents, books, archives, audio, video and images here. Click one to open it on the right.'));
  const h=el('h2'),q=el('input'),chips=el('div','chips'),ul=el('ul'),none=el('p','stip',T('맞는 파일이 없습니다.','No matching files.'));
  q.type='search';q.id='sideq';q.placeholder=T('파일 이름 찾기','Find by file name');q.setAttribute('aria-label',q.placeholder);q.autocomplete='off';
  for(const[k,ko,e]of CHIP){const c=el('button','',T(ko,e));c.type='button';c.dataset.k=k;c.addEventListener('click',()=>{kind=k;draw()});chips.append(c)}
  fold.append(h,q,chips,ul,none);
  const play=el('section');play.id='splay';play.append(el('h2','',T('재생 목록','Playlist')));
  list.append(tip,play,fold);
  const foot=el('div');foot.id='sjob';foot.hidden=true;const ft=el('p'),fn=el('p','stip'),tr=el('div','track'),bar=el('i');tr.append(bar);foot.append(ft,fn,tr);
  side.append(top,list,foot);document.body.append(side);

  // 메뉴 줄의 단추로 목록을 접고 편다
  const tog=el('button','',T('자료 목록','Library'));tog.id='sideb';tog.type='button';tog.hidden=true;$('name').before(tog);
  let open=ls('side')!=='0';
  tog.addEventListener('click',()=>{open=!open;ls('side',open?'1':'0');fit()});

  // 보관한 것과 쓰던 글, 재생 목록은 첫 화면에 있던 것을 그대로 옮겨 쓴다
  const mq=matchMedia('(min-width:1000px) and (min-height:481px)'),BOX=['nbox','dbox','mbox'],spot=$('nostore'),pl=$('plist');
  const same=()=>side.hidden===!(mq.matches&&open)&&tog.hidden===!mq.matches;
  function fit(){
    if(same())return;const on=mq.matches&&open,go=()=>{
      side.hidden=!on;tog.hidden=!mq.matches;tog.setAttribute('aria-pressed',on);document.body.classList.toggle('sided',on);
      if(on){list.append(...BOX.map($));play.append(pl)}else{for(const i of BOX)spot.before($(i));$('main').append(pl)}};
    window.moa?.keepPlace?window.moa.keepPlace(go):go();mark();
  }
  mq.addEventListener('change',fit);

  dir.addEventListener('change',()=>{
    const l=[...dir.files].filter(f=>!pathOf(f).split('/').some(x=>x.startsWith('.')));dir.value='';const O=new Intl.Collator('ko',{numeric:true});
    subs=l.filter(f=>M.isSub(f.name));shelf=l.filter(f=>kindOf(f.name)).sort((x,y)=>O.compare(dirOf(x),dirOf(y))||O.compare(x.name,y.name));root=l[0]?pathOf(l[0]).split('/')[0]:'';kind='';q.value='';draw();
  });
  q.addEventListener('input',()=>draw());

  function draw(){
    const w=q.value.trim().normalize('NFC').toLowerCase(),L=shelf.filter(f=>(!kind||kindOf(f.name)===kind)&&(!w||f.name.normalize('NFC').toLowerCase().includes(w)));
    h.textContent=root+` (${shelf.length.toLocaleString()})`;
    for(const c of chips.children){const k=c.dataset.k;c.hidden=!!k&&!shelf.some(f=>kindOf(f.name)===k);c.setAttribute('aria-pressed',k===kind)}
    chips.hidden=[...chips.children].filter(c=>!c.hidden).length<3;q.hidden=shelf.length<8;none.hidden=!root||L.length>0;
    rows=new Map();let d=root;const F=document.createDocumentFragment();
    for(const f of L){
      const p=dirOf(f);if(p!==d){d=p;F.append(el('li','sd',p.slice(root.length+1)||root))}
      const li=el('li'),o=el('button','dgo'),n=el('span','',f.name),z=el('small','',`${T(...CHIP.find(x=>x[0]===kindOf(f.name)).slice(1))} · ${size(f.size)}`);o.type='button';o.append(n,z);o.addEventListener('click',()=>pick(f));li.append(o);F.append(li);rows.set(f,li);
    }
    ul.replaceChildren(F);mark();
  }
  // 소리와 동영상은 같은 폴더의 것을 이어서 재생하고, 나머지는 하나만 연다
  async function pick(f){
    const k=kindOf(f.name);if(k!=='snd'&&k!=='vid')return M.open([f]);
    const i=M.Q?.list.findIndex(x=>x[0]===f)??-1;if(i>=0)return M.playAt(i);
    const av=shelf.filter(x=>dirOf(x)===dirOf(f)&&kindOf(x.name)===k),near=subs.filter(x=>dirOf(x)===dirOf(f)),base=n=>n.replace(/\.\w+$/,'').toLowerCase();
    await M.open(av.length>1?[...av,...near]:[f,...near.filter(x=>x.name.toLowerCase().startsWith(base(f.name)+'.'))],av.length>1?{dir:true,at:av.indexOf(f)}:undefined);
    if(M.now===f)M.D.media.play().catch(()=>{});
  }
  // 지금 연 것을 밝게 표시한다
  let was=null;
  function mark(){
    const f=M.now,Q=M.Q,D=M.D;tip.hidden=!!root;fold.hidden=!root;play.hidden=!Q||shelf.includes(Q.list[Q.i][0]);
    for(const[x,li]of rows){const y=x===f;li.classList.toggle('on',y);const b=li.firstChild;y?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current')}
    if(f!==was){was=f;rows.get(f)?.scrollIntoView({block:'nearest'})}
    for(const li of $('dlist').children)li.classList.toggle('on',!!D&&li.dataset.id===M.key);
    for(const li of $('tlist').children)li.classList.toggle('on',!!D&&li.dataset.id===String((Q||D).kept));
  }
  let due=0;const soon=()=>{if(due)return;due=setTimeout(()=>{due=0;mark();stat()},30)};
  addEventListener('moaside',soon);addEventListener('moadoc',soon);

  // 받아쓰기가 어디까지 왔는지: 다른 문서를 보는 동안에도 목록 아래에 나온다
  const upto=r=>T(`${M.pct(r)}% · ${M.clock(r.t)}까지 받아씀`,`${M.pct(r)}% · transcribed to ${M.clock(r.t)}`);
  function stat(){
    const J=M.Job,r=M.T,s=$('tstat'),half=r&&r.model!=='file'&&!r.done&&r.t>0;s.hidden=!half;s.textContent=half?upto(r):'';
    foot.hidden=!J;if(J){ft.textContent=J.rec.t?upto(J.rec):T('받아쓰기를 준비하는 중…','Preparing to transcribe…');fn.textContent=J.f?.name||'';bar.style.width=M.pct(J.rec)+'%'}
  }
  draw();fit();stat();
}
